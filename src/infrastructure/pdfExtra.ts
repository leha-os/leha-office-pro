// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { parsePageSequence } from './pdfWorkbench';

type Info = { title: string; author: string; subject: string; keywords: string };

export async function getPdfInfo(bytes: ArrayBuffer): Promise<Info> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return { title: doc.getTitle() ?? '', author: doc.getAuthor() ?? '', subject: doc.getSubject() ?? '', keywords: doc.getKeywords() ?? '' };
}

export async function setPdfInfo(bytes: ArrayBuffer, info: Info) {
  const doc = await PDFDocument.load(bytes);
  doc.setTitle(info.title);
  doc.setAuthor(info.author);
  doc.setSubject(info.subject);
  doc.setKeywords(info.keywords.split(',').map((keyword) => keyword.trim()).filter(Boolean));
  return doc.save();
}

export async function rotatePdfPages(bytes: ArrayBuffer, sequence: string, angle: 90 | 180 | 270) {
  const doc = await PDFDocument.load(bytes);
  for (const i of new Set(parsePageSequence(sequence, doc.getPageCount()))) {
    const page = doc.getPage(i);
    page.setRotation(degrees(((page.getRotation().angle + angle) % 360 + 360) % 360));
  }
  return doc.save();
}

export async function numberPdfPages(bytes: ArrayBuffer, sequence: string, start: number) {
  if (!Number.isSafeInteger(start) || start < 0 || start > 999999) throw new Error('Số bắt đầu phải trong khoảng 0–999.999.');
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  [...new Set(parsePageSequence(sequence, doc.getPageCount()))].forEach((index, i) => {
    const page = doc.getPage(index);
    const box = page.getCropBox();
    const label = String(start + i);
    const w = font.widthOfTextAtSize(label, 11);
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const [x, y] = angle === 90 ? [15, box.height - 22 - w] : angle === 180 ? [22 + w, box.height - 15]
      : angle === 270 ? [box.width - 15, 22 + w] : [box.width - 22 - w, 15];
    page.drawText(label, { x: box.x + x, y: box.y + y, rotate: degrees(angle), font, size: 11, color: rgb(0.3, 0.35, 0.4) });
  });
  return doc.save();
}

export async function watermarkPdfPages(bytes: ArrayBuffer, sequence: string, text: string, opacity: number) {
  const doc = await PDFDocument.load(bytes);
  const canvas = document.createElement('canvas');
  canvas.width = 1800;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Không tạo được dấu chìm.');
  ctx.font = '700 106px Segoe UI, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#536b83';
  ctx.fillText(text, 900, 90, 1730);
  const image = await doc.embedPng(canvas.toDataURL('image/png'));
  for (const index of new Set(parsePageSequence(sequence, doc.getPageCount()))) {
    const page = doc.getPage(index);
    const box = page.getCropBox();
    const turn = degrees(page.getRotation().angle + 35);
    const radians = turn.angle * Math.PI / 180;
    const width = Math.min(box.width, box.height) * 0.9;
    const height = width / 10;
    page.drawImage(image, {
      x: box.x + box.width / 2 - (width * Math.cos(radians) - height * Math.sin(radians)) / 2,
      y: box.y + box.height / 2 - (width * Math.sin(radians) + height * Math.cos(radians)) / 2,
      width, height, rotate: turn, opacity,
    });
  }
  return doc.save();
}

export async function addPdfAttachments(bytes: ArrayBuffer, attachments: File[]) {
  if (attachments.length > 20 || attachments.reduce((total, file) => total + file.size, 0) > 100 * 1024 * 1024) {
    throw new Error('Mỗi lần đính kèm tối đa 20 tệp, tổng dung lượng tối đa 100 MiB.');
  }
  const doc = await PDFDocument.load(bytes);
  if (new Set(attachments.map((file) => file.name.toLowerCase())).size !== attachments.length) {
    throw new Error('Hãy đổi tên các tệp đính kèm trùng tên.');
  }
  for (const file of attachments) await doc.attach(await file.arrayBuffer(), file.name, { mimeType: file.type || undefined });
  return doc.save();
}
