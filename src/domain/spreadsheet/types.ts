// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0

export type CellFormatKind = 'general' | 'text' | 'number' | 'currency' | 'percent' | 'date';

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bg?: string;
  wrap?: boolean;
  fontSize?: number;
  border?: 'none' | 'all' | 'bottom' | 'top';
  format?: CellFormatKind;
  decimals?: number;
}

export interface SheetCell {
  raw: string; // Stored text or formula starting with '='
  value?: string | number | boolean | null; // Computed cached value
  style?: CellStyle;
  locked?: boolean;
  comment?: string;
}

export interface ConditionalRule {
  id: string;
  range: string; // e.g., "C2:C50"
  type: 'gt' | 'lt' | 'eq' | 'duplicate' | 'contains';
  threshold?: string;
  bgColor: string;
  textColor: string;
}

export interface ValidationRule {
  id: string;
  range: string;
  type: 'list' | 'number-range' | 'mst' | 'non-empty';
  values?: string[];
  min?: number;
  max?: number;
}

export interface SheetData {
  id: string;
  name: string;
  rows: number;
  cols: number;
  cells: Record<string, SheetCell>; // Key is e.g. "A1"
  colWidths: Record<number, number>;
  freezeRow?: number;
  freezeCol?: number;
  protected?: boolean;
  conditionalRules: ConditionalRule[];
  validationRules: ValidationRule[];
  printHeader?: string;
  printFooter?: string;
}

export interface NamedRange {
  name: string;
  sheetName: string;
  range: string; // e.g., "B2:B20"
}

export interface WorkbookData {
  id: string;
  title: string;
  fileName?: string;
  sheets: SheetData[];
  activeSheetId: string;
  namedRanges: NamedRange[];
  updatedAt: string;
}

export type FormulaScalar = string | number | boolean | null;
export type FormulaError = '#REF!' | '#DIV/0!' | '#VALUE!' | '#NAME?' | '#N/A' | '#NUM!' | '#CYCLE!' | '#ERROR!';

export function isFormulaError(v: unknown): v is FormulaError {
  return typeof v === 'string' && /^#(REF|DIV\/0|VALUE|NAME|N\/A|NUM|CYCLE|ERROR)[!?]?$/.test(v);
}

export function colIndexToLetter(index: number): string {
  let n = index;
  let result = '';
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function colLetterToIndex(letters: string): number {
  let col = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    col = col * 26 + (upper.charCodeAt(i) - 64);
  }
  return col - 1;
}

export function toCellAddress(row: number, col: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

export function parseCellAddress(addr: string): { row: number; col: number } | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(addr.trim());
  if (!m) return null;
  const col = colLetterToIndex(m[1]);
  const row = parseInt(m[2], 10) - 1;
  if (row < 0 || col < 0) return null;
  return { row, col };
}

export function expandRangeAddresses(range: string): string[] {
  const parts = range.split(':');
  if (parts.length === 1) {
    const p = parseCellAddress(parts[0]);
    return p ? [toCellAddress(p.row, p.col)] : [];
  }
  const a = parseCellAddress(parts[0]);
  const b = parseCellAddress(parts[1]);
  if (!a || !b) return [];
  const rMin = Math.min(a.row, b.row);
  const rMax = Math.max(a.row, b.row);
  const cMin = Math.min(a.col, b.col);
  const cMax = Math.max(a.col, b.col);
  const out: string[] = [];
  for (let r = rMin; r <= rMax; r++) {
    for (let c = cMin; c <= cMax; c++) {
      out.push(toCellAddress(r, c));
    }
  }
  return out;
}

export function createEmptySheet(name: string, rows = 50, cols = 16): SheetData {
  return {
    id: `sheet-${Math.random().toString(36).slice(2, 9)}`,
    name,
    rows,
    cols,
    cells: {},
    colWidths: {},
    freezeRow: 1,
    freezeCol: 0,
    protected: false,
    conditionalRules: [],
    validationRules: [],
  };
}
