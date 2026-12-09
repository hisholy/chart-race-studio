import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
} from 'react';
import {
  ClipboardPaste,
  Columns3,
  ImagePlus,
  PanelLeftClose,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_COLOR_PALETTE, makeBadgeIcon } from '../data/sampleDatasets';
import type { TableData } from '../types';
import { applyPasteToTable, importDelimitedFile } from '../utils/dataParser';
import { isDataImageUrl, readImageFileAsDataUrl } from '../utils/localImage';

interface DataPanelProps {
  tableData: TableData;
  onChangeTableData: (next: TableData) => void;
  disabled?: boolean;
  onCollapse?: () => void;
}

export function DataPanel({
  tableData,
  onChangeTableData,
  disabled = false,
  onCollapse,
}: DataPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const iconFileInputRef = useRef<HTMLInputElement | null>(null);
  const iconUploadRowRef = useRef<number | null>(null);
  const tableDataRef = useRef(tableData);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [dragOverIconRow, setDragOverIconRow] = useState<number | null>(null);

  useEffect(() => {
    tableDataRef.current = tableData;
  }, [tableData]);

  const showTempStatus = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? '');
        const parsed = importDelimitedFile(text);
        onChangeTableData(parsed);
        showTempStatus(`「${file.name}」を読み込みました（${parsed.rows.length}行）`);
      } catch (err) {
        showTempStatus(err instanceof Error ? err.message : 'ファイル読み込みに失敗しました');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleCellChange = (rowIdx: number, colIdx: number, value: string) => {
    const nextRows = tableData.rows.map((row, r) => {
      if (r !== rowIdx) return row;
      const copy = [...row];
      if (colIdx >= 3) {
        // 空文字や入力途中のマイナス・小数点は文字列として保持し編集体験を損なわない
        if (value === '' || value === '-' || value.endsWith('.')) {
          copy[colIdx] = value;
        } else {
          const parsed = Number(value.replace(/,/g, ''));
          copy[colIdx] = Number.isFinite(parsed) ? parsed : value;
        }
      } else {
        copy[colIdx] = value;
      }
      return copy;
    });
    onChangeTableData({ ...tableData, rows: nextRows });
  };

  const applyIconFileToRow = async (rowIdx: number, file: File) => {
    if (!file.type.startsWith('image/')) {
      showTempStatus('画像ファイルを選択してください');
      return;
    }
    try {
      const dataUrl = await readImageFileAsDataUrl(file, {
        maxDimension: 160,
        quality: 0.85,
      });
      const currentTable = tableDataRef.current;
      const targetRow = currentTable.rows[rowIdx];
      if (!targetRow) return;
      const nextRows = currentTable.rows.map((row, r) => {
        if (r !== rowIdx) return row;
        const copy = [...row];
        copy[2] = dataUrl;
        return copy;
      });
      onChangeTableData({ ...currentTable, rows: nextRows });
      const rowName = String(targetRow[0] ?? '').trim() || `行${rowIdx + 1}`;
      showTempStatus(`「${rowName}」のアイコンを設定しました`);
    } catch {
      showTempStatus('画像の読み込みに失敗しました');
    }
  };

  const handleIconFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const rowIdx = iconUploadRowRef.current;
    iconUploadRowRef.current = null;
    e.target.value = '';
    if (!file || rowIdx === null) return;
    void applyIconFileToRow(rowIdx, file);
  };

  const handleColumnNameChange = (colIdx: number, value: string) => {
    const nextCols = [...tableData.columns];
    nextCols[colIdx] = value;
    onChangeTableData({ ...tableData, columns: nextCols });
  };

  const handleCellPaste = (
    e: ClipboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text) return;
    // タブまたは改行を含む場合、Excel/スプレッドシートからの範囲ペーストとして処理
    if (text.includes('\t') || text.includes('\n') || text.includes('\r')) {
      e.preventDefault();
      const updated = applyPasteToTable(tableData, rowIdx, colIdx, text);
      onChangeTableData(updated);
      showTempStatus('Excel/スプレッドシートの範囲データを貼り付けました');
    }
  };

  const handleAddRow = () => {
    const idx = tableData.rows.length;
    const color = DEFAULT_COLOR_PALETTE[idx % DEFAULT_COLOR_PALETTE.length];
    const name = `新規項目 ${idx + 1}`;
    const newRow: (string | number)[] = [
      name,
      color,
      makeBadgeIcon(String(idx + 1), color),
    ];
    for (let c = 3; c < tableData.columns.length; c++) {
      newRow.push(0);
    }
    onChangeTableData({
      ...tableData,
      rows: [...tableData.rows, newRow],
    });
  };

  const handleDeleteRow = (rowIdx: number) => {
    if (tableData.rows.length <= 1) return;
    onChangeTableData({
      ...tableData,
      rows: tableData.rows.filter((_, idx) => idx !== rowIdx),
    });
  };

  const handleAddColumn = () => {
    const lastCol = tableData.columns[tableData.columns.length - 1] ?? '';
    const lastNum = Number(lastCol);
    const nextLabel =
      Number.isInteger(lastNum) && lastCol.trim() !== ''
        ? String(lastNum + 1)
        : `時点${tableData.columns.length - 2}`;

    const nextCols = [...tableData.columns, nextLabel];
    const nextRows = tableData.rows.map((row) => {
      const lastVal = row[row.length - 1];
      const nextVal =
        lastVal === '' || lastVal == null
          ? ''
          : typeof lastVal === 'number'
            ? lastVal
            : 0;
      return [...row, nextVal];
    });
    onChangeTableData({ columns: nextCols, rows: nextRows });
  };

  const handleDeleteColumn = (colIdx: number) => {
    if (colIdx < 3 || tableData.columns.length <= 5) return;
    onChangeTableData({
      columns: tableData.columns.filter((_, idx) => idx !== colIdx),
      rows: tableData.rows.map((row) => row.filter((_, idx) => idx !== colIdx)),
    });
  };

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-800 bg-slate-900/70">
      {/* パネルヘッダー */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold tracking-wide text-slate-100">データ</h2>
          <span className="text-[11px] text-slate-500">
            ({tableData.rows.length}行 × {Math.max(0, tableData.columns.length - 3)}時点)
          </span>
        </div>

        <div className="flex items-center gap-1">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
            className="hidden"
            onChange={handleFileChange}
          />
          <input
            ref={iconFileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleIconFileChange}
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <Upload className="h-3 w-3 text-cyan-400" />
            <span>CSV/TSV</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={handleAddRow}
            title="行を追加"
            className="flex items-center gap-0.5 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <Plus className="h-3 w-3 text-emerald-400" />
            <span>行</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={handleAddColumn}
            title="時系列列を追加"
            className="flex items-center gap-0.5 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
          >
            <Columns3 className="h-3 w-3 text-indigo-400" />
            <span>列</span>
          </button>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              title="データパネルを折りたたむ"
              aria-label="データパネルを折りたたむ"
              className="rounded border border-slate-700 bg-slate-800 p-1 text-slate-300 transition hover:bg-slate-700 hover:text-white"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Excelペーストヒント */}
      <div className="flex items-center justify-between border-b border-slate-800/80 bg-slate-950/50 px-3 py-1.5 text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5 truncate">
          <ClipboardPaste className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          <span className="truncate">
            Excel / スプレッドシートの範囲コピーをセルに直接ペースト可能
          </span>
        </div>
        {statusMsg && (
          <span className="ml-2 shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
            {statusMsg}
          </span>
        )}
      </div>

      {/* テーブルエディタ */}
      <div className="thin-scrollbar flex-1 overflow-auto bg-slate-950/30">
        <table className="w-max min-w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-slate-900 shadow-sm shadow-black/40">
            <tr>
              <th className="w-7 border-b border-r border-slate-800 px-1 py-1.5 text-center text-[10px] font-semibold text-slate-500">
                #
              </th>
              {tableData.columns.map((col, colIdx) => {
                const isFixedMeta = colIdx < 3;
                const canDeleteCol = colIdx >= 3 && tableData.columns.length > 5;
                return (
                  <th
                    key={colIdx}
                    className={`border-b border-r border-slate-800 px-1.5 py-1 text-left font-semibold text-slate-300 ${
                      colIdx === 0
                        ? 'min-w-[116px]'
                        : colIdx === 1
                          ? 'min-w-[92px]'
                          : colIdx === 2
                            ? 'min-w-[164px]'
                            : 'min-w-[74px]'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        disabled={disabled}
                        value={col}
                        onChange={(e) => handleColumnNameChange(colIdx, e.target.value)}
                        onPaste={(e) => handleCellPaste(e, -1, colIdx)}
                        className={`w-full bg-transparent px-1 py-0.5 text-[11px] font-semibold outline-none focus:rounded focus:bg-slate-800 focus:ring-1 focus:ring-indigo-500 ${
                          isFixedMeta ? 'text-slate-300' : 'text-center text-cyan-300'
                        }`}
                      />
                      {canDeleteCol && (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => handleDeleteColumn(colIdx)}
                          title="この列を削除"
                          className="rounded p-0.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </th>
                );
              })}
              <th className="w-7 border-b border-slate-800 px-1" />
            </tr>
          </thead>

          <tbody>
            {tableData.rows.map((row, rowIdx) => {
              const nameVal = String(row[0] ?? '');
              const colorVal = String(row[1] ?? '#3b82f6');
              const iconVal = String(row[2] ?? '');

              return (
                <tr
                  key={rowIdx}
                  className="group border-b border-slate-800/60 hover:bg-slate-800/40"
                >
                  <td className="border-r border-slate-800/60 px-1 py-1 text-center text-[10px] text-slate-500">
                    {rowIdx + 1}
                  </td>

                  {/* 1列目: 名前 */}
                  <td className="border-r border-slate-800/60 p-0.5">
                    <input
                      type="text"
                      disabled={disabled}
                      value={nameVal}
                      onChange={(e) => handleCellChange(rowIdx, 0, e.target.value)}
                      onPaste={(e) => handleCellPaste(e, rowIdx, 0)}
                      className="w-full rounded bg-transparent px-1.5 py-1 text-xs font-medium text-slate-100 outline-none focus:bg-slate-800 focus:ring-1 focus:ring-indigo-500"
                    />
                  </td>

                  {/* 2列目: カラー */}
                  <td className="border-r border-slate-800/60 p-0.5">
                    <div className="flex items-center gap-1 px-1">
                      <input
                        type="color"
                        disabled={disabled}
                        value={/^#[0-9a-fA-F]{6}$/.test(colorVal) ? colorVal : '#3b82f6'}
                        onChange={(e) => handleCellChange(rowIdx, 1, e.target.value)}
                        className="h-5 w-5 shrink-0 cursor-pointer rounded border border-slate-700 bg-transparent p-0"
                      />
                      <input
                        type="text"
                        disabled={disabled}
                        value={colorVal}
                        onChange={(e) => handleCellChange(rowIdx, 1, e.target.value)}
                        onPaste={(e) => handleCellPaste(e, rowIdx, 1)}
                        className="w-full rounded bg-transparent px-1 py-1 font-mono text-[11px] text-slate-300 outline-none focus:bg-slate-800 focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  </td>

                  {/* 3列目: アイコンURL */}
                  {(() => {
                    const isDataUrl = isDataImageUrl(iconVal);
                    const isSvgDataUrl = iconVal.trim().startsWith('data:image/svg+xml');
                    return (
                      <td
                        className={`border-r border-slate-800/60 p-0.5 transition-colors ${
                          dragOverIconRow === rowIdx
                            ? 'bg-indigo-500/20 ring-1 ring-inset ring-indigo-400'
                            : ''
                        }`}
                        onDragOver={(e: DragEvent<HTMLTableCellElement>) => {
                          if (disabled || !e.dataTransfer.types.includes('Files')) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'copy';
                          setDragOverIconRow(rowIdx);
                        }}
                        onDragLeave={() => {
                          setDragOverIconRow((curr) => (curr === rowIdx ? null : curr));
                        }}
                        onDrop={(e: DragEvent<HTMLTableCellElement>) => {
                          e.preventDefault();
                          setDragOverIconRow((curr) => (curr === rowIdx ? null : curr));
                          if (disabled) return;
                          const file = e.dataTransfer.files?.[0];
                          if (file) {
                            void applyIconFileToRow(rowIdx, file);
                          }
                        }}
                      >
                        <div className="flex items-center gap-1 px-1">
                          {iconVal ? (
                            <img
                              src={iconVal}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-4 w-4 shrink-0 rounded-sm object-contain"
                            />
                          ) : (
                            <span
                              className="h-4 w-4 shrink-0 rounded-full border border-slate-700"
                              style={{ backgroundColor: colorVal }}
                            />
                          )}
                          <input
                            type="text"
                            disabled={disabled}
                            value={isDataUrl ? '' : iconVal}
                            placeholder={
                              isDataUrl
                                ? isSvgDataUrl
                                  ? '埋め込み画像'
                                  : 'ローカル画像'
                                : 'https://...'
                            }
                            title={
                              isDataUrl
                                ? 'ローカル画像を設定済み（URL入力・貼付で上書き可能）'
                                : undefined
                            }
                            onChange={(e) => {
                              if (isDataUrl) {
                                if (e.target.value) handleCellChange(rowIdx, 2, e.target.value);
                              } else {
                                handleCellChange(rowIdx, 2, e.target.value);
                              }
                            }}
                            onPaste={(e) => handleCellPaste(e, rowIdx, 2)}
                            className={`min-w-0 flex-1 rounded bg-transparent px-1 py-1 text-[11px] outline-none focus:bg-slate-800 focus:text-slate-200 focus:ring-1 focus:ring-indigo-500 ${
                              isDataUrl
                                ? 'text-slate-200 placeholder:text-emerald-400/90'
                                : 'text-slate-400'
                            }`}
                          />
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              iconUploadRowRef.current = rowIdx;
                              iconFileInputRef.current?.click();
                            }}
                            title="ローカル画像を選択"
                            aria-label="ローカル画像を選択"
                            className="shrink-0 rounded border border-slate-700/80 bg-slate-800/80 p-1 text-slate-300 transition hover:bg-slate-700 hover:text-cyan-300 disabled:opacity-40"
                          >
                            <ImagePlus className="h-3 w-3" />
                          </button>
                          {iconVal && (
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => handleCellChange(rowIdx, 2, '')}
                              title="画像をクリア"
                              aria-label="画像をクリア"
                              className="shrink-0 rounded p-0.5 text-slate-500 transition hover:bg-rose-500/20 hover:text-rose-400 disabled:opacity-40"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                    );
                  })()}

                  {/* 4列目以降: 時系列数値 */}
                  {tableData.columns.slice(3).map((_, timeIdx) => {
                    const colIdx = timeIdx + 3;
                    const cellVal = row[colIdx] ?? '';
                    return (
                      <td key={colIdx} className="border-r border-slate-800/60 p-0.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          disabled={disabled}
                          value={String(cellVal)}
                          onChange={(e) => handleCellChange(rowIdx, colIdx, e.target.value)}
                          onPaste={(e) => handleCellPaste(e, rowIdx, colIdx)}
                          className="no-spinner w-full rounded bg-transparent px-1.5 py-1 text-right font-mono text-xs text-slate-200 outline-none focus:bg-slate-800 focus:ring-1 focus:ring-indigo-500"
                        />
                      </td>
                    );
                  })}

                  {/* 行削除 */}
                  <td className="px-1 text-center">
                    <button
                      type="button"
                      disabled={disabled || tableData.rows.length <= 1}
                      onClick={() => handleDeleteRow(rowIdx)}
                      title="行を削除"
                      className="rounded p-1 text-slate-600 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-400 disabled:pointer-events-none"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </aside>
  );
}
