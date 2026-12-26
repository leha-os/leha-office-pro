// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { findInvoiceHints, reviewCsv } from '@domain/accounting/scanReview';
import { toFileSlug } from '@domain/shared/vietnamese';
import { hashFileBytesNative, recognizeScanPage } from './tauriBridge';
import { getPdfPageTexts, imageBlob, renderPdfPage, withPdf } from './pdfViewer';

const MAX_FILE_BYTES = 75 * 1024 * 1024;
const MAX_BATCH_BYTES = 300 * 1024 * 1024;
const MAX_PAGES = 50;

export interface ScanResult {
  name: string;
  outputName: string;
  state: 'ready' | 'duplicate' | 'failed';
  message: string;
  text: string;
  taxCodes: string[];
  invoiceNumber: string;
  pdf?: Uint8Array;
}

async function imageFileToJpeg(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Không đọc được ảnh để OCR.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await imageBlob(canvas, 'image/jpeg', 0.92);
  } finally {
    bitmap.close();
  }
}

async function recognizePdf(bytes: ArrayBuffer, notify: (page: number, total: number) => void, signal: AbortSignal) {
  const pages = await getPdfPageTexts(bytes, MAX_PAGES);
  const needsOcr = pages.some((page) => page.replace(/\s/g, '').length < 24);
  if (!needsOcr) return { pdf: new Uint8Array(bytes), text: pages.join('\n\n'), changed: false };

  const source = await PDFDocument.load(bytes);
  const result = await PDFDocument.create();
  await withPdf(bytes, async (doc) => {
    for (let i = 0; i < pages.length; i++) {
      signal.throwIfAborted();
      notify(i + 1, pages.length);
      if (pages[i].replace(/\s/g, '').length >= 24) {
        result.addPage((await result.copyPages(source, [i]))[0]);
        continue;
      }

      const { canvas, width, height } = await renderPdfPage(doc, i + 1, 2400);
      let ocr: ArrayBuffer;
      try {
        ocr = await recognizeScanPage(await imageBlob(canvas, 'image/jpeg', 0.92));
      } finally { canvas.width = 0; }
      pages[i] = (await getPdfPageTexts(ocr, 1))[0] || '';
      const layer = await PDFDocument.load(ocr);
      const [page] = await result.copyPages(layer, [0]);
      page.scale(width / page.getWidth(), height / page.getHeight());
      result.addPage(page);
    }
  });
  return { pdf: await result.save(), text: pages.join('\n\n'), changed: true };
}

function failed(file: File, state: 'duplicate' | 'failed', message: string): ScanResult {
  return { name: file.name, outputName: '', state, message, text: '', taxCodes: [], invoiceNumber: '' };
}

export async function scanInvoices(files: File[], notify: (message: string) => void, signal: AbortSignal) {
  if (files.length > 40 || files.reduce((total, file) => total + file.size, 0) > MAX_BATCH_BYTES) {
    throw new Error('Mỗi lượt xử lý tối đa 40 tệp và tổng cộng 300 MiB.');
  }

  const results: ScanResult[] = [];
  const seen = new Map<string, string>();
  for (const [index, file] of files.entries()) {
    if (signal.aborted) break;
    try {
      if (!file.size || file.size > MAX_FILE_BYTES) throw new Error('Tệp trống hoặc lớn hơn 75 MiB.');
      notify(`${index + 1}/${files.length} · ${file.name}`);
      const bytes = await file.arrayBuffer();
      const { sha256 } = await hashFileBytesNative(new Uint8Array(bytes));
      const original = seen.get(sha256);
      if (original) {
        results.push(failed(file, 'duplicate', `Trùng nội dung với ${original}`));
        continue;
      }

      let output: { pdf: Uint8Array; text: string; changed: boolean };
      if (/\.pdf$/i.test(file.name)) {
        output = await recognizePdf(bytes, (page, total) =>
          notify(`${index + 1}/${files.length} · ${file.name} · Trang ${page}/${total}`), signal);
      } else if (/\.(?:jpe?g|png|webp|bmp)$/i.test(file.name)) {
        const recognized = await recognizeScanPage(await imageFileToJpeg(file));
        output = { pdf: new Uint8Array(recognized), text: (await getPdfPageTexts(recognized, 1))[0] ?? '', changed: true };
      } else {
        throw new Error('Chọn PDF hoặc ảnh JPG, PNG, WebP, BMP.');
      }
      if (signal.aborted) break;
      seen.set(sha256, file.name);
      const hints = findInvoiceHints(output.text);
      const slug = toFileSlug(file.name.replace(/\.[^.]+$/, '')).slice(0, 65) || 'hoa-don';
      const identifier = hints.invoiceNumber ? `-hd-${hints.invoiceNumber}` : '';
      results.push({
        name: file.name, outputName: `${String(index + 1).padStart(3, '0')}-${slug}${identifier}`,
        state: 'ready', message: output.text.trim()
          ? output.changed ? 'Đã tạo bản PDF tìm kiếm được' : 'Dùng văn bản sẵn trong PDF'
          : 'Không nhận được chữ, cần kiểm tra ảnh',
        text: output.text, pdf: output.pdf, ...hints,
      });
    } catch (error) {
      if (signal.aborted) break;
      results.push(failed(file, 'failed', error instanceof Error ? error.message : String(error)));
    }
  }
  return results;
}

export async function archiveScans(results: ScanResult[], period: string) {
  const zip = new JSZip();
  const folder = zip.folder(period)!;
  const rows = [['Tệp nguồn', 'Tệp trong ZIP', 'MST gợi ý', 'Số hóa đơn gợi ý', 'Trạng thái']];
  for (const row of results) {
    if (row.pdf) {
      folder.file(`PDF/${row.outputName}.pdf`, row.pdf);
      folder.file(`Van-ban/${row.outputName}.txt`, row.text);
    }
    rows.push([row.name, row.pdf ? `PDF/${row.outputName}.pdf` : '', row.taxCodes.join('/'), row.invoiceNumber, row.message]);
  }
  folder.file('Bang-ra-soat.csv', reviewCsv(rows));
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [30, 36, 20, 22, 40].map((wch) => ({ wch }));
  sheet['!autofilter'] = { ref: `A1:E${rows.length}` };
  XLSX.utils.book_append_sheet(workbook, sheet, 'Rà soát');
  folder.file('Bang-ra-soat.xlsx', new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' })));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}
