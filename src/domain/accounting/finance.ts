// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { roundMoney } from '../shared/types';

export interface VatCalculation {
  net: number;
  vat: number;
  gross: number;
  rate: number;
}

export function calculateVat(amount: number, rate: number, mode: 'net-to-gross' | 'gross-to-net'): VatCalculation {
  if (mode === 'net-to-gross') {
    const net = roundMoney(amount, 0);
    const vat = roundMoney(net * rate, 0);
    return { net, vat, gross: net + vat, rate };
  }
  const gross = roundMoney(amount, 0);
  const net = roundMoney(gross / (1 + rate), 0);
  return { net, vat: gross - net, gross, rate };
}

export interface LoanScheduleRow {
  month: number;
  openingBalance: number;
  principal: number;
  interest: number;
  payment: number;
  closingBalance: number;
}

export function buildLoanSchedule(
  principalAmount: number,
  annualRate: number,
  months: number,
  method: 'annuity' | 'reducing-principal'
): { rows: LoanScheduleRow[]; totalInterest: number; totalPayment: number } {
  if (principalAmount <= 0 || months <= 0) {
    return { rows: [], totalInterest: 0, totalPayment: 0 };
  }
  const r = annualRate / 12;
  const rows: LoanScheduleRow[] = [];
  let balance = principalAmount;
  let totalInterest = 0;
  let totalPayment = 0;

  const fixedPayment =
    r === 0 ? principalAmount / months : (principalAmount * (r * Math.pow(1 + r, months))) / (Math.pow(1 + r, months) - 1);
  const fixedPrincipal = principalAmount / months;

  for (let m = 1; m <= months; m++) {
    const interest = roundMoney(balance * r, 0);
    let principal = method === 'annuity' ? roundMoney(fixedPayment - interest, 0) : roundMoney(fixedPrincipal, 0);
    if (m === months || principal > balance) {
      principal = roundMoney(balance, 0);
    }
    const payment = principal + interest;
    const closing = roundMoney(balance - principal, 0);

    rows.push({
      month: m,
      openingBalance: roundMoney(balance, 0),
      principal,
      interest,
      payment,
      closingBalance: closing,
    });
    balance = closing;
    totalInterest += interest;
    totalPayment += payment;
  }

  return { rows, totalInterest, totalPayment };
}

export interface InvestmentMetrics {
  npv: number;
  irr: number | null;
  roi: number;
  paybackPeriod: number | null;
  totalInflow: number;
}

export function evaluateInvestment(initialInvestment: number, cashFlows: number[], discountRate: number): InvestmentMetrics {
  const flows = [-Math.abs(initialInvestment), ...cashFlows];
  let npv = flows[0];
  for (let t = 1; t < flows.length; t++) {
    npv += flows[t] / Math.pow(1 + discountRate, t);
  }

  // Newton-Raphson IRR
  let rate = 0.1;
  let irr: number | null = null;
  for (let iter = 0; iter < 100; iter++) {
    let f = 0;
    let df = 0;
    for (let t = 0; t < flows.length; t++) {
      f += flows[t] / Math.pow(1 + rate, t);
      if (t > 0) df -= (t * flows[t]) / Math.pow(1 + rate, t + 1);
    }
    if (Math.abs(df) < 1e-12) break;
    const next = rate - f / df;
    if (!Number.isFinite(next) || next <= -0.9999) break;
    if (Math.abs(next - rate) < 1e-7) {
      irr = roundMoney(next, 6);
      break;
    }
    rate = next;
  }

  const totalInflow = cashFlows.reduce((s, c) => s + c, 0);
  const roi = initialInvestment > 0 ? roundMoney((totalInflow - initialInvestment) / initialInvestment, 4) : 0;

  let cumulative = -Math.abs(initialInvestment);
  let paybackPeriod: number | null = null;
  for (let t = 0; t < cashFlows.length; t++) {
    const prev = cumulative;
    cumulative += cashFlows[t];
    if (cumulative >= 0 && cashFlows[t] > 0) {
      paybackPeriod = roundMoney(t + Math.abs(prev) / cashFlows[t], 2);
      break;
    }
  }

  return {
    npv: roundMoney(npv, 0),
    irr,
    roi,
    paybackPeriod,
    totalInflow: roundMoney(totalInflow, 0),
  };
}

export function calculateBreakEven(fixedCosts: number, unitPrice: number, unitVariableCost: number): {
  contributionMargin: number;
  marginRatio: number;
  breakEvenUnits: number | null;
  breakEvenRevenue: number | null;
} {
  const contributionMargin = unitPrice - unitVariableCost;
  if (contributionMargin <= 0 || unitPrice <= 0) {
    return { contributionMargin, marginRatio: 0, breakEvenUnits: null, breakEvenRevenue: null };
  }
  const marginRatio = contributionMargin / unitPrice;
  const breakEvenUnits = Math.ceil(fixedCosts / contributionMargin);
  const breakEvenRevenue = roundMoney(breakEvenUnits * unitPrice, 0);
  return {
    contributionMargin,
    marginRatio: roundMoney(marginRatio, 4),
    breakEvenUnits,
    breakEvenRevenue,
  };
}
