// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { getPdfPageTexts } from './pdfViewer';

export async function exportPdfTextToWord(bytes: ArrayBuffer) {
  const pages = await getPdfPageTexts(bytes);
  if (!pages.some((page) => page.trim())) throw new Error('PDF chưa có lớp văn bản. Hãy nhận dạng chữ bằng OCR trước.');
  const { Document, Packer, Paragraph, TextRun } = await import('docx');
  const children = pages.flatMap((text, index) =>
    (text ? text.split(/\n+/) : ['']).map((line, row) => new Paragraph({
      pageBreakBefore: index > 0 && row === 0,
      children: [new TextRun({ text: line, font: 'Arial', size: 22 })],
    })),
  );
  return Packer.toBlob(new Document({ sections: [{ children }] }));
}
