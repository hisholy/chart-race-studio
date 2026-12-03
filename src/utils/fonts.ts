import type { FontWeightOption } from '../types';

export interface FontOption {
  label: string;
  value: string;
  googleFamily?: string;
}

export interface FontGroup {
  label: string;
  options: FontOption[];
}

export const DEFAULT_FONT_FAMILY = 'system-ui, -apple-system, sans-serif';
export const DEFAULT_SERIF_FAMILY = "Georgia, 'Hiragino Mincho ProN', serif";
export const DEFAULT_MONO_FAMILY = 'ui-monospace, SFMono-Regular, Menlo, monospace';

export const FONT_GROUPS: FontGroup[] = [
  {
    label: '標準・日本語',
    options: [
      { label: 'ゴシック', value: DEFAULT_FONT_FAMILY },
      { label: '明朝', value: DEFAULT_SERIF_FAMILY },
      {
        label: '丸ゴシック',
        value: "'Hiragino Maru Gothic ProN', 'M PLUS Rounded 1c', sans-serif",
        googleFamily: 'M+PLUS+Rounded+1c:wght@400;700',
      },
      {
        label: 'Noto Sans JP',
        value: "'Noto Sans JP', sans-serif",
        googleFamily: 'Noto+Sans+JP:wght@400;700;900',
      },
      {
        label: 'Noto Serif JP',
        value: "'Noto Serif JP', serif",
        googleFamily: 'Noto+Serif+JP:wght@400;700;900',
      },
      {
        label: 'M PLUS 1p',
        value: "'M PLUS 1p', sans-serif",
        googleFamily: 'M+PLUS+1p:wght@400;700;800',
      },
      {
        label: 'M PLUS Rounded',
        value: "'M PLUS Rounded 1c', sans-serif",
        googleFamily: 'M+PLUS+Rounded+1c:wght@400;700;800',
      },
      {
        label: 'BIZ UDP ゴシック',
        value: "'BIZ UDPGothic', sans-serif",
        googleFamily: 'BIZ+UDPGothic:wght@400;700',
      },
      {
        label: 'BIZ UDP 明朝',
        value: "'BIZ UDPMincho', serif",
        googleFamily: 'BIZ+UDPMincho:wght@400;700',
      },
      {
        label: 'Zen角ゴシック',
        value: "'Zen Kaku Gothic New', sans-serif",
        googleFamily: 'Zen+Kaku+Gothic+New:wght@400;700;900',
      },
      {
        label: 'Zenオールド明朝',
        value: "'Zen Old Mincho', serif",
        googleFamily: 'Zen+Old+Mincho:wght@400;700;900',
      },
      {
        label: '小杉ゴシック',
        value: "'Kosugi', sans-serif",
        googleFamily: 'Kosugi',
      },
      {
        label: '小杉丸ゴシック',
        value: "'Kosugi Maru', sans-serif",
        googleFamily: 'Kosugi+Maru',
      },
    ],
  },
  {
    label: '欧文・見出し',
    options: [
      {
        label: 'Inter',
        value: "'Inter', sans-serif",
        googleFamily: 'Inter:wght@400;700;800',
      },
      {
        label: 'Source Sans Pro',
        value: "'Source Sans 3', sans-serif",
        googleFamily: 'Source+Sans+3:wght@400;700;800',
      },
      {
        label: 'Roboto Condensed',
        value: "'Roboto Condensed', sans-serif",
        googleFamily: 'Roboto+Condensed:wght@400;700',
      },
      {
        label: 'Montserrat',
        value: "'Montserrat', sans-serif",
        googleFamily: 'Montserrat:wght@400;700;800',
      },
      {
        label: 'Oswald',
        value: "'Oswald', sans-serif",
        googleFamily: 'Oswald:wght@400;700',
      },
      {
        label: 'Raleway',
        value: "'Raleway', sans-serif",
        googleFamily: 'Raleway:wght@400;700;800',
      },
      {
        label: 'Bebas Neue',
        value: "'Bebas Neue', sans-serif",
        googleFamily: 'Bebas+Neue',
      },
      {
        label: 'Merriweather',
        value: "'Merriweather', serif",
        googleFamily: 'Merriweather:wght@400;700;900',
      },
      {
        label: 'Lora',
        value: "'Lora', serif",
        googleFamily: 'Lora:wght@400;700',
      },
      {
        label: 'Playfair Display',
        value: "'Playfair Display', serif",
        googleFamily: 'Playfair+Display:wght@400;700;800',
      },
    ],
  },
  {
    label: '個性・等幅',
    options: [
      {
        label: 'Lobster',
        value: "'Lobster', cursive",
        googleFamily: 'Lobster',
      },
      {
        label: 'Cabin Sketch',
        value: "'Cabin Sketch', cursive",
        googleFamily: 'Cabin+Sketch:wght@400;700',
      },
      {
        label: 'Coda',
        value: "'Coda', sans-serif",
        googleFamily: 'Coda:wght@400;800',
      },
      {
        label: 'IBM Plex Sans',
        value: "'IBM Plex Sans', sans-serif",
        googleFamily: 'IBM+Plex+Sans:wght@400;700',
      },
      {
        label: 'IBM Plex Mono',
        value: "'IBM Plex Mono', monospace",
        googleFamily: 'IBM+Plex+Mono:wght@400;700',
      },
      { label: '等幅', value: DEFAULT_MONO_FAMILY },
    ],
  },
];

export const ALL_FONT_OPTIONS: FontOption[] = FONT_GROUPS.flatMap((g) => g.options);

const FONT_BY_VALUE = new Map<string, FontOption>(
  ALL_FONT_OPTIONS.map((opt) => [opt.value, opt])
);

const stylesheetPromises = new Map<string, Promise<void>>();
const resolvedFontValues = new Set<string>();

/**
 * Canvas 2D コンテキスト用のフォント文字列を生成する
 */
export function buildCanvasFont(
  weight: FontWeightOption | undefined,
  sizePx: number,
  family: string | undefined,
  boldWeight = '700'
): string {
  const w = weight === 'normal' ? '400' : boldWeight;
  const fam = family && family.trim() ? family.trim() : DEFAULT_FONT_FAMILY;
  return `${w} ${Math.max(8, Math.round(sizePx))}px ${fam}`;
}

/**
 * 使用中の Web フォント（Google Fonts）をオンデマンドで読み込み、完了時に再描画コールバックを呼ぶ
 */
export function ensureFontsLoaded(
  fontValues: string[],
  onLoaded?: () => void
): void {
  if (typeof document === 'undefined') return;

  const uniqueValues = Array.from(new Set(fontValues.map((v) => v.trim()).filter(Boolean)));
  const familiesToInject: string[] = [];
  const valuesToAwait: string[] = [];
  const requiredStylesheets = new Set<Promise<void>>();

  for (const val of uniqueValues) {
    const opt = FONT_BY_VALUE.get(val);
    if (!opt?.googleFamily) continue;
    if (!stylesheetPromises.has(opt.googleFamily)) {
      familiesToInject.push(opt.googleFamily);
    }
    if (!resolvedFontValues.has(val)) {
      valuesToAwait.push(val);
    }
  }

  if (familiesToInject.length > 0) {
    const query = familiesToInject.map((f) => `family=${f}`).join('&');
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${query}&display=swap`;

    const batchPromise = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(done, 5000);
      link.addEventListener('load', done, { once: true });
      link.addEventListener('error', done, { once: true });
    });

    for (const family of familiesToInject) {
      stylesheetPromises.set(family, batchPromise);
    }
    document.head.appendChild(link);
  }

  if (valuesToAwait.length === 0 || !document.fonts?.load) return;

  for (const val of valuesToAwait) {
    const opt = FONT_BY_VALUE.get(val);
    if (opt?.googleFamily) {
      const p = stylesheetPromises.get(opt.googleFamily);
      if (p) requiredStylesheets.add(p);
    }
  }

  void Promise.all(Array.from(requiredStylesheets)).then(() => {
    const sampleText = '0123456789Aaあア漢';
    const loadTasks = valuesToAwait.flatMap((val) => [
      document.fonts.load(`400 20px ${val}`, sampleText).catch(() => []),
      document.fonts.load(`700 20px ${val}`, sampleText).catch(() => []),
      document.fonts.load(`800 20px ${val}`, sampleText).catch(() => []),
    ]);

    return Promise.allSettled(loadTasks).then(() => {
      for (const val of valuesToAwait) {
        resolvedFontValues.add(val);
      }
      onLoaded?.();
    });
  });
}
