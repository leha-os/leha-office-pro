// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { DEFAULT_REGULATORY_BUNDLE } from './defaultRules';
import { parseRuleBundle } from './validateBundle';
import type {
  LegalArticle,
  LegalDomain,
  PitRulePack,
  RegulatoryRuleBundle,
  SocialInsuranceRulePack,
  VatRulePack,
} from './schema';

function isDateInRange(targetIso: string, from: string, to?: string): boolean {
  if (targetIso < from) return false;
  if (to && targetIso > to) return false;
  return true;
}

export class RegulatoryRuleEngine {
  private bundle: RegulatoryRuleBundle;

  constructor(bundle: RegulatoryRuleBundle = DEFAULT_REGULATORY_BUNDLE) {
    this.bundle = bundle;
  }

  getBundle(): RegulatoryRuleBundle {
    return this.bundle;
  }

  loadCustomBundle(jsonText: string): { ok: boolean; error?: string } {
    try {
      this.bundle = parseRuleBundle(jsonText, this.bundle);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Failed to parse JSON rule pack.' };
    }
  }

  restoreDefaults() {
    this.bundle = DEFAULT_REGULATORY_BUNDLE;
  }

  resolvePitRule(effectiveDateIso: string): PitRulePack {
    const matched = this.bundle.pitRules
      .filter((r) => isDateInRange(effectiveDateIso, r.effectiveFrom, r.effectiveTo))
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    if (matched.length > 0) return matched[0];
    const sorted = [...this.bundle.pitRules].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    return sorted[0];
  }

  resolveVatRule(effectiveDateIso: string): VatRulePack {
    const matched = this.bundle.vatRules
      .filter((r) => isDateInRange(effectiveDateIso, r.effectiveFrom, r.effectiveTo))
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    if (matched.length > 0) return matched[0];
    const sorted = [...this.bundle.vatRules].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    return sorted[0];
  }

  resolveSiRule(effectiveDateIso: string): SocialInsuranceRulePack {
    const matched = this.bundle.siRules
      .filter((r) => isDateInRange(effectiveDateIso, r.effectiveFrom, r.effectiveTo))
      .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    if (matched.length > 0) return matched[0];
    const sorted = [...this.bundle.siRules].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
    return sorted[0];
  }

  searchArticles(query: string, domain?: LegalDomain | 'ALL', asOfDate?: string): LegalArticle[] {
    const q = query.trim().toLowerCase();
    return this.bundle.articles.filter((article) => {
      if (domain && domain !== 'ALL' && article.domain !== domain) return false;
      if (asOfDate && !isDateInRange(asOfDate, article.effectiveFrom, article.effectiveTo)) return false;
      if (!q) return true;
      return (
        article.documentNumber.toLowerCase().includes(q) ||
        article.title.toLowerCase().includes(q) ||
        article.summary.toLowerCase().includes(q) ||
        article.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }
}

export const defaultRuleEngine = new RegulatoryRuleEngine();
