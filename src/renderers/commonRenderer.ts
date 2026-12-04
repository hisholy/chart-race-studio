import type { CommonStyleSettings, FrameData, IconShape } from '../types';
import { buildCanvasFont } from '../utils/fonts';
import { sharedImageCache } from '../utils/imageCache';

export const CANVAS_WIDTH = 1600;
export const CANVAS_HEIGHT = 900;

export interface PlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ThemeColors {
  isLight: boolean;
  primaryText: string;
  secondaryText: string;
  mutedText: string;
  gridLine: string;
  zeroAxis: string;
}

export interface MeasuredIcon {
  width: number;
  height: number;
  image: HTMLImageElement | null;
  hasUrl: boolean;
}

/**
 * 背景色に応じた可読性の高い前景色セットを返す
 */
export function getThemeColors(bgHex: string): ThemeColors {
  const cleaned = bgHex.replace('#', '').trim();
  let r = 15;
  let g = 23;
  let b = 42;

  if (cleaned.length === 3) {
    r = parseInt(cleaned[0] + cleaned[0], 16) || 0;
    g = parseInt(cleaned[1] + cleaned[1], 16) || 0;
    b = parseInt(cleaned[2] + cleaned[2], 16) || 0;
  } else if (cleaned.length >= 6) {
    r = parseInt(cleaned.slice(0, 2), 16) || 0;
    g = parseInt(cleaned.slice(2, 4), 16) || 0;
    b = parseInt(cleaned.slice(4, 6), 16) || 0;
  }

  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const isLight = luminance > 0.55;

  return isLight
    ? {
        isLight: true,
        primaryText: '#0f172a',
        secondaryText: '#475569',
        mutedText: '#64748b',
        gridLine: 'rgba(15, 23, 42, 0.10)',
        zeroAxis: 'rgba(15, 23, 42, 0.42)',
      }
    : {
        isLight: false,
        primaryText: '#f8fafc',
        secondaryText: '#cbd5e1',
        mutedText: '#94a3b8',
        gridLine: 'rgba(248, 250, 252, 0.10)',
        zeroAxis: 'rgba(248, 250, 252, 0.42)',
      };
}

/**
 * 背景色と背景画像（縦横比維持・画面全体へ中央配置・透過度適用）を描画する
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  common: CommonStyleSettings,
  cleanOnly = false
): void {
  ctx.save();
  ctx.fillStyle = common.backgroundColor;
  ctx.fillRect(0, 0, width, height);

  const bgUrl = common.backgroundImageUrl.trim();
  if (bgUrl) {
    const img = sharedImageCache.get(bgUrl, { cleanOnly });
    const opacity = Math.max(0, Math.min(1, common.backgroundImageOpacity));
    if (img && opacity > 0.001) {
      const imgW = img.naturalWidth || img.width;
      const imgH = img.naturalHeight || img.height;
      if (imgW > 0 && imgH > 0) {
        const scale = Math.max(width / imgW, height / imgH);
        const drawW = imgW * scale;
        const drawH = imgH * scale;
        const drawX = (width - drawW) / 2;
        const drawY = (height - drawH) / 2;

        ctx.globalAlpha = opacity;
        ctx.drawImage(img, drawX, drawY, drawW, drawH);
      }
    }
  }

  ctx.restore();
}

export function drawHeaderAndFooter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  common: CommonStyleSettings,
  theme: ThemeColors
): PlotRect {
  const padX = 56;
  let topY = 44;

  ctx.save();
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  if (common.title.trim()) {
    const headerSize = Math.max(18, Math.min(80, common.headerFontSize ?? 38));
    ctx.fillStyle = common.headerColor?.trim() || theme.primaryText;
    ctx.font = buildCanvasFont(
      common.headerFontWeight ?? 'bold',
      headerSize,
      common.headerFont,
      '800'
    );
    ctx.fillText(common.title.trim(), padX, topY);
    topY += Math.round(headerSize * 1.25);
  }

  if (common.subtitle.trim()) {
    const headerSize = Math.max(18, Math.min(80, common.headerFontSize ?? 38));
    const subSize = Math.max(12, Math.round(headerSize * 0.55));
    ctx.fillStyle = theme.secondaryText;
    ctx.font = buildCanvasFont('normal', subSize, common.headerFont, '500');
    ctx.fillText(common.subtitle.trim(), padX, topY);
    topY += Math.round(subSize * 1.55);
  }

  let bottomMargin = 36;
  if (common.footer.trim()) {
    const footerSize = Math.max(10, Math.min(36, common.footerFontSize ?? 16));
    ctx.fillStyle = common.footerColor?.trim() || theme.mutedText;
    ctx.font = buildCanvasFont(
      common.footerFontWeight ?? 'normal',
      footerSize,
      common.footerFont,
      '700'
    );
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(common.footer.trim(), width - padX, height - 20);
    bottomMargin = Math.max(44, footerSize + 32);
  }

  ctx.restore();

  const plotTop = Math.max(52, topY + 14);
  return {
    x: padX,
    y: plotTop,
    width: width - padX * 2,
    height: Math.max(200, height - plotTop - bottomMargin),
  };
}

export function drawTimeCounter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  plotRect: PlotRect,
  label: string,
  common: CommonStyleSettings
): void {
  if (!common.showTimeCounter || !label) return;

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, common.timeCounterOpacity));
  ctx.fillStyle = common.timeCounterColor;
  ctx.font = buildCanvasFont(
    common.timeCounterFontWeight ?? 'bold',
    common.timeCounterSize,
    common.timeCounterFont,
    '800'
  );

  const marginX = 56;
  const pos = common.timeCounterPosition;

  if (pos === 'bottom-right') {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, width - marginX, plotRect.y + plotRect.height - 6);
  } else if (pos === 'bottom-left') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, marginX, plotRect.y + plotRect.height - 6);
  } else if (pos === 'top-right') {
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(label, width - marginX, 36);
  } else {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(label, marginX, Math.max(36, plotRect.y));
  }

  void height;
  ctx.restore();
}

/**
 * キャンバス下部の横軸タイムライン（全体トラック＋進捗ライン＋時点マーカー＋ラベル）を描画する
 */
export function drawTimeline(
  ctx: CanvasRenderingContext2D,
  rect: PlotRect,
  frame: FrameData,
  common: CommonStyleSettings,
  theme: ThemeColors
): void {
  const count = frame.timeLabels.length;
  if (count < 2) return;

  const lineY = rect.y + 14;
  const startX = rect.x;
  const endX = rect.x + rect.width;
  const progressX = startX + rect.width * frame.progress;

  ctx.save();

  // 全体トラック線
  ctx.beginPath();
  ctx.moveTo(startX, lineY);
  ctx.lineTo(endX, lineY);
  ctx.strokeStyle = common.timelineTrackColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();

  // 進捗線
  if (progressX > startX) {
    ctx.beginPath();
    ctx.moveTo(startX, lineY);
    ctx.lineTo(progressX, lineY);
    ctx.strokeStyle = common.timelineProgressColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 各時点の丸マーカー
  const maxLabels = 10;
  const stride = Math.max(1, Math.ceil((count - 1) / Math.max(1, maxLabels - 1)));
  const fontSize = Math.max(10, Math.min(24, common.timelineFontSize));
  ctx.font = buildCanvasFont(
    common.timelineFontWeight ?? 'bold',
    fontSize,
    common.timelineFont,
    '700'
  );
  ctx.textBaseline = 'top';

  for (let i = 0; i < count; i++) {
    const ratio = i / (count - 1);
    const tx = startX + rect.width * ratio;
    const passed = i <= frame.exactIndex + 1e-4;

    ctx.beginPath();
    ctx.arc(tx, lineY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = passed ? common.timelineProgressColor : common.timelineTrackColor;
    ctx.fill();

    const shouldDrawLabel = i === 0 || i === count - 1 || i % stride === 0;
    if (shouldDrawLabel) {
      if (i === 0) ctx.textAlign = 'left';
      else if (i === count - 1) ctx.textAlign = 'right';
      else ctx.textAlign = 'center';

      ctx.fillStyle = passed ? common.timelineProgressColor : theme.mutedText;
      ctx.fillText(frame.timeLabels[i] ?? '', tx, lineY + 12);
    }
  }

  // 現在位置ドット
  ctx.beginPath();
  ctx.arc(progressX, lineY, 7, 0, Math.PI * 2);
  ctx.fillStyle = common.timelineProgressColor;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): boolean {
  ctx.beginPath();
  const rx = w < 0 ? x + w : x;
  const ry = h < 0 ? y + h : y;
  const rw = Math.abs(w);
  const rh = Math.abs(h);

  if (rw <= 0.5 || rh <= 0.5) return false;

  const r = Math.max(0, Math.min(radius, rw / 2, rh / 2));
  ctx.moveTo(rx + r, ry);
  ctx.lineTo(rx + rw - r, ry);
  ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
  ctx.lineTo(rx + rw, ry + rh - r);
  ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
  ctx.lineTo(rx + r, ry + rh);
  ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
  ctx.lineTo(rx, ry + r);
  ctx.quadraticCurveTo(rx, ry, rx + r, ry);
  ctx.closePath();
  return true;
}

/**
 * アイコン画像を取得し、元の縦横比を保ったまま maxWidth x maxHeight 内に収まるサイズを算出する
 * shape === 'circle' の場合は真円サイズを返す
 */
export function measureBarIcon(
  iconUrl: string,
  maxWidth: number,
  maxHeight: number,
  cleanOnly = false,
  shape: IconShape = 'original'
): MeasuredIcon {
  const trimmed = iconUrl.trim();
  if (!trimmed) {
    return { width: 0, height: 0, image: null, hasUrl: false };
  }

  const image = sharedImageCache.get(trimmed, { cleanOnly });

  if (shape === 'circle') {
    const circleSize = Math.max(10, Math.min(maxWidth, maxHeight));
    return {
      width: circleSize,
      height: circleSize,
      image,
      hasUrl: true,
    };
  }

  if (image) {
    const nw = image.naturalWidth || image.width;
    const nh = image.naturalHeight || image.height;
    if (nw > 0 && nh > 0) {
      const scale = Math.min(maxWidth / nw, maxHeight / nh);
      return {
        width: Math.max(8, nw * scale),
        height: Math.max(8, nh * scale),
        image,
        hasUrl: true,
      };
    }
  }

  const size = Math.max(10, Math.min(maxWidth, maxHeight) * 0.85);
  return { width: size, height: size, image: null, hasUrl: true };
}

let previewCircleScratchCanvas: HTMLCanvasElement | null = null;
let cleanCircleScratchCanvas: HTMLCanvasElement | null = null;

function getCircleIconScratchCanvas(cleanOnly: boolean): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cleanOnly) {
    if (!cleanCircleScratchCanvas) {
      cleanCircleScratchCanvas = document.createElement('canvas');
    }
    return cleanCircleScratchCanvas;
  }
  if (!previewCircleScratchCanvas) {
    previewCircleScratchCanvas = document.createElement('canvas');
  }
  return previewCircleScratchCanvas;
}

/**
 * バー・ライン用アイコンを描画する。
 * shape === 'original': 透過PNG等をそのまま（アスペクト比維持）描画
 * shape === 'circle': 真円クリップ＋cover中央配置＋白枠線を描画
 */
export function drawBarIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  image: HTMLImageElement | null,
  fallbackName: string,
  fallbackColor: string,
  shape: IconShape = 'original',
  cleanOnly = false,
  circleBackgroundColor?: string
): void {
  if (width <= 1 || height <= 1) return;

  const hasValidImage = Boolean(
    image && image.complete && image.naturalWidth > 0 && image.naturalHeight > 0
  );

  ctx.save();
  if (hasValidImage && image) {
    if (shape === 'circle') {
      const r = Math.min(width, height) / 2;
      const strokeW = Math.max(1.8, Math.min(3.5, r * 0.1));
      const nw = image.naturalWidth || image.width || width;
      const nh = image.naturalHeight || image.height || height;
      const scale = Math.max((r * 2) / nw, (r * 2) / nh);
      const drawW = nw * scale;
      const drawH = nh * scale;

      const scratch = getCircleIconScratchCanvas(cleanOnly);
      const sctx = scratch?.getContext('2d') ?? null;

      if (scratch && sctx) {
        const pad = Math.ceil(strokeW) + 2;
        const scaleFactor = 2;
        const pixelW = Math.max(1, Math.ceil((width + pad * 2) * scaleFactor));
        const pixelH = Math.max(1, Math.ceil((height + pad * 2) * scaleFactor));

        if (scratch.width < pixelW) scratch.width = pixelW;
        if (scratch.height < pixelH) scratch.height = pixelH;

        const cx = pad + width / 2;
        const cy = pad + height / 2;

        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, pixelW, pixelH);
        sctx.save();
        sctx.setTransform(scaleFactor, 0, 0, scaleFactor, 0, 0);

        sctx.save();
        sctx.beginPath();
        sctx.arc(cx, cy, r, 0, Math.PI * 2);
        sctx.closePath();
        sctx.clip();
        if (circleBackgroundColor) {
          sctx.fillStyle = circleBackgroundColor;
          sctx.fill();
        }
        sctx.drawImage(image, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
        sctx.restore();

        sctx.beginPath();
        sctx.arc(cx, cy, r, 0, Math.PI * 2);
        sctx.strokeStyle = '#ffffff';
        sctx.lineWidth = strokeW;
        sctx.stroke();
        sctx.restore();

        ctx.drawImage(
          scratch,
          0,
          0,
          pixelW,
          pixelH,
          x - pad,
          y - pad,
          pixelW / scaleFactor,
          pixelH / scaleFactor
        );
      } else {
        const cx = x + width / 2;
        const cy = y + height / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        if (circleBackgroundColor) {
          ctx.fillStyle = circleBackgroundColor;
          ctx.fill();
        }
        ctx.drawImage(image, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = strokeW * 2;
        ctx.stroke();
        ctx.restore();
      }
    } else {
      ctx.drawImage(image, x, y, width, height);
    }
  } else {
    const r = Math.min(width, height) / 2;
    const cx = x + width / 2;
    const cy = y + height / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = fallbackColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(1.5, Math.min(3, r * 0.1));
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.max(9, Math.round(r * 0.95))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = fallbackName.trim().slice(0, 2).toUpperCase() || '?';
    ctx.fillText(initial, cx, cy + 0.5);
  }
  ctx.restore();
  ctx.beginPath();
}

export function drawCircularIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  iconUrl: string,
  fallbackName: string,
  fallbackColor: string,
  borderColor = 'rgba(255,255,255,0.65)',
  cleanOnly = false
): void {
  if (radius <= 1) return;
  const img = iconUrl ? sharedImageCache.get(iconUrl, { cleanOnly }) : null;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();

  if (img) {
    ctx.save();
    ctx.clip();
    ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = fallbackColor;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.max(9, Math.round(radius * 0.95))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initial = fallbackName.trim().slice(0, 2).toUpperCase() || '?';
    ctx.fillText(initial, cx, cy + 0.5);
  }

  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/**
 * 軸目盛り用の見やすい刻み値一覧を算出する
 */
export function getNiceTicks(min: number, max: number, approxCount = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  const span = max - min;
  if (span <= 0) return [min];

  const rawStep = span / Math.max(2, approxCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;

  let niceNorm = 1;
  if (norm > 5) niceNorm = 10;
  else if (norm > 2) niceNorm = 5;
  else if (norm > 1) niceNorm = 2;

  const step = niceNorm * mag;
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];

  for (let v = start; v <= max + step * 0.001; v += step) {
    const clean = Math.abs(v) < step * 1e-9 ? 0 : v;
    ticks.push(clean);
    if (ticks.length > 20) break;
  }

  return ticks;
}
