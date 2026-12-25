// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { toFileSlug } from '../shared/vietnamese';

export interface BatchRenameRule {
  prefix: string;
  suffix: string;
  find: string;
  replace: string;
  slugify: boolean;
  startIndex: number;
  addSequence: boolean;
  padDigits: number;
}

export interface RenamePreviewItem {
  original: string;
  renamed: string;
  changed: boolean;
}

export function previewBatchRename(fileNames: string[], rule: BatchRenameRule): RenamePreviewItem[] {
  return fileNames.map((orig, idx) => {
    const dot = orig.lastIndexOf('.');
    const hasExt = dot > 0;
    const base = hasExt ? orig.slice(0, dot) : orig;
    const ext = hasExt ? orig.slice(dot) : '';

    let next = base;
    if (rule.find) next = next.split(rule.find).join(rule.replace);
    if (rule.slugify) next = toFileSlug(next);
    const seq = rule.addSequence ? `${String(rule.startIndex + idx).padStart(rule.padDigits || 2, '0')}_` : '';
    const renamed = `${rule.prefix}${seq}${next}${rule.suffix}${ext}`;
    return {
      original: orig,
      renamed,
      changed: renamed !== orig,
    };
  });
}

export function recordsToCsv(rows: Record<string, string | number>[], delimiter = ','): string {
  if (!rows.length) return '';
  const headers = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach((k) => set.add(k));
      return set;
    }, new Set<string>())
  );
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    if (s.includes(delimiter) || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.map(esc).join(delimiter)];
  for (const row of rows) {
    lines.push(headers.map((h) => esc(row[h])).join(delimiter));
  }
  return lines.join('\r\n');
}

export function parseCsvToRecords(csvText: string): Record<string, string>[] {
  const lines = csvText.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (!lines.length) return [];

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };

  const headers = splitLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const cells = splitLine(line);
    const rec: Record<string, string> = {};
    headers.forEach((h, i) => {
      rec[h || `Col${i + 1}`] = (cells[i] ?? '').trim();
    });
    return rec;
  });
}

export function recordsToXml(rows: Record<string, string | number>[], rootTag = 'Records', itemTag = 'Record'): string {
  const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sanitizeTag = (k: string) => k.replace(/[^A-Za-z0-9_]/g, '_') || 'Field';
  const body = rows
    .map((row) => {
      const inner = Object.entries(row)
        .map(([k, v]) => `    <${sanitizeTag(k)}>${escXml(String(v ?? ''))}</${sanitizeTag(k)}>`)
        .join('\n');
      return `  <${itemTag}>\n${inner}\n  </${itemTag}>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<${rootTag}>\n${body}\n</${rootTag}>\n`;
}

export async function sha256HexBrowser(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
