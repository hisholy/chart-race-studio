import type { SampleDataset, StudioSettings, TableData } from '../types';

/**
 * Canvas taint を防ぐため、外部画像を使わずインライン SVG Data URI でアイコンを生成する
 */
export function makeBadgeIcon(text: string, bg: string, fg = '#ffffff'): string {
  const safeText = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 3);
  const fontSize = safeText.length <= 1 ? 26 : safeText.length === 2 ? 20 : 15;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="32" fill="${bg}"/><text x="32" y="33" dominant-baseline="central" text-anchor="middle" fill="${fg}" font-family="system-ui,-apple-system,sans-serif" font-weight="800" font-size="${fontSize}">${safeText}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_COLOR_PALETTE = [
  '#3b82f6',
  '#ef4444',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
  '#f97316',
  '#6366f1',
  '#14b8a6',
  '#84cc16',
  '#e11d48',
];

export const DEFAULT_SETTINGS: StudioSettings = {
  common: {
    backgroundColor: '#0f172a',
    backgroundImageUrl: '',
    backgroundImageOpacity: 0.25,
    iconShape: 'original',
    title: '世界主要テック企業 時価総額推移',
    subtitle: '2015年〜2025年の時価総額推移（単位: 10億ドル）',
    headerFont: 'system-ui, -apple-system, sans-serif',
    headerFontWeight: 'bold',
    headerFontSize: 38,
    headerColor: '',
    footer: '出典: Chart Race Studio サンプルデータ',
    footerFont: 'system-ui, -apple-system, sans-serif',
    footerFontWeight: 'normal',
    footerFontSize: 16,
    footerColor: '',
    showTimeCounter: true,
    timeCounterFont: 'system-ui, -apple-system, sans-serif',
    timeCounterFontWeight: 'bold',
    timeCounterSize: 112,
    timeCounterPosition: 'bottom-right',
    timeCounterOpacity: 0.22,
    timeCounterColor: '#e2e8f0',
    showTimeline: true,
    timelineFont: 'system-ui, -apple-system, sans-serif',
    timelineFontWeight: 'bold',
    timelineTrackColor: '#94a3b8',
    timelineProgressColor: '#16a34a',
    timelineFontSize: 15,
    labelFont: 'system-ui, -apple-system, sans-serif',
    labelFontWeight: 'bold',
    labelFontSize: 18,
    labelColor: '',
    valueFont: 'system-ui, -apple-system, sans-serif',
    valueFontWeight: 'bold',
    valueFontSize: 16,
    valueColor: '',
    axisFont: 'system-ui, -apple-system, sans-serif',
    axisFontWeight: 'bold',
    axisFontSize: 14,
    axisColor: '',
    rangeStartIndex: null,
    rangeEndIndex: null,
    secondsPerStep: 1.0,
    stepWaitSeconds: 0,
    prePlayWaitSeconds: 2,
    postPlayWaitSeconds: 5,
    playbackSpeed: 1,
    loop: false,
    valuePrefix: '$',
    valueSuffix: 'B',
    decimalPlaces: 0,
  },
  bar: {
    orientation: 'horizontal',
    topN: 10,
    barGap: 12,
    barRadius: 6,
    showZeroAxis: true,
    showValueAxis: true,
    showLabels: true,
    showValues: true,
    showIcons: true,
    iconPosition: 'outside',
  },
  line: {
    target: 'value',
    playMode: 'all',
    visibleStages: 3,
    lineWidth: 4,
    trailFade: true,
    trailFadeStrength: 0.55,
    showEndDot: true,
    showEndIcon: true,
    endIconSize: 32,
    showEndLabel: true,
    showGrid: true,
    displayStartIndex: null,
    displayEndIndex: null,
  },
};

export const SAMPLE_DATASETS: SampleDataset[] = [
  {
    id: 'tech-market-cap',
    name: 'テック企業 時価総額 (2015–2025)',
    description: 'NVIDIAの急躍進など順位入れ替わりが激しいサンプル',
    recommendedMode: 'bar',
    defaultTitle: '世界主要テック企業 時価総額推移',
    defaultSubtitle: '2015年〜2025年の時価総額推移（単位: 10億ドル）',
    defaultFooter: '出典: Chart Race Studio サンプルデータ',
    defaultPrefix: '$',
    defaultSuffix: 'B',
    defaultDecimals: 0,
    tableData: {
      columns: [
        '名前',
        'カラー',
        'アイコンURL',
        '2015',
        '2016',
        '2017',
        '2018',
        '2019',
        '2020',
        '2021',
        '2022',
        '2023',
        '2024',
        '2025',
      ],
      rows: [
        ['Apple', '#38bdf8', makeBadgeIcon('AP', '#0284c7'), 584, 609, 861, 748, 1288, 2256, 2902, 2067, 2994, 3785, 3420],
        ['Microsoft', '#60a5fa', makeBadgeIcon('MS', '#2563eb'), 443, 483, 660, 780, 1200, 1682, 2525, 1788, 2795, 3134, 3280],
        ['NVIDIA', '#84cc16', makeBadgeIcon('NV', '#65a30d'), 18, 57, 117, 81, 144, 323, 735, 364, 1223, 3289, 3650],
        ['Alphabet', '#f59e0b', makeBadgeIcon('GO', '#d97706'), 528, 539, 729, 723, 922, 1185, 1917, 1145, 1756, 2320, 2450],
        ['Amazon', '#fb923c', makeBadgeIcon('AM', '#ea580c'), 317, 356, 563, 737, 916, 1634, 1691, 857, 1570, 2307, 2510],
        ['Meta', '#818cf8', makeBadgeIcon('MT', '#4f46e5'), 296, 331, 513, 375, 585, 778, 922, 319, 909, 1478, 1680],
        ['Tesla', '#f43f5e', makeBadgeIcon('TS', '#e11d48'), 32, 34, 52, 57, 76, 669, 1061, 389, 790, 1296, 1150],
        ['TSMC', '#2dd4bf', makeBadgeIcon('TM', '#0d9488'), 118, 150, 206, 189, 301, 565, 624, 386, 539, 1025, 1190],
        ['Berkshire', '#a78bfa', makeBadgeIcon('BR', '#7c3aed'), 325, 402, 489, 502, 554, 544, 667, 682, 777, 978, 1040],
        ['Samsung', '#34d399', makeBadgeIcon('SS', '#059669'), 166, 219, 329, 235, 325, 496, 441, 294, 412, 320, 380],
      ],
    },
  },
  {
    id: 'world-cities-pop',
    name: '世界主要都市 人口推移 (1980–2025)',
    description: '大都市圏の人口成長を比較するデータセット',
    recommendedMode: 'line',
    defaultTitle: '世界の主要都市圏 人口推移',
    defaultSubtitle: '1980年〜2025年の推計都市圏人口（単位: 万人）',
    defaultFooter: '出典: Chart Race Studio サンプルデータ（国連統計ベース推計）',
    defaultPrefix: '',
    defaultSuffix: '万人',
    defaultDecimals: 0,
    tableData: {
      columns: ['名前', 'カラー', 'アイコンURL', '1980', '1985', '1990', '1995', '2000', '2005', '2010', '2015', '2020', '2025'],
      rows: [
        ['東京', '#ec4899', makeBadgeIcon('東', '#db2777'), 2855, 3030, 3253, 3359, 3445, 3562, 3686, 3726, 3739, 3704],
        ['デリー', '#f97316', makeBadgeIcon('DE', '#ea580c'), 556, 733, 973, 1241, 1569, 1867, 2199, 2587, 3029, 3466],
        ['上海', '#ef4444', makeBadgeIcon('上', '#dc2626'), 593, 687, 782, 1042, 1396, 1682, 2031, 2348, 2706, 3048],
        ['サンパウロ', '#10b981', makeBadgeIcon('SP', '#059669'), 1209, 1340, 1478, 1595, 1701, 1829, 1966, 2088, 2204, 2299],
        ['メキシコシティ', '#84cc16', makeBadgeIcon('MX', '#65a30d'), 1303, 1428, 1564, 1702, 1846, 1928, 2014, 2100, 2178, 2275],
        ['カイロ', '#eab308', makeBadgeIcon('CA', '#ca8a04'), 735, 857, 989, 1143, 1363, 1517, 1690, 1882, 2090, 2307],
        ['ムンバイ', '#3b82f6', makeBadgeIcon('MB', '#2563eb'), 866, 1034, 1244, 1431, 1637, 1752, 1854, 1932, 2041, 2209],
        ['北京', '#8b5cf6', makeBadgeIcon('北', '#7c3aed'), 537, 603, 679, 835, 1016, 1289, 1644, 1842, 2046, 2260],
        ['大阪', '#06b6d4', makeBadgeIcon('阪', '#0891b2'), 1703, 1758, 1839, 1859, 1866, 1876, 1931, 1928, 1917, 1892],
        ['ニューヨーク', '#6366f1', makeBadgeIcon('NY', '#4f46e5'), 1560, 1583, 1609, 1694, 1781, 1809, 1837, 1865, 1880, 1910],
      ],
    },
  },
  {
    id: 'regional-operating-profit',
    name: '部門別 営業損益推移（負の値あり）',
    description: 'プラスとマイナスが混在する「負のゼロ軸表示」検証用',
    recommendedMode: 'bar',
    defaultTitle: '事業セグメント別 営業損益の推移',
    defaultSubtitle: '赤字からのV字回復を含む四半期推移（単位: 億円）',
    defaultFooter: '出典: Chart Race Studio サンプルデータ（仮想業績）',
    defaultPrefix: '',
    defaultSuffix: '億円',
    defaultDecimals: 0,
    tableData: {
      columns: ['名前', 'カラー', 'アイコンURL', '2021Q1', '2021Q3', '2022Q1', '2022Q3', '2023Q1', '2023Q3', '2024Q1', '2024Q3', '2025Q1'],
      rows: [
        ['クラウド事業', '#3b82f6', makeBadgeIcon('CL', '#2563eb'), -45, -18, 25, 78, 135, 190, 260, 340, 420],
        ['AIプラットフォーム', '#10b981', makeBadgeIcon('AI', '#059669'), -120, -140, -95, -40, 20, 110, 230, 380, 510],
        ['デジタル広告', '#f59e0b', makeBadgeIcon('AD', '#d97706'), 220, 250, 240, 210, 195, 235, 270, 290, 315],
        ['ハードウェア', '#ef4444', makeBadgeIcon('HW', '#dc2626'), 140, 115, 65, -25, -60, -35, 15, 55, 85],
        ['モビリティ', '#8b5cf6', makeBadgeIcon('MB', '#7c3aed'), -90, -75, -55, -70, -45, -15, 10, 45, 95],
        ['金融サービス', '#06b6d4', makeBadgeIcon('FN', '#0891b2'), 85, 95, 110, 130, 145, 160, 175, 190, 210],
        ['新規インキュベーション', '#ec4899', makeBadgeIcon('IN', '#db2777'), -35, -55, -80, -110, -95, -85, -65, -40, -15],
      ],
    },
  },
];

export function cloneTableData(data: TableData): TableData {
  return {
    columns: [...data.columns],
    rows: data.rows.map((row) => [...row]),
  };
}

export function createBlankDataset(): TableData {
  return {
    columns: ['名前', 'カラー', 'アイコンURL', '2021', '2022', '2023', '2024'],
    rows: [
      ['項目 A', DEFAULT_COLOR_PALETTE[0], makeBadgeIcon('A', DEFAULT_COLOR_PALETTE[0]), 100, 150, 230, 310],
      ['項目 B', DEFAULT_COLOR_PALETTE[1], makeBadgeIcon('B', DEFAULT_COLOR_PALETTE[1]), 140, 165, 190, 260],
      ['項目 C', DEFAULT_COLOR_PALETTE[2], makeBadgeIcon('C', DEFAULT_COLOR_PALETTE[2]), 80, 130, 210, 340],
    ],
  };
}
