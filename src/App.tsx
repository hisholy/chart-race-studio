import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { PanelLeftOpen, PanelRightOpen } from 'lucide-react';
import { DataPanel } from './components/DataPanel';
import { Header } from './components/Header';
import { PreviewStage, type PreviewStageHandle } from './components/PreviewStage';
import { StylePanel } from './components/StylePanel';
import {
  cloneTableData,
  createBlankDataset,
  DEFAULT_SETTINGS,
  SAMPLE_DATASETS,
} from './data/sampleDatasets';
import type {
  ChartMode,
  ExportFormat,
  SavedProject,
  StudioSettings,
  TableData,
} from './types';
import { loadStudioState, saveStudioState } from './utils/storage';

const LAYOUT_STORAGE_KEY = 'chart-race-studio:layout:v1';
const DEFAULT_LEFT_WIDTH = 380;
const DEFAULT_RIGHT_WIDTH = 310;
const MIN_PANE_WIDTH = 240;
const MAX_LEFT_WIDTH = 760;
const MAX_RIGHT_WIDTH = 540;
const MIN_CENTER_WIDTH = 320;
const COLLAPSED_BAR_WIDTH = 36;

interface LayoutState {
  leftWidth: number;
  rightWidth: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
}

function loadLayoutState(): LayoutState {
  try {
    const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (!raw) {
      return {
        leftWidth: DEFAULT_LEFT_WIDTH,
        rightWidth: DEFAULT_RIGHT_WIDTH,
        leftCollapsed: false,
        rightCollapsed: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<LayoutState>;
    return {
      leftWidth:
        typeof parsed.leftWidth === 'number'
          ? Math.max(MIN_PANE_WIDTH, Math.min(MAX_LEFT_WIDTH, parsed.leftWidth))
          : DEFAULT_LEFT_WIDTH,
      rightWidth:
        typeof parsed.rightWidth === 'number'
          ? Math.max(MIN_PANE_WIDTH, Math.min(MAX_RIGHT_WIDTH, parsed.rightWidth))
          : DEFAULT_RIGHT_WIDTH,
      leftCollapsed: Boolean(parsed.leftCollapsed),
      rightCollapsed: Boolean(parsed.rightCollapsed),
    };
  } catch {
    return {
      leftWidth: DEFAULT_LEFT_WIDTH,
      rightWidth: DEFAULT_RIGHT_WIDTH,
      leftCollapsed: false,
      rightCollapsed: false,
    };
  }
}

function cloneSettings(s: StudioSettings): StudioSettings {
  return {
    common: { ...s.common },
    bar: { ...s.bar },
    line: { ...s.line },
  };
}

function mergeSettingsWithDefaults(saved?: Partial<StudioSettings>): StudioSettings {
  return {
    common: { ...DEFAULT_SETTINGS.common, ...(saved?.common ?? {}) },
    bar: { ...DEFAULT_SETTINGS.bar, ...(saved?.bar ?? {}) },
    line: { ...DEFAULT_SETTINGS.line, ...(saved?.line ?? {}) },
  };
}

function createProjectId(): string {
  return `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function makeUniqueName(base: string, existing: SavedProject[]): string {
  const trimmed = base.trim() || 'カスタムデータ';
  const names = new Set(existing.map((p) => p.name));
  if (!names.has(trimmed)) return trimmed;
  let counter = 2;
  while (names.has(`${trimmed} (${counter})`)) {
    counter++;
  }
  return `${trimmed} (${counter})`;
}

function buildInitialState(): {
  mode: ChartMode;
  activeSampleId: string;
  activeProjectId: string | null;
  projects: SavedProject[];
  tableData: TableData;
  settings: StudioSettings;
  savedAt: number | null;
} {
  const saved = loadStudioState();
  if (saved) {
    const mergedSettings = mergeSettingsWithDefaults(saved.settings);
    const mode: ChartMode = saved.mode === 'line' ? 'line' : 'bar';

    let projects: SavedProject[] = Array.isArray(saved.projects)
      ? saved.projects.map((p) => ({
          ...p,
          mode: p.mode === 'line' ? 'line' : 'bar',
          tableData: cloneTableData(p.tableData),
          settings: mergeSettingsWithDefaults(p.settings),
        }))
      : [];

    let activeProjectId: string | null = saved.activeProjectId ?? null;

    // 旧バージョンで custom データ編集中だった場合は自動的に1件目の保存プロジェクトへ移行
    if (!Array.isArray(saved.projects) && saved.activeSampleId === 'custom') {
      const migratedId = createProjectId();
      const migratedName = mergedSettings.common.title.trim() || 'カスタムデータ 1';
      projects = [
        {
          id: migratedId,
          name: migratedName,
          mode,
          tableData: cloneTableData(saved.tableData),
          settings: cloneSettings(mergedSettings),
          updatedAt: saved.savedAt ?? Date.now(),
        },
      ];
      activeProjectId = migratedId;
    }

    const activeProj = activeProjectId
      ? projects.find((p) => p.id === activeProjectId)
      : undefined;

    if (activeProj) {
      return {
        mode: activeProj.mode,
        activeSampleId: 'custom',
        activeProjectId: activeProj.id,
        projects,
        tableData: cloneTableData(activeProj.tableData),
        settings: cloneSettings(activeProj.settings),
        savedAt: saved.savedAt ?? null,
      };
    }

    return {
      mode,
      activeSampleId: saved.activeSampleId || SAMPLE_DATASETS[0].id,
      activeProjectId: null,
      projects,
      tableData: cloneTableData(saved.tableData),
      settings: mergedSettings,
      savedAt: saved.savedAt ?? null,
    };
  }

  const first = SAMPLE_DATASETS[0];
  return {
    mode: 'bar',
    activeSampleId: first.id,
    activeProjectId: null,
    projects: [],
    tableData: cloneTableData(first.tableData),
    settings: {
      common: {
        ...DEFAULT_SETTINGS.common,
        title: first.defaultTitle,
        subtitle: first.defaultSubtitle,
        footer: first.defaultFooter,
        valuePrefix: first.defaultPrefix,
        valueSuffix: first.defaultSuffix,
        decimalPlaces: first.defaultDecimals,
      },
      bar: { ...DEFAULT_SETTINGS.bar },
      line: { ...DEFAULT_SETTINGS.line },
    },
    savedAt: null,
  };
}

export function App() {
  const initialRef = useRef<ReturnType<typeof buildInitialState> | null>(null);
  if (!initialRef.current) {
    initialRef.current = buildInitialState();
  }

  const stageRef = useRef<PreviewStageHandle | null>(null);

  const [mode, setMode] = useState<ChartMode>(initialRef.current.mode);
  const [activeSampleId, setActiveSampleId] = useState<string>(
    initialRef.current.activeSampleId
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    initialRef.current.activeProjectId
  );
  const [projects, setProjects] = useState<SavedProject[]>(initialRef.current.projects);
  const [tableData, setTableData] = useState<TableData>(initialRef.current.tableData);
  const [settings, setSettings] = useState<StudioSettings>(initialRef.current.settings);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(
    initialRef.current.savedAt
  );
  const [saveFlash, setSaveFlash] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('mp4');
  const [isRecording, setIsRecording] = useState(false);

  const initialLayoutRef = useRef<LayoutState | null>(null);
  if (!initialLayoutRef.current) {
    initialLayoutRef.current = loadLayoutState();
  }
  const [leftWidth, setLeftWidth] = useState(initialLayoutRef.current.leftWidth);
  const [rightWidth, setRightWidth] = useState(initialLayoutRef.current.rightWidth);
  const [leftCollapsed, setLeftCollapsed] = useState(initialLayoutRef.current.leftCollapsed);
  const [rightCollapsed, setRightCollapsed] = useState(
    initialLayoutRef.current.rightCollapsed
  );
  const [dragSide, setDragSide] = useState<'left' | 'right' | null>(null);
  const resizeCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LAYOUT_STORAGE_KEY,
        JSON.stringify({ leftWidth, rightWidth, leftCollapsed, rightCollapsed })
      );
    } catch {
      // ignore storage errors
    }
  }, [leftWidth, rightWidth, leftCollapsed, rightCollapsed]);

  useEffect(() => {
    return () => {
      resizeCleanupRef.current?.();
    };
  }, []);

  const startResize = (
    side: 'left' | 'right',
    e: ReactMouseEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    resizeCleanupRef.current?.();

    const startX = e.clientX;
    const initialW = side === 'left' ? leftWidth : rightWidth;
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
    setDragSide(side);

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX;
      if (side === 'left') {
        const rightOccupied = rightCollapsed ? COLLAPSED_BAR_WIDTH : rightWidth;
        const maxAllowed = Math.max(
          MIN_PANE_WIDTH,
          Math.min(MAX_LEFT_WIDTH, window.innerWidth - rightOccupied - MIN_CENTER_WIDTH)
        );
        setLeftWidth(
          Math.max(MIN_PANE_WIDTH, Math.min(maxAllowed, Math.round(initialW + deltaX)))
        );
      } else {
        const leftOccupied = leftCollapsed ? COLLAPSED_BAR_WIDTH : leftWidth;
        const maxAllowed = Math.max(
          MIN_PANE_WIDTH,
          Math.min(MAX_RIGHT_WIDTH, window.innerWidth - leftOccupied - MIN_CENTER_WIDTH)
        );
        setRightWidth(
          Math.max(MIN_PANE_WIDTH, Math.min(maxAllowed, Math.round(initialW - deltaX)))
        );
      }
    };

    const cleanup = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', cleanup);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      setDragSide(null);
      resizeCleanupRef.current = null;
    };

    resizeCleanupRef.current = cleanup;
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', cleanup);
  };

  // アクティブな保存済みプロジェクトへ編集内容を同期
  useEffect(() => {
    if (!activeProjectId) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProjectId
          ? {
              ...p,
              mode,
              tableData,
              settings,
              updatedAt: Date.now(),
            }
          : p
      )
    );
  }, [activeProjectId, mode, tableData, settings]);

  // localStorage 自動保存（デバウンス）
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const ts = saveStudioState({
        mode,
        activeSampleId,
        activeProjectId,
        projects,
        tableData,
        settings,
      });
      if (ts !== null) {
        setLastSavedAt(ts);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [mode, activeSampleId, activeProjectId, projects, tableData, settings]);

  const activeProject = activeProjectId
    ? projects.find((p) => p.id === activeProjectId) ?? null
    : null;

  const currentDisplayName = activeProject
    ? activeProject.name
    : SAMPLE_DATASETS.find((s) => s.id === activeSampleId)?.name ?? 'カスタムデータ';

  const loadSampleDataset = (sampleId: string) => {
    const found = SAMPLE_DATASETS.find((s) => s.id === sampleId);
    if (!found) return;
    setActiveProjectId(null);
    setActiveSampleId(found.id);
    setTableData(cloneTableData(found.tableData));
    setSettings((prev) => ({
      ...prev,
      common: {
        ...prev.common,
        rangeStartIndex: null,
        rangeEndIndex: null,
        title: found.defaultTitle,
        subtitle: found.defaultSubtitle,
        footer: found.defaultFooter,
        valuePrefix: found.defaultPrefix,
        valueSuffix: found.defaultSuffix,
        decimalPlaces: found.defaultDecimals,
      },
      line: {
        ...prev.line,
        displayStartIndex: null,
        displayEndIndex: null,
      },
    }));
  };

  const handleSelectSource = (value: string) => {
    if (value.startsWith('project:')) {
      const projId = value.slice('project:'.length);
      const target = projects.find((p) => p.id === projId);
      if (!target) return;
      setActiveProjectId(target.id);
      setActiveSampleId('custom');
      setMode(target.mode);
      setTableData(cloneTableData(target.tableData));
      setSettings(cloneSettings(target.settings));
      return;
    }

    if (value.startsWith('sample:')) {
      const sampleId = value.slice('sample:'.length);
      loadSampleDataset(sampleId);
    }
  };

  const handleRenameProject = (nextName: string) => {
    if (activeProjectId) {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProjectId ? { ...p, name: nextName, updatedAt: Date.now() } : p
        )
      );
      return;
    }

    // サンプル表示中にリネーム入力した場合は新規プロジェクトとして保存開始
    const newId = createProjectId();
    const created: SavedProject = {
      id: newId,
      name: nextName,
      mode,
      tableData: cloneTableData(tableData),
      settings: cloneSettings(settings),
      updatedAt: Date.now(),
    };
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(newId);
    setActiveSampleId('custom');
  };

  const handleCreateNew = () => {
    const newId = createProjectId();
    const newName = makeUniqueName('新規データ', projects);
    const blankTable = createBlankDataset();
    const nextSettings: StudioSettings = {
      common: {
        ...DEFAULT_SETTINGS.common,
        rangeStartIndex: null,
        rangeEndIndex: null,
        title: newName,
        subtitle: 'データテーブルを編集またはExcelから貼り付けてください',
        footer: '',
        valuePrefix: '',
        valueSuffix: '',
        decimalPlaces: 0,
      },
      bar: { ...settings.bar },
      line: {
        ...settings.line,
        displayStartIndex: null,
        displayEndIndex: null,
      },
    };
    const created: SavedProject = {
      id: newId,
      name: newName,
      mode,
      tableData: blankTable,
      settings: nextSettings,
      updatedAt: Date.now(),
    };
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(newId);
    setActiveSampleId('custom');
    setTableData(blankTable);
    setSettings(nextSettings);
  };

  const handleDuplicateProject = () => {
    const newId = createProjectId();
    const baseName = `${currentDisplayName.trim() || 'データ'} のコピー`;
    const newName = makeUniqueName(baseName, projects);
    const clonedTable = cloneTableData(tableData);
    const clonedSettings = cloneSettings(settings);
    const duplicated: SavedProject = {
      id: newId,
      name: newName,
      mode,
      tableData: clonedTable,
      settings: clonedSettings,
      updatedAt: Date.now(),
    };
    setProjects((prev) => [duplicated, ...prev]);
    setActiveProjectId(newId);
    setActiveSampleId('custom');
    setTableData(clonedTable);
    setSettings(clonedSettings);
  };

  const handleDeleteProject = () => {
    if (!activeProject) return;
    if (!window.confirm(`「${activeProject.name || '無題'}」を削除しますか？`)) {
      return;
    }

    const remaining = projects.filter((p) => p.id !== activeProject.id);
    setProjects(remaining);

    if (remaining.length > 0) {
      const next = remaining[0];
      setActiveProjectId(next.id);
      setActiveSampleId('custom');
      setMode(next.mode);
      setTableData(cloneTableData(next.tableData));
      setSettings(cloneSettings(next.settings));
    } else {
      loadSampleDataset(SAMPLE_DATASETS[0].id);
    }
  };

  const handleManualSave = () => {
    let nextProjects = projects;
    let nextActiveProjectId = activeProjectId;

    if (!nextActiveProjectId) {
      const newId = createProjectId();
      const name = makeUniqueName(
        settings.common.title.trim() || currentDisplayName,
        projects
      );
      const created: SavedProject = {
        id: newId,
        name,
        mode,
        tableData: cloneTableData(tableData),
        settings: cloneSettings(settings),
        updatedAt: Date.now(),
      };
      nextProjects = [created, ...projects];
      nextActiveProjectId = newId;
      setProjects(nextProjects);
      setActiveProjectId(newId);
      setActiveSampleId('custom');
    } else {
      nextProjects = projects.map((p) =>
        p.id === nextActiveProjectId
          ? {
              ...p,
              name: p.name.trim() || '無題のデータ',
              mode,
              tableData,
              settings,
              updatedAt: Date.now(),
            }
          : p
      );
      setProjects(nextProjects);
    }

    const ts = saveStudioState({
      mode,
      activeSampleId: 'custom',
      activeProjectId: nextActiveProjectId,
      projects: nextProjects,
      tableData,
      settings,
    });
    if (ts !== null) {
      setLastSavedAt(ts);
      setSaveFlash(true);
      window.setTimeout(() => setSaveFlash(false), 1600);
    }
  };

  const handleTableDataChange = (next: TableData) => {
    setTableData(next);
    setActiveSampleId('custom');

    const colCount = Math.max(0, next.columns.length - 3);
    const { rangeStartIndex, rangeEndIndex } = settings.common;
    const { displayStartIndex, displayEndIndex } = settings.line;
    const startOut = rangeStartIndex !== null && rangeStartIndex >= colCount;
    const endOut = rangeEndIndex !== null && rangeEndIndex >= colCount;
    const dispStartOut = displayStartIndex !== null && displayStartIndex >= colCount;
    const dispEndOut = displayEndIndex !== null && displayEndIndex >= colCount;

    let updatedSettings = settings;
    if (startOut || endOut || dispStartOut || dispEndOut) {
      updatedSettings = {
        ...settings,
        common: {
          ...settings.common,
          rangeStartIndex: startOut ? null : rangeStartIndex,
          rangeEndIndex: endOut ? null : rangeEndIndex,
        },
        line: {
          ...settings.line,
          displayStartIndex: dispStartOut ? null : displayStartIndex,
          displayEndIndex: dispEndOut ? null : displayEndIndex,
        },
      };
      setSettings(updatedSettings);
    }

    // サンプル表示中にデータを編集・CSV読込・ペーストしたら自動でカスタムプロジェクトを作成
    if (!activeProjectId) {
      const newId = createProjectId();
      const newName = makeUniqueName(
        updatedSettings.common.title.trim() || 'カスタムデータ',
        projects
      );
      const created: SavedProject = {
        id: newId,
        name: newName,
        mode,
        tableData: cloneTableData(next),
        settings: cloneSettings(updatedSettings),
        updatedAt: Date.now(),
      };
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(newId);
    }
  };

  const handleResetSettings = () => {
    setSettings({
      common: { ...DEFAULT_SETTINGS.common },
      bar: { ...DEFAULT_SETTINGS.bar },
      line: { ...DEFAULT_SETTINGS.line },
    });
  };

  const handleToggleRecordAndExport = () => {
    if (isRecording) {
      stageRef.current?.stopRecording();
    } else {
      stageRef.current?.startRecording(exportFormat);
    }
  };

  const selectValue = activeProjectId
    ? `project:${activeProjectId}`
    : `sample:${activeSampleId}`;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <Header
        mode={mode}
        onChangeMode={setMode}
        projects={projects}
        activeProjectId={activeProjectId}
        selectValue={selectValue}
        currentName={currentDisplayName}
        onSelectSource={handleSelectSource}
        onRenameProject={handleRenameProject}
        onCreateNew={handleCreateNew}
        onDuplicateProject={handleDuplicateProject}
        onDeleteProject={handleDeleteProject}
        onManualSave={handleManualSave}
        saveFlash={saveFlash}
        lastSavedAt={lastSavedAt}
        exportFormat={exportFormat}
        onChangeExportFormat={setExportFormat}
        isRecording={isRecording}
        onToggleRecordAndExport={handleToggleRecordAndExport}
      />

      {/* 3ペイン・スタジオ構成（折りたたみ・ドラッグリサイズ対応） */}
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left Panel: 01 データ */}
        {leftCollapsed ? (
          <button
            type="button"
            onClick={() => setLeftCollapsed(false)}
            title="データパネルを展開"
            aria-label="データパネルを展開"
            className="flex h-9 w-full shrink-0 items-center justify-center gap-2 border-b border-slate-800 bg-slate-900/80 text-slate-300 transition hover:bg-slate-800 hover:text-white lg:h-full lg:w-9 lg:flex-col lg:justify-start lg:border-r lg:border-b-0 lg:py-3"
          >
            <PanelLeftOpen className="h-4 w-4 shrink-0 text-indigo-400" />
            <span className="text-[11px] font-semibold tracking-wider lg:[writing-mode:vertical-rl]">
              データ
            </span>
          </button>
        ) : (
          <>
            <div
              style={{ '--pane-w': `${leftWidth}px` } as CSSProperties}
              className="h-[34vh] w-full shrink-0 lg:h-full lg:w-[var(--pane-w)]"
            >
              <DataPanel
                tableData={tableData}
                onChangeTableData={handleTableDataChange}
                disabled={isRecording}
                onCollapse={() => setLeftCollapsed(true)}
              />
            </div>

            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="データパネルの幅を調整"
              title="ドラッグで幅を調整（ダブルクリックで初期幅に戻す）"
              onMouseDown={(e) => startResize('left', e)}
              onDoubleClick={() => setLeftWidth(DEFAULT_LEFT_WIDTH)}
              className={`hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center transition-colors lg:flex ${
                dragSide === 'left'
                  ? 'bg-indigo-500/80'
                  : 'bg-slate-900 hover:bg-indigo-500/50'
              }`}
            >
              <span className="h-8 w-0.5 rounded-full bg-slate-700" />
            </div>
          </>
        )}

        {/* Center Stage: Canvas プレビュー */}
        <div className="min-h-0 min-w-0 flex-1">
          <PreviewStage
            ref={stageRef}
            mode={mode}
            contentName={currentDisplayName}
            tableData={tableData}
            settings={settings}
            isRecording={isRecording}
            onRecordingChange={setIsRecording}
          />
        </div>

        {/* Right Panel: 02 スタイル設定 */}
        {rightCollapsed ? (
          <button
            type="button"
            onClick={() => setRightCollapsed(false)}
            title="スタイルパネルを展開"
            aria-label="スタイルパネルを展開"
            className="flex h-9 w-full shrink-0 items-center justify-center gap-2 border-t border-slate-800 bg-slate-900/80 text-slate-300 transition hover:bg-slate-800 hover:text-white lg:h-full lg:w-9 lg:flex-col lg:justify-start lg:border-t-0 lg:border-l lg:py-3"
          >
            <PanelRightOpen className="h-4 w-4 shrink-0 text-indigo-400" />
            <span className="text-[11px] font-semibold tracking-wider lg:[writing-mode:vertical-rl]">
              スタイル
            </span>
          </button>
        ) : (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="スタイルパネルの幅を調整"
              title="ドラッグで幅を調整（ダブルクリックで初期幅に戻す）"
              onMouseDown={(e) => startResize('right', e)}
              onDoubleClick={() => setRightWidth(DEFAULT_RIGHT_WIDTH)}
              className={`hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center transition-colors lg:flex ${
                dragSide === 'right'
                  ? 'bg-indigo-500/80'
                  : 'bg-slate-900 hover:bg-indigo-500/50'
              }`}
            >
              <span className="h-8 w-0.5 rounded-full bg-slate-700" />
            </div>

            <div
              style={{ '--pane-w': `${rightWidth}px` } as CSSProperties}
              className="h-[32vh] w-full shrink-0 lg:h-full lg:w-[var(--pane-w)]"
            >
              <StylePanel
                mode={mode}
                settings={settings}
                timeLabels={tableData.columns.slice(3)}
                rowCount={tableData.rows.length}
                onChangeSettings={setSettings}
                onResetSettings={handleResetSettings}
                onCollapse={() => setRightCollapsed(true)}
              />
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default App;
