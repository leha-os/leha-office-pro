// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { literalSearch } from '../shared/textSearch';
import { createEmptySheet, parseCellAddress, toCellAddress, type FormulaScalar, type SheetData, type WorkbookData } from './types';

export function searchSheet(sheet: SheetData, query: string, matchCase: boolean) {
  const pattern = literalSearch(query, matchCase);
  if (!pattern) return [];
  return Object.entries(sheet.cells).flatMap(([address, cell]) => {
    const position = parseCellAddress(address);
    if (!position || cell.raw.search(pattern) < 0) return [];
    return [{ address, raw: cell.raw, ...position, editable: !cell.raw.startsWith('=') && !(sheet.protected && cell.locked) }];
  }).sort((a, b) => a.row - b.row || a.col - b.col);
}

export function replaceSheetText(sheet: SheetData, query: string, replacement: string, matchCase: boolean) {
  const pattern = literalSearch(query, matchCase);
  if (!pattern) return { sheet, replaced: 0 };
  if (replacement.startsWith('=')) throw new Error('Nhập nội dung thay thế không bắt đầu bằng dấu =.');
  const cells = { ...sheet.cells };
  let replaced = 0;
  for (const match of searchSheet(sheet, query, matchCase)) {
    if (!match.editable) continue;
    const raw = match.raw.replace(pattern, () => replacement);
    if (raw === match.raw || raw.startsWith('=')) continue;
    cells[match.address] = { ...cells[match.address], raw };
    replaced++;
  }
  return { sheet: { ...sheet, cells }, replaced };
}

export function extractFilteredRows(
  workbook: WorkbookData, sheet: SheetData, values: Record<string, FormulaScalar>,
  col: number, query: string, exact: boolean,
) {
  const search = query.trim().toLocaleLowerCase('vi');
  if (!search) throw new Error('Nhập giá trị cần lọc.');
  const used = Object.entries(sheet.cells).flatMap(([address, cell]) => {
    const position = parseCellAddress(address);
    return position && cell.raw !== '' ? [{ address, ...position, cell }] : [];
  });
  const rows = [...new Set(used.filter((cell) => cell.row > 0 && cell.col === col).filter((cell) => {
    const value = String(values[cell.address] ?? cell.cell.raw).trim().toLocaleLowerCase('vi');
    return exact ? value === search : value.includes(search);
  }).map((cell) => cell.row))].sort((a, b) => a - b);
  if (!rows.length) throw new Error('Không tìm thấy dòng phù hợp.');
  const selected = new Map([0, ...rows].map((row, index) => [row, index]));
  const occupied = new Set(workbook.sheets.map((item) => item.name.toLowerCase()));
  let name = 'Ket qua loc';
  for (let suffix = 2; occupied.has(name.toLowerCase()); suffix++) name = `Ket qua loc ${suffix}`;
  const result = createEmptySheet(name, Math.max(32, rows.length + 1), sheet.cols);
  result.colWidths = { ...sheet.colWidths };
  for (const { address, row, col: column, cell } of used) {
    const targetRow = selected.get(row);
    if (targetRow === undefined) continue;
    const raw = cell.raw.startsWith('=') ? String(values[address] ?? '') : cell.raw;
    result.cells[toCellAddress(targetRow, column)] = { raw, style: cell.style };
  }
  return { workbook: { ...workbook, sheets: [...workbook.sheets, result], activeSheetId: result.id, updatedAt: new Date().toISOString() }, count: rows.length };
}
