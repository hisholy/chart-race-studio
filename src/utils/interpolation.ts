import { DEFAULT_COLOR_PALETTE } from '../data/sampleDatasets';
import type { FrameData, InterpolatedItem, ParsedSeries, TableData } from '../types';
import { parseOptionalNumeric } from './dataParser';

/**
 * TableData (columns + rows) を描画用の時系列シリーズ配列に変換する
 */
export function parseTableToSeries(table: TableData): {
  timeLabels: string[];
  series: ParsedSeries[];
} {
  const timeLabels = table.columns.slice(3).map((c) => c || '');
  const series: ParsedSeries[] = table.rows.map((row, idx) => {
    const name = String(row[0] ?? `項目 ${idx + 1}`).trim() || `項目 ${idx + 1}`;
    const rawColor = String(row[1] ?? '').trim();
    const color =
      /^#[0-9a-fA-F]{3,8}$/.test(rawColor)
        ? rawColor
        : DEFAULT_COLOR_PALETTE[idx % DEFAULT_COLOR_PALETTE.length];
    const iconUrl = String(row[2] ?? '').trim();
    const values = timeLabels.map((_, tIdx) => parseOptionalNumeric(row[tIdx + 3]));

    return {
      id: `row-${idx}`,
      name,
      color,
      iconUrl,
      values,
    };
  });

  return { timeLabels, series };
}

/**
 * タイムラベルが純粋な年（数値）であれば補間し、それ以外は最寄りラベルを返す
 */
function interpolateTimeLabel(timeLabels: string[], exactIndex: number): string {
  if (timeLabels.length === 0) return '';
  const idx0 = Math.floor(exactIndex);
  const idx1 = Math.min(timeLabels.length - 1, idx0 + 1);
  const frac = exactIndex - idx0;

  const l0 = timeLabels[idx0] ?? '';
  const l1 = timeLabels[idx1] ?? '';

  if (/^\d{4}$/.test(l0.trim()) && /^\d{4}$/.test(l1.trim())) {
    const y0 = Number(l0.trim());
    const y1 = Number(l1.trim());
    return String(Math.round(y0 + (y1 - y0) * frac));
  }

  return timeLabels[Math.round(exactIndex)] ?? l0;
}

/**
 * 進行度 progress (0..1) における全系列の線形補間値・順位・履歴を算出する
 */
export function computeFrameData(table: TableData, progress: number): FrameData {
  const clamped = Math.max(0, Math.min(1, progress));
  const { timeLabels, series } = parseTableToSeries(table);

  if (timeLabels.length === 0 || series.length === 0) {
    return {
      progress: clamped,
      exactIndex: 0,
      timeLabels,
      currentTimeLabel: '',
      items: [],
      globalMin: 0,
      globalMax: 100,
      currentMin: 0,
      currentMax: 100,
    };
  }

  const maxIndex = Math.max(0, timeLabels.length - 1);
  const exactIndex = clamped * maxIndex;
  const idx0 = Math.floor(exactIndex);
  const idx1 = Math.min(maxIndex, idx0 + 1);
  const frac = exactIndex - idx0;

  // 各時点での順位マップを事前計算（ブランク値は順位対象外、Line Chartの順位モード・履歴用）
  const rankMapsPerStep: Map<string, number>[] = timeLabels.map((_, tIdx) => {
    const activeAtStep = series.filter((s) => s.values[tIdx] !== null);
    const sorted = [...activeAtStep].sort(
      (a, b) => (b.values[tIdx] as number) - (a.values[tIdx] as number)
    );
    const map = new Map<string, number>();
    sorted.forEach((s, r) => map.set(s.id, r));
    return map;
  });

  let globalMin = Infinity;
  let globalMax = -Infinity;
  let currentMin = Infinity;
  let currentMax = -Infinity;

  for (const s of series) {
    for (let t = 0; t < timeLabels.length; t++) {
      const v = s.values[t];
      if (v === null) continue;
      if (v < globalMin) globalMin = v;
      if (v > globalMax) globalMax = v;
      if (t <= idx0) {
        if (v < currentMin) currentMin = v;
        if (v > currentMax) currentMax = v;
      }
    }
  }

  // 現在値と履歴配列を構築（先頭ブランク区間は出現させず、ブランクへは補間しない）
  const rawItems = series.map((s) => {
    const firstValidIdx = s.values.findIndex((v) => v !== null);
    if (firstValidIdx === -1 || idx0 < firstValidIdx) {
      return {
        id: s.id,
        name: s.name,
        color: s.color,
        iconUrl: s.iconUrl,
        isActive: false,
        value: 0,
        appendTip: false,
        historyValues: [] as (number | null)[],
        historyRanks: [] as (number | null)[],
      };
    }

    const v0 = s.values[idx0];
    const v1 = s.values[idx1] ?? null;
    let lastValidVal = 0;
    for (let t = idx0; t >= firstValidIdx; t--) {
      const candidate = s.values[t];
      if (candidate !== null) {
        lastValidVal = candidate;
        break;
      }
    }

    let interpValue = lastValidVal;
    let appendTip = false;
    if (v0 !== null && v1 !== null) {
      interpValue = v0 + (v1 - v0) * frac;
      appendTip = frac > 0 || idx0 === maxIndex;
    }

    if (interpValue < currentMin) currentMin = interpValue;
    if (interpValue > currentMax) currentMax = interpValue;

    const historyValues: (number | null)[] = [];
    const historyRanks: (number | null)[] = [];
    for (let t = 0; t <= idx0; t++) {
      historyValues.push(s.values[t] ?? null);
      historyRanks.push(rankMapsPerStep[t].get(s.id) ?? null);
    }

    return {
      id: s.id,
      name: s.name,
      color: s.color,
      iconUrl: s.iconUrl,
      isActive: true,
      value: interpValue,
      appendTip,
      historyValues,
      historyRanks,
    };
  });

  // 出現済み系列のみ現在値で降順ソートして現在順位を付与
  const activeRaw = rawItems.filter((item) => item.isActive).sort((a, b) => b.value - a.value);
  const inactiveRaw = rawItems.filter((item) => !item.isActive);

  const items: InterpolatedItem[] = [
    ...activeRaw.map((item, rank) => ({
      id: item.id,
      name: item.name,
      color: item.color,
      iconUrl: item.iconUrl,
      isActive: true,
      value: item.value,
      rank,
      historyValues: item.appendTip ? [...item.historyValues, item.value] : item.historyValues,
      historyRanks: item.appendTip ? [...item.historyRanks, rank] : item.historyRanks,
    })),
    ...inactiveRaw.map((item, idx) => ({
      id: item.id,
      name: item.name,
      color: item.color,
      iconUrl: item.iconUrl,
      isActive: false,
      value: item.value,
      rank: activeRaw.length + idx,
      historyValues: item.historyValues,
      historyRanks: item.historyRanks,
    })),
  ];

  if (!Number.isFinite(globalMin)) globalMin = 0;
  if (!Number.isFinite(globalMax)) globalMax = 100;
  if (!Number.isFinite(currentMin)) currentMin = 0;
  if (!Number.isFinite(currentMax)) currentMax = 100;

  return {
    progress: clamped,
    exactIndex,
    timeLabels,
    currentTimeLabel: interpolateTimeLabel(timeLabels, exactIndex),
    items,
    globalMin,
    globalMax,
    currentMin,
    currentMax,
  };
}
