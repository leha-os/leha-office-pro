// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { isProtectedIdentifier } from '../shared/types';
import { numberToEnglishWords, numberToVietnameseWords } from '../shared/vietnamese';
import {
  colLetterToIndex,
  isFormulaError,
  parseCellAddress,
  toCellAddress,
  type FormulaError,
  type FormulaScalar,
  type WorkbookData,
} from './types';

type EvalValue = FormulaScalar | FormulaScalar[] | FormulaScalar[][];

type TokenType =
  | 'number'
  | 'string'
  | 'bool'
  | 'ident'
  | 'ref'
  | 'sheetref'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'colon'
  | 'percent'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = expr.length;

  while (i < n) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '"') {
      let s = '';
      i += 1;
      while (i < n) {
        if (expr[i] === '"' && expr[i + 1] === '"') {
          s += '"';
          i += 2;
        } else if (expr[i] === '"') {
          i += 1;
          break;
        } else {
          s += expr[i++];
        }
      }
      tokens.push({ type: 'string', value: s });
      continue;
    }
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(expr[i + 1] ?? ''))) {
      let num = '';
      while (i < n && /[\d.]/.test(expr[i])) num += expr[i++];
      tokens.push({ type: 'number', value: num });
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch });
      i += 1;
      continue;
    }
    if (ch === ',' || ch === ';') {
      tokens.push({ type: 'comma', value: ',' });
      i += 1;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon', value: ch });
      i += 1;
      continue;
    }
    if (ch === '%') {
      tokens.push({ type: 'percent', value: ch });
      i += 1;
      continue;
    }
    if ('+-*/^&'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '<' || ch === '>' || ch === '=') {
      const two = expr.slice(i, i + 2);
      if (two === '<=' || two === '>=' || two === '<>') {
        tokens.push({ type: 'op', value: two });
        i += 2;
      } else {
        tokens.push({ type: 'op', value: ch });
        i += 1;
      }
      continue;
    }
    // Quoted sheet name e.g. 'Bang luong'!A1
    if (ch === "'") {
      let sheet = '';
      i += 1;
      while (i < n && expr[i] !== "'") sheet += expr[i++];
      if (expr[i] === "'") i += 1;
      if (expr[i] === '!') {
        i += 1;
        let ref = '';
        while (i < n && /[\$A-Za-z0-9]/.test(expr[i])) ref += expr[i++];
        tokens.push({ type: 'sheetref', value: `${sheet}!${ref}` });
        continue;
      }
      tokens.push({ type: 'string', value: sheet });
      continue;
    }
    if (/[\$A-Za-z_]/.test(ch)) {
      let id = '';
      while (i < n && /[\$A-Za-z0-9_.]/.test(expr[i])) id += expr[i++];
      if (expr[i] === '!') {
        i += 1;
        let ref = '';
        while (i < n && /[\$A-Za-z0-9]/.test(expr[i])) ref += expr[i++];
        tokens.push({ type: 'sheetref', value: `${id}!${ref}` });
        continue;
      }
      const upper = id.toUpperCase();
      if (upper === 'TRUE' || upper === 'FALSE') {
        tokens.push({ type: 'bool', value: upper });
      } else if (/^\$?[A-Za-z]{1,3}\$?\d+$/.test(id)) {
        tokens.push({ type: 'ref', value: id.replace(/\$/g, '').toUpperCase() });
      } else {
        tokens.push({ type: 'ident', value: upper });
      }
      continue;
    }
    throw new Error(`Unexpected token '${ch}'`);
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

function toNum(v: EvalValue): number {
  if (Array.isArray(v)) return toNum(flatten(v)[0] ?? 0);
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v === null || v === '') return 0;
  const n = Number(v.replace(/,/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

function toStr(v: EvalValue): string {
  if (Array.isArray(v)) return toStr(flatten(v)[0] ?? '');
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return String(v);
}

function toBool(v: EvalValue): boolean {
  if (Array.isArray(v)) return toBool(flatten(v)[0] ?? false);
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (v === null || v === '') return false;
  return v.toUpperCase() !== 'FALSE' && v !== '0';
}

function flatten(v: EvalValue): FormulaScalar[] {
  if (!Array.isArray(v)) return [v];
  const out: FormulaScalar[] = [];
  for (const item of v) {
    if (Array.isArray(item)) out.push(...item);
    else out.push(item);
  }
  return out;
}

function toMatrix(v: EvalValue): FormulaScalar[][] {
  if (!Array.isArray(v)) return [[v]];
  if (v.length === 0) return [[]];
  if (Array.isArray(v[0])) return v as FormulaScalar[][];
  return [v as FormulaScalar[]];
}

function matchCriteria(cellVal: FormulaScalar, criteria: FormulaScalar): boolean {
  if (typeof criteria === 'number') {
    const n = typeof cellVal === 'number' ? cellVal : Number(cellVal);
    return Number.isFinite(n) && n === criteria;
  }
  if (typeof criteria === 'boolean') {
    return toBool(cellVal) === criteria;
  }
  const c = (criteria ?? '').toString().trim();
  const opMatch = /^(<=|>=|<>|<|>|=)(.*)$/.exec(c);
  if (opMatch) {
    const op = opMatch[1];
    const rhsRaw = opMatch[2].trim();
    const rhsNum = Number(rhsRaw);
    const lhsNum = typeof cellVal === 'number' ? cellVal : Number(cellVal);
    const bothNum = rhsRaw !== '' && Number.isFinite(rhsNum) && cellVal !== '' && cellVal !== null && Number.isFinite(lhsNum);
    const a = bothNum ? lhsNum : toStr(cellVal).toLowerCase();
    const b = bothNum ? rhsNum : rhsRaw.toLowerCase();
    if (op === '=') return a === b;
    if (op === '<>') return a !== b;
    if (op === '<') return a < b;
    if (op === '<=') return a <= b;
    if (op === '>') return a > b;
    if (op === '>=') return a >= b;
  }
  if (c.includes('*') || c.includes('?')) {
    const pattern = '^' + c.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$';
    return new RegExp(pattern, 'i').test(toStr(cellVal));
  }
  return toStr(cellVal).toLowerCase() === c.toLowerCase();
}

function parseDateValue(v: EvalValue): Date | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') {
    // Excel serial date (epoch 1899-12-30)
    const ms = Math.round((v - 25569) * 86400 * 1000);
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const s = toStr(v).trim();
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (dmy) {
    const d = new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toExcelSerial(d: Date): number {
  return Math.floor(d.getTime() / 86400000) + 25569;
}

export interface AuditFormulaIssue {
  sheetName: string;
  address: string;
  formula: string;
  error: FormulaError;
  message: string;
}

export interface EvalContext {
  workbook: WorkbookData;
  currentSheetName: string;
  visiting: Set<string>;
  cache: Map<string, FormulaScalar>;
  issues: AuditFormulaIssue[];
}

export function evaluateWorkbook(workbook: WorkbookData): {
  values: Record<string, Record<string, FormulaScalar>>;
  issues: AuditFormulaIssue[];
} {
  const ctx: EvalContext = {
    workbook,
    currentSheetName: '',
    visiting: new Set(),
    cache: new Map(),
    issues: [],
  };
  const values: Record<string, Record<string, FormulaScalar>> = {};

  for (const sheet of workbook.sheets) {
    values[sheet.name] = {};
    for (const address of Object.keys(sheet.cells)) {
      const val = evalCell(ctx, sheet.name, address);
      values[sheet.name][address] = val;
    }
  }
  return { values, issues: ctx.issues };
}

export function evalCell(ctx: EvalContext, sheetName: string, address: string): FormulaScalar {
  const cleanAddr = address.replace(/\$/g, '').toUpperCase();
  const key = `${sheetName}!${cleanAddr}`;
  if (ctx.cache.has(key)) return ctx.cache.get(key) ?? null;

  const sheet = ctx.workbook.sheets.find((s) => s.name === sheetName);
  if (!sheet) return '#REF!';
  const cell = sheet.cells[cleanAddr];
  if (!cell || cell.raw === '') {
    ctx.cache.set(key, '');
    return '';
  }

  const raw = cell.raw;
  if (!raw.startsWith('=')) {
    const val = parseRawScalar(raw, cell.style?.format === 'text');
    ctx.cache.set(key, val);
    return val;
  }

  if (ctx.visiting.has(key)) {
    ctx.issues.push({
      sheetName,
      address: cleanAddr,
      formula: raw,
      error: '#CYCLE!',
      message: `Circular reference detected at ${sheetName}!${cleanAddr}`,
    });
    return '#CYCLE!';
  }

  ctx.visiting.add(key);
  const prevSheet = ctx.currentSheetName;
  ctx.currentSheetName = sheetName;

  let result: FormulaScalar;
  try {
    const res = evaluateExpression(raw.slice(1), ctx);
    result = Array.isArray(res) ? (flatten(res)[0] ?? '') : res;
    if (typeof result === 'number' && !Number.isFinite(result)) {
      result = '#DIV/0!';
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Formula syntax error';
    result = '#ERROR!';
    ctx.issues.push({ sheetName, address: cleanAddr, formula: raw, error: '#ERROR!', message: msg });
  } finally {
    ctx.visiting.delete(key);
    ctx.currentSheetName = prevSheet;
  }

  if (isFormulaError(result) && result !== '#CYCLE!' && result !== '#ERROR!') {
    ctx.issues.push({
      sheetName,
      address: cleanAddr,
      formula: raw,
      error: result,
      message: `Formula returned ${result}`,
    });
  }

  ctx.cache.set(key, result);
  return result;
}

function parseRawScalar(raw: string, forceText = false): FormulaScalar {
  if (forceText || isProtectedIdentifier(raw)) return raw;
  const trimmed = raw.trim();
  if (trimmed === '') return '';
  if (trimmed.toUpperCase() === 'TRUE') return true;
  if (trimmed.toUpperCase() === 'FALSE') return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : raw;
  }
  return raw;
}

export function evaluateExpression(expr: string, ctx: EvalContext): EvalValue {
  const tokens = tokenize(expr);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseRange(startSheet: string, startRef: string): EvalValue {
    if (peek().type === 'colon') {
      consume();
      const endTok = consume();
      const endAddrStr = endTok.type === 'sheetref' ? endTok.value.split('!')[1] : endTok.value;
      const a = parseCellAddress(startRef);
      const b = parseCellAddress(endAddrStr);
      if (!a || !b) return '#REF!';
      const rMin = Math.min(a.row, b.row);
      const rMax = Math.max(a.row, b.row);
      const cMin = Math.min(a.col, b.col);
      const cMax = Math.max(a.col, b.col);
      const matrix: FormulaScalar[][] = [];
      for (let r = rMin; r <= rMax; r++) {
        const row: FormulaScalar[] = [];
        for (let c = cMin; c <= cMax; c++) {
          row.push(evalCell(ctx, startSheet, toCellAddress(r, c)));
        }
        matrix.push(row);
      }
      return matrix;
    }
    return evalCell(ctx, startSheet, startRef);
  }

  function parseComparison(): EvalValue {
    let left = parseConcat();
    while (peek().type === 'op' && ['=', '<>', '<', '<=', '>', '>='].includes(peek().value)) {
      const op = consume().value;
      const right = parseConcat();
      const lv = Array.isArray(left) ? (flatten(left)[0] ?? '') : left;
      const rv = Array.isArray(right) ? (flatten(right)[0] ?? '') : right;
      const lnum = typeof lv === 'number' ? lv : Number(lv);
      const rnum = typeof rv === 'number' ? rv : Number(rv);
      const numeric = lv !== '' && rv !== '' && lv !== null && rv !== null && Number.isFinite(lnum) && Number.isFinite(rnum);
      const a = numeric ? lnum : toStr(lv).toLowerCase();
      const b = numeric ? rnum : toStr(rv).toLowerCase();
      if (op === '=') left = a === b;
      else if (op === '<>') left = a !== b;
      else if (op === '<') left = a < b;
      else if (op === '<=') left = a <= b;
      else if (op === '>') left = a > b;
      else left = a >= b;
    }
    return left;
  }

  function parseConcat(): EvalValue {
    let left = parseAddSub();
    while (peek().type === 'op' && peek().value === '&') {
      consume();
      const right = parseAddSub();
      left = toStr(left) + toStr(right);
    }
    return left;
  }

  function parseAddSub(): EvalValue {
    let left = parseMulDiv();
    while (peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMulDiv();
      if (isFormulaError(left)) return left;
      if (isFormulaError(right)) return right;
      const a = toNum(left);
      const b = toNum(right);
      if (Number.isNaN(a) || Number.isNaN(b)) return '#VALUE!';
      left = op === '+' ? a + b : a - b;
    }
    return left;
  }

  function parseMulDiv(): EvalValue {
    let left = parsePower();
    while (peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parsePower();
      if (isFormulaError(left)) return left;
      if (isFormulaError(right)) return right;
      const a = toNum(left);
      const b = toNum(right);
      if (Number.isNaN(a) || Number.isNaN(b)) return '#VALUE!';
      if (op === '/') {
        if (b === 0) return '#DIV/0!';
        left = a / b;
      } else {
        left = a * b;
      }
    }
    return left;
  }

  function parsePower(): EvalValue {
    let left = parseUnary();
    while (peek().type === 'op' && peek().value === '^') {
      consume();
      const right = parseUnary();
      const a = toNum(left);
      const b = toNum(right);
      if (Number.isNaN(a) || Number.isNaN(b)) return '#VALUE!';
      left = Math.pow(a, b);
    }
    return left;
  }

  function parseUnary(): EvalValue {
    if (peek().type === 'op' && (peek().value === '-' || peek().value === '+')) {
      const op = consume().value;
      const val = parseUnary();
      const n = toNum(val);
      if (Number.isNaN(n)) return '#VALUE!';
      return op === '-' ? -n : n;
    }
    return parsePercent();
  }

  function parsePercent(): EvalValue {
    let val = parsePrimary();
    while (peek().type === 'percent') {
      consume();
      const n = toNum(val);
      if (Number.isNaN(n)) return '#VALUE!';
      val = n / 100;
    }
    return val;
  }

  function parsePrimary(): EvalValue {
    const tok = peek();
    if (tok.type === 'number') {
      consume();
      return Number(tok.value);
    }
    if (tok.type === 'string') {
      consume();
      return tok.value;
    }
    if (tok.type === 'bool') {
      consume();
      return tok.value === 'TRUE';
    }
    if (tok.type === 'lparen') {
      consume();
      const inner = parseComparison();
      if (peek().type === 'rparen') consume();
      return inner;
    }
    if (tok.type === 'ref') {
      consume();
      return parseRange(ctx.currentSheetName, tok.value);
    }
    if (tok.type === 'sheetref') {
      consume();
      const [sheetPart, refPart] = tok.value.split('!');
      return parseRange(sheetPart, refPart.replace(/\$/g, '').toUpperCase());
    }
    if (tok.type === 'ident') {
      consume();
      const name = tok.value;
      if (peek().type === 'lparen') {
        consume();
        const args: EvalValue[] = [];
        if (peek().type !== 'rparen') {
          args.push(parseComparison());
          while (peek().type === 'comma') {
            consume();
            args.push(parseComparison());
          }
        }
        if (peek().type === 'rparen') consume();
        return callFunction(name, args, ctx);
      }
      // Named range lookup
      const named = ctx.workbook.namedRanges.find((nr) => nr.name.toUpperCase() === name);
      if (named) {
        const [startRef, endRef] = named.range.split(':');
        if (!endRef) return evalCell(ctx, named.sheetName, startRef);
        const a = parseCellAddress(startRef);
        const b = parseCellAddress(endRef);
        if (!a || !b) return '#REF!';
        const mat: FormulaScalar[][] = [];
        for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r++) {
          const row: FormulaScalar[] = [];
          for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c++) {
            row.push(evalCell(ctx, named.sheetName, toCellAddress(r, c)));
          }
          mat.push(row);
        }
        return mat;
      }
      return '#NAME?';
    }
    return '#ERROR!';
  }

  return parseComparison();
}

function numericList(args: EvalValue[]): number[] {
  const out: number[] = [];
  for (const arg of args) {
    for (const v of flatten(arg)) {
      if (typeof v === 'number' && Number.isFinite(v)) out.push(v);
      else if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) out.push(Number(v));
    }
  }
  return out;
}

function computeIrr(cashFlows: number[], guess = 0.1): number {
  let rate = guess;
  for (let i = 0; i < 100; i++) {
    let npv = 0;
    let dnpv = 0;
    for (let t = 0; t < cashFlows.length; t++) {
      const denom = Math.pow(1 + rate, t);
      npv += cashFlows[t] / denom;
      if (t > 0) dnpv -= (t * cashFlows[t]) / Math.pow(1 + rate, t + 1);
    }
    if (Math.abs(dnpv) < 1e-12) break;
    const next = rate - npv / dnpv;
    if (Math.abs(next - rate) < 1e-8) return next;
    rate = next;
  }
  return NaN;
}

function callFunction(name: string, args: EvalValue[], _ctx: EvalContext): EvalValue {
  switch (name) {
    case 'SUM':
      return numericList(args).reduce((a, b) => a + b, 0);
    case 'AVERAGE': {
      const nums = numericList(args);
      return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : '#DIV/0!';
    }
    case 'MIN': {
      const nums = numericList(args);
      return nums.length ? Math.min(...nums) : 0;
    }
    case 'MAX': {
      const nums = numericList(args);
      return nums.length ? Math.max(...nums) : 0;
    }
    case 'MEDIAN': {
      const nums = numericList(args).sort((a, b) => a - b);
      if (!nums.length) return '#NUM!';
      const mid = Math.floor(nums.length / 2);
      return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
    }
    case 'PRODUCT': {
      const nums = numericList(args);
      return nums.length ? nums.reduce((a, b) => a * b, 1) : 0;
    }
    case 'COUNT':
      return numericList(args).length;
    case 'COUNTA':
      return args.flatMap(flatten).filter((v) => v !== null && v !== undefined && v !== '').length;
    case 'COUNTBLANK':
      return args.flatMap(flatten).filter((v) => v === null || v === undefined || v === '').length;
    case 'COUNTIF': {
      const range = flatten(args[0] ?? []);
      const crit = Array.isArray(args[1]) ? (flatten(args[1])[0] ?? '') : (args[1] ?? '');
      return range.filter((v) => matchCriteria(v, crit)).length;
    }
    case 'COUNTIFS': {
      if (args.length < 2 || args.length % 2 !== 0) return '#VALUE!';
      const pairs: Array<[FormulaScalar[], FormulaScalar]> = [];
      for (let i = 0; i < args.length; i += 2) {
        const range = flatten(args[i]);
        const rawCrit = args[i + 1];
        const crit: FormulaScalar = Array.isArray(rawCrit) ? (flatten(rawCrit)[0] ?? '') : rawCrit;
        pairs.push([range, crit]);
      }
      const len = pairs[0][0].length;
      let count = 0;
      for (let idx = 0; idx < len; idx++) {
        if (pairs.every(([r, c]) => matchCriteria(r[idx] ?? '', c))) count += 1;
      }
      return count;
    }
    case 'SUMIF': {
      const range = flatten(args[0] ?? []);
      const crit = Array.isArray(args[1]) ? (flatten(args[1])[0] ?? '') : (args[1] ?? '');
      const sumRange = args[2] ? flatten(args[2]) : range;
      let total = 0;
      for (let i = 0; i < range.length; i++) {
        if (matchCriteria(range[i], crit)) {
          const n = toNum(sumRange[i] ?? 0);
          if (Number.isFinite(n)) total += n;
        }
      }
      return total;
    }
    case 'SUMIFS': {
      if (args.length < 3 || args.length % 2 === 0) return '#VALUE!';
      const sumRange = flatten(args[0]);
      const pairs: Array<[FormulaScalar[], FormulaScalar]> = [];
      for (let i = 1; i < args.length; i += 2) {
        const range = flatten(args[i]);
        const rawCrit = args[i + 1];
        const crit: FormulaScalar = Array.isArray(rawCrit) ? (flatten(rawCrit)[0] ?? '') : rawCrit;
        pairs.push([range, crit]);
      }
      let total = 0;
      for (let idx = 0; idx < sumRange.length; idx++) {
        if (pairs.every(([r, c]) => matchCriteria(r[idx] ?? '', c))) {
          const n = toNum(sumRange[idx] ?? 0);
          if (Number.isFinite(n)) total += n;
        }
      }
      return total;
    }
    case 'AVERAGEIF': {
      const range = flatten(args[0] ?? []);
      const crit = Array.isArray(args[1]) ? (flatten(args[1])[0] ?? '') : (args[1] ?? '');
      const avgRange = args[2] ? flatten(args[2]) : range;
      let sum = 0;
      let count = 0;
      for (let i = 0; i < range.length; i++) {
        if (matchCriteria(range[i], crit)) {
          const n = toNum(avgRange[i] ?? NaN);
          if (Number.isFinite(n)) {
            sum += n;
            count += 1;
          }
        }
      }
      return count ? sum / count : '#DIV/0!';
    }
    case 'AVERAGEIFS': {
      if (args.length < 3 || args.length % 2 === 0) return '#VALUE!';
      const avgRange = flatten(args[0]);
      const pairs: Array<[FormulaScalar[], FormulaScalar]> = [];
      for (let i = 1; i < args.length; i += 2) {
        const range = flatten(args[i]);
        const rawCrit = args[i + 1];
        const crit: FormulaScalar = Array.isArray(rawCrit) ? (flatten(rawCrit)[0] ?? '') : rawCrit;
        pairs.push([range, crit]);
      }
      let sum = 0;
      let count = 0;
      for (let idx = 0; idx < avgRange.length; idx++) {
        if (pairs.every(([r, c]) => matchCriteria(r[idx] ?? '', c))) {
          const n = toNum(avgRange[idx] ?? NaN);
          if (Number.isFinite(n)) {
            sum += n;
            count += 1;
          }
        }
      }
      return count ? sum / count : '#DIV/0!';
    }
    case 'RANK': {
      const val = toNum(args[0]);
      const list = numericList([args[1] ?? []]).sort((a, b) => (toNum(args[2] ?? 0) === 0 ? b - a : a - b));
      const idx = list.indexOf(val);
      return idx >= 0 ? idx + 1 : '#N/A';
    }
    case 'SUBTOTAL': {
      const code = toNum(args[0]);
      const rest = args.slice(1);
      if (code === 1 || code === 101) return callFunction('AVERAGE', rest, _ctx);
      if (code === 2 || code === 102) return callFunction('COUNT', rest, _ctx);
      if (code === 3 || code === 103) return callFunction('COUNTA', rest, _ctx);
      if (code === 4 || code === 104) return callFunction('MAX', rest, _ctx);
      if (code === 5 || code === 105) return callFunction('MIN', rest, _ctx);
      if (code === 9 || code === 109) return callFunction('SUM', rest, _ctx);
      return '#VALUE!';
    }
    case 'ROUND': {
      const n = toNum(args[0]);
      const d = Math.trunc(toNum(args[1] ?? 0));
      const f = Math.pow(10, d);
      return Math.round(n * f) / f;
    }
    case 'ROUNDUP': {
      const n = toNum(args[0]);
      const d = Math.trunc(toNum(args[1] ?? 0));
      const f = Math.pow(10, d);
      return (n >= 0 ? Math.ceil(n * f - 1e-12) : Math.floor(n * f + 1e-12)) / f;
    }
    case 'ROUNDDOWN': {
      const n = toNum(args[0]);
      const d = Math.trunc(toNum(args[1] ?? 0));
      const f = Math.pow(10, d);
      return Math.trunc(n * f) / f;
    }
    case 'INT':
      return Math.floor(toNum(args[0]));
    case 'ABS':
      return Math.abs(toNum(args[0]));
    case 'MOD': {
      const d = toNum(args[1]);
      return d === 0 ? '#DIV/0!' : toNum(args[0]) % d;
    }
    case 'POWER':
      return Math.pow(toNum(args[0]), toNum(args[1]));
    case 'SQRT': {
      const n = toNum(args[0]);
      return n < 0 ? '#NUM!' : Math.sqrt(n);
    }
    case 'IF':
      return toBool(args[0]) ? (args[1] ?? true) : (args[2] ?? false);
    case 'IFS': {
      for (let i = 0; i < args.length - 1; i += 2) {
        if (toBool(args[i])) return args[i + 1];
      }
      return '#N/A';
    }
    case 'AND':
      return args.flatMap(flatten).every((v) => toBool(v));
    case 'OR':
      return args.flatMap(flatten).some((v) => toBool(v));
    case 'NOT':
      return !toBool(args[0]);
    case 'IFERROR': {
      const v = Array.isArray(args[0]) ? (flatten(args[0])[0] ?? '') : args[0];
      return isFormulaError(v) ? (args[1] ?? '') : args[0];
    }
    case 'IFNA': {
      const v = Array.isArray(args[0]) ? (flatten(args[0])[0] ?? '') : args[0];
      return v === '#N/A' ? (args[1] ?? '') : args[0];
    }
    case 'SWITCH': {
      const target = toStr(args[0]).toLowerCase();
      for (let i = 1; i < args.length - 1; i += 2) {
        if (toStr(args[i]).toLowerCase() === target) return args[i + 1];
      }
      return args.length % 2 === 0 ? args[args.length - 1] : '#N/A';
    }
    case 'ISBLANK': {
      const v = Array.isArray(args[0]) ? flatten(args[0])[0] : args[0];
      return v === null || v === undefined || v === '';
    }
    case 'ISNUMBER': {
      const v = Array.isArray(args[0]) ? flatten(args[0])[0] : args[0];
      return typeof v === 'number' && Number.isFinite(v);
    }
    case 'ISTEXT': {
      const v = Array.isArray(args[0]) ? flatten(args[0])[0] : args[0];
      return typeof v === 'string' && !isFormulaError(v);
    }
    case 'CHOOSE': {
      const idx = Math.trunc(toNum(args[0]));
      return idx >= 1 && idx < args.length ? args[idx] : '#VALUE!';
    }
    case 'VLOOKUP': {
      const lookup = toStr(args[0]).toLowerCase();
      const mat = toMatrix(args[1]);
      const colIdx = Math.trunc(toNum(args[2])) - 1;
      const exact = args[3] === undefined ? false : !toBool(args[3]);
      if (colIdx < 0) return '#VALUE!';
      for (const row of mat) {
        if (colIdx >= row.length) return '#REF!';
        if (exact && toStr(row[0]).toLowerCase() === lookup) return row[colIdx] ?? '';
        if (!exact && toNum(row[0]) <= toNum(args[0])) {
          // handled below for sorted approx match
        }
      }
      if (!exact) {
        let best: FormulaScalar = '#N/A';
        const target = toNum(args[0]);
        for (const row of mat) {
          if (toNum(row[0]) <= target) best = row[colIdx] ?? '';
        }
        return best;
      }
      return '#N/A';
    }
    case 'HLOOKUP': {
      const lookup = toStr(args[0]).toLowerCase();
      const mat = toMatrix(args[1]);
      const rowIdx = Math.trunc(toNum(args[2])) - 1;
      if (!mat.length || rowIdx < 0 || rowIdx >= mat.length) return '#REF!';
      const colIdx = mat[0].findIndex((v) => toStr(v).toLowerCase() === lookup);
      return colIdx >= 0 ? (mat[rowIdx][colIdx] ?? '') : '#N/A';
    }
    case 'XLOOKUP': {
      const lookup = toStr(args[0]).toLowerCase();
      const lookupArr = flatten(args[1]);
      const returnArr = flatten(args[2]);
      const notFound = args[3] ?? '#N/A';
      const idx = lookupArr.findIndex((v) => toStr(v).toLowerCase() === lookup);
      return idx >= 0 ? (returnArr[idx] ?? '') : notFound;
    }
    case 'INDEX': {
      const mat = toMatrix(args[0]);
      const r = Math.trunc(toNum(args[1] ?? 1)) - 1;
      const c = Math.trunc(toNum(args[2] ?? 1)) - 1;
      if (r < 0 || r >= mat.length || c < 0 || c >= (mat[r]?.length ?? 0)) return '#REF!';
      return mat[r][c] ?? '';
    }
    case 'MATCH': {
      const target = args[0];
      const arr = flatten(args[1]);
      const matchType = args[2] === undefined ? 1 : Math.trunc(toNum(args[2]));
      if (matchType === 0) {
        const idx = arr.findIndex((v) => matchCriteria(v, Array.isArray(target) ? (flatten(target)[0] ?? '') : target));
        return idx >= 0 ? idx + 1 : '#N/A';
      }
      const numTarget = toNum(target);
      let best = -1;
      for (let i = 0; i < arr.length; i++) {
        const val = toNum(arr[i]);
        if (matchType > 0 && val <= numTarget) best = i;
        if (matchType < 0 && val >= numTarget) best = i;
      }
      return best >= 0 ? best + 1 : '#N/A';
    }
    case 'UNIQUE': {
      const items = flatten(args[0] ?? []);
      const seen = new Set<string>();
      const out: FormulaScalar[] = [];
      for (const item of items) {
        const k = toStr(item);
        if (!seen.has(k) && k !== '') {
          seen.add(k);
          out.push(item);
        }
      }
      return out.join(', ');
    }
    case 'FILTER': {
      const values = flatten(args[0] ?? []);
      const mask = flatten(args[1] ?? []);
      const out = values.filter((_, idx) => toBool(mask[idx] ?? false));
      return out.length ? out.join(', ') : (args[2] ?? '#N/A');
    }
    case 'SORT': {
      const values = flatten(args[0] ?? []).filter((v) => v !== '' && v !== null);
      const order = args[2] !== undefined ? toNum(args[2]) : 1;
      values.sort((a, b) => {
        const an = Number(a);
        const bn = Number(b);
        if (Number.isFinite(an) && Number.isFinite(bn)) return (an - bn) * order;
        return toStr(a).localeCompare(toStr(b), 'vi') * order;
      });
      return values.join(', ');
    }
    case 'LEFT':
      return toStr(args[0]).slice(0, Math.max(0, Math.trunc(toNum(args[1] ?? 1))));
    case 'RIGHT': {
      const s = toStr(args[0]);
      const k = Math.max(0, Math.trunc(toNum(args[1] ?? 1)));
      return k === 0 ? '' : s.slice(-k);
    }
    case 'MID': {
      const s = toStr(args[0]);
      const start = Math.max(0, Math.trunc(toNum(args[1])) - 1);
      const count = Math.max(0, Math.trunc(toNum(args[2])));
      return s.slice(start, start + count);
    }
    case 'LEN':
      return toStr(args[0]).length;
    case 'TRIM':
      return toStr(args[0]).trim().replace(/\s+/g, ' ');
    case 'UPPER':
      return toStr(args[0]).toUpperCase();
    case 'LOWER':
      return toStr(args[0]).toLowerCase();
    case 'PROPER':
      return toStr(args[0]).replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    case 'CONCAT':
    case 'CONCATENATE':
      return args.flatMap(flatten).map(toStr).join('');
    case 'TEXTJOIN': {
      const delim = toStr(args[0]);
      const ignoreEmpty = toBool(args[1]);
      const parts = args.slice(2).flatMap(flatten).map(toStr);
      return (ignoreEmpty ? parts.filter((p) => p !== '') : parts).join(delim);
    }
    case 'SUBSTITUTE': {
      const text = toStr(args[0]);
      const oldText = toStr(args[1]);
      const newText = toStr(args[2]);
      return oldText ? text.split(oldText).join(newText) : text;
    }
    case 'REPLACE': {
      const text = toStr(args[0]);
      const start = Math.max(0, Math.trunc(toNum(args[1])) - 1);
      const count = Math.max(0, Math.trunc(toNum(args[2])));
      return text.slice(0, start) + toStr(args[3]) + text.slice(start + count);
    }
    case 'FIND': {
      const idx = toStr(args[1]).indexOf(toStr(args[0]), Math.max(0, Math.trunc(toNum(args[2] ?? 1)) - 1));
      return idx >= 0 ? idx + 1 : '#VALUE!';
    }
    case 'SEARCH': {
      const idx = toStr(args[1]).toLowerCase().indexOf(toStr(args[0]).toLowerCase(), Math.max(0, Math.trunc(toNum(args[2] ?? 1)) - 1));
      return idx >= 0 ? idx + 1 : '#VALUE!';
    }
    case 'VALUE': {
      const n = Number(toStr(args[0]).replace(/,/g, '').trim());
      return Number.isFinite(n) ? n : '#VALUE!';
    }
    case 'TEXT': {
      const val = toNum(args[0]);
      const fmt = toStr(args[1]);
      if (!Number.isFinite(val)) return toStr(args[0]);
      if (fmt.includes('%')) return `${(val * 100).toFixed(fmt.includes('.00') ? 2 : 0)}%`;
      if (fmt.includes('#,##0')) {
        const decMatch = /\.(0+)/.exec(fmt);
        return new Intl.NumberFormat('vi-VN', { minimumFractionDigits: decMatch ? decMatch[1].length : 0, maximumFractionDigits: decMatch ? decMatch[1].length : 0 }).format(val);
      }
      return String(val);
    }
    case 'TODAY': {
      const now = new Date();
      return toExcelSerial(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
    }
    case 'NOW':
      return toExcelSerial(new Date());
    case 'DATE':
      return toExcelSerial(new Date(Date.UTC(Math.trunc(toNum(args[0])), Math.trunc(toNum(args[1])) - 1, Math.trunc(toNum(args[2])))));
    case 'YEAR': {
      const d = parseDateValue(args[0]);
      return d ? d.getUTCFullYear() : '#VALUE!';
    }
    case 'MONTH': {
      const d = parseDateValue(args[0]);
      return d ? d.getUTCMonth() + 1 : '#VALUE!';
    }
    case 'DAY': {
      const d = parseDateValue(args[0]);
      return d ? d.getUTCDate() : '#VALUE!';
    }
    case 'WEEKDAY': {
      const d = parseDateValue(args[0]);
      return d ? d.getUTCDay() + 1 : '#VALUE!';
    }
    case 'EDATE': {
      const d = parseDateValue(args[0]);
      if (!d) return '#VALUE!';
      d.setUTCMonth(d.getUTCMonth() + Math.trunc(toNum(args[1])));
      return toExcelSerial(d);
    }
    case 'EOMONTH': {
      const d = parseDateValue(args[0]);
      if (!d) return '#VALUE!';
      return toExcelSerial(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + Math.trunc(toNum(args[1])) + 1, 0)));
    }
    case 'DATEDIF': {
      const a = parseDateValue(args[0]);
      const b = parseDateValue(args[1]);
      if (!a || !b) return '#VALUE!';
      const unit = toStr(args[2]).toUpperCase();
      const days = Math.floor((b.getTime() - a.getTime()) / 86400000);
      if (unit === 'D') return days;
      if (unit === 'M') return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
      if (unit === 'Y') return b.getUTCFullYear() - a.getUTCFullYear();
      return '#NUM!';
    }
    case 'NETWORKDAYS': {
      const a = parseDateValue(args[0]);
      const b = parseDateValue(args[1]);
      if (!a || !b) return '#VALUE!';
      let count = 0;
      const cur = new Date(a.getTime());
      while (cur <= b) {
        const dow = cur.getUTCDay();
        if (dow !== 0 && dow !== 6) count += 1;
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
      return count;
    }
    case 'PMT': {
      const rate = toNum(args[0]);
      const nper = toNum(args[1]);
      const pv = toNum(args[2]);
      const fv = toNum(args[3] ?? 0);
      if (nper === 0) return '#NUM!';
      if (rate === 0) return -(pv + fv) / nper;
      const pow = Math.pow(1 + rate, nper);
      return (-rate * (fv + pv * pow)) / (pow - 1);
    }
    case 'PV': {
      const rate = toNum(args[0]);
      const nper = toNum(args[1]);
      const pmt = toNum(args[2]);
      const fv = toNum(args[3] ?? 0);
      if (rate === 0) return -(pmt * nper + fv);
      const pow = Math.pow(1 + rate, nper);
      return -(pmt * (1 - 1 / pow) / rate + fv / pow);
    }
    case 'FV': {
      const rate = toNum(args[0]);
      const nper = toNum(args[1]);
      const pmt = toNum(args[2]);
      const pv = toNum(args[3] ?? 0);
      if (rate === 0) return -(pv + pmt * nper);
      const pow = Math.pow(1 + rate, nper);
      return -(pv * pow + pmt * ((pow - 1) / rate));
    }
    case 'NPV': {
      const rate = toNum(args[0]);
      const flows = numericList(args.slice(1));
      return flows.reduce((acc, cf, i) => acc + cf / Math.pow(1 + rate, i + 1), 0);
    }
    case 'IRR': {
      const flows = numericList(args);
      const irr = computeIrr(flows);
      return Number.isFinite(irr) ? irr : '#NUM!';
    }
    case 'SLN': {
      const cost = toNum(args[0]);
      const salvage = toNum(args[1]);
      const life = toNum(args[2]);
      return life === 0 ? '#DIV/0!' : (cost - salvage) / life;
    }
    case 'DB': {
      const cost = toNum(args[0]);
      const salvage = toNum(args[1]);
      const life = toNum(args[2]);
      const period = toNum(args[3]);
      if (cost <= 0 || life <= 0) return '#NUM!';
      const rate = Math.round((1 - Math.pow(salvage / cost, 1 / life)) * 1000) / 1000;
      let totalDep = 0;
      let dep = 0;
      for (let p = 1; p <= period; p++) {
        dep = (cost - totalDep) * rate;
        totalDep += dep;
      }
      return dep;
    }
    case 'VN_WORDS':
      return numberToVietnameseWords(toNum(args[0]), (toStr(args[1] ?? 'VND').toUpperCase() as 'VND' | 'USD' | 'EUR' | 'NONE') || 'VND');
    case 'EN_WORDS':
      return numberToEnglishWords(toNum(args[0]), (toStr(args[1] ?? 'VND').toUpperCase() as 'VND' | 'USD' | 'EUR' | 'NONE') || 'VND');
    case 'VAT_FROM_NET':
      return Math.round(toNum(args[0]) * toNum(args[1] ?? 0.1));
    case 'VAT_FROM_GROSS': {
      const gross = toNum(args[0]);
      const rate = toNum(args[1] ?? 0.1);
      return Math.round(gross - gross / (1 + rate));
    }
    case 'COLUMN':
      return colLetterToIndex(toStr(args[0] || 'A')) + 1;
    default:
      return '#NAME?';
  }
}

export const SUPPORTED_FORMULA_NAMES = [
  'SUM', 'AVERAGE', 'MIN', 'MAX', 'MEDIAN', 'PRODUCT', 'COUNT', 'COUNTA', 'COUNTBLANK',
  'COUNTIF', 'COUNTIFS', 'SUMIF', 'SUMIFS', 'AVERAGEIF', 'AVERAGEIFS', 'RANK', 'SUBTOTAL',
  'ROUND', 'ROUNDUP', 'ROUNDDOWN', 'INT', 'ABS', 'MOD', 'POWER', 'SQRT',
  'IF', 'IFS', 'AND', 'OR', 'NOT', 'IFERROR', 'IFNA', 'SWITCH', 'ISBLANK', 'ISNUMBER', 'ISTEXT', 'CHOOSE',
  'VLOOKUP', 'HLOOKUP', 'XLOOKUP', 'INDEX', 'MATCH', 'UNIQUE', 'FILTER', 'SORT',
  'LEFT', 'RIGHT', 'MID', 'LEN', 'TRIM', 'UPPER', 'LOWER', 'PROPER', 'CONCAT', 'CONCATENATE',
  'TEXTJOIN', 'SUBSTITUTE', 'REPLACE', 'FIND', 'SEARCH', 'VALUE', 'TEXT',
  'TODAY', 'NOW', 'DATE', 'YEAR', 'MONTH', 'DAY', 'WEEKDAY', 'EDATE', 'EOMONTH', 'DATEDIF', 'NETWORKDAYS',
  'PMT', 'PV', 'FV', 'NPV', 'IRR', 'SLN', 'DB',
  'VN_WORDS', 'EN_WORDS', 'VAT_FROM_NET', 'VAT_FROM_GROSS',
];
