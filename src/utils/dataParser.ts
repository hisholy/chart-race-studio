import { DEFAULT_COLOR_PALETTE, makeBadgeIcon } from '../data/sampleDatasets';
import type { TableData } from '../types';

/**
 * 数値変換（ブランク・無効値は null、有効数値（0 を含む）は number を返す）
 */
export function parseOptionalNumeric(val: string | number | undefined | null): number | null {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (val == null) return null;
  const cleaned = String(val).trim().replace(/,/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * 数値変換（カンマ区切り・全角スペース・空白などを安全に吸収、ブランクは 0）
 */
export function toNumeric(val: string | number | undefined): number {
  return parseOptionalNumeric(val) ?? 0;
}

/**
 * 数値の表示用フォーマット
 */
export function formatValue(
  val: number,
  prefix = '',
  suffix = '',
  decimals = 0
): string {
  const safeDecimals = Math.max(0, Math.min(4, Math.floor(decimals)));
  const factor = Math.pow(10, safeDecimals);
  const rounded = Math.round(val * factor) / factor;
  const absFormatted = Math.abs(rounded).toLocaleString('en-US', {
    minimumFractionDigits: safeDecimals,
    maximumFractionDigits: safeDecimals,
  });
  const sign = rounded < 0 ? '-' : '';
  return `${sign}${prefix}${absFormatted}${suffix}`;
}

/**
 * CSV / TSV テキストを行×列の2次元文字列配列へパースする
 */
export function parseDelimitedText(text: string): string[][] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  // 1行目にタブが含まれていればTSVとして処理
  const firstLine = normalized.split('\n')[0] ?? '';
  if (firstLine.includes('\t')) {
    return normalized
      .split('\n')
      .filter((line) => line.length > 0)
      .map((line) => line.split('\t').map((cell) => cell.trim()));
  }

  // RFC4180 簡易準拠 CSV パーサ
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\n') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

function normalizeColor(raw: string | undefined, rowIndex: number): string {
  const trimmed = (raw ?? '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed) || /^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    return trimmed;
  }
  return DEFAULT_COLOR_PALETTE[rowIndex % DEFAULT_COLOR_PALETTE.length];
}

/**
 * CSV/TSV ファイル内容を TableData 形式にインポートする
 */
export function importDelimitedFile(text: string): TableData {
  const grid = parseDelimitedText(text);
  if (grid.length === 0) {
    throw new Error('有効なデータ行が見つかりませんでした。');
  }

  const rawHeader = grid[0];
  const maxCols = Math.max(4, ...grid.map((r) => r.length));
  const columns: string[] = [];

  for (let c = 0; c < maxCols; c++) {
    if (c === 0) columns.push(rawHeader[0] || '名前');
    else if (c === 1) columns.push(rawHeader[1] || 'カラー');
    else if (c === 2) columns.push(rawHeader[2] || 'アイコンURL');
    else columns.push(rawHeader[c] || `時点${c - 2}`);
  }

  const rows: (string | number)[][] = grid.slice(1).map((rawRow, rIdx) => {
    const name = rawRow[0] || `項目 ${rIdx + 1}`;
    const color = normalizeColor(rawRow[1], rIdx);
    const iconUrl = rawRow[2] || makeBadgeIcon(name.slice(0, 2), color);
    const row: (string | number)[] = [name, color, iconUrl];
    for (let c = 3; c < columns.length; c++) {
      const parsed = parseOptionalNumeric(rawRow[c]);
      row.push(parsed === null ? '' : parsed);
    }
    return row;
  });

  if (rows.length === 0) {
    rows.push(['項目 1', DEFAULT_COLOR_PALETTE[0], makeBadgeIcon('1', DEFAULT_COLOR_PALETTE[0]), 0]);
  }

  return { columns, rows };
}

/**
 * Excel/スプレッドシートからのセル範囲ペーストをテーブルに反映する
 * startRow === -1 の場合はヘッダー行からのペーストとして扱う
 */
export function applyPasteToTable(
  table: TableData,
  startRow: number,
  startCol: number,
  clipboardText: string
): TableData {
  const pasted = parseDelimitedText(clipboardText);
  if (pasted.length === 0) return table;

  const maxPastedCols = Math.max(...pasted.map((r) => r.length));
  const neededCols = Math.max(table.columns.length, startCol + maxPastedCols);
  const newColumns = [...table.columns];

  // 列が足りない場合は時系列列として拡張
  while (newColumns.length < neededCols) {
    const prevCol = newColumns[newColumns.length - 1];
    const prevNum = Number(prevCol);
    if (Number.isInteger(prevNum) && prevCol.trim() !== '') {
      newColumns.push(String(prevNum + 1));
    } else {
      newColumns.push(`時点${newColumns.length - 2}`);
    }
  }

  const newRows = table.rows.map((r) => {
    const copy = [...r];
    while (copy.length < neededCols) copy.push('');
    return copy;
  });

  if (startRow === -1) {
    // 1行目をヘッダーへ反映
    const headerSlice = pasted[0];
    for (let dc = 0; dc < headerSlice.length; dc++) {
      if (headerSlice[dc]) {
        newColumns[startCol + dc] = headerSlice[dc];
      }
    }
    // 2行目以降があればデータ行へ展開
    for (let dr = 1; dr < pasted.length; dr++) {
      const targetRow = dr - 1;
      while (newRows.length <= targetRow) {
        const idx = newRows.length;
        const color = DEFAULT_COLOR_PALETTE[idx % DEFAULT_COLOR_PALETTE.length];
        const blank: (string | number)[] = [
          `項目 ${idx + 1}`,
          color,
          makeBadgeIcon(String(idx + 1), color),
        ];
        while (blank.length < neededCols) blank.push('');
        newRows.push(blank);
      }
      for (let dc = 0; dc < pasted[dr].length; dc++) {
        const colIdx = startCol + dc;
        const rawVal = pasted[dr][dc];
        if (colIdx === 1) {
          newRows[targetRow][colIdx] = normalizeColor(rawVal, targetRow);
        } else if (colIdx >= 3) {
          const parsed = parseOptionalNumeric(rawVal);
          newRows[targetRow][colIdx] = parsed === null ? '' : parsed;
        } else {
          newRows[targetRow][colIdx] = rawVal;
        }
      }
    }
  } else {
    for (let dr = 0; dr < pasted.length; dr++) {
      const targetRow = startRow + dr;
      while (newRows.length <= targetRow) {
        const idx = newRows.length;
        const color = DEFAULT_COLOR_PALETTE[idx % DEFAULT_COLOR_PALETTE.length];
        const blank: (string | number)[] = [
          `項目 ${idx + 1}`,
          color,
          makeBadgeIcon(String(idx + 1), color),
        ];
        while (blank.length < neededCols) blank.push('');
        newRows.push(blank);
      }
      for (let dc = 0; dc < pasted[dr].length; dc++) {
        const colIdx = startCol + dc;
        const rawVal = pasted[dr][dc];
        if (colIdx === 1) {
          newRows[targetRow][colIdx] = normalizeColor(rawVal, targetRow);
        } else if (colIdx >= 3) {
          const parsed = parseOptionalNumeric(rawVal);
          newRows[targetRow][colIdx] = parsed === null ? '' : parsed;
        } else {
          newRows[targetRow][colIdx] = rawVal;
        }
      }
    }
  }

  return { columns: newColumns, rows: newRows };
}
