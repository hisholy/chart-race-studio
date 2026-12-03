import {
  BarChart3,
  CheckCircle2,
  Copy,
  FilePlus2,
  Film,
  Play,
  Save,
  Square,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { SAMPLE_DATASETS } from '../data/sampleDatasets';
import type { ChartMode, ExportFormat, SavedProject } from '../types';
import { isFormatSupported } from '../utils/videoExporter';

interface HeaderProps {
  mode: ChartMode;
  onChangeMode: (mode: ChartMode) => void;
  projects: SavedProject[];
  activeProjectId: string | null;
  selectValue: string;
  currentName: string;
  onSelectSource: (value: string) => void;
  onRenameProject: (nextName: string) => void;
  onCreateNew: () => void;
  onDuplicateProject: () => void;
  onDeleteProject: () => void;
  onManualSave: () => void;
  saveFlash: boolean;
  lastSavedAt: number | null;
  exportFormat: ExportFormat;
  onChangeExportFormat: (format: ExportFormat) => void;
  isRecording: boolean;
  onToggleRecordAndExport: () => void;
}

export function Header({
  mode,
  onChangeMode,
  projects,
  activeProjectId,
  selectValue,
  currentName,
  onSelectSource,
  onRenameProject,
  onCreateNew,
  onDuplicateProject,
  onDeleteProject,
  onManualSave,
  saveFlash,
  lastSavedAt,
  exportFormat,
  onChangeExportFormat,
  isRecording,
  onToggleRecordAndExport,
}: HeaderProps) {
  const mp4Supported = isFormatSupported('mp4');
  const savedTimeText = lastSavedAt
    ? new Date(lastSavedAt).toLocaleTimeString('ja-JP', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 py-1.5 backdrop-blur">
      {/* 左: ロゴ ＋ プロジェクト管理バー */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 shadow-sm shadow-indigo-500/30">
            <BarChart3 className="h-4.5 w-4.5 text-white" />
          </div>
          <div className="hidden leading-tight sm:block">
            <h1 className="text-sm font-bold tracking-tight text-slate-100">
              Chart Race Studio
            </h1>
            <p className="font-mono text-[10px] text-slate-400">Ver.{__APP_VERSION__}</p>
          </div>
        </div>

        {/* プロジェクト / サンプル選択・リネーム・新規・複製・削除 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="保存済みデータ・サンプル切り替え"
            value={selectValue}
            onChange={(e) => onSelectSource(e.target.value)}
            disabled={isRecording}
            className="h-8 max-w-[170px] rounded-md border border-slate-700 bg-slate-800 px-2 text-xs text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-50"
          >
            {projects.length > 0 && (
              <optgroup label="保存済みカスタムデータ">
                {projects.map((p) => (
                  <option key={p.id} value={`project:${p.id}`}>
                    {p.name || '無題のデータ'}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="サンプルデータ">
              {SAMPLE_DATASETS.map((ds) => (
                <option key={ds.id} value={`sample:${ds.id}`}>
                  {ds.name}
                </option>
              ))}
            </optgroup>
          </select>

          <input
            type="text"
            aria-label="データ名をリネーム"
            disabled={isRecording}
            value={currentName}
            placeholder="データ名を入力"
            onChange={(e) => onRenameProject(e.target.value)}
            onBlur={(e) => {
              if (!e.target.value.trim() && activeProjectId) {
                onRenameProject('無題のデータ');
              }
            }}
            className="h-8 w-[140px] rounded-md border border-slate-700 bg-slate-950/70 px-2.5 text-xs font-medium text-slate-100 outline-none transition focus:border-indigo-500 focus:bg-slate-900 disabled:opacity-50"
          />

          <button
            type="button"
            onClick={onCreateNew}
            disabled={isRecording}
            title="新しい空のデータを作成"
            className="flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>+ 新規</span>
          </button>

          <button
            type="button"
            onClick={onDuplicateProject}
            disabled={isRecording}
            title="現在のデータを複製して保存"
            className="flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden md:inline">複製</span>
          </button>

          <button
            type="button"
            onClick={onDeleteProject}
            disabled={isRecording || !activeProjectId}
            title={
              activeProjectId
                ? '保存済みデータを削除'
                : 'サンプルデータは削除できません'
            }
            className="flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 text-xs font-medium text-slate-200 transition hover:border-rose-500/60 hover:bg-rose-500/15 hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">削除</span>
          </button>
        </div>
      </div>

      {/* 中央: グラフ種別切り替えタブ */}
      <nav
        aria-label="グラフ種別"
        className="flex items-center rounded-lg border border-slate-700/80 bg-slate-950/70 p-0.5"
      >
        <button
          type="button"
          onClick={() => onChangeMode('bar')}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
            mode === 'bar'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          <span>Bar Chart Race</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeMode('line')}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
            mode === 'line'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5" />
          <span>Line Chart Race</span>
        </button>
      </nav>

      {/* 右: 自動保存・保存ボタン・動画出力 */}
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-1 2xl:flex">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
          <span className="text-[11px] text-slate-400">
            {saveFlash
              ? '保存しました'
              : savedTimeText
                ? `自動保存 ${savedTimeText}`
                : '自動保存'}
          </span>
        </div>

        <button
          type="button"
          onClick={onManualSave}
          disabled={isRecording}
          title="現在のデータと設定を保存"
          className={`flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold transition disabled:opacity-50 ${
            saveFlash
              ? 'border-emerald-500/70 bg-emerald-500/20 text-emerald-300'
              : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Save className="h-3.5 w-3.5" />
          <span>保存</span>
        </button>

        <div className="flex items-center rounded-md border border-slate-700 bg-slate-800/80 p-0.5">
          <Film className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
          <button
            type="button"
            disabled={isRecording}
            onClick={() => onChangeExportFormat('webm')}
            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition ${
              exportFormat === 'webm'
                ? 'bg-slate-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            WebM
          </button>
          <button
            type="button"
            disabled={isRecording}
            title={
              mp4Supported
                ? 'MP4形式で書き出し'
                : 'ブラウザ非対応時はWebMへ自動フォールバックします'
            }
            onClick={() => onChangeExportFormat('mp4')}
            className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition ${
              exportFormat === 'mp4'
                ? 'bg-slate-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            MP4
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleRecordAndExport}
          className={`flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold text-white shadow-sm transition ${
            isRecording
              ? 'animate-pulse bg-rose-600 hover:bg-rose-500'
              : 'bg-indigo-600 hover:bg-indigo-500'
          }`}
        >
          {isRecording ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>録画停止・保存</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>再生＋動画作成</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}
