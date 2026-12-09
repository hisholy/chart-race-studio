import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { BarRaceRenderer } from '../renderers/BarRaceRenderer';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../renderers/commonRenderer';
import { LineRaceRenderer } from '../renderers/LineRaceRenderer';
import type { ChartMode, ExportFormat, StudioSettings, TableData } from '../types';
import { sharedImageCache } from '../utils/imageCache';
import { ensureFontsLoaded } from '../utils/fonts';
import { computeFrameData } from '../utils/interpolation';
import {
  computeTimelineSchedule,
  evaluateTimeline,
  mapPlayProgressToDisplayProgress,
  resolveLinePlaybackRanges,
  sliceTableByRange,
} from '../utils/timeline';
import {
  CanvasVideoExporter,
  triggerVideoDownload,
  WebCodecsMp4Exporter,
} from '../utils/videoExporter';

export interface PreviewStageHandle {
  startRecording: (format: ExportFormat) => void;
  stopRecording: () => void;
}

interface PreviewStageProps {
  mode: ChartMode;
  contentName: string;
  tableData: TableData;
  settings: StudioSettings;
  isRecording: boolean;
  onRecordingChange: (recording: boolean) => void;
}

function formatTimeCode(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function sanitizeFilenameBase(rawName: string, fallback: string): string {
  const cleaned = rawName
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/[. ]+$/g, '')
    .trim();
  return cleaned || fallback;
}

function formatLocalTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export const PreviewStage = forwardRef<PreviewStageHandle, PreviewStageProps>(
  function PreviewStage(
    { mode, contentName, tableData, settings, isRecording, onRecordingChange },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const recordCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const barRendererRef = useRef<BarRaceRenderer | null>(null);
    const lineRendererRef = useRef<LineRaceRenderer | null>(null);
    const exporterRef = useRef<CanvasVideoExporter | null>(null);
    const mp4ExporterRef = useRef<WebCodecsMp4Exporter | null>(null);

    const [progress, setProgress] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [exportNotice, setExportNotice] = useState<string | null>(null);

    const progressRef = useRef(0);
    const isPlayingRef = useRef(false);
    const isRecordingRef = useRef(false);
    const isMp4ExportingRef = useRef(false);
    const mp4ControlRef = useRef({ stopRequested: false, aborted: false });
    const snapNextFrameRef = useRef(true);
    const endHoldTimerRef = useRef<number | null>(null);

    progressRef.current = progress;
    isPlayingRef.current = isPlaying;
    isRecordingRef.current = isRecording;

    if (!barRendererRef.current) barRendererRef.current = new BarRaceRenderer();
    if (!lineRendererRef.current) lineRendererRef.current = new LineRaceRenderer();
    if (!exporterRef.current) exporterRef.current = new CanvasVideoExporter();
    if (!mp4ExporterRef.current) mp4ExporterRef.current = new WebCodecsMp4Exporter();

    const rangeState = useMemo(() => {
      if (mode === 'line') {
        const res = resolveLinePlaybackRanges(
          tableData,
          settings.line.displayStartIndex,
          settings.line.displayEndIndex,
          settings.common.rangeStartIndex,
          settings.common.rangeEndIndex
        );
        return {
          displayTable: res.displayTable,
          displayColumns: res.displayColumns,
          scheduleSteps: res.playColumns,
          localPlayStart: res.localPlayStart,
          localPlayEnd: res.localPlayEnd,
          rangeKey: `line:${res.displayStartIdx}-${res.displayEndIdx}:${res.playStartIdx}-${res.playEndIdx}`,
        };
      }
      const sliced = sliceTableByRange(
        tableData,
        settings.common.rangeStartIndex,
        settings.common.rangeEndIndex
      );
      return {
        displayTable: sliced.slicedTable,
        displayColumns: sliced.selectedColumns,
        scheduleSteps: sliced.selectedColumns,
        localPlayStart: 0,
        localPlayEnd: Math.max(0, sliced.selectedColumns - 1),
        rangeKey: `bar:${sliced.startIdx}-${sliced.endIdx}`,
      };
    }, [
      mode,
      tableData,
      settings.line.displayStartIndex,
      settings.line.displayEndIndex,
      settings.common.rangeStartIndex,
      settings.common.rangeEndIndex,
    ]);

    const schedule = useMemo(
      () => computeTimelineSchedule(rangeState.scheduleSteps, settings.common),
      [rangeState.scheduleSteps, settings.common]
    );

    const currentEvaluation = useMemo(
      () => evaluateTimeline(progress, schedule),
      [progress, schedule]
    );

    const currentFrame = useMemo(() => {
      const displayProg = mapPlayProgressToDisplayProgress(
        currentEvaluation.dataProgress,
        rangeState.localPlayStart,
        rangeState.localPlayEnd,
        rangeState.displayColumns
      );
      return computeFrameData(rangeState.displayTable, displayProg);
    }, [
      rangeState.displayTable,
      rangeState.localPlayStart,
      rangeState.localPlayEnd,
      rangeState.displayColumns,
      currentEvaluation.dataProgress,
    ]);

    const renderFrame = useCallback(
      (prog: number, dtSeconds: number, snapImmediate: boolean) => {
        const previewCanvas = canvasRef.current;
        const previewCtx = previewCanvas?.getContext('2d');
        const recordCanvas = recordCanvasRef.current;
        const { dataProgress } = evaluateTimeline(prog, schedule);
        const displayProg = mapPlayProgressToDisplayProgress(
          dataProgress,
          rangeState.localPlayStart,
          rangeState.localPlayEnd,
          rangeState.displayColumns
        );
        const frameData = computeFrameData(rangeState.displayTable, displayProg);

        const drawTo = (ctx: CanvasRenderingContext2D, cleanOnly: boolean) => {
          if (mode === 'bar') {
            barRendererRef.current?.render(
              ctx,
              CANVAS_WIDTH,
              CANVAS_HEIGHT,
              frameData,
              settings,
              dtSeconds,
              snapImmediate,
              cleanOnly
            );
          } else {
            lineRendererRef.current?.render(
              ctx,
              CANVAS_WIDTH,
              CANVAS_HEIGHT,
              frameData,
              settings,
              dtSeconds,
              snapImmediate,
              cleanOnly
            );
          }
        };

        if (recordCanvas) {
          const recCtx = recordCanvas.getContext('2d');
          if (recCtx) {
            drawTo(recCtx, true);
            if (previewCtx) {
              previewCtx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
              previewCtx.drawImage(recordCanvas, 0, 0);
            }
            return;
          }
        }

        if (previewCtx) {
          drawTo(previewCtx, false);
        }
      },
      [
        mode,
        schedule,
        settings,
        rangeState.displayTable,
        rangeState.localPlayStart,
        rangeState.localPlayEnd,
        rangeState.displayColumns,
      ]
    );

    const buildExportFilename = useCallback(
      (extension: string) => {
        const modeLabel = mode === 'bar' ? 'Bar-Chart' : 'Line-Chart';
        const baseName = sanitizeFilenameBase(contentName, 'chart-race');
        const timestamp = formatLocalTimestamp(new Date());
        return `${baseName}_${modeLabel}_${timestamp}.${extension}`;
      },
      [contentName, mode]
    );

    const finishRecording = useCallback(async () => {
      if (!isRecordingRef.current || !exporterRef.current) return;
      if (endHoldTimerRef.current !== null) {
        window.clearTimeout(endHoldTimerRef.current);
        endHoldTimerRef.current = null;
      }

      isPlayingRef.current = false;
      setIsPlaying(false);
      onRecordingChange(false);

      try {
        const { blob, extension } = await exporterRef.current.stop();
        recordCanvasRef.current = null;
        renderFrame(progressRef.current, 0.016, true);
        const filename = buildExportFilename(extension);
        triggerVideoDownload(blob, filename);
        setExportNotice(`動画を保存しました (${filename})`);
        window.setTimeout(() => setExportNotice(null), 4000);
      } catch (err) {
        recordCanvasRef.current = null;
        renderFrame(progressRef.current, 0.016, true);
        setExportNotice(err instanceof Error ? err.message : '動画の保存に失敗しました');
      }
    }, [buildExportFilename, onRecordingChange, renderFrame]);

    const startMediaRecorder = useCallback(
      (format: ExportFormat, recCanvas: HTMLCanvasElement, hasTaintedImg: boolean) => {
        if (!exporterRef.current) return;
        try {
          recordCanvasRef.current = recCanvas;
          barRendererRef.current?.resetSmoothing();
          lineRendererRef.current?.resetSmoothing();
          progressRef.current = 0;
          setProgress(0);
          renderFrame(0, 0.016, true);

          const resolved = exporterRef.current.start(recCanvas, format, 60);
          onRecordingChange(true);
          isPlayingRef.current = true;
          setIsPlaying(true);

          const baseLabel =
            resolved.format !== format
              ? `${format.toUpperCase()}非対応のため ${resolved.format.toUpperCase()} で録画中...`
              : format === 'mp4'
                ? 'MP4 録画中 (互換モード)...'
                : `${resolved.format.toUpperCase()} 録画中...`;
          setExportNotice(
            hasTaintedImg ? `${baseLabel}（CORS非対応の外部画像は代替表示）` : baseLabel
          );
        } catch (err) {
          recordCanvasRef.current = null;
          onRecordingChange(false);
          const isSecurityErr = err instanceof DOMException && err.name === 'SecurityError';
          setExportNotice(
            isSecurityErr
              ? '外部画像がCORS非対応のためブラウザの制約で録画できません（ローカル画像選択またはCORS許可URLをご使用ください）'
              : err instanceof Error
                ? err.message
                : '録画を開始できませんでした'
          );
        }
      },
      [onRecordingChange, renderFrame]
    );

    useImperativeHandle(
      ref,
      () => ({
        startRecording: (format: ExportFormat) => {
          if (isRecordingRef.current || isMp4ExportingRef.current) return;

          // 録画専用のクリーンな Canvas を毎回新規作成し、Tainted Canvas による SecurityError を防ぐ
          const recCanvas = document.createElement('canvas');
          recCanvas.width = CANVAS_WIDTH;
          recCanvas.height = CANVAS_HEIGHT;

          const usedUrls = [
            settings.common.backgroundImageUrl,
            ...tableData.rows.map((row) => String(row[2] ?? '')),
          ];
          const hasTaintedImg = sharedImageCache.hasTainted(usedUrls);

          if (format !== 'mp4') {
            startMediaRecorder(format, recCanvas, hasTaintedImg);
            return;
          }

          isMp4ExportingRef.current = true;
          isRecordingRef.current = true;
          onRecordingChange(true);
          isPlayingRef.current = false;
          setIsPlaying(false);
          mp4ControlRef.current = { stopRequested: false, aborted: false };
          setExportNotice('MP4 エンコーダを準備中...');

          void (async () => {
            let handedOffToMediaRecorder = false;
            try {
              const probed = await WebCodecsMp4Exporter.probeConfig(
                CANVAS_WIDTH,
                CANVAS_HEIGHT,
                30,
                6_000_000
              );
              if (mp4ControlRef.current.aborted) return;

              if (!probed) {
                isMp4ExportingRef.current = false;
                if (mp4ControlRef.current.stopRequested) {
                  setExportNotice(null);
                  return;
                }
                handedOffToMediaRecorder = true;
                startMediaRecorder(format, recCanvas, hasTaintedImg);
                return;
              }

              const mp4Exporter = mp4ExporterRef.current;
              if (!mp4Exporter) {
                throw new Error('MP4 エクスポータの初期化に失敗しました');
              }

              recordCanvasRef.current = recCanvas;
              barRendererRef.current?.resetSmoothing();
              lineRendererRef.current?.resetSmoothing();
              progressRef.current = 0;
              setProgress(0);

              const fps = 30;
              const dt = 1 / fps;
              const totalFrames = Math.max(1, Math.round(schedule.totalDurationSec * fps));

              mp4Exporter.start(
                CANVAS_WIDTH,
                CANVAS_HEIGHT,
                fps,
                probed.videoConfig,
                probed.audioConfig
              );

              for (let i = 0; i <= totalFrames; i++) {
                if (mp4ControlRef.current.aborted) {
                  mp4Exporter.abort();
                  return;
                }
                if (mp4ControlRef.current.stopRequested && i > 0) break;

                const prog = i / totalFrames;
                progressRef.current = prog;
                renderFrame(prog, dt, i === 0);
                await mp4Exporter.addCanvasFrame(recCanvas, i);

                if (mp4ControlRef.current.aborted) {
                  mp4Exporter.abort();
                  return;
                }

                if (i === 0 || i === totalFrames || i % 3 === 0) {
                  setProgress(prog);
                  const baseLabel = `MP4 作成中 ${Math.round(prog * 100)}%`;
                  setExportNotice(
                    hasTaintedImg
                      ? `${baseLabel}（CORS非対応の外部画像は代替表示）`
                      : baseLabel
                  );
                  await new Promise<void>((r) => requestAnimationFrame(() => r()));
                }
              }

              setExportNotice('MP4 ファイルを生成中...');
              const { blob, extension } = await mp4Exporter.finish();
              if (mp4ControlRef.current.aborted) return;

              const filename = buildExportFilename(extension);
              triggerVideoDownload(blob, filename);
              setExportNotice(`動画を保存しました (${filename})`);
              window.setTimeout(() => setExportNotice(null), 4000);
            } catch (err) {
              mp4ExporterRef.current?.abort();
              if (!mp4ControlRef.current.aborted) {
                setExportNotice(
                  err instanceof Error ? err.message : 'MP4 の作成に失敗しました'
                );
              }
            } finally {
              if (!handedOffToMediaRecorder) {
                isMp4ExportingRef.current = false;
                recordCanvasRef.current = null;
                isRecordingRef.current = false;
                onRecordingChange(false);
                if (!mp4ControlRef.current.aborted) {
                  renderFrame(progressRef.current, 0.016, true);
                }
              }
            }
          })();
        },
        stopRecording: () => {
          if (isMp4ExportingRef.current) {
            mp4ControlRef.current.stopRequested = true;
            return;
          }
          void finishRecording();
        },
      }),
      [
        buildExportFilename,
        finishRecording,
        onRecordingChange,
        renderFrame,
        schedule.totalDurationSec,
        settings.common.backgroundImageUrl,
        startMediaRecorder,
        tableData.rows,
      ]
    );

    // モード・再生範囲切り替え時にレンダラ補間状態をリセットし即再描画
    useEffect(() => {
      if (isMp4ExportingRef.current) return;
      barRendererRef.current?.resetSmoothing();
      lineRendererRef.current?.resetSmoothing();
      snapNextFrameRef.current = true;
      renderFrame(progressRef.current, 0.016, true);
    }, [mode, rangeState.rangeKey, renderFrame]);

    // 静止中もデータ・設定・シーク変更・アイコン読込完了で即座に再描画
    useEffect(() => {
      if (isMp4ExportingRef.current) return;
      renderFrame(progress, 0.016, snapNextFrameRef.current);
      snapNextFrameRef.current = false;
    }, [progress, renderFrame]);

    useEffect(() => {
      const unsubscribe = sharedImageCache.subscribe(() => {
        if (!isPlayingRef.current && !isMp4ExportingRef.current) {
          renderFrame(progressRef.current, 0.016, true);
        }
      });
      return unsubscribe;
    }, [renderFrame]);

    // 使用中の Web フォントをオンデマンド読込し、完了時に静止プレビューを再描画
    useEffect(() => {
      const { common } = settings;
      ensureFontsLoaded(
        [
          common.headerFont,
          common.footerFont,
          common.timeCounterFont,
          common.timelineFont,
          common.labelFont,
          common.valueFont,
          common.axisFont,
        ],
        () => {
          if (!isPlayingRef.current && !isMp4ExportingRef.current) {
            renderFrame(progressRef.current, 0.016, true);
          }
        }
      );
    }, [
      settings.common.headerFont,
      settings.common.footerFont,
      settings.common.timeCounterFont,
      settings.common.timelineFont,
      settings.common.labelFont,
      settings.common.valueFont,
      settings.common.axisFont,
      renderFrame,
    ]);

    // Canvas 描画時に追加の unicode-range サブセットが後から読み込まれた場合も静止プレビューを再描画
    useEffect(() => {
      const fontSet = typeof document !== 'undefined' ? document.fonts : undefined;
      if (!fontSet?.addEventListener) return;
      const handleLoadingDone = () => {
        if (!isPlayingRef.current && !isMp4ExportingRef.current) {
          renderFrame(progressRef.current, 0.016, true);
        }
      };
      fontSet.addEventListener('loadingdone', handleLoadingDone);
      return () => {
        fontSet.removeEventListener('loadingdone', handleLoadingDone);
      };
    }, [renderFrame]);

    // 60fps requestAnimationFrame 再生ループ
    useEffect(() => {
      if (!isPlaying) return;

      let rafId = 0;
      let lastTime = performance.now();

      const tick = (now: number) => {
        const dt = Math.min(0.1, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const nextProgress = progressRef.current + dt / schedule.totalDurationSec;

        if (nextProgress >= 1) {
          progressRef.current = 1;
          setProgress(1);
          renderFrame(1, dt, false);

          if (isRecordingRef.current) {
            // 録画時は postWaitSec 分が再生済みのため最小限の確定待機後に停止・ダウンロード
            isPlayingRef.current = false;
            setIsPlaying(false);
            const holdMs = schedule.postWaitSec > 0 ? 100 : 180;
            endHoldTimerRef.current = window.setTimeout(() => {
              void finishRecording();
            }, holdMs);
            return;
          }

          if (settings.common.loop) {
            barRendererRef.current?.resetSmoothing();
            lineRendererRef.current?.resetSmoothing();
            progressRef.current = 0;
            setProgress(0);
            rafId = requestAnimationFrame(tick);
            return;
          }

          isPlayingRef.current = false;
          setIsPlaying(false);
          return;
        }

        progressRef.current = nextProgress;
        setProgress(nextProgress);
        renderFrame(nextProgress, dt, false);
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
      return () => {
        cancelAnimationFrame(rafId);
      };
    }, [
      isPlaying,
      schedule.totalDurationSec,
      schedule.postWaitSec,
      settings.common.loop,
      renderFrame,
      finishRecording,
    ]);

    // アンマウント時に録画リソース解放
    useEffect(() => {
      return () => {
        if (endHoldTimerRef.current !== null) {
          window.clearTimeout(endHoldTimerRef.current);
        }
        mp4ControlRef.current.aborted = true;
        mp4ExporterRef.current?.abort();
        exporterRef.current?.abort();
      };
    }, []);

    const handleTogglePlay = () => {
      if (isRecording) return;
      if (!isPlaying && progress >= 0.999) {
        barRendererRef.current?.resetSmoothing();
        lineRendererRef.current?.resetSmoothing();
        progressRef.current = 0;
        setProgress(0);
        snapNextFrameRef.current = true;
      }
      setIsPlaying((prev) => !prev);
    };

    const handleRestart = () => {
      if (isRecording) return;
      barRendererRef.current?.resetSmoothing();
      lineRendererRef.current?.resetSmoothing();
      progressRef.current = 0;
      setProgress(0);
      snapNextFrameRef.current = true;
      renderFrame(0, 0.016, true);
    };

    const handleSeek = (val: number) => {
      if (isRecording) return;
      snapNextFrameRef.current = true;
      progressRef.current = val;
      setProgress(val);
    };

    return (
      <section className="flex h-full min-w-0 flex-1 flex-col bg-slate-950">
        {/* キャンバスステージ */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4 lg:p-6">
          <div className="relative flex aspect-video max-h-full w-full max-w-full items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/60">
            <canvas
              ref={canvasRef}
              width={CANVAS_WIDTH}
              height={CANVAS_HEIGHT}
              className="h-full w-full object-contain"
            />

            {/* 録画・保存ステータスバッジ */}
            {(isRecording || exportNotice) && (
              <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-950/85 px-3 py-1 text-xs font-medium text-slate-100 backdrop-blur">
                {isRecording && (
                  <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" />
                )}
                <span>
                  {exportNotice ?? `録画中 ${Math.round(progress * 100)}%`}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 下部タイムラインコントローラー */}
        <div className="shrink-0 border-t border-slate-800 bg-slate-900/90 px-4 py-2.5">
          <div className="mx-auto flex max-w-5xl items-center gap-3">
            <button
              type="button"
              onClick={handleRestart}
              disabled={isRecording}
              title="先頭に戻る"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-800 text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={isRecording}
              title={isPlaying ? '一時停止' : '再生'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-40"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
            </button>

            {/* 現在の時系列ラベルバッジ */}
            <span className="min-w-[64px] shrink-0 rounded bg-slate-800 px-2 py-1 text-center font-mono text-xs font-bold text-cyan-300">
              {currentFrame.currentTimeLabel || '--'}
            </span>

            {isPlaying && currentEvaluation.phase !== 'moving' && (
              <span className="shrink-0 rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                {currentEvaluation.phase === 'pre-wait'
                  ? '開始待機'
                  : currentEvaluation.phase === 'step-wait'
                    ? 'データ停止'
                    : '終了待機'}
              </span>
            )}

            {/* シークバー */}
            <input
              type="range"
              aria-label="タイムラインシークバー"
              min={0}
              max={1}
              step={0.0005}
              disabled={isRecording}
              value={progress}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-indigo-500 disabled:cursor-not-allowed"
            />

            {/* タイムコード表示 */}
            <span className="shrink-0 font-mono text-xs text-slate-300">
              {formatTimeCode(progress * schedule.totalDurationSec)} /{' '}
              {formatTimeCode(schedule.totalDurationSec)}
            </span>
          </div>
        </div>
      </section>
    );
  }
);
