import type { CommonStyleSettings, TableData } from '../types';

export interface SlicedTableResult {
  slicedTable: TableData;
  startIdx: number;
  endIdx: number;
  totalColumns: number;
  selectedColumns: number;
}

/**
 * 再生範囲 (rangeStartIndex .. rangeEndIndex) に基づき TableData の時系列列を切り出す
 */
export function sliceTableByRange(
  table: TableData,
  startIndex: number | null,
  endIndex: number | null
): SlicedTableResult {
  const totalColumns = Math.max(0, table.columns.length - 3);
  if (totalColumns === 0) {
    return {
      slicedTable: {
        columns: table.columns.slice(0, 3),
        rows: table.rows.map((r) => r.slice(0, 3)),
      },
      startIdx: 0,
      endIdx: 0,
      totalColumns: 0,
      selectedColumns: 0,
    };
  }

  const rawStart = startIndex === null ? 0 : startIndex;
  const rawEnd = endIndex === null ? totalColumns - 1 : endIndex;

  const clampedStart = Math.max(0, Math.min(totalColumns - 1, Math.floor(rawStart)));
  const clampedEnd = Math.max(clampedStart, Math.min(totalColumns - 1, Math.floor(rawEnd)));

  const metaCols = table.columns.slice(0, 3);
  const timeCols = table.columns.slice(3 + clampedStart, 3 + clampedEnd + 1);

  const rows = table.rows.map((row) => [
    row[0] ?? '',
    row[1] ?? '',
    row[2] ?? '',
    ...row.slice(3 + clampedStart, 3 + clampedEnd + 1),
  ]);

  return {
    slicedTable: {
      columns: [...metaCols, ...timeCols],
      rows,
    },
    startIdx: clampedStart,
    endIdx: clampedEnd,
    totalColumns,
    selectedColumns: clampedEnd - clampedStart + 1,
  };
}

export interface LineRangeResult {
  displayTable: TableData;
  totalColumns: number;
  displayStartIdx: number;
  displayEndIdx: number;
  displayColumns: number;
  playStartIdx: number;
  playEndIdx: number;
  playColumns: number;
  localPlayStart: number;
  localPlayEnd: number;
}

/**
 * Line Chart Race 用に「表示範囲」と「再生・録画範囲」を解決する
 * 再生・録画範囲は必ず表示範囲 [displayStartIdx .. displayEndIdx] 内に収まるようクランプする
 */
export function resolveLinePlaybackRanges(
  table: TableData,
  displayStartIndex: number | null,
  displayEndIndex: number | null,
  playStartIndex: number | null,
  playEndIndex: number | null
): LineRangeResult {
  const disp = sliceTableByRange(table, displayStartIndex, displayEndIndex);
  if (disp.totalColumns === 0) {
    return {
      displayTable: disp.slicedTable,
      totalColumns: 0,
      displayStartIdx: 0,
      displayEndIdx: 0,
      displayColumns: 0,
      playStartIdx: 0,
      playEndIdx: 0,
      playColumns: 0,
      localPlayStart: 0,
      localPlayEnd: 0,
    };
  }

  const rawPlayStart = playStartIndex === null ? disp.startIdx : playStartIndex;
  const rawPlayEnd = playEndIndex === null ? disp.endIdx : playEndIndex;

  const playStartIdx = Math.max(
    disp.startIdx,
    Math.min(disp.endIdx, Math.floor(rawPlayStart))
  );
  const playEndIdx = Math.max(
    playStartIdx,
    Math.min(disp.endIdx, Math.floor(rawPlayEnd))
  );

  return {
    displayTable: disp.slicedTable,
    totalColumns: disp.totalColumns,
    displayStartIdx: disp.startIdx,
    displayEndIdx: disp.endIdx,
    displayColumns: disp.selectedColumns,
    playStartIdx,
    playEndIdx,
    playColumns: playEndIdx - playStartIdx + 1,
    localPlayStart: playStartIdx - disp.startIdx,
    localPlayEnd: playEndIdx - disp.startIdx,
  };
}

/**
 * 再生・録画範囲内の進捗 (0..1) を表示範囲全体に対するデータ進捗 (0..1) へ変換する
 */
export function mapPlayProgressToDisplayProgress(
  playProgress: number,
  localPlayStart: number,
  localPlayEnd: number,
  displayColumns: number
): number {
  if (displayColumns <= 1) return 0;
  const clamped = Math.max(0, Math.min(1, playProgress));
  const exactDisplayIdx =
    localPlayStart + clamped * Math.max(0, localPlayEnd - localPlayStart);
  return Math.max(0, Math.min(1, exactDisplayIdx / (displayColumns - 1)));
}

export type TimelinePhase = 'pre-wait' | 'moving' | 'step-wait' | 'post-wait';

export interface TimelineSchedule {
  stepCount: number;
  transitionCount: number;
  intermediateStopCount: number;
  preWaitSec: number;
  moveTotalSec: number;
  perTransitionSec: number;
  stepWaitSec: number;
  stepWaitTotalSec: number;
  postWaitSec: number;
  totalDurationSec: number;
}

export interface TimelineEvaluation {
  dataProgress: number;
  phase: TimelinePhase;
  elapsedSec: number;
}

/**
 * 開始前ウェイト・区間移動・1データ毎ウェイト・終了後ウェイトを含む全体スケジュールを計算する
 */
export function computeTimelineSchedule(
  stepCount: number,
  common: Pick<
    CommonStyleSettings,
    | 'secondsPerStep'
    | 'playbackSpeed'
    | 'stepWaitSeconds'
    | 'prePlayWaitSeconds'
    | 'postPlayWaitSeconds'
  >
): TimelineSchedule {
  const safeSteps = Math.max(0, stepCount);
  const transitionCount = Math.max(0, safeSteps - 1);
  const intermediateStopCount = Math.max(0, safeSteps - 2);

  const preWaitSec = Math.max(0, Math.min(5, common.prePlayWaitSeconds ?? 0));
  const stepWaitSec = Math.max(0, Math.min(2, common.stepWaitSeconds ?? 0));
  const postWaitSec = Math.max(0, Math.min(5, common.postPlayWaitSeconds ?? 0));

  const speed = Math.max(0.25, common.playbackSpeed || 1);
  const basePerStep = Math.max(0.1, Math.min(5, common.secondsPerStep ?? 1.0));
  const perTransitionSec = transitionCount > 0 ? basePerStep / speed : 0;
  const moveTotalSec = transitionCount * perTransitionSec;
  const stepWaitTotalSec = intermediateStopCount * stepWaitSec;

  const totalDurationSec = Math.max(
    0.5,
    preWaitSec + moveTotalSec + stepWaitTotalSec + postWaitSec
  );

  return {
    stepCount: safeSteps,
    transitionCount,
    intermediateStopCount,
    preWaitSec,
    moveTotalSec,
    perTransitionSec,
    stepWaitSec,
    stepWaitTotalSec,
    postWaitSec,
    totalDurationSec,
  };
}

/**
 * 全体の進捗率 (0..1) から、データ補間用の dataProgress (0..1) と現在の再生フェーズを算出する
 */
export function evaluateTimeline(
  timelineProgress: number,
  schedule: TimelineSchedule
): TimelineEvaluation {
  const clamped = Math.max(0, Math.min(1, timelineProgress));
  const elapsedSec = clamped * schedule.totalDurationSec;

  if (schedule.transitionCount === 0) {
    return {
      dataProgress: 0,
      phase: elapsedSec <= schedule.preWaitSec ? 'pre-wait' : 'post-wait',
      elapsedSec,
    };
  }

  if (schedule.preWaitSec > 0 && elapsedSec < schedule.preWaitSec) {
    return {
      dataProgress: 0,
      phase: 'pre-wait',
      elapsedSec,
    };
  }

  const bodyEnd =
    schedule.preWaitSec + schedule.moveTotalSec + schedule.stepWaitTotalSec;
  if (elapsedSec >= bodyEnd) {
    return {
      dataProgress: 1,
      phase: 'post-wait',
      elapsedSec,
    };
  }

  let bodyElapsed = elapsedSec - schedule.preWaitSec;
  const { transitionCount, perTransitionSec, stepWaitSec } = schedule;

  for (let i = 0; i < transitionCount; i++) {
    const moveDur = perTransitionSec;
    const waitDur = i < transitionCount - 1 ? stepWaitSec : 0;

    if (bodyElapsed <= moveDur || moveDur <= 0) {
      const localRatio = moveDur > 0 ? bodyElapsed / moveDur : 1;
      const dataProgress = Math.max(
        0,
        Math.min(1, (i + localRatio) / transitionCount)
      );
      return {
        dataProgress,
        phase: 'moving',
        elapsedSec,
      };
    }

    bodyElapsed -= moveDur;

    if (waitDur > 0 && bodyElapsed < waitDur) {
      return {
        dataProgress: Math.max(0, Math.min(1, (i + 1) / transitionCount)),
        phase: 'step-wait',
        elapsedSec,
      };
    }

    bodyElapsed -= waitDur;
  }

  return {
    dataProgress: 1,
    phase: 'post-wait',
    elapsedSec,
  };
}
