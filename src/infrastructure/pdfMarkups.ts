// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { degrees, PDFDocument, rgb } from 'pdf-lib';

export type Area = { x: number; y: number; width: number; height: number };
export type PdfMark = Area & { page: number; kind: 'redact' | 'highlight' | 'text' | 'stamp'; text?: string; image?: Uint8Array };

export function selectionBox(a: { x: number; y: number }, b: { x: number; y: number }): Area {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

async function labelImage(text: string) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không thể tạo ảnh nhãn.');
  const font = '600 52px Segoe UI, sans-serif';
  ctx.font = font;
  canvas.width = Math.min(2900, Math.ceil(ctx.measureText(text).width) + 32);
  canvas.height = 86;
  ctx.font = font;
  ctx.fillStyle = '#13375a';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 16, 43, canvas.width - 32);
  return canvas.toDataURL('image/png');
}

export async function annotatePdf(bytes: ArrayBuffer, marks: PdfMark[]) {
  if (marks.some(({ kind }) => kind === 'redact')) {
    const { redactPdfRaster } = await import('./pdfViewer');
    return redactPdfRaster(bytes, marks.filter(({ kind }) => kind === 'redact'));
  }
  const doc = await PDFDocument.load(bytes);
  for (const mark of marks) {
    const page = doc.getPage(mark.page - 1);
    const crop = page.getCropBox();
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const swap = angle === 90 || angle === 270;
    const w = mark.width * (swap ? crop.height : crop.width);
    const h = mark.height * (swap ? crop.width : crop.height);
    const u = mark.x;
    const v = mark.y + mark.height;
    const corners: Record<number, [number, number]> = { 0: [u, 1 - v], 90: [v, u], 180: [1 - u, v], 270: [1 - v, 1 - u] };
    const [xp, yp] = corners[angle] ?? corners[0];
    const rect = { x: crop.x + xp * crop.width, y: crop.y + yp * crop.height, width: w, height: h, rotate: degrees(angle) };
    if (mark.kind === 'highlight') {
      page.drawRectangle({ ...rect, color: rgb(1, 0.86, 0.18), opacity: 0.31 });
    } else {
      const img = mark.kind === 'stamp' && mark.image ? await doc.embedPng(mark.image) : await doc.embedPng(await labelImage(mark.text || ''));
      const scale = Math.min(w / img.width, h / img.height);
      page.drawImage(img, { ...rect, width: img.width * scale, height: img.height * scale });
    }
  }
  return doc.save();
}
