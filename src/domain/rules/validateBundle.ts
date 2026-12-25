// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import type { RegulatoryRuleBundle } from './schema';

type Data = Record<string, unknown>;
const object = (value: unknown): value is Data => typeof value === 'object' && value !== null && !Array.isArray(value);
const str = (value: unknown): value is string => typeof value === 'string';
const text = (value: unknown) => str(value) && value.trim() !== '';
const number = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const rate = (value: unknown) => number(value) && value <= 1;
const positive = (value: unknown) => number(value) && value > 0;
const strings = (value: unknown) => Array.isArray(value) && value.every(str);
const fields = (row: Data, keys: string[], check = text) => keys.every((key) => check(row[key]));
const domains = ['VAT', 'PIT', 'CIT', 'EINVOICE', 'TAX_ADMIN', 'ACCOUNTING', 'LABOR_SI', 'TRANSFER_PRICING'];

function date(value: unknown): value is string {
  if (!str(value) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function range(row: Data) {
  return date(row.effectiveFrom) &&
    (row.effectiveTo === undefined || (date(row.effectiveTo) && row.effectiveTo >= row.effectiveFrom));
}

function webSource(value: unknown) {
  try { return str(value) && new URL(value).protocol === 'https:'; }
  catch { return false; }
}

function brackets(value: unknown) {
  if (!Array.isArray(value) || !value.length) return false;
  let previous = 0;
  for (const [i, row] of value.entries()) {
    if (!object(row) || !rate(row.rate) || !number(row.quickDeduction)) return false;
    if (i === value.length - 1) return row.upTo === null;
    if (!number(row.upTo) || row.upTo <= previous) return false;
    previous = row.upTo;
  }
  return false;
}

function ruleRows(value: unknown, check: (row: Data) => boolean) {
  if (!Array.isArray(value) || !value.length) return false;
  const starts = new Set<string>();
  return value.every((row) => {
    if (!object(row) || !range(row) || !fields(row, ['id', 'version']) || !object(row.legalBasis)
      || !range(row.legalBasis) || !fields(row.legalBasis, ['documentNumber', 'title']) || !webSource(row.legalBasis.sourceUrl)) return false;
    const start = String(row.effectiveFrom);
    if (starts.has(start)) return false;
    starts.add(start);
    return check(row);
  });
}

function list(value: unknown, check: (row: Data) => boolean) {
  return Array.isArray(value) && value.every((row) =>
    object(row) && text(row.id) && str(row.domain) && domains.includes(row.domain) && check(row));
}

export function parseRuleBundle(raw: string, fallback: RegulatoryRuleBundle): RegulatoryRuleBundle {
  if (new TextEncoder().encode(raw).length > 512 * 1024) throw new Error('Gói quy tắc vượt quá 512 KiB.');
  const input: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''));
  if (!object(input) || !str(input.bundleVersion) || !/^(\d{1,6}\.){2}\d{1,6}$/.test(input.bundleVersion)) {
    throw new Error('Phiên bản gói phải có dạng số, ví dụ 2026.12.2.');
  }
  const bundle = { ...fallback, ...input };
  if (!['pitRules', 'vatRules', 'siRules'].every((key) => Object.hasOwn(input, key))) {
    throw new Error('Gói quy tắc phải bao gồm TNCN, GTGT và bảo hiểm.');
  }
  if (!date(bundle.updatedAt) || !str(bundle.notes)) throw new Error('Ngày cập nhật hoặc ghi chú không hợp lệ.');
  if (!ruleRows(bundle.pitRules, (row) => fields(row, ['selfDeductionMonthly', 'dependentDeductionMonthly'], number)
    && rate(row.flatNonResidentRate) && brackets(row.brackets)
    && [undefined, 'premium', 'full'].includes(row.eligibleOvertimeTaxTreatment as string | undefined))) throw new Error('Thiếu hoặc sai biểu thuế TNCN.');
  if (!ruleRows(bundle.vatRules, (row) => rate(row.standardRate) && (row.reducedRate === undefined || rate(row.reducedRate))
    && strings(row.reducedRateExcludedCategories) && fields(row, ['nonCashPaymentThresholdVnd', 'eInvoiceMandatoryRevenueThresholdVnd'], number))) {
    throw new Error('Thiếu hoặc sai quy tắc GTGT.');
  }
  if (!ruleRows(bundle.siRules, (row) => fields(row, ['baseSalaryVnd', 'siHiCapMultiplier', 'uiCapMultiplier'], positive)
    && object(row.regionalMinWage) && fields(row.regionalMinWage, ['1', '2', '3', '4'], positive)
    && object(row.employeeRates) && fields(row.employeeRates, ['si', 'hi', 'ui'], rate)
    && object(row.employerRates) && fields(row.employerRates, ['si', 'hi', 'ui', 'union'], rate))) {
    throw new Error('Thiếu hoặc sai quy tắc bảo hiểm.');
  }
  if (!list(bundle.articles, (row) => range(row) && fields(row, ['documentNumber', 'title', 'summary', 'accountingImpact', 'hrImpact'], str)
    && strings(row.keywords) && webSource(row.sourceUrl) && ['active', 'superseded', 'upcoming'].includes(String(row.status)))) {
    throw new Error('Danh sách văn bản pháp lý không hợp lệ.');
  }
  if (!list(bundle.comparisons, (row) => date(row.effectiveFrom) && fields(row, ['topic', 'oldRule', 'newRule', 'impactNote', 'legalBasis'], str))
    || !list(bundle.checklists, (row) => fields(row, ['title', 'verificationPrompt', 'legalBasis'], str)
      && ['low', 'medium', 'high'].includes(String(row.riskLevel)))) throw new Error('So sánh hoặc checklist không hợp lệ.');
  const { bundleVersion, updatedAt, notes, pitRules, vatRules, siRules, articles, comparisons, checklists } = bundle;
  return { bundleVersion, updatedAt, notes, pitRules, vatRules, siRules, articles, comparisons, checklists };
}
