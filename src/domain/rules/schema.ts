// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0

export type LegalDomain =
  | 'VAT'
  | 'PIT'
  | 'CIT'
  | 'EINVOICE'
  | 'TAX_ADMIN'
  | 'ACCOUNTING'
  | 'LABOR_SI'
  | 'TRANSFER_PRICING';

export type RuleStatus = 'active' | 'superseded' | 'upcoming';

export interface LegalBasisRef {
  documentNumber: string;
  title: string;
  effectiveFrom: string;
  effectiveTo?: string;
  sourceUrl: string;
}

export interface TaxBracket {
  upTo: number | null; // Monthly taxable income in VND; null means unbounded
  rate: number; // Decimal rate, e.g., 0.05
  quickDeduction: number;
}

export interface PitRulePack {
  id: string;
  version: string;
  effectiveFrom: string;
  effectiveTo?: string;
  selfDeductionMonthly: number;
  dependentDeductionMonthly: number;
  flatNonResidentRate: number;
  eligibleOvertimeTaxTreatment?: 'premium' | 'full';
  brackets: TaxBracket[];
  legalBasis: LegalBasisRef;
}

export interface VatRulePack {
  id: string;
  version: string;
  effectiveFrom: string;
  effectiveTo?: string;
  standardRate: number;
  reducedRate?: number;
  reducedRateExcludedCategories: string[];
  nonCashPaymentThresholdVnd: number;
  eInvoiceMandatoryRevenueThresholdVnd: number;
  legalBasis: LegalBasisRef;
}

export interface SocialInsuranceRulePack {
  id: string;
  version: string;
  effectiveFrom: string;
  effectiveTo?: string;
  baseSalaryVnd: number;
  siHiCapMultiplier: number; // 20x base salary
  uiCapMultiplier: number; // 20x regional minimum wage
  regionalMinWage: Record<1 | 2 | 3 | 4, number>;
  employeeRates: {
    si: number;
    hi: number;
    ui: number;
  };
  employerRates: {
    si: number;
    hi: number;
    ui: number;
    union: number;
  };
  legalBasis: LegalBasisRef;
}

export interface LegalArticle {
  id: string;
  domain: LegalDomain;
  documentNumber: string;
  title: string;
  summary: string;
  accountingImpact: string;
  hrImpact: string;
  effectiveFrom: string;
  effectiveTo?: string;
  status: RuleStatus;
  replaces?: string;
  replacedBy?: string;
  keywords: string[];
  sourceUrl: string;
}

export interface PolicyComparisonItem {
  id: string;
  domain: LegalDomain;
  topic: string;
  oldRule: string;
  newRule: string;
  effectiveFrom: string;
  impactNote: string;
  legalBasis: string;
}

export interface ComplianceCheckItem {
  id: string;
  domain: LegalDomain;
  title: string;
  riskLevel: 'high' | 'medium' | 'low';
  verificationPrompt: string;
  legalBasis: string;
}

export interface RegulatoryRuleBundle {
  bundleVersion: string;
  updatedAt: string;
  notes: string;
  pitRules: PitRulePack[];
  vatRules: VatRulePack[];
  siRules: SocialInsuranceRulePack[];
  articles: LegalArticle[];
  comparisons: PolicyComparisonItem[];
  checklists: ComplianceCheckItem[];
}
