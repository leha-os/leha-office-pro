// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
export function foldSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

export function findInvoiceHints(text: string) {
  const folded = foldSearch(text);
  const taxCodes = new Set<string>();
  for (const match of folded.matchAll(/(?:ma so thue|\bmst)\s*[:.]?\s*(\d{10})(?:\s*-\s*(\d{3}))?(?!\d)/g)) {
    taxCodes.add(match[1] + (match[2] ? '-' + match[2] : ''));
  }
  const candidates = [...new Set(Array.from(folded.matchAll(/\bso(?: hoa don)?\s*:\s*(\d{1,8})(?!\d)/g), (match) => match[1]))];
  return {
    taxCodes: [...taxCodes],
    invoiceNumber: candidates.length === 1 ? candidates[0] : '',
  };
}

export function reviewCsv(rows: string[][]) {
  const cell = (value: string) => {
    const safe = /^\s*[=+@-]|^[\r\t]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
