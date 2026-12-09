export interface TableData {
  columns: string[];
  rows: (string | number)[][];
}

export type ChartMode = 'bar' | 'line';

export type TimeCounterPosition =
  | 'bottom-right'
  | 'top-right'
  | 'bottom-left'
  | 'top-left';

export type ExportFormat = 'webm' | 'mp4';

export type BarIconPosition = 'outside' | 'inside';

export type IconShape = 'original' | 'circle';

export type LinePlayMode = 'all' | 'zoomed' | 'reveal';

export type FontWeightOption = 'normal' | 'bold';

export interface CommonStyleSettings {
  backgroundColor: string;
  backgroundImageUrl: string;
  backgroundImageOpacity: number;
  iconShape: IconShape;
  title: string;
  subtitle: string;
  headerFont: string;
  headerFontWeight: FontWeightOption;
  headerFontSize: number;
  headerColor: string;
  footer: string;
  footerFont: string;
  footerFontWeight: FontWeightOption;
  footerFontSize: number;
  footerColor: string;
  showTimeCounter: boolean;
  timeCounterFont: string;
  timeCounterFontWeight: FontWeightOption;
  timeCounterSize: number;
  timeCounterPosition: TimeCounterPosition;
  timeCounterOpacity: number;
  timeCounterColor: string;
  showTimeline: boolean;
  timelineFont: string;
  timelineFontWeight: FontWeightOption;
  timelineTrackColor: string;
  timelineProgressColor: string;
  timelineFontSize: number;
  labelFont: string;
  labelFontWeight: FontWeightOption;
  labelFontSize: number;
  labelColor: string;
  valueFont: string;
  valueFontWeight: FontWeightOption;
  valueFontSize: number;
  valueColor: string;
  axisFont: string;
  axisFontWeight: FontWeightOption;
  axisFontSize: number;
  axisColor: string;
  rangeStartIndex: number | null;
  rangeEndIndex: number | null;
  secondsPerStep: number;
  stepWaitSeconds: number;
  prePlayWaitSeconds: number;
  postPlayWaitSeconds: number;
  playbackSpeed: number;
  loop: boolean;
  valuePrefix: string;
  valueSuffix: string;
  decimalPlaces: number;
}

export interface BarStyleSettings {
  orientation: 'horizontal' | 'vertical';
  topN: number;
  barGap: number;
  barRadius: number;
  showZeroAxis: boolean;
  showValueAxis: boolean;
  showLabels: boolean;
  showValues: boolean;
  showIcons: boolean;
  iconPosition: BarIconPosition;
}

export interface LineStyleSettings {
  target: 'value' | 'rank';
  playMode: LinePlayMode;
  visibleStages: number;
  lineWidth: number;
  trailFade: boolean;
  trailFadeStrength: number;
  showEndDot: boolean;
  showEndIcon: boolean;
  endIconSize: number;
  showEndLabel: boolean;
  showGrid: boolean;
  displayStartIndex: number | null;
  displayEndIndex: number | null;
}

export interface StudioSettings {
  common: CommonStyleSettings;
  bar: BarStyleSettings;
  line: LineStyleSettings;
}

export interface ParsedSeries {
  id: string;
  name: string;
  color: string;
  iconUrl: string;
  values: (number | null)[];
}

export interface InterpolatedItem {
  id: string;
  name: string;
  color: string;
  iconUrl: string;
  isActive: boolean;
  value: number;
  rank: number;
  historyValues: (number | null)[];
  historyRanks: (number | null)[];
}

export interface FrameData {
  progress: number;
  exactIndex: number;
  timeLabels: string[];
  currentTimeLabel: string;
  items: InterpolatedItem[];
  globalMin: number;
  globalMax: number;
  currentMin: number;
  currentMax: number;
}

export interface SampleDataset {
  id: string;
  name: string;
  description: string;
  recommendedMode?: ChartMode;
  defaultTitle: string;
  defaultSubtitle: string;
  defaultFooter: string;
  defaultPrefix: string;
  defaultSuffix: string;
  defaultDecimals: number;
  tableData: TableData;
}

export interface SavedProject {
  id: string;
  name: string;
  mode: ChartMode;
  tableData: TableData;
  settings: StudioSettings;
  updatedAt: number;
}
