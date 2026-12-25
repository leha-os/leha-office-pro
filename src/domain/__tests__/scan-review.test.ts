// @vitest-environment node
// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { Document, Packer, Paragraph } from 'docx';
import * as XLSX from 'xlsx';
import { compareFiles } from '@infrastructure/fileComparison';
import { findInvoiceHints, foldSearch, reviewCsv } from '../accounting/scanReview';

describe('two-file comparison', () => {
  it('reports files with identical bytes regardless of filename', async () => {
    const left = new File(['abc'], 'A.bin');
    const right = new File(['abc'], 'B.bin');
    const result = await compareFiles(left, right);
    expect(result.sameBytes).toBe(true);
    expect(result.hashes[0]).toBe(result.hashes[1]);
  });

  it('aligns an inserted Word paragraph without flagging later paragraphs', async () => {
    async function document(name: string, lines: string[]) {
      const doc = new Document({ sections: [{ children: lines.map((line) => new Paragraph(line)) }] });
      const bytes = await Packer.toBlob(doc);
      return new File([await bytes.arrayBuffer()], name);
    }
    const left = await document('A.docx', ['Báo cáo', 'Số liệu cuối kỳ', 'Đã duyệt']);
    const right = await document('B.docx', ['Báo cáo', 'Ghi chú mới', 'Số liệu cuối kỳ', 'Đã duyệt']);
    const result = await compareFiles(left, right);
    expect(result.kind).toBe('word');
    expect(result.differences).toEqual([{ place: 'Đoạn – / 2', before: '', after: 'Ghi chú mới' }]);
  });

  it('compares workbook values, stored formulas, and missing sheets', async () => {
    function workbook(name: string, amount: number, formula: string, addSheet = false) {
      const book = XLSX.utils.book_new();
      const sheet = XLSX.utils.aoa_to_sheet([['Nội dung', 'Số tiền'], ['Hóa đơn', amount], ['Tổng', 0]]);
      sheet.B3.f = formula;
      XLSX.utils.book_append_sheet(book, sheet, 'Tháng 12');
      if (addSheet) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Chứng từ']]), 'Phụ lục');
      return new File([XLSX.write(book, { type: 'array', bookType: 'xlsx' })], name);
    }
    const result = await compareFiles(workbook('A.xlsx', 100, 'SUM(B2:B2)'), workbook('B.xlsx', 130, 'B2', true));
    expect(result.kind).toBe('spreadsheet');
    expect(result.differences).toEqual(expect.arrayContaining([
      { place: 'Tháng 12!B2', before: '100', after: '130' },
      { place: 'Tháng 12!B3', before: '=SUM(B2:B2)', after: '=B2' },
      { place: 'Phụ lục', before: '', after: 'Có sheet' },
    ]));
  });
});

describe('invoice scan review', () => {
  it('finds labeled OCR identifiers, preserves zeros, and avoids the conflicting number guess', () => {
    expect(findInvoiceHints('HÓA ĐƠN\nSố hóa đơn: 000017\nMã số thuế: 0100109106-001\nMST: 0100109106-001'))
      .toEqual({ taxCodes: ['0100109106-001'], invoiceNumber: '000017' });
    expect(findInvoiceHints('Số: 10\nSố: 11').invoiceNumber).toBe('');
    expect(foldSearch('CÔNG TY ĐỖ')).toBe('cong ty do');
  });

  it('quotes commas and prevents OCR-derived spreadsheet formulas in the review CSV', () => {
    expect(reviewCsv([['Bản gốc, có dấu', '=2+3', '000017']])).toBe('\uFEFF"Bản gốc, có dấu","\'=2+3","000017"\r\n');
  });
});
