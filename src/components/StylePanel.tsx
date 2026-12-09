import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { ChevronDown, ImagePlus, PanelRightClose, RotateCcw, X } from 'lucide-react';
import type {
  BarIconPosition,
  BarStyleSettings,
  ChartMode,
  CommonStyleSettings,
  FontWeightOption,
  IconShape,
  LinePlayMode,
  LineStyleSettings,
  StudioSettings,
  TimeCounterPosition,
} from '../types';
import { FONT_GROUPS } from '../utils/fonts';
import { isDataImageUrl, readImageFileAsDataUrl } from '../utils/localImage';
import { computeTimelineSchedule } from '../utils/timeline';

interface StylePanelProps {
  mode: ChartMode;
  settings: StudioSettings;
  timeLabels: string[];
  rowCount: number;
  onChangeSettings: (next: StudioSettings) => void;
  onResetSettings: () => void;
  onCollapse?: () => void;
}

interface AccordionSectionProps {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function AccordionSection({
  title,
  isOpen,
  onToggle,
  children,
}: AccordionSectionProps) {
  return (
    <div className="border-b border-slate-800">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition hover:bg-slate-800/50"
      >
        <span className="text-xs font-semibold text-slate-200">{title}</span>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>
      {isOpen && <div className="space-y-3 bg-slate-950/35 px-3.5 py-3">{children}</div>}
    </div>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-300">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-indigo-500"
      />
    </label>
  );
}

function IconShapeSelector({
  value,
  onChange,
}: {
  value: IconShape;
  onChange: (shape: IconShape) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-[11px] text-slate-400">アイコンの形</span>
      <div className="grid grid-cols-2 gap-1 rounded-md border border-slate-700 bg-slate-900 p-0.5">
        {(
          [
            { value: 'original', label: 'そのまま' },
            { value: 'circle', label: '丸抜き' },
          ] as { value: IconShape; label: string }[]
        ).map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`rounded py-1 text-xs font-medium ${
              value === opt.value
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function FontSelect({
  value,
  onChange,
  className = '',
}: {
  value: string;
  onChange: (family: string) => void;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500 ${className}`}
    >
      {FONT_GROUPS.map((group) => (
        <optgroup key={group.label} label={group.label}>
          {group.options.map((opt) => (
            <option key={opt.label} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function TypographyControls({
  font,
  onChangeFont,
  weight,
  onChangeWeight,
  size,
  onChangeSize,
  sizeOptions,
  color,
  onChangeColor,
}: {
  font: string;
  onChangeFont: (v: string) => void;
  weight: FontWeightOption;
  onChangeWeight: (v: FontWeightOption) => void;
  size: number;
  onChangeSize: (v: number) => void;
  sizeOptions: number[];
  color?: string;
  onChangeColor?: (v: string) => void;
}) {
  const mergedSizes = sizeOptions.includes(size)
    ? sizeOptions
    : [...sizeOptions, size].sort((a, b) => a - b);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-[1.4fr_0.75fr_0.85fr] gap-1.5">
        <div>
          <label className="mb-1 block text-[10px] text-slate-400">フォント</label>
          <FontSelect value={font} onChange={onChangeFont} />
        </div>
        <div>
          <label className="mb-1 block text-[10px] text-slate-400">書体</label>
          <select
            value={weight}
            onChange={(e) => onChangeWeight(e.target.value as FontWeightOption)}
            className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
          >
            <option value="bold">太字</option>
            <option value="normal">標準</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[10px] text-slate-400">サイズ</label>
          <select
            value={size}
            onChange={(e) => onChangeSize(Number(e.target.value))}
            className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
          >
            {mergedSizes.map((sz) => (
              <option key={sz} value={sz}>
                {sz}px
              </option>
            ))}
          </select>
        </div>
      </div>

      {onChangeColor !== undefined && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">文字色</span>
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              value={color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#e2e8f0'}
              onChange={(e) => onChangeColor(e.target.value)}
              className="h-5 w-7 cursor-pointer rounded border border-slate-700 bg-transparent"
            />
            {color ? (
              <button
                type="button"
                onClick={() => onChangeColor('')}
                className="rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
              >
                自動に戻す
              </button>
            ) : (
              <span className="text-[10px] text-slate-500">自動（背景追従）</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function NumberFormatFields({
  common,
  onUpdate,
}: {
  common: CommonStyleSettings;
  onUpdate: <K extends keyof CommonStyleSettings>(
    key: K,
    val: CommonStyleSettings[K]
  ) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      <div>
        <label className="mb-1 block text-[11px] text-slate-400">接頭辞</label>
        <input
          type="text"
          value={common.valuePrefix}
          onChange={(e) => onUpdate('valuePrefix', e.target.value)}
          className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] text-slate-400">単位</label>
        <input
          type="text"
          value={common.valueSuffix}
          onChange={(e) => onUpdate('valueSuffix', e.target.value)}
          className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
        />
      </div>
      <div>
        <label className="mb-1 block text-[11px] text-slate-400">小数桁</label>
        <input
          type="number"
          min={0}
          max={4}
          value={common.decimalPlaces}
          onChange={(e) =>
            onUpdate('decimalPlaces', Math.max(0, Math.min(4, Number(e.target.value))))
          }
          className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100 outline-none focus:border-indigo-500"
        />
      </div>
    </div>
  );
}

export function StylePanel({
  mode,
  settings,
  timeLabels,
  rowCount,
  onChangeSettings,
  onResetSettings,
  onCollapse,
}: StylePanelProps) {
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const settingsRef = useRef(settings);
  const onChangeSettingsRef = useRef(onChangeSettings);
  const [openSection, setOpenSection] = useState<string | null>(
    mode === 'bar' ? 'bar' : 'line'
  );

  useEffect(() => {
    settingsRef.current = settings;
    onChangeSettingsRef.current = onChangeSettings;
  }, [settings, onChangeSettings]);

  // モード切り替え時、相手モード固有セクションが開いていた場合は先頭セクションへ切り替え
  useEffect(() => {
    setOpenSection((prev) => {
      if (mode === 'bar' && prev?.startsWith('line')) return 'bar';
      if (mode === 'line' && prev?.startsWith('bar')) return 'line';
      return prev;
    });
  }, [mode]);

  const toggleSection = (id: string) => {
    setOpenSection((prev) => (prev === id ? null : id));
  };

  const updateCommon = <K extends keyof CommonStyleSettings>(
    key: K,
    val: CommonStyleSettings[K]
  ) => {
    onChangeSettings({
      ...settings,
      common: { ...settings.common, [key]: val },
    });
  };

  const updateBar = <K extends keyof BarStyleSettings>(
    key: K,
    val: BarStyleSettings[K]
  ) => {
    onChangeSettings({
      ...settings,
      bar: { ...settings.bar, [key]: val },
    });
  };

  const updateLine = <K extends keyof LineStyleSettings>(
    key: K,
    val: LineStyleSettings[K]
  ) => {
    onChangeSettings({
      ...settings,
      line: { ...settings.line, [key]: val },
    });
  };

  const handleBgImageFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void readImageFileAsDataUrl(file, {
      maxDimension: 1280,
      quality: 0.85,
    }).then((result) => {
      if (result) {
        const latestSettings = settingsRef.current;
        onChangeSettingsRef.current({
          ...latestSettings,
          common: { ...latestSettings.common, backgroundImageUrl: result },
        });
      }
    });
  };

  const { common, bar, line } = settings;
  const totalCols = timeLabels.length;

  // Bar用範囲 / 共通再生範囲
  const effectiveStart =
    totalCols === 0
      ? 0
      : Math.max(0, Math.min(totalCols - 1, common.rangeStartIndex ?? 0));
  const effectiveEnd =
    totalCols === 0
      ? 0
      : Math.max(
          effectiveStart,
          Math.min(totalCols - 1, common.rangeEndIndex ?? totalCols - 1)
        );
  const selectedColsCount = totalCols === 0 ? 0 : effectiveEnd - effectiveStart + 1;
  const isRangeFiltered =
    totalCols > 0 && (effectiveStart > 0 || effectiveEnd < totalCols - 1);

  // Line用: 表示範囲（グラフ全体）と、その内部の再生・録画範囲
  const effectiveDispStart =
    totalCols === 0
      ? 0
      : Math.max(0, Math.min(totalCols - 1, line.displayStartIndex ?? 0));
  const effectiveDispEnd =
    totalCols === 0
      ? 0
      : Math.max(
          effectiveDispStart,
          Math.min(totalCols - 1, line.displayEndIndex ?? totalCols - 1)
        );
  const displayColsCount =
    totalCols === 0 ? 0 : effectiveDispEnd - effectiveDispStart + 1;
  const isDispFiltered =
    totalCols > 0 && (effectiveDispStart > 0 || effectiveDispEnd < totalCols - 1);

  const effectiveLinePlayStart =
    totalCols === 0
      ? 0
      : Math.max(
          effectiveDispStart,
          Math.min(effectiveDispEnd, common.rangeStartIndex ?? effectiveDispStart)
        );
  const effectiveLinePlayEnd =
    totalCols === 0
      ? 0
      : Math.max(
          effectiveLinePlayStart,
          Math.min(effectiveDispEnd, common.rangeEndIndex ?? effectiveDispEnd)
        );
  const selectedLinePlayColsCount =
    totalCols === 0 ? 0 : effectiveLinePlayEnd - effectiveLinePlayStart + 1;
  const isLinePlayFiltered =
    totalCols > 0 &&
    (effectiveLinePlayStart > effectiveDispStart ||
      effectiveLinePlayEnd < effectiveDispEnd);

  const schedule = computeTimelineSchedule(
    mode === 'line' ? selectedLinePlayColsCount : selectedColsCount,
    common
  );

  const handleStartRangeChange = (nextStart: number) => {
    const clampedEnd = Math.max(nextStart, effectiveEnd);
    onChangeSettings({
      ...settings,
      common: {
        ...settings.common,
        rangeStartIndex: nextStart === 0 ? null : nextStart,
        rangeEndIndex: clampedEnd === totalCols - 1 ? null : clampedEnd,
      },
    });
  };

  const handleEndRangeChange = (nextEnd: number) => {
    const clampedStart = Math.min(effectiveStart, nextEnd);
    onChangeSettings({
      ...settings,
      common: {
        ...settings.common,
        rangeStartIndex: clampedStart === 0 ? null : clampedStart,
        rangeEndIndex: nextEnd === totalCols - 1 ? null : nextEnd,
      },
    });
  };

  const handleResetRange = () => {
    onChangeSettings({
      ...settings,
      common: {
        ...settings.common,
        rangeStartIndex: null,
        rangeEndIndex: null,
      },
    });
  };

  const handleDispStartChange = (nextDispStart: number) => {
    const nextDispEnd = Math.max(nextDispStart, effectiveDispEnd);
    const nextPlayStart =
      common.rangeStartIndex === null
        ? null
        : Math.max(nextDispStart, Math.min(nextDispEnd, common.rangeStartIndex));
    const nextPlayEnd =
      common.rangeEndIndex === null
        ? null
        : Math.max(nextPlayStart ?? nextDispStart, Math.min(nextDispEnd, common.rangeEndIndex));

    onChangeSettings({
      ...settings,
      line: {
        ...settings.line,
        displayStartIndex: nextDispStart === 0 ? null : nextDispStart,
        displayEndIndex: nextDispEnd === totalCols - 1 ? null : nextDispEnd,
      },
      common: {
        ...settings.common,
        rangeStartIndex: nextPlayStart,
        rangeEndIndex: nextPlayEnd,
      },
    });
  };

  const handleDispEndChange = (nextDispEnd: number) => {
    const nextDispStart = Math.min(effectiveDispStart, nextDispEnd);
    const nextPlayStart =
      common.rangeStartIndex === null
        ? null
        : Math.max(nextDispStart, Math.min(nextDispEnd, common.rangeStartIndex));
    const nextPlayEnd =
      common.rangeEndIndex === null
        ? null
        : Math.max(nextPlayStart ?? nextDispStart, Math.min(nextDispEnd, common.rangeEndIndex));

    onChangeSettings({
      ...settings,
      line: {
        ...settings.line,
        displayStartIndex: nextDispStart === 0 ? null : nextDispStart,
        displayEndIndex: nextDispEnd === totalCols - 1 ? null : nextDispEnd,
      },
      common: {
        ...settings.common,
        rangeStartIndex: nextPlayStart,
        rangeEndIndex: nextPlayEnd,
      },
    });
  };

  const handleResetDispRange = () => {
    onChangeSettings({
      ...settings,
      line: {
        ...settings.line,
        displayStartIndex: null,
        displayEndIndex: null,
      },
    });
  };

  const handleLinePlayStartChange = (nextPlayStart: number) => {
    const clampedEnd = Math.max(nextPlayStart, effectiveLinePlayEnd);
    onChangeSettings({
      ...settings,
      common: {
        ...settings.common,
        rangeStartIndex: nextPlayStart === effectiveDispStart ? null : nextPlayStart,
        rangeEndIndex: clampedEnd === effectiveDispEnd ? null : clampedEnd,
      },
    });
  };

  const handleLinePlayEndChange = (nextPlayEnd: number) => {
    const clampedStart = Math.min(effectiveLinePlayStart, nextPlayEnd);
    onChangeSettings({
      ...settings,
      common: {
        ...settings.common,
        rangeStartIndex: clampedStart === effectiveDispStart ? null : clampedStart,
        rangeEndIndex: nextPlayEnd === effectiveDispEnd ? null : nextPlayEnd,
      },
    });
  };

  const formatMmSs = (sec: number) => {
    const safe = Math.max(0, Math.round(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const maxTopN = Math.max(1, rowCount);
  const minTopN = Math.min(3, maxTopN);
  const displayTopN = Math.max(minTopN, Math.min(maxTopN, settings.bar.topN));

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-800 bg-slate-900/70">
      {/* パネルヘッダー */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold tracking-wide text-slate-100">スタイル</h2>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onResetSettings}
            title="スタイル設定を初期値に戻す"
            className="flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-300 transition hover:bg-slate-700"
          >
            <RotateCcw className="h-3 w-3" />
            <span>リセット</span>
          </button>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              title="スタイルパネルを折りたたむ"
              aria-label="スタイルパネルを折りたたむ"
              className="rounded border border-slate-700 bg-slate-800 p-1 text-slate-300 transition hover:bg-slate-700 hover:text-white"
            >
              <PanelRightClose className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="thin-scrollbar flex-1 overflow-y-auto">
        {mode === 'bar' ? (
          <>
            {/* Bar 1. バー */}
            <AccordionSection
              title="バー"
              isOpen={openSection === 'bar'}
              onToggle={() => toggleSection('bar')}
            >
              <div>
                <span className="mb-1 block text-[11px] text-slate-400">グラフの向き</span>
                <div className="grid grid-cols-2 gap-1 rounded-md border border-slate-700 bg-slate-900 p-0.5">
                  <button
                    type="button"
                    onClick={() => updateBar('orientation', 'horizontal')}
                    className={`rounded py-1 text-xs font-medium ${
                      bar.orientation === 'horizontal'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    横棒
                  </button>
                  <button
                    type="button"
                    onClick={() => updateBar('orientation', 'vertical')}
                    className={`rounded py-1 text-xs font-medium ${
                      bar.orientation === 'vertical'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    縦棒
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">上位表示件数</span>
                  <span className="font-mono text-slate-200">
                    {displayTopN} / {maxTopN} 件
                  </span>
                </div>
                <input
                  type="range"
                  min={minTopN}
                  max={maxTopN}
                  value={displayTopN}
                  disabled={maxTopN <= minTopN}
                  onChange={(e) => updateBar('topN', Number(e.target.value))}
                  className="w-full accent-indigo-500 disabled:opacity-50"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">バー間隔</span>
                  <span className="font-mono text-slate-200">{bar.barGap} px</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={32}
                  value={bar.barGap}
                  onChange={(e) => updateBar('barGap', Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">角丸</span>
                  <span className="font-mono text-slate-200">{bar.barRadius} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={bar.barRadius}
                  onChange={(e) => updateBar('barRadius', Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>
            </AccordionSection>

            {/* Bar 2. バーの数値・アイコン */}
            <AccordionSection
              title="バーの数値・アイコン"
              isOpen={openSection === 'bar-value-icon'}
              onToggle={() => toggleSection('bar-value-icon')}
            >
              <ToggleRow
                label="数値を表示"
                checked={bar.showValues}
                onChange={(v) => updateBar('showValues', v)}
              />

              <NumberFormatFields common={common} onUpdate={updateCommon} />

              <TypographyControls
                font={common.valueFont}
                onChangeFont={(v) => updateCommon('valueFont', v)}
                weight={common.valueFontWeight ?? 'bold'}
                onChangeWeight={(v) => updateCommon('valueFontWeight', v)}
                size={common.valueFontSize ?? 16}
                onChangeSize={(v) => updateCommon('valueFontSize', v)}
                sizeOptions={[12, 14, 16, 18, 20, 22, 24, 28]}
                color={common.valueColor}
                onChangeColor={(v) => updateCommon('valueColor', v)}
              />

              <ToggleRow
                label="アイコンを表示"
                checked={bar.showIcons}
                onChange={(v) => updateBar('showIcons', v)}
              />

              {bar.showIcons && (
                <>
                  <IconShapeSelector
                    value={common.iconShape ?? 'original'}
                    onChange={(v) => updateCommon('iconShape', v)}
                  />
                  <div>
                    <span className="mb-1 block text-[11px] text-slate-400">アイコン位置</span>
                    <div className="grid grid-cols-2 gap-1 rounded-md border border-slate-700 bg-slate-900 p-0.5">
                      {(
                        [
                          { value: 'outside', label: 'バーの外側' },
                          { value: 'inside', label: 'バーの内側先端' },
                        ] as { value: BarIconPosition; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateBar('iconPosition', opt.value)}
                          className={`rounded py-1 text-xs font-medium ${
                            bar.iconPosition === opt.value
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </AccordionSection>

            {/* Bar 3. バーのラベル */}
            <AccordionSection
              title="バーのラベル"
              isOpen={openSection === 'bar-label'}
              onToggle={() => toggleSection('bar-label')}
            >
              <ToggleRow
                label="バーラベル（項目名）を表示"
                checked={bar.showLabels}
                onChange={(v) => updateBar('showLabels', v)}
              />
              {bar.showLabels && (
                <TypographyControls
                  font={common.labelFont}
                  onChangeFont={(v) => updateCommon('labelFont', v)}
                  weight={common.labelFontWeight ?? 'bold'}
                  onChangeWeight={(v) => updateCommon('labelFontWeight', v)}
                  size={common.labelFontSize ?? 18}
                  onChangeSize={(v) => updateCommon('labelFontSize', v)}
                  sizeOptions={[12, 14, 16, 18, 20, 22, 24, 28]}
                  color={common.labelColor}
                  onChangeColor={(v) => updateCommon('labelColor', v)}
                />
              )}
              <p className="text-[10px] leading-relaxed text-slate-400">
                プラスの時はゼロ軸の左側、マイナスの時はゼロ軸の右側に表示されます。
              </p>
            </AccordionSection>

            {/* Bar 4. 横軸 / 縦軸 */}
            <AccordionSection
              title={bar.orientation === 'vertical' ? '縦軸' : '横軸'}
              isOpen={openSection === 'bar-axis'}
              onToggle={() => toggleSection('bar-axis')}
            >
              <ToggleRow
                label="負のゼロ軸を表示"
                checked={bar.showZeroAxis}
                onChange={(v) => updateBar('showZeroAxis', v)}
              />
              <ToggleRow
                label="数値軸目盛り・グリッドを表示"
                checked={bar.showValueAxis}
                onChange={(v) => updateBar('showValueAxis', v)}
              />
              {bar.showValueAxis && (
                <TypographyControls
                  font={common.axisFont}
                  onChangeFont={(v) => updateCommon('axisFont', v)}
                  weight={common.axisFontWeight ?? 'bold'}
                  onChangeWeight={(v) => updateCommon('axisFontWeight', v)}
                  size={common.axisFontSize ?? 14}
                  onChangeSize={(v) => updateCommon('axisFontSize', v)}
                  sizeOptions={[10, 12, 14, 16, 18, 20]}
                  color={common.axisColor}
                  onChangeColor={(v) => updateCommon('axisColor', v)}
                />
              )}
            </AccordionSection>
          </>
        ) : (
          <>
            {/* Line 1. ライン */}
            <AccordionSection
              title="ライン"
              isOpen={openSection === 'line'}
              onToggle={() => toggleSection('line')}
            >
              <div>
                <span className="mb-1 block text-[11px] text-slate-400">描画対象</span>
                <div className="grid grid-cols-2 gap-1 rounded-md border border-slate-700 bg-slate-900 p-0.5">
                  <button
                    type="button"
                    onClick={() => updateLine('target', 'value')}
                    className={`rounded py-1 text-xs font-medium ${
                      line.target === 'value'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    値
                  </button>
                  <button
                    type="button"
                    onClick={() => updateLine('target', 'rank')}
                    className={`rounded py-1 text-xs font-medium ${
                      line.target === 'rank'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    順位ランク
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">線の太さ</span>
                  <span className="font-mono text-slate-200">{line.lineWidth} px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.5}
                  value={line.lineWidth}
                  onChange={(e) => updateLine('lineWidth', Number(e.target.value))}
                  className="w-full accent-indigo-500"
                />
              </div>

              <ToggleRow
                label="過去軌跡をフェードアウト"
                checked={line.trailFade}
                onChange={(v) => updateLine('trailFade', v)}
              />

              {line.trailFade && (
                <div>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="text-slate-400">フェード強度</span>
                    <span className="font-mono text-slate-200">
                      {Math.round(line.trailFadeStrength * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.95}
                    step={0.05}
                    value={line.trailFadeStrength}
                    onChange={(e) =>
                      updateLine('trailFadeStrength', Number(e.target.value))
                    }
                    className="w-full accent-indigo-500"
                  />
                </div>
              )}
            </AccordionSection>

            {/* Line 2. 現在値・アイコン */}
            <AccordionSection
              title="現在値・アイコン"
              isOpen={openSection === 'line-value-icon'}
              onToggle={() => toggleSection('line-value-icon')}
            >
              <ToggleRow
                label="終端ドットを表示"
                checked={line.showEndDot}
                onChange={(v) => updateLine('showEndDot', v)}
              />
              <ToggleRow
                label="アイコンを表示する"
                checked={line.showEndIcon}
                onChange={(v) => updateLine('showEndIcon', v)}
              />
              {line.showEndIcon && (
                <>
                  <IconShapeSelector
                    value={common.iconShape ?? 'original'}
                    onChange={(v) => updateCommon('iconShape', v)}
                  />
                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-slate-300">アイコンの直径</span>
                      <span className="font-mono text-slate-200">{line.endIconSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={16}
                      max={120}
                      step={2}
                      value={line.endIconSize}
                      onChange={(e) => updateLine('endIconSize', Number(e.target.value))}
                      className="w-full accent-indigo-500"
                    />
                  </div>
                </>
              )}
              <NumberFormatFields common={common} onUpdate={updateCommon} />
              <TypographyControls
                font={common.valueFont}
                onChangeFont={(v) => updateCommon('valueFont', v)}
                weight={common.valueFontWeight ?? 'bold'}
                onChangeWeight={(v) => updateCommon('valueFontWeight', v)}
                size={common.valueFontSize ?? 16}
                onChangeSize={(v) => updateCommon('valueFontSize', v)}
                sizeOptions={[12, 14, 15, 16, 18, 20, 24]}
                color={common.valueColor}
                onChangeColor={(v) => updateCommon('valueColor', v)}
              />
            </AccordionSection>

            {/* Line 3. 系列ラベル */}
            <AccordionSection
              title="系列ラベル"
              isOpen={openSection === 'line-label'}
              onToggle={() => toggleSection('line-label')}
            >
              <ToggleRow
                label="終端ラベル・値を表示"
                checked={line.showEndLabel}
                onChange={(v) => updateLine('showEndLabel', v)}
              />
              {line.showEndLabel && (
                <TypographyControls
                  font={common.labelFont}
                  onChangeFont={(v) => updateCommon('labelFont', v)}
                  weight={common.labelFontWeight ?? 'bold'}
                  onChangeWeight={(v) => updateCommon('labelFontWeight', v)}
                  size={common.labelFontSize ?? 16}
                  onChangeSize={(v) => updateCommon('labelFontSize', v)}
                  sizeOptions={[12, 14, 15, 16, 18, 20, 24]}
                  color={common.labelColor}
                  onChangeColor={(v) => updateCommon('labelColor', v)}
                />
              )}
            </AccordionSection>

            {/* Line 4. 縦軸・グリッド */}
            <AccordionSection
              title="縦軸・グリッド"
              isOpen={openSection === 'line-y-axis'}
              onToggle={() => toggleSection('line-y-axis')}
            >
              <ToggleRow
                label="グリッド線を表示"
                checked={line.showGrid}
                onChange={(v) => updateLine('showGrid', v)}
              />
              <TypographyControls
                font={common.axisFont}
                onChangeFont={(v) => updateCommon('axisFont', v)}
                weight={common.axisFontWeight ?? 'bold'}
                onChangeWeight={(v) => updateCommon('axisFontWeight', v)}
                size={common.axisFontSize ?? 14}
                onChangeSize={(v) => updateCommon('axisFontSize', v)}
                sizeOptions={[10, 12, 14, 16, 18, 20]}
                color={common.axisColor}
                onChangeColor={(v) => updateCommon('axisColor', v)}
              />
            </AccordionSection>
          </>
        )}

        {/* 5. 共通: タイムライン / 横軸・タイムライン */}
        <AccordionSection
          title={mode === 'bar' ? 'タイムライン' : '横軸・タイムライン'}
          isOpen={openSection === 'timeline'}
          onToggle={() => toggleSection('timeline')}
        >
          {mode === 'line' && (
            <div className="space-y-2.5">
              <div>
                <span className="mb-1 block text-[11px] font-semibold text-slate-300">
                  表示モード
                </span>
                <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-700 bg-slate-900 p-0.5">
                  {(
                    [
                      { value: 'all', label: '全体' },
                      { value: 'zoomed', label: 'ズーム' },
                      { value: 'reveal', label: 'リビール' },
                    ] as { value: LinePlayMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateLine('playMode', opt.value)}
                      className={`rounded py-1 text-xs font-medium ${
                        (line.playMode ?? 'all') === opt.value
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {(line.playMode ?? 'all') !== 'all' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="visible-stages-input"
                      className="text-[11px] text-slate-300"
                    >
                      表示区間数
                    </label>
                    <input
                      id="visible-stages-input"
                      type="number"
                      min={1}
                      max={Math.max(1, totalCols - 1)}
                      value={line.visibleStages ?? 3}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          updateLine(
                            'visibleStages',
                            Math.max(1, Math.min(Math.max(1, totalCols - 1), Math.round(val)))
                          );
                        }
                      }}
                      className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={Math.max(1, Math.min(30, totalCols - 1))}
                    step={1}
                    value={Math.min(
                      Math.max(1, Math.min(30, totalCols - 1)),
                      line.visibleStages ?? 3
                    )}
                    onChange={(e) => updateLine('visibleStages', Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </div>
              )}

              <p className="text-[10px] leading-relaxed text-slate-400">
                {(line.playMode ?? 'all') === 'all'
                  ? 'データ数分の横軸を最初から全体表示して再生します。'
                  : (line.playMode ?? 'all') === 'zoomed'
                    ? `常に ${line.visibleStages ?? 3} 区間分だけを表示し、再生に伴って横スクロールします。`
                    : `最初の ${line.visibleStages ?? 3} 区間を表示し、超えたら全体が入るよう横に縮めながら表示します。`}
              </p>
            </div>
          )}

          {mode === 'bar' && (
            <>
              <ToggleRow
                label="タイムラインを表示する"
                checked={common.showTimeline}
                onChange={(v) => updateCommon('showTimeline', v)}
              />

              {common.showTimeline && (
                <>
                  <div className="grid grid-cols-[1.4fr_0.75fr_0.85fr] gap-1.5">
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400">
                        フォント
                      </label>
                      <FontSelect
                        value={common.timelineFont}
                        onChange={(v) => updateCommon('timelineFont', v)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400">書体</label>
                      <select
                        value={common.timelineFontWeight}
                        onChange={(e) =>
                          updateCommon(
                            'timelineFontWeight',
                            e.target.value as 'normal' | 'bold'
                          )
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
                      >
                        <option value="bold">太字</option>
                        <option value="normal">標準</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-400">サイズ</label>
                      <select
                        value={common.timelineFontSize}
                        onChange={(e) =>
                          updateCommon('timelineFontSize', Number(e.target.value))
                        }
                        className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
                      >
                        {[12, 14, 15, 16, 18, 20, 22].map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}px
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/60 px-2 py-1.5">
                      <span className="text-[11px] text-slate-300">全体</span>
                      <input
                        type="color"
                        value={common.timelineTrackColor}
                        onChange={(e) =>
                          updateCommon('timelineTrackColor', e.target.value)
                        }
                        className="h-5 w-7 cursor-pointer rounded border border-slate-700 bg-transparent"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-slate-900/60 px-2 py-1.5">
                      <span className="text-[11px] text-slate-300">進捗</span>
                      <input
                        type="color"
                        value={common.timelineProgressColor}
                        onChange={(e) =>
                          updateCommon('timelineProgressColor', e.target.value)
                        }
                        className="h-5 w-7 cursor-pointer rounded border border-slate-700 bg-transparent"
                      />
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* 再生範囲指定 */}
          {totalCols > 0 && mode === 'bar' && (
            <div className="space-y-2 border-t border-slate-800/80 pt-2.5 first:border-t-0 first:pt-0">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-300">再生範囲</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-400">
                    {selectedColsCount}列 / 全{totalCols}列
                  </span>
                  {isRangeFiltered && (
                    <button
                      type="button"
                      onClick={handleResetRange}
                      className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-indigo-300 hover:bg-slate-700"
                    >
                      全範囲
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-400">
                    開始
                  </label>
                  <select
                    aria-label="再生範囲 開始"
                    value={effectiveStart}
                    onChange={(e) => handleStartRangeChange(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                  >
                    {timeLabels.map((lbl, idx) => (
                      <option key={idx} value={idx}>
                        {lbl || `列${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-400">
                    終了
                  </label>
                  <select
                    aria-label="再生範囲 終了"
                    value={effectiveEnd}
                    onChange={(e) => handleEndRangeChange(Number(e.target.value))}
                    className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                  >
                    {timeLabels.map((lbl, idx) => (
                      <option key={idx} value={idx} disabled={idx < effectiveStart}>
                        {lbl || `列${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {totalCols > 0 && mode === 'line' && (
            <div className="space-y-3 border-t border-slate-800/80 pt-2.5 first:border-t-0 first:pt-0">
              {/* 表示範囲（グラフ全体） */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-300">表示範囲（グラフ全体）</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-400">
                      {displayColsCount}列 / 全{totalCols}列
                    </span>
                    {isDispFiltered && (
                      <button
                        type="button"
                        onClick={handleResetDispRange}
                        className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-indigo-300 hover:bg-slate-700"
                      >
                        全範囲
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-400">
                      開始
                    </label>
                    <select
                      aria-label="表示範囲 開始"
                      value={effectiveDispStart}
                      onChange={(e) => handleDispStartChange(Number(e.target.value))}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                    >
                      {timeLabels.map((lbl, idx) => (
                        <option key={idx} value={idx}>
                          {lbl || `列${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-400">
                      終了
                    </label>
                    <select
                      aria-label="表示範囲 終了"
                      value={effectiveDispEnd}
                      onChange={(e) => handleDispEndChange(Number(e.target.value))}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-indigo-500"
                    >
                      {timeLabels.map((lbl, idx) => (
                        <option key={idx} value={idx} disabled={idx < effectiveDispStart}>
                          {lbl || `列${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* 再生・録画範囲 */}
              <div className="space-y-2 border-t border-slate-800/60 pt-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-cyan-300">再生・録画範囲</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-400">
                      {selectedLinePlayColsCount}列 / 表示{displayColsCount}列
                    </span>
                    {isLinePlayFiltered && (
                      <button
                        type="button"
                        onClick={handleResetRange}
                        className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-cyan-300 hover:bg-slate-700"
                      >
                        表示全体
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-400">
                      開始
                    </label>
                    <select
                      aria-label="再生・録画範囲 開始"
                      value={effectiveLinePlayStart}
                      onChange={(e) => handleLinePlayStartChange(Number(e.target.value))}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-cyan-500"
                    >
                      {timeLabels.map((lbl, idx) => (
                        <option
                          key={idx}
                          value={idx}
                          disabled={idx < effectiveDispStart || idx > effectiveDispEnd}
                        >
                          {lbl || `列${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-400">
                      終了
                    </label>
                    <select
                      aria-label="再生・録画範囲 終了"
                      value={effectiveLinePlayEnd}
                      onChange={(e) => handleLinePlayEndChange(Number(e.target.value))}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-cyan-500"
                    >
                      {timeLabels.map((lbl, idx) => (
                        <option
                          key={idx}
                          value={idx}
                          disabled={idx < effectiveLinePlayStart || idx > effectiveDispEnd}
                        >
                          {lbl || `列${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <p className="text-[10px] leading-relaxed text-slate-400">
                  表示範囲の中でアニメーション再生・録画する区間を指定します（開始時点までの軌跡が描かれた状態から動きます）。
                </p>
              </div>
            </div>
          )}

          {/* 1データあたりの再生時間・ウェイト設定 */}
          <div className="space-y-3 border-t border-slate-800/80 pt-2.5">
            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-300">1データあたりの再生時間</span>
                <span className="font-mono text-slate-200">
                  {common.secondsPerStep.toFixed(1)} 秒
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={5}
                step={0.1}
                value={common.secondsPerStep}
                onChange={(e) => updateCommon('secondsPerStep', Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-300">1データごとのウェイト時間</span>
                <span className="font-mono text-slate-200">
                  {common.stepWaitSeconds.toFixed(1)} 秒
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={common.stepWaitSeconds}
                onChange={(e) => updateCommon('stepWaitSeconds', Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-300">再生開始前のウェイト時間</span>
                <span className="font-mono text-slate-200">
                  {common.prePlayWaitSeconds.toFixed(1)} 秒
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={common.prePlayWaitSeconds}
                onChange={(e) =>
                  updateCommon('prePlayWaitSeconds', Number(e.target.value))
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-300">再生終了後のウェイト時間</span>
                <span className="font-mono text-slate-200">
                  {common.postPlayWaitSeconds.toFixed(1)} 秒
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={common.postPlayWaitSeconds}
                onChange={(e) =>
                  updateCommon('postPlayWaitSeconds', Number(e.target.value))
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-400">再生速度</span>
                <span className="font-mono text-slate-200">
                  {common.playbackSpeed.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.25}
                max={3}
                step={0.25}
                value={common.playbackSpeed}
                onChange={(e) => updateCommon('playbackSpeed', Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <ToggleRow
              label="ループ再生"
              checked={common.loop}
              onChange={(v) => updateCommon('loop', v)}
            />

            <div className="rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
              <div>
                総再生時間:{' '}
                <span className="font-mono font-semibold text-slate-200">
                  {schedule.totalDurationSec.toFixed(1)} 秒 ({formatMmSs(schedule.totalDurationSec)})
                </span>
              </div>
              <div className="font-mono text-[10px] text-slate-500">
                前 {schedule.preWaitSec.toFixed(1)}s + 移動({schedule.transitionCount}区間){' '}
                {schedule.moveTotalSec.toFixed(1)}s + 停止({schedule.intermediateStopCount}回){' '}
                {schedule.stepWaitTotalSec.toFixed(1)}s + 後 {schedule.postWaitSec.toFixed(1)}s
              </div>
            </div>
          </div>
        </AccordionSection>

        {/* 6. 共通: ヘッダー */}
        <AccordionSection
          title="ヘッダー"
          isOpen={openSection === 'header'}
          onToggle={() => toggleSection('header')}
        >
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">タイトル</label>
            <input
              type="text"
              value={common.title}
              onChange={(e) => updateCommon('title', e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] text-slate-400">サブタイトル</label>
            <input
              type="text"
              value={common.subtitle}
              onChange={(e) => updateCommon('subtitle', e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>

          <TypographyControls
            font={common.headerFont}
            onChangeFont={(v) => updateCommon('headerFont', v)}
            weight={common.headerFontWeight ?? 'bold'}
            onChangeWeight={(v) => updateCommon('headerFontWeight', v)}
            size={common.headerFontSize ?? 38}
            onChangeSize={(v) => updateCommon('headerFontSize', v)}
            sizeOptions={[24, 28, 32, 36, 38, 42, 48, 56, 64]}
            color={common.headerColor}
            onChangeColor={(v) => updateCommon('headerColor', v)}
          />
        </AccordionSection>

        {/* 7. 共通: タイムカウンター */}
        <AccordionSection
          title="タイムカウンター"
          isOpen={openSection === 'time-counter'}
          onToggle={() => toggleSection('time-counter')}
        >
          <ToggleRow
            label="タイムカウンターを表示"
            checked={common.showTimeCounter}
            onChange={(v) => updateCommon('showTimeCounter', v)}
          />

          <div>
            <label className="mb-1 block text-[11px] text-slate-400">表示位置</label>
            <select
              value={common.timeCounterPosition}
              onChange={(e) =>
                updateCommon('timeCounterPosition', e.target.value as TimeCounterPosition)
              }
              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-indigo-500"
            >
              <option value="bottom-right">右下</option>
              <option value="bottom-left">左下</option>
              <option value="top-right">右上</option>
              <option value="top-left">左上</option>
            </select>
          </div>

          <div className="grid grid-cols-[1.45fr_0.75fr] gap-1.5">
            <div>
              <label className="mb-1 block text-[10px] text-slate-400">フォント</label>
              <FontSelect
                value={common.timeCounterFont}
                onChange={(v) => updateCommon('timeCounterFont', v)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-slate-400">書体</label>
              <select
                value={common.timeCounterFontWeight ?? 'bold'}
                onChange={(e) =>
                  updateCommon(
                    'timeCounterFontWeight',
                    e.target.value as FontWeightOption
                  )
                }
                className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200 outline-none focus:border-indigo-500"
              >
                <option value="bold">太字</option>
                <option value="normal">標準</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[11px]">
              <span className="text-slate-400">文字サイズ</span>
              <span className="font-mono text-slate-200">{common.timeCounterSize} px</span>
            </div>
            <input
              type="range"
              min={48}
              max={200}
              step={4}
              value={common.timeCounterSize}
              onChange={(e) => updateCommon('timeCounterSize', Number(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-[11px]">
              <span className="text-slate-400">不透明度</span>
              <span className="font-mono text-slate-200">
                {Math.round(common.timeCounterOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.08}
              max={1}
              step={0.02}
              value={common.timeCounterOpacity}
              onChange={(e) =>
                updateCommon('timeCounterOpacity', Number(e.target.value))
              }
              className="w-full accent-indigo-500"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-300">カウンター色</span>
            <input
              type="color"
              value={common.timeCounterColor}
              onChange={(e) => updateCommon('timeCounterColor', e.target.value)}
              className="h-6 w-10 cursor-pointer rounded border border-slate-700 bg-transparent"
            />
          </div>
        </AccordionSection>

        {/* 8. 共通: フッター */}
        <AccordionSection
          title="フッター"
          isOpen={openSection === 'footer'}
          onToggle={() => toggleSection('footer')}
        >
          <div>
            <label className="mb-1 block text-[11px] text-slate-400">フッター / 出典</label>
            <input
              type="text"
              value={common.footer}
              onChange={(e) => updateCommon('footer', e.target.value)}
              className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-indigo-500"
            />
          </div>

          <TypographyControls
            font={common.footerFont}
            onChangeFont={(v) => updateCommon('footerFont', v)}
            weight={common.footerFontWeight ?? 'normal'}
            onChangeWeight={(v) => updateCommon('footerFontWeight', v)}
            size={common.footerFontSize ?? 16}
            onChangeSize={(v) => updateCommon('footerFontSize', v)}
            sizeOptions={[12, 14, 16, 18, 20, 24]}
            color={common.footerColor}
            onChangeColor={(v) => updateCommon('footerColor', v)}
          />
        </AccordionSection>

        {/* 9. 共通: 背景 */}
        <AccordionSection
          title="背景"
          isOpen={openSection === 'background'}
          onToggle={() => toggleSection('background')}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-300">背景色</span>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={common.backgroundColor}
                onChange={(e) => updateCommon('backgroundColor', e.target.value)}
                className="h-6 w-7 cursor-pointer rounded border border-slate-700 bg-transparent"
              />
              <input
                type="text"
                value={common.backgroundColor}
                onChange={(e) => updateCommon('backgroundColor', e.target.value)}
                className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-slate-200 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-900/50 p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">背景画像</span>
              <div className="flex items-center gap-1">
                <input
                  ref={bgFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleBgImageFile}
                />
                <button
                  type="button"
                  onClick={() => bgFileInputRef.current?.click()}
                  title="ローカル画像を選択"
                  className="flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 hover:bg-slate-700"
                >
                  <ImagePlus className="h-3 w-3 text-cyan-400" />
                  <span>画像選択</span>
                </button>
                {common.backgroundImageUrl && (
                  <button
                    type="button"
                    onClick={() => updateCommon('backgroundImageUrl', '')}
                    title="背景画像をクリア"
                    className="rounded border border-slate-700 bg-slate-800 p-0.5 text-slate-400 hover:text-rose-400"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {(() => {
              const isBgDataUrl = isDataImageUrl(common.backgroundImageUrl);
              return (
                <input
                  type="text"
                  value={isBgDataUrl ? '' : common.backgroundImageUrl}
                  placeholder={
                    isBgDataUrl
                      ? 'ローカル画像を設定済み（URL入力で上書き）'
                      : 'https://... または画像を選択'
                  }
                  onChange={(e) => {
                    if (isBgDataUrl) {
                      if (e.target.value) updateCommon('backgroundImageUrl', e.target.value);
                    } else {
                      updateCommon('backgroundImageUrl', e.target.value);
                    }
                  }}
                  className={`w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500 ${
                    isBgDataUrl
                      ? 'text-slate-100 placeholder:text-emerald-400/90'
                      : 'text-slate-100'
                  }`}
                />
              );
            })()}

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-300">画像の透過度</span>
                <span className="font-mono text-slate-200">
                  {Math.round(common.backgroundImageOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={common.backgroundImageOpacity}
                onChange={(e) =>
                  updateCommon('backgroundImageOpacity', Number(e.target.value))
                }
                className="w-full accent-indigo-500"
              />
            </div>

            <p className="text-[10px] leading-relaxed text-slate-400">
              URLが空欄の場合は背景色のみ。画像は縦横比を保ち、画面全体へ中央配置します。
            </p>
          </div>
        </AccordionSection>
      </div>
    </aside>
  );
}
