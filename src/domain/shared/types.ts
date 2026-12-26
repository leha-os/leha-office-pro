// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0

export const APP_NAME = 'LEHA Office Pro';
export const APP_VERSION = '0.6.0';
export const COPYRIGHT_YEAR = 2026;
export const COPYRIGHT_LINE = `Copyright © ${COPYRIGHT_YEAR} Le Ha. All rights reserved.`;
export const ABOUT_SUMMARY = `${APP_NAME} · Version ${APP_VERSION} · Copyright © ${COPYRIGHT_YEAR} Le Ha.`;
export const GITHUB_REPO = 'leha-os/leha-office-pro';
export const GITHUB_RELEASES_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

export type RoundingMode = 'half-up' | 'half-even' | 'down' | 'up';

export interface CompanyProfile {
  id: string;
  name: string;
  taxCode: string;
  address: string;
  region: 1 | 2 | 3 | 4;
  defaultVatPeriod: 'month' | 'quarter';
  fiscalYearStartMonth: number;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  companyId: string;
  module: string;
  action: string;
  detail: string;
  severity: 'info' | 'warning' | 'error';
}

export interface AppResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function roundMoney(value: number, decimals = 0, mode: RoundingMode = 'half-up'): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, decimals);
  const scaled = value * factor;
  const sign = scaled < 0 ? -1 : 1;
  const absScaled = Math.abs(scaled);

  let rounded: number;
  switch (mode) {
    case 'down':
      rounded = Math.floor(absScaled + 1e-12);
      break;
    case 'up':
      rounded = Math.ceil(absScaled - 1e-12);
      break;
    case 'half-even': {
      const floor = Math.floor(absScaled);
      const diff = absScaled - floor;
      if (Math.abs(diff - 0.5) < 1e-9) {
        rounded = floor % 2 === 0 ? floor : floor + 1;
      } else {
        rounded = Math.round(absScaled);
      }
      break;
    }
    case 'half-up':
    default:
      rounded = Math.floor(absScaled + 0.5 + 1e-12);
      break;
  }
  return (sign * rounded) / factor;
}

export function formatVnd(value: number, includeSymbol = false): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value);
  const formatted = new Intl.NumberFormat('vi-VN').format(rounded);
  return includeSymbol ? `${formatted} ₫` : formatted;
}

export function parseLocalizedNumber(input: unknown): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().replace(/\s+/g, '').replace(/[₫$€]/g, '');
  if (!trimmed) return null;

  const hasComma = trimmed.includes(',');
  const hasDot = trimmed.includes('.');
  let normalized = trimmed;

  if (hasComma && hasDot) {
    if (trimmed.lastIndexOf(',') > trimmed.lastIndexOf('.')) {
      normalized = trimmed.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = trimmed.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = trimmed.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      normalized = trimmed.replace(',', '.');
    } else {
      normalized = trimmed.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = trimmed.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].replace('-', '').length <= 3)) {
      normalized = trimmed.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Prevents automatic numeric coercion for identifiers such as employee codes,
 * Vietnamese tax codes (MST), bank accounts, or citizen IDs (CCCD).
 */
export function isProtectedIdentifier(value: string): boolean {
  const s = value.trim();
  if (!s) return false;
  if (/^0\d+$/.test(s)) return true;
  if (/^\d{10}(-\d{3})?$/.test(s)) return true;
  if (/^\d{12}$/.test(s)) return true;
  return false;
}
