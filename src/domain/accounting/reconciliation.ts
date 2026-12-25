// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { roundMoney } from '../shared/types';

export interface ReconciliationEntry {
  id: string;
  date: string; // YYYY-MM-DD
  reference: string;
  description: string;
  amount: number;
  taxCode?: string;
}

export interface ReconciliationMatch {
  left: ReconciliationEntry;
  right: ReconciliationEntry;
  matchType: 'exact' | 'suggested';
  amountDiff: number;
  dayDiff: number;
  reason: string;
}

export interface ReconciliationResult {
  exactMatches: ReconciliationMatch[];
  suggestedMatches: ReconciliationMatch[];
  onlyInLeft: ReconciliationEntry[];
  onlyInRight: ReconciliationEntry[];
  leftTotal: number;
  rightTotal: number;
  netVariance: number;
}

function diffDays(aIso: string, bIso: string): number {
  const ta = Date.parse(aIso);
  const tb = Date.parse(bIso);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 9999;
  return Math.round(Math.abs(ta - tb) / 86400000);
}

function normalizeDesc(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Reconciles two transaction lists (e.g., invoices vs ledger, bank vs cashbook),
 * clearly separating exact matches from proposed fuzzy matches.
 */
export function reconcileTransactions(
  leftList: ReconciliationEntry[],
  rightList: ReconciliationEntry[],
  options: { amountTolerance?: number; maxDayWindow?: number } = {}
): ReconciliationResult {
  const tolerance = options.amountTolerance ?? 1000;
  const maxDays = options.maxDayWindow ?? 7;

  const usedRight = new Set<string>();
  const matchedLeft = new Set<string>();
  const exactMatches: ReconciliationMatch[] = [];
  const suggestedMatches: ReconciliationMatch[] = [];

  // Pass 1: exact match on amount (<= 1 VND) + reference or taxCode or date
  for (const left of leftList) {
    const exact = rightList.find((r) => {
      if (usedRight.has(r.id)) return false;
      const amtOk = Math.abs(left.amount - r.amount) <= 1;
      if (!amtOk) return false;
      const refMatch = Boolean(left.reference && r.reference && left.reference.toLowerCase() === r.reference.toLowerCase());
      const mstMatch = Boolean(left.taxCode && r.taxCode && left.taxCode === r.taxCode && diffDays(left.date, r.date) <= 2);
      const dateDescMatch = diffDays(left.date, r.date) === 0 && normalizeDesc(left.description) === normalizeDesc(r.description);
      return refMatch || mstMatch || dateDescMatch;
    });
    if (exact) {
      usedRight.add(exact.id);
      matchedLeft.add(left.id);
      exactMatches.push({
        left,
        right: exact,
        matchType: 'exact',
        amountDiff: roundMoney(left.amount - exact.amount, 0),
        dayDiff: diffDays(left.date, exact.date),
        reason: 'Khớp chính xác số tiền và mã chứng từ / MST / mô tả',
      });
    }
  }

  // Pass 2: suggested match within tolerance & date window
  for (const left of leftList) {
    if (matchedLeft.has(left.id)) continue;
    const candidate = rightList.find((r) => {
      if (usedRight.has(r.id)) return false;
      const amtDiff = Math.abs(left.amount - r.amount);
      const days = diffDays(left.date, r.date);
      return amtDiff <= tolerance && days <= maxDays;
    });
    if (candidate) {
      usedRight.add(candidate.id);
      matchedLeft.add(left.id);
      suggestedMatches.push({
        left,
        right: candidate,
        matchType: 'suggested',
        amountDiff: roundMoney(left.amount - candidate.amount, 0),
        dayDiff: diffDays(left.date, candidate.date),
        reason: `Đề xuất ghép (lệch ${roundMoney(left.amount - candidate.amount, 0)} đ, cách ${diffDays(left.date, candidate.date)} ngày)`,
      });
    }
  }

  const onlyInLeft = leftList.filter((l) => !matchedLeft.has(l.id));
  const onlyInRight = rightList.filter((r) => !usedRight.has(r.id));
  const leftTotal = leftList.reduce((s, x) => s + x.amount, 0);
  const rightTotal = rightList.reduce((s, x) => s + x.amount, 0);

  return {
    exactMatches,
    suggestedMatches,
    onlyInLeft,
    onlyInRight,
    leftTotal: roundMoney(leftTotal, 0),
    rightTotal: roundMoney(rightTotal, 0),
    netVariance: roundMoney(leftTotal - rightTotal, 0),
  };
}

export interface ReceivableItem {
  partnerName: string;
  invoiceNo: string;
  dueDate: string;
  amount: number;
}

export interface AgingSummary {
  current: number;
  days1To30: number;
  days31To60: number;
  days61To90: number;
  over90: number;
  total: number;
  details: Array<ReceivableItem & { daysOverdue: number; bucket: string }>;
}

export function calculateAgingReport(items: ReceivableItem[], asOfDateIso: string): AgingSummary {
  const asOf = Date.parse(asOfDateIso);
  const summary: AgingSummary = {
    current: 0,
    days1To30: 0,
    days31To60: 0,
    days61To90: 0,
    over90: 0,
    total: 0,
    details: [],
  };

  for (const item of items) {
    const due = Date.parse(item.dueDate);
    const daysOverdue = Number.isNaN(asOf) || Number.isNaN(due) ? 0 : Math.floor((asOf - due) / 86400000);
    let bucket = 'Chưa quá hạn';
    if (daysOverdue <= 0) summary.current += item.amount;
    else if (daysOverdue <= 30) {
      bucket = '1–30 ngày';
      summary.days1To30 += item.amount;
    } else if (daysOverdue <= 60) {
      bucket = '31–60 ngày';
      summary.days31To60 += item.amount;
    } else if (daysOverdue <= 90) {
      bucket = '61–90 ngày';
      summary.days61To90 += item.amount;
    } else {
      bucket = '>90 ngày';
      summary.over90 += item.amount;
    }
    summary.total += item.amount;
    summary.details.push({ ...item, daysOverdue: Math.max(0, daysOverdue), bucket });
  }
  return summary;
}

export interface DepreciationRow {
  period: number;
  openingValue: number;
  depreciation: number;
  accumulated: number;
  closingValue: number;
}

export function generateDepreciationSchedule(
  cost: number,
  salvage: number,
  periods: number,
  method: 'straight-line' | 'declining'
): DepreciationRow[] {
  if (periods <= 0 || cost <= 0) return [];
  const rows: DepreciationRow[] = [];
  let remaining = cost;
  let accumulated = 0;
  const slnMonthly = (cost - salvage) / periods;
  const decliningRate = Math.min(0.5, 2 / periods);

  for (let p = 1; p <= periods; p++) {
    let dep = method === 'straight-line' ? slnMonthly : remaining * decliningRate;
    if (p === periods || remaining - dep < salvage) {
      dep = Math.max(0, remaining - salvage);
    }
    dep = roundMoney(dep, 0);
    accumulated = roundMoney(accumulated + dep, 0);
    const closing = roundMoney(cost - accumulated, 0);
    rows.push({
      period: p,
      openingValue: roundMoney(remaining, 0),
      depreciation: dep,
      accumulated,
      closingValue: closing,
    });
    remaining = closing;
  }
  return rows;
}
