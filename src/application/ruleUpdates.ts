// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { create } from 'zustand';
import { defaultRuleEngine } from '@domain/rules/engine';
import type { RegulatoryRuleBundle } from '@domain/rules/schema';
import { parseRuleBundle } from '@domain/rules/validateBundle';
import { compareSemver, fetchPublishedRulePack } from '@infrastructure/tauriBridge';

const AUTO_CHECK = 'leha-auto-check-rules';
const LAST_CHECK = 'leha-last-rule-check';
const DAY = 86_400_000;
const RULE_PACK_STORAGE = 'leha-regulatory-pack-v1';

function read(key: string) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

export function restoreSavedRulePack() {
  const saved = read(RULE_PACK_STORAGE);
  if (saved) defaultRuleEngine.loadCustomBundle(saved);
}

interface RuleUpdates {
  automatic: boolean;
  checking: boolean;
  message: string;
  candidate?: RegulatoryRuleBundle;
  revision: number;
  setAutomatic: (enabled: boolean) => void;
  check: (background?: boolean) => Promise<boolean>;
  stage: (raw: string) => void;
  discard: () => void;
  apply: () => void;
  restore: () => void;
}

export const useRuleUpdates = create<RuleUpdates>((set, get) => ({
  automatic: read(AUTO_CHECK) === 'true',
  checking: false,
  message: '',
  revision: 0,
  setAutomatic(enabled) {
    try {
      localStorage.setItem(AUTO_CHECK, String(enabled));
      set({ automatic: enabled, message: '' });
      if (enabled) void get().check();
    } catch { set({ message: 'Không thể lưu tùy chọn cập nhật trên máy.' }); }
  },
  async check(background = false) {
    if (get().checking || (background && (!get().automatic || get().candidate || Date.now() - Number(read(LAST_CHECK)) < DAY))) return false;
    set({ checking: true, message: '' });
    try {
      const raw = await fetchPublishedRulePack();
      const candidate = parseRuleBundle(raw, defaultRuleEngine.getBundle());
      try { localStorage.setItem(LAST_CHECK, String(Date.now())); } catch { /* Optional cache. */ }
      if (compareSemver(candidate.bundleVersion, defaultRuleEngine.getBundle().bundleVersion) <= 0) {
        set({ message: 'Chưa có gói mới hơn gói đang dùng.' });
        return false;
      }
      set({ candidate, message: 'Có gói quy tắc mới. Xem nguồn và ngày hiệu lực trước khi áp dụng.' });
      return true;
    } catch (error) {
      set({ message: error instanceof Error ? error.message : String(error) });
      return false;
    } finally {
      set({ checking: false });
    }
  },
  stage(raw) {
    set({ candidate: undefined, message: '' });
    const candidate = parseRuleBundle(raw, defaultRuleEngine.getBundle());
    set({ candidate, message: 'Đã kiểm tra cấu trúc. Đối chiếu quy tắc với nguồn trước khi áp dụng.' });
  },
  discard() { set({ candidate: undefined, message: '' }); },
  apply() {
    const candidate = get().candidate;
    if (!candidate) return;
    const raw = JSON.stringify(candidate);
    localStorage.setItem(RULE_PACK_STORAGE, raw);
    const result = defaultRuleEngine.loadCustomBundle(raw);
    if (!result.ok) throw new Error(result.error);
    set({ candidate: undefined, revision: get().revision + 1, message: `Đang dùng gói ${candidate.bundleVersion}.` });
  },
  restore() {
    localStorage.removeItem(RULE_PACK_STORAGE);
    localStorage.removeItem(LAST_CHECK);
    defaultRuleEngine.restoreDefaults();
    set({ candidate: undefined, revision: get().revision + 1, message: 'Đã khôi phục gói đi kèm ứng dụng.' });
  },
}));
