// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import type { ParsedInvoice } from './invoice';
import { reviewCsv } from './scanReview';

export interface InvoiceSourceFile { name: string; bytes: Uint8Array }
export interface InvoiceArchiveSources { xml: Record<string, Uint8Array>; pdf: InvoiceSourceFile[] }

function part(name: string) {
  return name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 110) || 'hoa-don';
}

export function invoiceArchiveEntries(invoices: ParsedInvoice[], sources: InvoiceArchiveSources) {
  const entries: Array<{ path: string; content: string | Uint8Array }> = [];
  const rows = [['Số hóa đơn', 'Ký hiệu', 'MST người bán', 'Ngày', 'XML trong ZIP', 'PDF trong ZIP', 'Trạng thái']];
  const used = new Set<number>();
  for (const [index, invoice] of invoices.entries()) {
    const folder = `Hoa-don/${String(index + 1).padStart(4, '0')}-${part(invoice.invoiceSerial)}-${part(invoice.invoiceNumber)}`;
    const xml = `${folder}/${part(invoice.sourceFileName)}`;
    const bytes = sources.xml[invoice.id];
    entries.push({ path: xml, content: bytes ?? invoice.originalXml });
    const stem = (name: string) => name.replace(/\.[^.]+$/, '').toLowerCase();
    const exact = sources.pdf.map((file, position) => ({ file, position })).filter(({ file }) => stem(file.name) === stem(invoice.sourceFileName));
    const possible = exact.length ? exact : sources.pdf.map((file, position) => ({ file, position })).filter(({ file }) =>
      (invoice.pairedPdfName && file.name === invoice.pairedPdfName) ||
      (invoice.invoiceSerial && invoice.invoiceNumber && stem(file.name).includes(invoice.invoiceSerial.toLowerCase()) &&
        new RegExp(`(^|[^0-9])${invoice.invoiceNumber.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&')}($|[^0-9])`).test(stem(file.name))),
    );
    const matched = possible.length === 1 && !used.has(possible[0].position) ? possible[0] : undefined;
    const pdf = matched ? `${folder}/${part(matched.file.name)}` : '';
    if (matched) {
      used.add(matched.position);
      entries.push({ path: pdf, content: matched.file.bytes });
    }
    const status = matched ? 'Có cặp' : possible.length ? 'Cần kiểm tra ghép cặp' : 'Thiếu PDF đã nạp';
    rows.push([invoice.invoiceNumber ?? '', invoice.invoiceSerial ?? '', invoice.sellerTaxCode ?? '', invoice.issueDate ?? '', xml, pdf,
      bytes ? status : `${status} · XML lấy từ dữ liệu đã lưu`]);
  }
  for (const [index, file] of sources.pdf.entries()) {
    if (used.has(index)) continue;
    const path = `PDF-chua-ghep/${String(index + 1).padStart(4, '0')}-${part(file.name)}`;
    entries.push({ path, content: file.bytes });
    rows.push(['', '', '', '', '', path, 'PDF chưa ghép']);
  }
  entries.push({ path: 'Bang-ke-tep.csv', content: reviewCsv(rows) });
  return entries;
}
