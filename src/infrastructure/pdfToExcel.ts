// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { groupPdfTextRows } from '@domain/spreadsheet/pdfRows';
import { withPdf } from './pdfViewer';

export async function exportPdfRowsToExcel(bytes: ArrayBuffer) {
  const XLSX = await import('xlsx');
  return withPdf(bytes, async (doc) => {
    if (doc.numPages > 100) throw new Error('Xuất Excel hỗ trợ tối đa 100 trang mỗi lần.');
    const workbook = XLSX.utils.book_new();
    for (let index = 1; index <= doc.numPages; index++) {
      const page = await doc.getPage(index);
      const viewport = page.getViewport({ scale: 1, rotation: 0 });
      const content = await page.getTextContent();
      const items = content.items.flatMap((item) => {
        if (!('str' in item)) return [];
        const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]);
        return [{ text: item.str, x, y, width: item.width, height: Math.max(1, item.height) }];
      });
      const rows = groupPdfTextRows(items);
      if (rows.length) XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), `Trang ${index}`);
      page.cleanup();
    }
    if (!workbook.SheetNames.length) throw new Error('PDF chưa có lớp văn bản. Hãy dùng OCR trước khi trích bảng.');
    return new Blob([XLSX.write(workbook, { bookType: 'xlsx', type: 'array' })], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
  });
}
