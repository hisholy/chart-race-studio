import type { FrameData, StudioSettings } from '../types';
import { formatValue } from '../utils/dataParser';
import { buildCanvasFont } from '../utils/fonts';
import {
  drawBackground,
  drawBarIcon,
  drawHeaderAndFooter,
  drawRoundedRect,
  drawTimeCounter,
  drawTimeline,
  getNiceTicks,
  getThemeColors,
  measureBarIcon,
  type PlotRect,
  type ThemeColors,
} from './commonRenderer';

export class BarRaceRenderer {
  private visualRanks = new Map<string, number>();
  private visualMin = 0;
  private visualMax = 100;
  private hasScaleInit = false;

  public resetSmoothing(): void {
    this.visualRanks.clear();
    this.hasScaleInit = false;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    frame: FrameData,
    settings: StudioSettings,
    dtSeconds: number,
    snapImmediate = false,
    cleanOnly = false
  ): void {
    const { common, bar } = settings;
    const theme = getThemeColors(common.backgroundColor);

    drawBackground(ctx, width, height, common, cleanOnly);
    const plotRect = drawHeaderAndFooter(ctx, width, height, common, theme);

    if (frame.items.length === 0) {
      ctx.save();
      ctx.fillStyle = theme.secondaryText;
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('左パネルからデータを入力またはCSVを読み込んでください', width / 2, height / 2);
      ctx.restore();
      return;
    }

    const showTimeline = common.showTimeline && frame.timeLabels.length >= 2;
    const timelineH = showTimeline ? 56 : 0;
    const barPlotRect: PlotRect = {
      ...plotRect,
      height: Math.max(140, plotRect.height - timelineH),
    };

    const activeItems = frame.items.filter((item) => item.isActive);
    if (activeItems.length === 0) {
      for (const item of frame.items) {
        this.visualRanks.delete(item.id);
      }
      if (showTimeline) {
        const timelineRect: PlotRect = {
          x: plotRect.x,
          y: barPlotRect.y + barPlotRect.height + 12,
          width: plotRect.width,
          height: timelineH - 12,
        };
        drawTimeline(ctx, timelineRect, frame, common, theme);
      }
      drawTimeCounter(ctx, width, height, barPlotRect, frame.currentTimeLabel, common);
      return;
    }

    // 順位の滑らかな補間（連続再生時は指数減衰、シーク時は即座に追従）
    const rankBlend = snapImmediate ? 1 : 1 - Math.exp(-14 * Math.max(0.001, dtSeconds));
    const scaleBlend = snapImmediate ? 1 : 1 - Math.exp(-10 * Math.max(0.001, dtSeconds));

    for (const item of frame.items) {
      if (!item.isActive) {
        this.visualRanks.delete(item.id);
        continue;
      }
      const prev = this.visualRanks.get(item.id);
      if (prev === undefined || snapImmediate) {
        this.visualRanks.set(item.id, item.rank);
      } else {
        this.visualRanks.set(item.id, prev + (item.rank - prev) * rankBlend);
      }
    }

    // スケール範囲の計算（全プラスなら0軸左スタート、プラス・マイナス混在なら0軸中央スタート）
    const topN = Math.max(1, Math.min(activeItems.length, bar.topN));
    const visibleItems = activeItems.slice(0, topN);
    const hasGlobalNegative = frame.globalMin < -1e-6;
    const hasGlobalPositive = frame.globalMax > 1e-6;
    const isBidirectional = hasGlobalNegative && hasGlobalPositive;

    let targetMax = Math.max(...visibleItems.map((d) => d.value), 0);
    let targetMin = Math.min(...visibleItems.map((d) => d.value), 0);

    if (!bar.showZeroAxis && targetMin >= 0 && !hasGlobalNegative) {
      targetMin = 0;
    }

    let paddedMax: number;
    let paddedMin: number;

    if (isBidirectional) {
      if (targetMax <= 1e-6 && targetMin >= -1e-6) {
        // 開幕全員 0.0 などの場合は 0 軸が中央になる対称レンジで開始
        paddedMax = 10;
        paddedMin = -10;
      } else {
        const rawSpan = Math.max(1e-6, targetMax - targetMin);
        paddedMax = targetMax > 0 ? targetMax + rawSpan * 0.08 : 0;
        paddedMin = targetMin < 0 ? targetMin - rawSpan * 0.08 : 0;
      }
    } else {
      if (targetMax <= targetMin) {
        targetMax = targetMin + 10;
      }
      const rawSpan = targetMax - targetMin;
      paddedMax = targetMax > 0 ? targetMax + rawSpan * 0.08 : 0;
      paddedMin = targetMin < 0 ? targetMin - rawSpan * 0.08 : 0;
    }

    if (!this.hasScaleInit || snapImmediate) {
      this.visualMax = paddedMax;
      this.visualMin = paddedMin;
      this.hasScaleInit = true;
    } else {
      this.visualMax += (paddedMax - this.visualMax) * scaleBlend;
      this.visualMin += (paddedMin - this.visualMin) * scaleBlend;
    }

    const domainMin = this.visualMin;
    const domainMax = Math.max(this.visualMax, domainMin + 1e-6);

    if (bar.orientation === 'horizontal') {
      this.renderHorizontal(
        ctx,
        barPlotRect,
        frame,
        settings,
        theme,
        domainMin,
        domainMax,
        topN,
        cleanOnly,
        hasGlobalNegative,
        hasGlobalPositive
      );
    } else {
      this.renderVertical(
        ctx,
        barPlotRect,
        frame,
        settings,
        theme,
        domainMin,
        domainMax,
        topN,
        cleanOnly,
        hasGlobalNegative
      );
    }

    if (showTimeline) {
      const timelineRect: PlotRect = {
        x: plotRect.x,
        y: barPlotRect.y + barPlotRect.height + 12,
        width: plotRect.width,
        height: timelineH - 12,
      };
      drawTimeline(ctx, timelineRect, frame, common, theme);
    }

    drawTimeCounter(ctx, width, height, barPlotRect, frame.currentTimeLabel, common);
  }

  private renderHorizontal(
    ctx: CanvasRenderingContext2D,
    plotRect: PlotRect,
    frame: FrameData,
    settings: StudioSettings,
    theme: ThemeColors,
    domainMin: number,
    domainMax: number,
    topN: number,
    cleanOnly: boolean,
    hasGlobalNegative: boolean,
    hasGlobalPositive: boolean
  ): void {
    const { common, bar } = settings;
    const useNegativeLayout = hasGlobalNegative || domainMin < -1e-6;
    const usePositiveLayout = hasGlobalPositive || domainMax > 1e-6;

    const outsideTailPad =
      (bar.showIcons && bar.iconPosition === 'outside' ? 66 : 0) +
      (bar.showValues ? 112 : 20);
    const labelPad = bar.showLabels ? 220 : 20;

    const leftPadding = useNegativeLayout ? Math.max(outsideTailPad, labelPad) : labelPad;
    const rightPadding = usePositiveLayout ? outsideTailPad : labelPad;
    const axisTopPad = bar.showValueAxis ? 32 : 8;

    const chartX = plotRect.x + leftPadding;
    const chartY = plotRect.y + axisTopPad;
    const chartW = Math.max(180, plotRect.width - leftPadding - rightPadding);
    const chartH = Math.max(120, plotRect.height - axisTopPad);

    const span = domainMax - domainMin;
    const valueToX = (v: number) => chartX + ((v - domainMin) / span) * chartW;
    const zeroX = valueToX(0);
    const axisX = bar.showZeroAxis || useNegativeLayout ? zeroX : chartX;

    // 縦グリッド線と上部目盛り
    const ticks = getNiceTicks(domainMin, domainMax, 5);
    ctx.save();
    if (bar.showValueAxis) {
      for (const tick of ticks) {
        const tx = valueToX(tick);
        if (tx < chartX - 2 || tx > chartX + chartW + 2) continue;
        const isZero = Math.abs(tick) < 1e-9;

        ctx.beginPath();
        ctx.moveTo(tx, chartY);
        ctx.lineTo(tx, chartY + chartH);
        ctx.strokeStyle = isZero && bar.showZeroAxis ? theme.zeroAxis : theme.gridLine;
        ctx.lineWidth = isZero && bar.showZeroAxis ? 2 : 1;
        ctx.stroke();

        ctx.fillStyle = common.axisColor?.trim() || theme.mutedText;
        ctx.font = buildCanvasFont(
          common.axisFontWeight ?? 'bold',
          common.axisFontSize ?? 14,
          common.axisFont,
          '600'
        );
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(
          formatValue(tick, common.valuePrefix, common.valueSuffix, common.decimalPlaces),
          tx,
          chartY - 8
        );
      }
    }

    // 明示的なゼロ基準線
    if (bar.showZeroAxis && zeroX >= chartX - 1 && zeroX <= chartX + chartW + 1) {
      ctx.beginPath();
      ctx.moveTo(zeroX, chartY);
      ctx.lineTo(zeroX, chartY + chartH);
      ctx.strokeStyle = theme.zeroAxis;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    const slotH = chartH / topN;
    const barH = Math.min(Math.max(2, slotH - 1), Math.max(4, slotH - bar.barGap));

    const candidates = frame.items
      .filter(
        (item) => item.isActive && (this.visualRanks.get(item.id) ?? item.rank) < topN + 0.85
      )
      .sort((a, b) => b.rank - a.rank);

    for (const item of candidates) {
      const vRank = this.visualRanks.get(item.id) ?? item.rank;
      const alpha =
        vRank <= topN - 1 ? 1 : Math.max(0, 1 - (vRank - (topN - 1)) / 0.85);
      if (alpha <= 0.01) continue;

      const y = chartY + vRank * slotH + (slotH - barH) / 2;
      const valX = valueToX(item.value);
      const startX = axisX;
      const barW = valX - startX;
      const isNegative = item.value < 0;
      const tipX = valX;

      ctx.save();
      ctx.globalAlpha = alpha;

      // バー本体
      ctx.fillStyle = item.color;
      const hasBar = drawRoundedRect(ctx, startX, y, barW, barH, bar.barRadius);
      if (hasBar) {
        ctx.fill();
      }

      // アイコン計測
      const iconShape = common.iconShape ?? 'original';
      const iconMaxH = Math.max(16, Math.min(barH * 0.9, 48));
      const iconMaxW = iconShape === 'circle' ? iconMaxH : iconMaxH * 1.45;
      const measured = bar.showIcons
        ? measureBarIcon(item.iconUrl, iconMaxW, iconMaxH, cleanOnly, iconShape)
        : { width: 0, height: 0, image: null, hasUrl: false };
      const gap = 8;

      // バー内側先端アイコン（バー領域にクリップしてゼロ軸跨ぎを防ぐ）
      if (
        hasBar &&
        Math.abs(barW) > 6 &&
        bar.showIcons &&
        measured.hasUrl &&
        bar.iconPosition === 'inside'
      ) {
        const iconY = y + (barH - measured.height) / 2;
        const iconX = isNegative ? tipX + 6 : tipX - 6 - measured.width;

        ctx.save();
        if (drawRoundedRect(ctx, startX, y, barW, barH, bar.barRadius)) {
          ctx.clip();
          drawBarIcon(
            ctx,
            iconX,
            iconY,
            measured.width,
            measured.height,
            measured.image,
            item.name,
            item.color,
            iconShape,
            cleanOnly
          );
        }
        ctx.restore();
      }

      // 名前（ゼロ軸基準: 正または0は軸の左側、負の時は軸の右側）
      if (bar.showLabels) {
        ctx.fillStyle = common.labelColor?.trim() || theme.primaryText;
        const maxFont = Math.max(12, Math.round(barH * 0.8));
        const fontSize = Math.min(maxFont, Math.max(10, common.labelFontSize ?? 18));
        ctx.font = buildCanvasFont(
          common.labelFontWeight ?? 'bold',
          fontSize,
          common.labelFont,
          '700'
        );
        ctx.textBaseline = 'middle';

        if (isNegative) {
          const maxLabelW = Math.max(80, plotRect.x + plotRect.width - axisX - 18);
          ctx.textAlign = 'left';
          ctx.fillText(item.name, axisX + 12, y + barH / 2, maxLabelW);
        } else {
          const maxLabelW = Math.max(80, axisX - plotRect.x - 18);
          ctx.textAlign = 'right';
          ctx.fillText(item.name, axisX - 12, y + barH / 2, maxLabelW);
        }
      }

      // バー外側アイコン
      let valueOffset = 10;
      if (bar.showIcons && measured.hasUrl && bar.iconPosition === 'outside') {
        const iconY = y + (barH - measured.height) / 2;
        const iconX = isNegative ? tipX - gap - measured.width : tipX + gap;
        drawBarIcon(
          ctx,
          iconX,
          iconY,
          measured.width,
          measured.height,
          measured.image,
          item.name,
          item.color,
          iconShape,
          cleanOnly
        );
        valueOffset = gap + measured.width + gap;
      }

      // 数値表示
      if (bar.showValues) {
        const valText = formatValue(
          item.value,
          common.valuePrefix,
          common.valueSuffix,
          common.decimalPlaces
        );
        const maxFont = Math.max(12, Math.round(barH * 0.8));
        const fontSize = Math.min(maxFont, Math.max(10, common.valueFontSize ?? 16));
        ctx.fillStyle = common.valueColor?.trim() || theme.secondaryText;
        ctx.font = buildCanvasFont(
          common.valueFontWeight ?? 'bold',
          fontSize,
          common.valueFont,
          '700'
        );
        ctx.textBaseline = 'middle';
        if (isNegative) {
          ctx.textAlign = 'right';
          ctx.fillText(valText, tipX - valueOffset, y + barH / 2);
        } else {
          ctx.textAlign = 'left';
          ctx.fillText(valText, tipX + valueOffset, y + barH / 2);
        }
      }

      ctx.restore();
    }
  }

  private renderVertical(
    ctx: CanvasRenderingContext2D,
    plotRect: PlotRect,
    frame: FrameData,
    settings: StudioSettings,
    theme: ThemeColors,
    domainMin: number,
    domainMax: number,
    topN: number,
    cleanOnly: boolean,
    hasGlobalNegative: boolean
  ): void {
    const { common, bar } = settings;
    const useNegativeLayout = hasGlobalNegative || domainMin < -1e-6;
    const leftAxisW = bar.showValueAxis ? 100 : 18;
    const bottomLabelH = bar.showLabels ? 48 : 24;
    const topPad = 48;

    const chartX = plotRect.x + leftAxisW;
    const chartY = plotRect.y + topPad;
    const chartW = Math.max(160, plotRect.width - leftAxisW - 24);
    const chartH = Math.max(140, plotRect.height - topPad - bottomLabelH);

    const span = domainMax - domainMin;
    const valueToY = (v: number) => chartY + chartH - ((v - domainMin) / span) * chartH;
    const zeroY = valueToY(0);
    const axisY = bar.showZeroAxis || useNegativeLayout ? zeroY : chartY + chartH;

    // 横グリッド線と左目盛り
    const ticks = getNiceTicks(domainMin, domainMax, 5);
    ctx.save();
    if (bar.showValueAxis) {
      for (const tick of ticks) {
        const ty = valueToY(tick);
        if (ty < chartY - 2 || ty > chartY + chartH + 2) continue;
        const isZero = Math.abs(tick) < 1e-9;

        ctx.beginPath();
        ctx.moveTo(chartX, ty);
        ctx.lineTo(chartX + chartW, ty);
        ctx.strokeStyle = isZero && bar.showZeroAxis ? theme.zeroAxis : theme.gridLine;
        ctx.lineWidth = isZero && bar.showZeroAxis ? 2 : 1;
        ctx.stroke();

        ctx.fillStyle = common.axisColor?.trim() || theme.mutedText;
        ctx.font = buildCanvasFont(
          common.axisFontWeight ?? 'bold',
          common.axisFontSize ?? 14,
          common.axisFont,
          '600'
        );
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          formatValue(tick, common.valuePrefix, common.valueSuffix, common.decimalPlaces),
          chartX - 12,
          ty
        );
      }
    }

    if (bar.showZeroAxis && zeroY >= chartY - 1 && zeroY <= chartY + chartH + 1) {
      ctx.beginPath();
      ctx.moveTo(chartX, zeroY);
      ctx.lineTo(chartX + chartW, zeroY);
      ctx.strokeStyle = theme.zeroAxis;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    const slotW = chartW / topN;
    const barW = Math.min(Math.max(2, slotW - 1), Math.max(4, slotW - bar.barGap));

    const candidates = frame.items
      .filter(
        (item) => item.isActive && (this.visualRanks.get(item.id) ?? item.rank) < topN + 0.85
      )
      .sort((a, b) => b.rank - a.rank);

    for (const item of candidates) {
      const vRank = this.visualRanks.get(item.id) ?? item.rank;
      const alpha =
        vRank <= topN - 1 ? 1 : Math.max(0, 1 - (vRank - (topN - 1)) / 0.85);
      if (alpha <= 0.01) continue;

      const x = chartX + vRank * slotW + (slotW - barW) / 2;
      const valY = valueToY(item.value);
      const baseY = axisY;
      const barH = valY - baseY;

      ctx.save();
      ctx.globalAlpha = alpha;

      ctx.fillStyle = item.color;
      const hasBar = drawRoundedRect(ctx, x, baseY, barW, barH, bar.barRadius);
      if (hasBar) {
        ctx.fill();
      }

      const cx = x + barW / 2;
      const isNegative = item.value < 0;

      const iconShape = common.iconShape ?? 'original';
      const iconMaxW = Math.max(16, Math.min(barW * 0.82, 42));
      const iconMaxH = iconMaxW;
      const measured = bar.showIcons
        ? measureBarIcon(item.iconUrl, iconMaxW, iconMaxH, cleanOnly, iconShape)
        : { width: 0, height: 0, image: null, hasUrl: false };
      const gap = 6;

      if (
        hasBar &&
        Math.abs(barH) > gap &&
        bar.showIcons &&
        measured.hasUrl &&
        bar.iconPosition === 'inside'
      ) {
        const iconX = cx - measured.width / 2;
        const iconY = isNegative ? valY - gap - measured.height : valY + gap;
        ctx.save();
        if (drawRoundedRect(ctx, x, baseY, barW, barH, bar.barRadius)) {
          ctx.clip();
          drawBarIcon(
            ctx,
            iconX,
            iconY,
            measured.width,
            measured.height,
            measured.image,
            item.name,
            item.color,
            iconShape,
            cleanOnly
          );
        }
        ctx.restore();
      }

      let valueOffset = 6;
      if (bar.showIcons && measured.hasUrl && bar.iconPosition === 'outside') {
        const iconX = cx - measured.width / 2;
        const iconY = isNegative ? valY + gap : valY - gap - measured.height;
        drawBarIcon(
          ctx,
          iconX,
          iconY,
          measured.width,
          measured.height,
          measured.image,
          item.name,
          item.color,
          iconShape,
          cleanOnly
        );
        valueOffset = gap + measured.height + gap;
      }

      if (bar.showValues) {
        const valText = formatValue(
          item.value,
          common.valuePrefix,
          common.valueSuffix,
          common.decimalPlaces
        );
        const fontSize = Math.min(24, Math.max(10, common.valueFontSize ?? 14));
        ctx.fillStyle = common.valueColor?.trim() || theme.secondaryText;
        ctx.font = buildCanvasFont(
          common.valueFontWeight ?? 'bold',
          fontSize,
          common.valueFont,
          '700'
        );
        ctx.textAlign = 'center';
        if (isNegative) {
          ctx.textBaseline = 'top';
          ctx.fillText(valText, cx, valY + valueOffset, slotW - 4);
        } else {
          ctx.textBaseline = 'bottom';
          ctx.fillText(valText, cx, valY - valueOffset, slotW - 4);
        }
      }

      // 名前（ゼロ軸基準: 正は軸の下側、負は軸の上側）
      if (bar.showLabels) {
        ctx.fillStyle = common.labelColor?.trim() || theme.primaryText;
        const maxFont = Math.max(11, Math.round(slotW * 0.24));
        const fontSize = Math.min(maxFont, Math.max(10, common.labelFontSize ?? 15));
        ctx.font = buildCanvasFont(
          common.labelFontWeight ?? 'bold',
          fontSize,
          common.labelFont,
          '700'
        );
        ctx.textAlign = 'center';
        if (isNegative) {
          ctx.textBaseline = 'bottom';
          ctx.fillText(item.name, cx, baseY - 10, slotW - 6);
        } else {
          ctx.textBaseline = 'top';
          ctx.fillText(item.name, cx, baseY + 10, slotW - 6);
        }
      }

      ctx.restore();
    }
  }
}
