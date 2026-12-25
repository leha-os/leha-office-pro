// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { validateVietnameseTaxCode, validateVietnameseCccd } from '../shared/vietnamese';
import {
  colIndexToLetter,
  expandRangeAddresses,
  toCellAddress,
  type ConditionalRule,
  type FormulaScalar,
  type SheetData,
} from './types';

export interface CellDiff {
  address: string;
  oldValue: string;
  newValue: string;
  kind: 'added' | 'removed' | 'changed';
}

export function diffSheets(baseSheet: SheetData, targetSheet: SheetData): CellDiff[] {
  const keys = new Set([...Object.keys(baseSheet.cells), ...Object.keys(targetSheet.cells)]);
  const diffs: CellDiff[] = [];

  for (const address of Array.from(keys).sort()) {
    const oldRaw = baseSheet.cells[address]?.raw ?? '';
    const newRaw = targetSheet.cells[address]?.raw ?? '';
    if (oldRaw === newRaw) continue;
    if (!oldRaw && newRaw) diffs.push({ address, oldValue: '', newValue: newRaw, kind: 'added' });
    else if (oldRaw && !newRaw) diffs.push({ address, oldValue: oldRaw, newValue: '', kind: 'removed' });
    else diffs.push({ address, oldValue: oldRaw, newValue: newRaw, kind: 'changed' });
  }
  return diffs;
}

export interface DataAnomaly {
  address: string;
  column: string;
  value: string;
  kind: 'duplicate' | 'missing' | 'invalid-mst' | 'invalid-cccd' | 'invalid-number';
  message: string;
}

export function scanSheetAnomalies(
  sheet: SheetData,
  computedValues: Record<string, FormulaScalar>,
  options: { checkColIndex?: number; mode: 'duplicate' | 'missing' | 'mst' | 'cccd' | 'number' }
): DataAnomaly[] {
  const anomalies: DataAnomaly[] = [];
  const col = options.checkColIndex ?? 0;
  const colLetter = colIndexToLetter(col);
  const seen = new Map<string, string>();

  for (let r = 1; r < sheet.rows; r++) {
    const addr = toCellAddress(r, col);
    const val = String(computedValues[addr] ?? sheet.cells[addr]?.raw ?? '').trim();

    if (options.mode === 'missing') {
      const hasAnyData = Array.from({ length: sheet.cols }, (_, c) => sheet.cells[toCellAddress(r, c)]?.raw ?? '').some(Boolean);
      if (hasAnyData && !val) {
        anomalies.push({ address: addr, column: colLetter, value: '', kind: 'missing', message: `Missing value in active row ${r + 1}` });
      }
    } else if (options.mode === 'duplicate' && val) {
      const k = val.toLowerCase();
      if (seen.has(k)) {
        anomalies.push({
          address: addr,
          column: colLetter,
          value: val,
          kind: 'duplicate',
          message: `Duplicate of ${seen.get(k)}`,
        });
      } else {
        seen.set(k, addr);
      }
    } else if (options.mode === 'mst' && val) {
      const res = validateVietnameseTaxCode(val);
      if (!res.valid) {
        anomalies.push({ address: addr, column: colLetter, value: val, kind: 'invalid-mst', message: res.reason ?? 'Invalid MST' });
      }
    } else if (options.mode === 'cccd' && val) {
      if (!validateVietnameseCccd(val)) {
        anomalies.push({ address: addr, column: colLetter, value: val, kind: 'invalid-cccd', message: 'Expected 12-digit CCCD' });
      }
    } else if (options.mode === 'number' && val) {
      if (!Number.isFinite(Number(val.replace(/,/g, '')))) {
        anomalies.push({ address: addr, column: colLetter, value: val, kind: 'invalid-number', message: 'Value is not numeric' });
      }
    }
  }
  return anomalies;
}

export type PivotAggregation = 'sum' | 'count' | 'avg' | 'min' | 'max';

export interface PivotResultRow {
  group: string;
  value: number;
  count: number;
}

export function buildPivotSummary(
  sheet: SheetData,
  computedValues: Record<string, FormulaScalar>,
  rowFieldCol: number,
  valueFieldCol: number,
  aggregation: PivotAggregation = 'sum'
): PivotResultRow[] {
  const buckets = new Map<string, number[]>();

  for (let r = 1; r < sheet.rows; r++) {
    const gAddr = toCellAddress(r, rowFieldCol);
    const vAddr = toCellAddress(r, valueFieldCol);
    const group = String(computedValues[gAddr] ?? sheet.cells[gAddr]?.raw ?? '').trim();
    if (!group) continue;
    const rawNum = computedValues[vAddr] ?? sheet.cells[vAddr]?.raw ?? 0;
    const n = typeof rawNum === 'number' ? rawNum : Number(String(rawNum).replace(/,/g, ''));
    const list = buckets.get(group) ?? [];
    list.push(Number.isFinite(n) ? n : 0);
    buckets.set(group, list);
  }

  return Array.from(buckets.entries())
    .map(([group, nums]) => {
      let value = 0;
      if (aggregation === 'sum') value = nums.reduce((a, b) => a + b, 0);
      else if (aggregation === 'count') value = nums.length;
      else if (aggregation === 'avg') value = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      else if (aggregation === 'min') value = Math.min(...nums);
      else if (aggregation === 'max') value = Math.max(...nums);
      return { group, value, count: nums.length };
    })
    .sort((a, b) => b.value - a.value);
}

export function evaluateConditionalStyle(
  address: string,
  value: FormulaScalar,
  rules: ConditionalRule[],
  rangeDuplicates: Map<string, Set<string>>
): { backgroundColor?: string; color?: string } | null {
  for (const rule of rules) {
    const addresses = expandRangeAddresses(rule.range);
    if (!addresses.includes(address)) continue;

    if (rule.type === 'duplicate') {
      const dups = rangeDuplicates.get(rule.id);
      if (dups && dups.has(String(value ?? '').toLowerCase()) && String(value ?? '') !== '') {
        return { backgroundColor: rule.bgColor, color: rule.textColor };
      }
    } else if (rule.type === 'contains' && rule.threshold) {
      if (String(value ?? '').toLowerCase().includes(rule.threshold.toLowerCase())) {
        return { backgroundColor: rule.bgColor, color: rule.textColor };
      }
    } else {
      const numVal = typeof value === 'number' ? value : Number(value);
      const thr = Number(rule.threshold ?? '');
      if (Number.isFinite(numVal) && Number.isFinite(thr)) {
        if (rule.type === 'gt' && numVal > thr) return { backgroundColor: rule.bgColor, color: rule.textColor };
        if (rule.type === 'lt' && numVal < thr) return { backgroundColor: rule.bgColor, color: rule.textColor };
        if (rule.type === 'eq' && numVal === thr) return { backgroundColor: rule.bgColor, color: rule.textColor };
      }
    }
  }
  return null;
}

export function joinRecordTables(
  leftRows: Record<string, string>[],
  rightRows: Record<string, string>[],
  leftKey: string,
  rightKey: string,
  rightPrefix = 'joined_'
): Record<string, string>[] {
  const index = new Map<string, Record<string, string>>();
  for (const r of rightRows) {
    const key = (r[rightKey] ?? '').trim().toLowerCase();
    if (key) index.set(key, r);
  }
  return leftRows.map((row) => {
    const key = (row[leftKey] ?? '').trim().toLowerCase();
    const match = index.get(key);
    const merged: Record<string, string> = { ...row };
    if (match) {
      for (const [k, v] of Object.entries(match)) {
        if (k === rightKey) continue;
        merged[k in merged ? `${rightPrefix}${k}` : k] = v;
      }
    }
    return merged;
  });
}
