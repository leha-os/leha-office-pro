// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { defaultRuleEngine, type RegulatoryRuleEngine } from '../rules/engine';
import type { TaxBracket } from '../rules/schema';
import { roundMoney } from '../shared/types';
import { validateVietnameseCccd, validateVietnameseTaxCode } from '../shared/vietnamese';

export interface PayrollInput {
  grossSalary: number;
  insuranceBaseSalary?: number; // If omitted, uses grossSalary
  nonTaxableAllowance?: number;
  taxableBonus?: number;
  dependents: number;
  region: 1 | 2 | 3 | 4;
  payrollDateIso: string; // Drives dynamic rule resolution
  isResident?: boolean;
  includeUnionFee?: boolean;
}

export interface PitBracketBreakdown {
  tier: number;
  rate: number;
  taxableSlice: number;
  taxAmount: number;
}

export interface PayrollBreakdown {
  ruleVersion: string;
  pitLegalBasis: string;
  siLegalBasis: string;
  grossTotal: number;
  insuranceBaseApplied: number;
  siHiCap: number;
  uiCap: number;
  regionalMinWage: number;
  belowMinWageWarning: boolean;
  employeeSi: number;
  employeeHi: number;
  employeeUi: number;
  employeeInsuranceTotal: number;
  selfDeduction: number;
  dependentDeduction: number;
  incomeBeforeTax: number;
  taxableIncome: number;
  pitAmount: number;
  pitBrackets: PitBracketBreakdown[];
  netSalary: number;
  employerSi: number;
  employerHi: number;
  employerUi: number;
  employerUnion: number;
  employerTotalCost: number;
  totalCompanyExpense: number;
}

function computeProgressivePit(taxableIncome: number, brackets: TaxBracket[]): { total: number; details: PitBracketBreakdown[] } {
  if (taxableIncome <= 0) return { total: 0, details: [] };
  const details: PitBracketBreakdown[] = [];
  let prevCap = 0;
  let total = 0;

  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    if (taxableIncome <= prevCap) break;
    const upper = b.upTo === null ? taxableIncome : Math.min(taxableIncome, b.upTo);
    const slice = Math.max(0, upper - prevCap);
    const tax = roundMoney(slice * b.rate, 0);
    details.push({ tier: i + 1, rate: b.rate, taxableSlice: roundMoney(slice, 0), taxAmount: tax });
    total += tax;
    prevCap = b.upTo ?? taxableIncome;
  }

  return { total: roundMoney(total, 0), details };
}

export function calculateGrossToNet(
  input: PayrollInput,
  ruleEngine: RegulatoryRuleEngine = defaultRuleEngine
): PayrollBreakdown {
  const pitRule = ruleEngine.resolvePitRule(input.payrollDateIso);
  const siRule = ruleEngine.resolveSiRule(input.payrollDateIso);

  const nonTaxable = Math.max(0, input.nonTaxableAllowance ?? 0);
  const bonus = Math.max(0, input.taxableBonus ?? 0);
  const grossTotal = roundMoney(Math.max(0, input.grossSalary) + nonTaxable + bonus, 0);
  const rawInsBase = Math.max(0, input.insuranceBaseSalary ?? input.grossSalary);

  const siHiCap = siRule.baseSalaryVnd * siRule.siHiCapMultiplier;
  const regionalMinWage = siRule.regionalMinWage[input.region];
  const uiCap = regionalMinWage * siRule.uiCapMultiplier;
  const belowMinWageWarning = rawInsBase > 0 && rawInsBase < regionalMinWage;

  const siHiBase = Math.min(rawInsBase, siHiCap);
  const uiBase = Math.min(rawInsBase, uiCap);

  const employeeSi = roundMoney(siHiBase * siRule.employeeRates.si, 0);
  const employeeHi = roundMoney(siHiBase * siRule.employeeRates.hi, 0);
  const employeeUi = roundMoney(uiBase * siRule.employeeRates.ui, 0);
  const employeeInsuranceTotal = employeeSi + employeeHi + employeeUi;

  const selfDeduction = input.isResident === false ? 0 : pitRule.selfDeductionMonthly;
  const dependentDeduction = input.isResident === false ? 0 : Math.max(0, input.dependents) * pitRule.dependentDeductionMonthly;

  const incomeBeforeTax = roundMoney(Math.max(0, grossTotal - nonTaxable - employeeInsuranceTotal), 0);
  const taxableIncome = roundMoney(Math.max(0, incomeBeforeTax - selfDeduction - dependentDeduction), 0);

  let pitAmount = 0;
  let pitBrackets: PitBracketBreakdown[] = [];
  if (input.isResident === false) {
    pitAmount = roundMoney(Math.max(0, grossTotal - nonTaxable) * pitRule.flatNonResidentRate, 0);
  } else {
    const res = computeProgressivePit(taxableIncome, pitRule.brackets);
    pitAmount = res.total;
    pitBrackets = res.details;
  }

  const netSalary = roundMoney(grossTotal - employeeInsuranceTotal - pitAmount, 0);

  const employerSi = roundMoney(siHiBase * siRule.employerRates.si, 0);
  const employerHi = roundMoney(siHiBase * siRule.employerRates.hi, 0);
  const employerUi = roundMoney(uiBase * siRule.employerRates.ui, 0);
  const employerUnion = input.includeUnionFee === false ? 0 : roundMoney(siHiBase * siRule.employerRates.union, 0);
  const employerTotalCost = employerSi + employerHi + employerUi + employerUnion;

  return {
    ruleVersion: `PIT ${pitRule.version} / SI ${siRule.version}`,
    pitLegalBasis: pitRule.legalBasis.documentNumber,
    siLegalBasis: siRule.legalBasis.documentNumber,
    grossTotal,
    insuranceBaseApplied: rawInsBase,
    siHiCap,
    uiCap,
    regionalMinWage,
    belowMinWageWarning,
    employeeSi,
    employeeHi,
    employeeUi,
    employeeInsuranceTotal,
    selfDeduction,
    dependentDeduction,
    incomeBeforeTax,
    taxableIncome,
    pitAmount,
    pitBrackets,
    netSalary,
    employerSi,
    employerHi,
    employerUi,
    employerUnion,
    employerTotalCost,
    totalCompanyExpense: grossTotal + employerTotalCost,
  };
}

/**
 * Solves exact Gross salary needed to deliver a target Net salary using monotonic bisection.
 */
export function calculateNetToGross(
  targetNet: number,
  options: Omit<PayrollInput, 'grossSalary'>,
  ruleEngine: RegulatoryRuleEngine = defaultRuleEngine
): PayrollBreakdown {
  if (targetNet <= 0) {
    return calculateGrossToNet({ ...options, grossSalary: 0 }, ruleEngine);
  }
  let low = 0;
  let high = Math.max(targetNet * 2, 10_000_000);
  while (calculateGrossToNet({ ...options, grossSalary: high }, ruleEngine).netSalary < targetNet) {
    high *= 2;
    if (high > 50_000_000_000) break;
  }

  for (let i = 0; i < 64; i++) {
    const mid = (low + high) / 2;
    const calc = calculateGrossToNet({ ...options, grossSalary: mid }, ruleEngine);
    if (Math.abs(calc.netSalary - targetNet) <= 1) {
      return calculateGrossToNet({ ...options, grossSalary: Math.round(mid) }, ruleEngine);
    }
    if (calc.netSalary < targetNet) low = mid;
    else high = mid;
  }
  return calculateGrossToNet({ ...options, grossSalary: Math.round(high) }, ruleEngine);
}

export interface EmployeeRecord {
  employeeCode: string;
  fullName: string;
  department: string;
  position: string;
  taxCode: string;
  cccd: string;
  bankAccount: string;
  baseGross: number;
  dependents: number;
  workingDays: number;
  standardDays: number;
  otWeekdayHours?: number;
  otWeekendHours?: number;
  otHolidayHours?: number;
  nonTaxableAllowance?: number;
}

export interface EmployeeAnomaly {
  employeeCode: string;
  fullName: string;
  field: string;
  message: string;
}

export function detectEmployeeAnomalies(employees: EmployeeRecord[]): EmployeeAnomaly[] {
  const anomalies: EmployeeAnomaly[] = [];
  const seenCodes = new Set<string>();
  const seenMst = new Set<string>();
  const seenCccd = new Set<string>();

  for (const emp of employees) {
    const code = emp.employeeCode.trim().toUpperCase();
    if (!code) {
      anomalies.push({ employeeCode: '(trống)', fullName: emp.fullName, field: 'Mã NV', message: 'Thiếu mã nhân viên.' });
    } else if (seenCodes.has(code)) {
      anomalies.push({ employeeCode: code, fullName: emp.fullName, field: 'Mã NV', message: 'Trùng mã nhân viên.' });
    } else {
      seenCodes.add(code);
    }

    const mst = emp.taxCode.trim();
    if (mst) {
      if (seenMst.has(mst)) {
        anomalies.push({ employeeCode: code, fullName: emp.fullName, field: 'MST', message: `Trùng MST cá nhân (${mst}).` });
      } else {
        seenMst.add(mst);
      }
      if (!validateVietnameseTaxCode(mst).valid) {
        anomalies.push({ employeeCode: code, fullName: emp.fullName, field: 'MST', message: `MST sai định dạng/check digit (${mst}).` });
      }
    }

    const cccd = emp.cccd.trim();
    if (!cccd) {
      anomalies.push({ employeeCode: code, fullName: emp.fullName, field: 'CCCD', message: 'Thiếu số CCCD.' });
    } else {
      if (seenCccd.has(cccd)) {
        anomalies.push({ employeeCode: code, fullName: emp.fullName, field: 'CCCD', message: `Trùng số CCCD (${cccd}).` });
      } else {
        seenCccd.add(cccd);
      }
      if (!validateVietnameseCccd(cccd)) {
        anomalies.push({ employeeCode: code, fullName: emp.fullName, field: 'CCCD', message: `CCCD không đủ 12 số (${cccd}).` });
      }
    }

    if (!emp.bankAccount.trim()) {
      anomalies.push({ employeeCode: code, fullName: emp.fullName, field: 'STK', message: 'Thiếu số tài khoản nhận lương.' });
    }
  }
  return anomalies;
}

export function calculateOvertimePay(baseSalary: number, standardDays: number, weekdayHrs = 0, weekendHrs = 0, holidayHrs = 0, payDate?: string): {
  hourlyRate: number;
  taxableBaseOt: number;
  nonTaxablePremiumOt: number;
  exemptOt: number;
  taxableOt: number;
  totalOt: number;
} {
  const denom = Math.max(1, standardDays) * 8;
  const hourlyRate = baseSalary / denom;
  const taxableBaseOt = roundMoney(hourlyRate * (weekdayHrs + weekendHrs + holidayHrs), 0);
  const nonTaxablePremiumOt = roundMoney(hourlyRate * (weekdayHrs * 0.5 + weekendHrs * 1.0 + holidayHrs * 2.0), 0);
  const totalOt = taxableBaseOt + nonTaxablePremiumOt;
  const fullExemption = payDate && defaultRuleEngine.resolvePitRule(payDate).eligibleOvertimeTaxTreatment === 'full';
  const exemptOt = fullExemption ? totalOt : nonTaxablePremiumOt;
  return {
    hourlyRate: roundMoney(hourlyRate, 0),
    taxableBaseOt,
    nonTaxablePremiumOt,
    totalOt,
    exemptOt,
    taxableOt: totalOt - exemptOt,
  };
}
