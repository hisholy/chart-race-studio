import type { ChartMode, SavedProject, StudioSettings, TableData } from '../types';

const STORAGE_KEY = 'chart-race-studio:v1';

export interface PersistedStudioState {
  mode: ChartMode;
  activeSampleId: string;
  activeProjectId?: string | null;
  projects?: SavedProject[];
  tableData: TableData;
  settings: StudioSettings;
  savedAt: number;
}

export function saveStudioState(state: Omit<PersistedStudioState, 'savedAt'>): number | null {
  try {
    const savedAt = Date.now();
    const payload: PersistedStudioState = {
      ...state,
      savedAt,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return savedAt;
  } catch {
    return null;
  }
}

export function loadStudioState(): PersistedStudioState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedStudioState>;
    if (
      !parsed ||
      !parsed.tableData ||
      !Array.isArray(parsed.tableData.columns) ||
      !Array.isArray(parsed.tableData.rows) ||
      !parsed.settings
    ) {
      return null;
    }
    return parsed as PersistedStudioState;
  } catch {
    return null;
  }
}
