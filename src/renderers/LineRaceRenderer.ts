import type { FrameData, StudioSettings } from '../types';
import { formatValue } from '../utils/dataParser';
import { buildCanvasFont } from '../utils/fonts';
import {
  drawBackground,
  drawBarIcon,
  drawHeaderAndFooter,
  drawTimeCounter,
  getNiceTicks,
  getThemeColors,
  measureBarIcon,
} from './commonRenderer';

interface EndLabelTarget {
  id: string;
  name: string;
  color: string;
  valueText: string;
  x: number;
  y: number;
  adjustedY: number;
}

export class LineRaceRenderer {
  private visualMin = 0;
  private visualMax = 100;
  private hasScaleInit = false;

  public resetSmoothing(): void {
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
    const { common, line } = settings;
    const theme = getThemeColors(common.backgroundColor);

    drawBackground(ctx, width, height, common, cleanOnly);
    const plotRect = drawHeaderAndFooter(ctx, width, height, common, theme);

    if (frame.items.length === 0 || frame.timeLabels.length < 2) {
      ctx.save();
      ctx.fillStyle = theme.secondaryText;
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'Line Chart Race には2列以上の時系列データが必要です',
        width / 2,
        height / 2
      );
      ctx.restore();
      return;
    }

    const iconDiameter = Math.max(16, Math.min(120, line.endIconSize ?? 32));
    const iconRadius = iconDiameter / 2;
    const leftAxisW = 92;
    const rightLabelW = line.showEndLabel
      ? Math.max(210, Math.round(iconRadius + 195))
      : Math.max(48, Math.round(iconRadius + 20));
    const bottomAxisH = 42;
    const topPad = Math.max(24, Math.round(iconRadius + 8));

    const chartX = plotRect.x + leftAxisW;
    const chartY = plotRect.y + topPad;
    const chartW = Math.max(200, plotRect.width - leftAxisW - rightLabelW);
    const chartH = Math.max(160, plotRect.height - topPad - bottomAxisH);

    const playMode = line.playMode ?? 'all';
    const maxStepIndex = Math.max(1, frame.timeLabels.length - 1);
    const stages = Math.max(1, Math.min(maxStepIndex, Math.round(line.visibleStages ?? 3)));

    let windowStart = 0;
    let windowEnd = maxStepIndex;
    if (playMode === 'zoomed') {
      windowEnd = Math.max(stages, frame.exactIndex);
      windowStart = Math.max(0, windowEnd - stages);
    } else if (playMode === 'reveal') {
      windowStart = 0;
      windowEnd = Math.max(stages, frame.exactIndex);
    }

    const windowSpan = Math.max(1e-6, windowEnd - windowStart);
    const stepToX = (idx: number) => chartX + ((idx - windowStart) / windowSpan) * chartW;

    const isRankMode = line.target === 'rank';
    const activeItems = frame.items.filter((item) => item.isActive);
    const rankCount = Math.max(1, activeItems.length);

    let domainMin = 0;
    let domainMax = 100;

    if (isRankMode) {
      domainMin = 0;
      domainMax = Math.max(1, rankCount - 1);
    } else {
      let targetMin = frame.currentMin < 0 ? frame.currentMin : 0;
      let targetMax = frame.currentMax;

      if (playMode === 'zoomed') {
        let winMin = Infinity;
        let winMax = -Infinity;
        const wFloor = Math.max(0, Math.floor(windowStart));
        const wCeil = Math.min(maxStepIndex, wFloor + 1);
        const wFrac = Math.max(0, Math.min(1, windowStart - wFloor));

        for (const item of activeItems) {
          const hist = item.historyValues;
          if (hist.length === 0) continue;
          if (wFloor < hist.length) {
            const v0 = hist[wFloor];
            const v1 = wCeil < hist.length ? hist[wCeil] : v0;
            if (v0 !== null && v1 !== null) {
              const leftInterp = v0 + (v1 - v0) * wFrac;
              if (leftInterp < winMin) winMin = leftInterp;
              if (leftInterp > winMax) winMax = leftInterp;
            } else if (v0 !== null) {
              if (v0 < winMin) winMin = v0;
              if (v0 > winMax) winMax = v0;
            } else if (v1 !== null) {
              if (v1 < winMin) winMin = v1;
              if (v1 > winMax) winMax = v1;
            }
          }
          for (let i = wCeil; i < hist.length; i++) {
            const v = hist[i];
            if (v === null) continue;
            if (v < winMin) winMin = v;
            if (v > winMax) winMax = v;
          }
        }
        if (Number.isFinite(winMin) && Number.isFinite(winMax)) {
          targetMin = winMin < 0 ? winMin : 0;
          targetMax = winMax;
        }
      }

      let paddedMax: number;
      let paddedMin: number;
      const isBidirectional = frame.globalMin < -1e-6 && frame.globalMax > 1e-6;

      if (isBidirectional && targetMax <= 1e-6 && targetMin >= -1e-6) {
        paddedMax = 10;
        paddedMin = -10;
      } else {
        const safeMax = Math.max(targetMax, targetMin + 1);
        const pad = (safeMax - targetMin) * 0.08;
        paddedMax = safeMax + pad;
        paddedMin = targetMin < 0 ? targetMin - pad : 0;
      }

      const scaleBlend = snapImmediate ? 1 : 1 - Math.exp(-8 * Math.max(0.001, dtSeconds));
      if (!this.hasScaleInit || snapImmediate) {
        this.visualMin = paddedMin;
        this.visualMax = paddedMax;
        this.hasScaleInit = true;
      } else {
        this.visualMin += (paddedMin - this.visualMin) * scaleBlend;
        this.visualMax += (paddedMax - this.visualMax) * scaleBlend;
      }
      domainMin = this.visualMin;
      domainMax = Math.max(this.visualMax, domainMin + 1e-6);
    }

    const valueToY = (val: number) => {
      if (isRankMode) {
        // rank 0 が最上段
        return chartY + (val / Math.max(1, domainMax)) * chartH;
      }
      return chartY + chartH - ((val - domainMin) / (domainMax - domainMin)) * chartH;
    };

    // グリッドと軸ラベル
    const axisFontStr = buildCanvasFont(
      common.axisFontWeight ?? 'bold',
      common.axisFontSize ?? 14,
      common.axisFont,
      '600'
    );
    const axisTextColor = common.axisColor?.trim() || theme.mutedText;
    ctx.save();
    if (line.showGrid) {
      if (isRankMode) {
        for (let r = 0; r < activeItems.length; r++) {
          const ty = valueToY(r);
          ctx.beginPath();
          ctx.moveTo(chartX, ty);
          ctx.lineTo(chartX + chartW, ty);
          ctx.strokeStyle = theme.gridLine;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.fillStyle = axisTextColor;
          ctx.font = axisFontStr;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${r + 1}位`, chartX - 14, ty);
        }
      } else {
        const yTicks = getNiceTicks(domainMin, domainMax, 5);
        for (const tick of yTicks) {
          const ty = valueToY(tick);
          if (ty < chartY - 2 || ty > chartY + chartH + 2) continue;
          const isZero = Math.abs(tick) < 1e-9;

          ctx.beginPath();
          ctx.moveTo(chartX, ty);
          ctx.lineTo(chartX + chartW, ty);
          ctx.strokeStyle = isZero ? theme.zeroAxis : theme.gridLine;
          ctx.lineWidth = isZero ? 1.8 : 1;
          ctx.stroke();

          ctx.fillStyle = axisTextColor;
          ctx.font = axisFontStr;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            formatValue(tick, common.valuePrefix, common.valueSuffix, common.decimalPlaces),
            chartX - 14,
            ty
          );
        }
      }
    }

    // X軸（時系列）ラベルと垂直ガイド線
    const tStart = Math.max(0, Math.floor(windowStart));
    const tEnd = Math.min(maxStepIndex, Math.ceil(windowEnd));
    const visibleTickCount = Math.max(1, tEnd - tStart + 1);
    const labelStride = Math.max(1, Math.ceil(visibleTickCount / 10));
    let lastLabelX = -Infinity;

    for (let t = tStart; t <= tEnd; t++) {
      const tx = stepToX(t);
      if (tx < chartX - 2 || tx > chartX + chartW + 2) continue;

      const isEdge =
        playMode !== 'zoomed' && (t === 0 || t === Math.floor(windowEnd));
      const strideMatch = t % labelStride === 0;
      if (!strideMatch && !isEdge) continue;
      if (tx - lastLabelX < 62 && !isEdge) continue;
      lastLabelX = tx;

      if (line.showGrid) {
        ctx.beginPath();
        ctx.moveTo(tx, chartY);
        ctx.lineTo(tx, chartY + chartH);
        ctx.strokeStyle = theme.gridLine;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.fillStyle = axisTextColor;
      ctx.font = axisFontStr;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(frame.timeLabels[t], tx, chartY + chartH + 12);
    }

    // 現在時刻の垂直トラッキングライン
    const tipX = stepToX(frame.exactIndex);
    ctx.beginPath();
    ctx.moveTo(tipX, chartY);
    ctx.lineTo(tipX, chartY + chartH);
    ctx.strokeStyle = theme.zeroAxis;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 背面カウンターを線の背後に描く
    drawTimeCounter(ctx, width, height, plotRect, frame.currentTimeLabel, common);

    // 各系列の軌跡を描画（下位から描いて上位が前面に来るように）
    const drawOrder = [...activeItems].sort((a, b) => b.rank - a.rank);
    const endLabels: EndLabelTarget[] = [];

    for (const item of drawOrder) {
      const segments: { x: number; y: number; stepIdx: number }[][] = [];
      let currentSeg: { x: number; y: number; stepIdx: number }[] = [];
      const history = isRankMode ? item.historyRanks : item.historyValues;

      for (let i = 0; i < history.length; i++) {
        const val = history[i];
        if (val === null) {
          if (currentSeg.length > 0) {
            segments.push(currentSeg);
            currentSeg = [];
          }
          continue;
        }
        const isLastInterpolated =
          i === history.length - 1 && history.length - 1 > Math.floor(frame.exactIndex);
        const stepIdx = isLastInterpolated ? frame.exactIndex : i;
        currentSeg.push({
          x: stepToX(stepIdx),
          y: valueToY(val),
          stepIdx,
        });
      }
      if (currentSeg.length > 0) {
        segments.push(currentSeg);
      }

      if (segments.length === 0) continue;

      // 線の描画（ウィンドウ領域へクリップ＋過去軌跡フェード対応）
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        chartX,
        chartY - line.lineWidth - 4,
        chartW + 2,
        chartH + line.lineWidth * 2 + 8
      );
      ctx.clip();

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = line.lineWidth;
      ctx.strokeStyle = item.color;

      for (const segPoints of segments) {
        if (segPoints.length === 1) {
          ctx.beginPath();
          ctx.arc(segPoints[0].x, segPoints[0].y, line.lineWidth / 2, 0, Math.PI * 2);
          ctx.fillStyle = item.color;
          ctx.fill();
        } else if (!line.trailFade || line.trailFadeStrength <= 0.01) {
          ctx.beginPath();
          ctx.moveTo(segPoints[0].x, segPoints[0].y);
          for (let i = 1; i < segPoints.length; i++) {
            ctx.lineTo(segPoints[i].x, segPoints[i].y);
          }
          ctx.stroke();
        } else {
          const strength = Math.max(0, Math.min(1, line.trailFadeStrength));
          const activeSpan = Math.max(1e-6, frame.exactIndex - windowStart);
          for (let i = 0; i < segPoints.length - 1; i++) {
            const p0 = segPoints[i];
            const p1 = segPoints[i + 1];
            if (p1.x < chartX - 2) continue;
            const ratio = Math.max(0, Math.min(1, (p1.stepIdx - windowStart) / activeSpan));
            const alpha = 1 - strength + strength * Math.pow(ratio, 1.4);
            ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha));
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      const lastSeg = segments[segments.length - 1];
      const tip = lastSeg[lastSeg.length - 1];

      // 終端ドット
      if (line.showEndDot) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(tip.x, tip.y, Math.max(5, line.lineWidth * 1.4), 0, Math.PI * 2);
        ctx.fillStyle = item.color;
        ctx.fill();
        ctx.strokeStyle = common.backgroundColor;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      // 終端アイコン
      if (line.showEndIcon) {
        const iconShape = common.iconShape ?? 'original';
        const measured = measureBarIcon(
          item.iconUrl,
          iconDiameter,
          iconDiameter,
          cleanOnly,
          iconShape
        );
        if (measured.hasUrl) {
          drawBarIcon(
            ctx,
            tip.x - measured.width / 2,
            tip.y - measured.height / 2,
            measured.width,
            measured.height,
            measured.image,
            item.name,
            item.color,
            iconShape,
            cleanOnly,
            item.color
          );
        } else {
          drawBarIcon(
            ctx,
            tip.x - iconRadius,
            tip.y - iconRadius,
            iconDiameter,
            iconDiameter,
            null,
            item.name,
            item.color,
            iconShape,
            cleanOnly
          );
        }
      }

      if (line.showEndLabel) {
        const valueText = isRankMode
          ? `${item.rank + 1}位`
          : formatValue(item.value, common.valuePrefix, common.valueSuffix, common.decimalPlaces);
        endLabels.push({
          id: item.id,
          name: item.name,
          color: item.color,
          valueText,
          x: tip.x + (line.showEndIcon ? iconRadius + 10 : 12),
          y: tip.y,
          adjustedY: tip.y,
        });
      }
    }

    // 終端ラベル同士の重なり防止（簡易垂直リラクゼーション）
    if (line.showEndLabel && endLabels.length > 0) {
      const labelFontSize = Math.max(10, Math.min(28, common.labelFontSize ?? 15));
      const valueFontSize = Math.max(10, Math.min(28, common.valueFontSize ?? 15));
      const labelFontStr = buildCanvasFont(
        common.labelFontWeight ?? 'bold',
        labelFontSize,
        common.labelFont,
        '700'
      );
      const valueFontStr = buildCanvasFont(
        common.valueFontWeight ?? 'bold',
        valueFontSize,
        common.valueFont,
        '700'
      );

      endLabels.sort((a, b) => a.y - b.y);
      const minSpacing = Math.max(22, Math.max(labelFontSize, valueFontSize) + 7);
      for (let i = 1; i < endLabels.length; i++) {
        if (endLabels[i].adjustedY - endLabels[i - 1].adjustedY < minSpacing) {
          endLabels[i].adjustedY = endLabels[i - 1].adjustedY + minSpacing;
        }
      }
      // 下端オーバーフローを上に戻す
      const maxLabelY = chartY + chartH - 6;
      if (endLabels[endLabels.length - 1].adjustedY > maxLabelY) {
        const overflow = endLabels[endLabels.length - 1].adjustedY - maxLabelY;
        endLabels[endLabels.length - 1].adjustedY -= overflow;
        for (let i = endLabels.length - 2; i >= 0; i--) {
          if (endLabels[i + 1].adjustedY - endLabels[i].adjustedY < minSpacing) {
            endLabels[i].adjustedY = endLabels[i + 1].adjustedY - minSpacing;
          }
        }
      }

      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const labelMaxW = Math.max(80, rightLabelW - (line.showEndIcon ? iconRadius + 16 : 20));
      const customLabelColor = common.labelColor?.trim();
      const customValueColor = common.valueColor?.trim();

      for (const lbl of endLabels) {
        const nameText = `${lbl.name} `;
        ctx.font = labelFontStr;
        const measuredNameW = Math.min(labelMaxW * 0.72, ctx.measureText(nameText).width);
        ctx.fillStyle = customLabelColor || lbl.color;
        ctx.fillText(nameText, lbl.x, lbl.adjustedY, measuredNameW);

        const remainW = Math.max(36, labelMaxW - measuredNameW - 4);
        ctx.font = valueFontStr;
        ctx.fillStyle = customValueColor || lbl.color;
        ctx.fillText(lbl.valueText, lbl.x + measuredNameW + 4, lbl.adjustedY, remainW);
      }
      ctx.restore();
    }
  }
}
