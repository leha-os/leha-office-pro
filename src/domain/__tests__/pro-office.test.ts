// @vitest-environment node
// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { degrees, PDFDocument } from 'pdf-lib';
import { assemblePdf, bookletOrder, cropPdf, imposePdf, overlayPdf, splitPdfIntoZip, splitPdfSpreads } from '@infrastructure/pdfLayout';
import { getPdfInfo, rotatePdfPages, setPdfInfo } from '@infrastructure/pdfExtra';
import { selectionBox } from '@infrastructure/pdfMarkups';
import { invoiceArchiveEntries } from '../accounting/invoiceArchive';
import type { ParsedInvoice } from '../accounting/invoice';
import { findTextMatches, literalSearch } from '../shared/textSearch';
import { createEmptySheet, type WorkbookData } from '../spreadsheet/types';
import { extractFilteredRows, replaceSheetText } from '../spreadsheet/workbench';
import { groupPdfTextRows } from '../spreadsheet/pdfRows';

async function pdfFixture() {
  const pdf = await PDFDocument.create();
  for (const width of [300, 400, 500]) {
    const page = pdf.addPage([width, 600]);
    page.drawText('LEHA', { x: 25, y: 25 });
  }
  pdf.getPage(1).setRotation(degrees(90));
  return (await pdf.save()).buffer as ArrayBuffer;
}

describe('PDF toolkit', () => {
  it('preserves page order and applies an individual rotation and blank insert', async () => {
    const input = await pdfFixture();
    const output = await assemblePdf([{ bytes: input, count: 3 }], [
      { source: 0, page: 3, rotation: 0 }, { source: 0, page: 2, rotation: 90 }, { blank: true }, { source: 0, page: 3, rotation: 0 },
    ]);
    const doc = await PDFDocument.load(output);
    expect(doc.getPages().map((page) => page.getWidth())).toEqual([500, 400, 595.28, 500]);
    expect(doc.getPage(1).getRotation().angle).toBe(180);
  });
  it('splits into odd and even files in the same ZIP', async () => {
    const output = await splitPdfIntoZip(await pdfFixture(), 'odd-even');
    const zip = await JSZip.loadAsync(await output.arrayBuffer());
    const odd = await PDFDocument.load(await zip.file('trang-le.pdf')!.async('uint8array'));
    const even = await PDFDocument.load(await zip.file('trang-chan.pdf')!.async('uint8array'));
    expect(odd.getPages().map((page) => page.getWidth())).toEqual([300, 500]);
    expect(even.getPages().map((page) => page.getWidth())).toEqual([400]);
  });
  it('lays out booklet spreads and adjusts a rotated page crop', async () => {
    expect(bookletOrder(5)).toEqual([null, 0, 1, null, null, 2, 3, 4]);
    const input = await pdfFixture();
    const crop = await PDFDocument.load(await cropPdf(input, '2', { left: 25.4, top: 0, right: 0, bottom: 0 }));
    expect(crop.getPage(1).getCropBox()).toEqual({ x: 0, y: 72, width: 400, height: 528 });
    const booklet = await PDFDocument.load(await imposePdf(input, 'booklet', 'A4', false, true));
    expect(booklet.getPageCount()).toBe(2);
    expect(booklet.getPage(0).getWidth()).toBe(841.89);
    expect((await PDFDocument.load(await overlayPdf(input, input, '1,3', 0.3))).getPageCount()).toBe(3);
  });
  it('normalizes a reverse mark drag to top-left coordinates', () => {
    expect(selectionBox({ x: 0.75, y: 0.75 }, { x: 0.25, y: 0.5 })).toEqual({ x: 0.25, y: 0.5, width: 0.5, height: 0.25 });
  });
  it('splits only selected spreads and uses visible width on rotated pages', async () => {
    const doc = await PDFDocument.load(await splitPdfSpreads(await pdfFixture(), '2'));
    expect(doc.getPages().map((page) => [page.getWidth(), page.getHeight()]))
      .toEqual([[300, 600], [300, 400], [300, 400], [500, 600]]);
  });
  it('changes selected rotations and round-trips Vietnamese metadata', async () => {
    const original = await pdfFixture();
    const rotated = await rotatePdfPages(original, '1,3', 270);
    expect((await PDFDocument.load(rotated)).getPages().map((page) => page.getRotation().angle)).toEqual([270, 90, 270]);
    const output = await setPdfInfo(original, { title: 'Hồ sơ tháng 3', author: 'Hà', subject: 'Đối soát', keywords: 'PDF, sổ sách' });
    expect(await getPdfInfo(output.buffer as ArrayBuffer)).toMatchObject({ title: 'Hồ sơ tháng 3', author: 'Hà', subject: 'Đối soát' });
  });
});

describe('Office task tools', () => {
  it('extracts positioned PDF text as rows and preserves numbers with leading zeros', () => {
    expect(groupPdfTextRows([
      { text: 'Số', x: 10, y: 20, width: 12, height: 10 },
      { text: 'HĐ', x: 24, y: 21, width: 12, height: 10 },
      { text: 'Tiền', x: 90, y: 20, width: 24, height: 10 },
      { text: '0017', x: 10, y: 40, width: 24, height: 10 },
      { text: '9000', x: 90, y: 40, width: 24, height: 10 },
    ])).toEqual([['Số HĐ', 'Tiền'], ['0017', '9000']]);
  });
  it('treats search and replacements as literal text', () => {
    expect(findTextMatches('HĐ (a+b) và (A+B)', 'a+b')).toEqual([{ start: 4, length: 3 }, { start: 13, length: 3 }]);
    expect('MST $1'.replace(literalSearch('$1')!, () => '$2')).toBe('MST $2');
  });
  it('edits text safely and extracts filtered formula values into a new sheet', () => {
    const sheet = createEmptySheet('HoaDon');
    sheet.protected = true;
    sheet.cells = { A1: { raw: 'Loại' }, A2: { raw: 'Mua vào' }, B2: { raw: '=1+2' }, A3: { raw: 'Mua vào', locked: true }, A4: { raw: 'Bán ra' } };
    const changed = replaceSheetText(sheet, 'mua', 'Nhập', false);
    expect(changed.replaced).toBe(1);
    expect(changed.sheet.cells.A2.raw).toBe('Nhập vào');
    expect(changed.sheet.cells.A3.raw).toBe('Mua vào');
    expect(changed.sheet.cells.B2.raw).toBe('=1+2');
    const workbook: WorkbookData = { id: 'w', title: 'Test', activeSheetId: sheet.id, namedRanges: [], sheets: [sheet], updatedAt: '2026-12-25' };
    const result = extractFilteredRows(workbook, sheet, { B2: 3 }, 0, 'mua vào', true);
    expect(result.count).toBe(2);
    expect(result.workbook.sheets[0]).toBe(sheet);
    expect(result.workbook.sheets[1].cells.B2.raw).toBe('3');
  });
  it('packages untouched invoice files and flags unmatched or ambiguous PDFs', () => {
    const entry = (id: string, sourceFileName: string, invoiceNumber: string) =>
      ({ id, sourceFileName, invoiceNumber, invoiceSerial: 'AA', sellerTaxCode: '0100109106', originalXml: '<xml/>', issueDate: '2026-12-25' } as ParsedInvoice);
    const xml = new Uint8Array([239, 187, 191, 60, 120]);
    const pdf = new Uint8Array([37, 80, 68, 70]);
    const entries = invoiceArchiveEntries([entry('a', 'hoa-don.xml', '17'), entry('b', 'khac.xml', '18')], {
      xml: { a: xml },
      pdf: [{ name: 'hoa-don.pdf', bytes: pdf }, { name: 'AA-18-a.pdf', bytes: pdf }, { name: 'AA-18-b.pdf', bytes: pdf }],
    });
    expect(entries.find((item) => item.path.endsWith('/hoa-don.xml'))?.content).toBe(xml);
    expect(entries.find((item) => item.path.endsWith('/hoa-don.pdf'))?.content).toBe(pdf);
    expect(entries.filter((item) => item.path.startsWith('PDF-chua-ghep/'))).toHaveLength(2);
    expect(entries.at(-1)?.content).toContain('Cần kiểm tra ghép cặp');
  });
});
