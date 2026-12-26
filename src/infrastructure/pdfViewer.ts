// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
/// <reference types="vite/client" />
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import type { PdfMark } from './pdfMarkups';

GlobalWorkerOptions.workerSrc = workerUrl;

export async function withPdf<T>(bytes: ArrayBuffer, work: (doc: PDFDocumentProxy) => Promise<T>): Promise<T> {
  const task = getDocument({ data: bytes.slice(0), isEvalSupported: false });
  try { return await work(await task.promise); }
  finally { await task.destroy(); }
}

export async function renderPdfPage(doc: PDFDocumentProxy, number: number, maxSide: number, extraRotation = 0) {
  const page = await doc.getPage(number);
  const rotation = (page.rotate + extraRotation) % 360;
  const base = page.getViewport({ scale: 1, rotation });
  const viewport = page.getViewport({ scale: maxSide / Math.max(base.width, base.height), rotation });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  const context = canvas.getContext('2d', { alpha: false });
  if (!context) throw new Error('Máy này không tạo được bản xem trước.');
  await page.render({ canvasContext: context, viewport }).promise;
  page.cleanup();
  return { canvas, width: base.width, height: base.height };
}

export function imageBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('Không thể tạo ảnh trang PDF.'));
  }, type, quality));
}

export function previewPdfPage(bytes: ArrayBuffer, page: number, rotation = 0) {
  return withPdf(bytes, async (doc) => imageBlob((await renderPdfPage(doc, page, 900, rotation)).canvas, 'image/png'));
}

export function downloadPdfImages(bytes: ArrayBuffer) {
  return withPdf(bytes, async (doc) => {
    const zip = new JSZip();
    for (let page = 1; page <= doc.numPages; page++) {
      const { canvas } = await renderPdfPage(doc, page, 1600);
      const jpeg = await imageBlob(canvas, 'image/jpeg', 0.9);
      zip.file(`Trang-${String(page).padStart(String(doc.numPages).length, '0')}.jpg`, await jpeg.arrayBuffer());
      canvas.width = 0;
    }
    return zip.generateAsync({ type: 'blob' });
  });
}

export function getPdfPageTexts(bytes: ArrayBuffer, maxPages = 250) {
  return withPdf(bytes, async (doc) => {
    if (doc.numPages > maxPages) throw new Error(`Tệp có hơn ${maxPages} trang. Hãy chia tệp rồi thử lại.`);
    const pages: string[] = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const pdfPage = await doc.getPage(page);
      const content = await pdfPage.getTextContent();
      const text = content.items.map((item) => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('');
      pdfPage.cleanup();
      pages.push(text.trim());
    }
    return pages;
  });
}

export async function readPdfText(bytes: ArrayBuffer) {
  const pages = await getPdfPageTexts(bytes, Infinity);
  if (!pages.some(Boolean)) throw new Error('PDF chưa có lớp văn bản. Các trang scan cần OCR.');
  return pages.map((page, i) => `--- Trang ${i + 1} ---\n${page}`).join('\n\n');
}

export function compressPdfScan(bytes: ArrayBuffer, maxSide: number, quality: number, grayscale = false) {
  return withPdf(bytes, async (doc) => {
    const out = await PDFDocument.create();
    for (let page = 1; page <= doc.numPages; page++) {
      const { canvas, width, height } = await renderPdfPage(doc, page, maxSide);
      if (grayscale) {
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Không tạo được ảnh thang xám.');
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        for (let i = 0; i < pixels.data.length; i += 4) {
          const value = 0.2126 * pixels.data[i] + 0.7152 * pixels.data[i + 1] + 0.0722 * pixels.data[i + 2];
          pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
        }
        context.putImageData(pixels, 0, 0);
      }
      const jpeg = await imageBlob(canvas, 'image/jpeg', quality);
      const image = await out.embedJpg(await jpeg.arrayBuffer());
      out.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
      canvas.width = 0;
    }
    const result = await out.save();
    if (!grayscale && result.length >= bytes.byteLength) throw new Error('Bản nén lớn hơn hoặc bằng bản gốc. Chọn mức nhẹ hơn hoặc dùng bản gốc.');
    return result;
  });
}

export function findBlankPdfPages(bytes: ArrayBuffer) {
  return withPdf(bytes, async (doc) => {
    if (doc.numPages > 300) throw new Error('Dò trang trắng hỗ trợ tối đa 300 trang mỗi lần.');
    const blank: number[] = [];
    for (let number = 1; number <= doc.numPages; number++) {
      const page = await doc.getPage(number);
      const [{ items }, annotations] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
      if (annotations.length || items.some((item) => 'str' in item && item.str.trim())) continue;
      const { canvas } = await renderPdfPage(doc, number, 460);
      const context = canvas.getContext('2d');
      if (context) {
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        let allWhite = true;
        for (let i = 0; i < data.length; i += 4) {
          if (Math.min(data[i], data[i + 1], data[i + 2]) < 242) { allWhite = false; break; }
        }
        if (allWhite) blank.push(number);
      }
      canvas.width = 0;
    }
    return blank;
  });
}

export function exportPdfAttachments(bytes: ArrayBuffer) {
  return withPdf(bytes, async (doc) => {
    const attachments = await doc.getAttachments() as Record<string, { filename: string; content: Uint8Array }> | null;
    if (!attachments || !Object.keys(attachments).length) throw new Error('PDF không có tệp đính kèm.');
    const zip = new JSZip();
    Object.values(attachments).forEach(({ filename, content }, i) => {
      const name = filename.split(/[\\/]/).at(-1)?.replace(/[<>:"|?*\u0000-\u001f]/g, '-') || 'tep';
      zip.file(`${String(i + 1).padStart(3, '0')}-${name}`, content);
    });
    return zip.generateAsync({ type: 'blob' });
  });
}

export function redactPdfRaster(bytes: ArrayBuffer, marks: PdfMark[]) {
  if (!marks.length) throw new Error('Khoanh ít nhất một vùng cần che.');
  return withPdf(bytes, async (doc) => {
    if (doc.numPages > 100) throw new Error('Bản che thông tin hỗ trợ tối đa 100 trang mỗi lần.');
    const result = await PDFDocument.create();
    for (let page = 1; page <= doc.numPages; page++) {
      const { canvas, width, height } = await renderPdfPage(doc, page, 2200);
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Không thể tạo ảnh đã che.');
        ctx.fillStyle = '#000';
        for (const mark of marks.filter((item) => item.page === page)) {
          const x = Math.floor(mark.x * canvas.width) - 2;
          const y = Math.floor(mark.y * canvas.height) - 2;
          const right = Math.ceil((mark.x + mark.width) * canvas.width) + 2;
          const bottom = Math.ceil((mark.y + mark.height) * canvas.height) + 2;
          ctx.fillRect(x, y, right - x, bottom - y);
        }
        const jpeg = await imageBlob(canvas, 'image/jpeg', 0.94);
        const image = await result.embedJpg(await jpeg.arrayBuffer());
        result.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
      } finally { canvas.width = 0; }
    }
    return result.save();
  });
}
