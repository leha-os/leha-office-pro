// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { degrees, PDFDocument, PDFName, PDFPage, rgb, type PDFEmbeddedPage } from 'pdf-lib';
import JSZip from 'jszip';
import { parsePageSequence } from './pdfWorkbench';

export const PAPER = { A4: [595.28, 841.89], A3: [841.89, 1190.55], Letter: [612, 792] } as const;
const MM = 72 / 25.4;
type Source = { bytes: ArrayBuffer; count: number };
export type PageEdit = { source: number; page: number; rotation: number } | { blank: true };
type Rect = { x: number; y: number; width: number; height: number };
type Insets = { top: number; right: number; bottom: number; left: number };
type LayoutMode = '1' | '2' | '4' | '6' | '9' | 'booklet';

export async function assemblePdf(sources: Source[], plan: PageEdit[]) {
  if (!plan.length) throw new Error('Thêm ít nhất một trang để xuất PDF.');
  if (plan.length > 10_000) throw new Error('Bản xuất hỗ trợ tối đa 10.000 trang.');
  const result = await PDFDocument.create();
  const documents = new Map<number, PDFDocument>();
  for (const entry of plan) {
    if ('blank' in entry) {
      result.addPage([...PAPER.A4]);
      continue;
    }
    const source = sources[entry.source];
    if (!source || !Number.isInteger(entry.page) || entry.page < 1 || entry.page > source.count) {
      throw new Error('Trang nguồn không còn trong danh sách.');
    }
    let doc = documents.get(entry.source);
    if (!doc) {
      doc = await PDFDocument.load(source.bytes);
      documents.set(entry.source, doc);
    }
    const [page] = await result.copyPages(doc, [entry.page - 1]);
    page.setRotation(degrees((page.getRotation().angle + entry.rotation + 360) % 360));
    result.addPage(page);
  }
  return result.save();
}

export async function splitPdfIntoZip(bytes: ArrayBuffer, mode: 'each' | 'odd-even' | number) {
  const src = await PDFDocument.load(bytes);
  const count = src.getPageCount();
  if (typeof mode === 'number' && (!Number.isInteger(mode) || mode < 1)) throw new Error('Số trang mỗi phần phải là số nguyên dương.');
  const zip = new JSZip();
  const groups = mode === 'odd-even'
    ? [src.getPageIndices().filter((i) => i % 2 === 0), src.getPageIndices().filter((i) => i % 2 === 1)]
    : Array.from({ length: Math.ceil(count / (mode === 'each' ? 1 : mode)) }, (_, group) => {
      const step = mode === 'each' ? 1 : mode;
      return src.getPageIndices().slice(group * step, (group + 1) * step);
    });
  for (const [i, indices] of groups.entries()) {
    if (!indices.length) continue;
    const out = await PDFDocument.create();
    for (const page of await out.copyPages(src, indices)) out.addPage(page);
    const name = mode === 'odd-even' ? (i ? 'trang-chan' : 'trang-le') : `trang-${indices[0] + 1}-${indices.at(-1)! + 1}`;
    zip.file(name + '.pdf', await out.save());
  }
  return zip.generateAsync({ type: 'blob' });
}

function rotation(page: PDFPage) {
  return ((page.getRotation().angle % 360) + 360) % 360;
}

function unrotateInsets(page: PDFPage, margins: Insets) {
  const { left, right, top, bottom } = margins;
  switch (rotation(page)) {
    case 90: return { left: top, right: bottom, top: right, bottom: left };
    case 180: return { left: right, right: left, top: bottom, bottom: top };
    case 270: return { left: bottom, right: top, top: left, bottom: right };
    default: return margins;
  }
}

export async function cropPdf(bytes: ArrayBuffer, sequence: string, margins: Insets) {
  if (Object.values(margins).some((n) => !Number.isFinite(n) || n < 0)) throw new Error('Lề cắt phải là số không âm.');
  const doc = await PDFDocument.load(bytes);
  for (const index of new Set(parsePageSequence(sequence, doc.getPageCount()))) {
    const page = doc.getPage(index);
    const box = page.getCropBox();
    const { left, right, top, bottom } = unrotateInsets(page, margins);
    const width = box.width - (left + right) * MM;
    const height = box.height - (top + bottom) * MM;
    if (width < 5 || height < 5) throw new Error(`Lề cắt vượt vùng giấy của trang ${index + 1}.`);
    page.setCropBox(box.x + left * MM, box.y + bottom * MM, width, height);
  }
  return doc.save();
}

export function bookletOrder(count: number): Array<number | null> {
  const padded = Math.ceil(count / 4) * 4;
  const pages: Array<number | null> = [];
  for (let i = 0; i < padded / 4; i++) {
    const first = i * 2;
    const last = padded - i * 2 - 1;
    pages.push(last, first, first + 1, last - 1);
  }
  return pages.map((page) => page !== null && page < count ? page : null);
}

async function drawFittedPdf(target: PDFPage, source: PDFPage, box: Rect, opacity = 1, cached?: PDFEmbeddedPage, crop = source.getCropBox()) {
  const bounds = { left: crop.x, bottom: crop.y, right: crop.x + crop.width, top: crop.y + crop.height };
  const page = cached ?? await target.doc.embedPage(source, bounds);
  const angle = rotation(source);
  const sideways = angle === 90 || angle === 270;
  const w = sideways ? page.height : page.width;
  const h = sideways ? page.width : page.height;
  const scale = Math.min(box.width / w, box.height / h);
  const x = box.x + (box.width - w * scale) / 2;
  const y = box.y + (box.height - h * scale) / 2;
  const offsetX = angle === 180 ? page.width * scale : angle === 270 ? page.height * scale : 0;
  const offsetY = angle === 180 ? page.height * scale : angle === 90 ? page.width * scale : 0;
  target.drawPage(page, { x: x + offsetX, y: y + offsetY, xScale: scale, yScale: scale, rotate: degrees(-angle), opacity });
  return page;
}

export async function splitPdfSpreads(bytes: ArrayBuffer, sequence: string) {
  const doc = await PDFDocument.load(bytes);
  const selected = new Set(parsePageSequence(sequence, doc.getPageCount()));
  const out = await PDFDocument.create();
  for (const [index, source] of doc.getPages().entries()) {
    if (!selected.has(index)) {
      out.addPage((await out.copyPages(doc, [index]))[0]);
      continue;
    }
    const box = source.getCropBox();
    const angle = rotation(source);
    const sideways = angle === 90 || angle === 270;
    const reverse = angle === 180 || angle === 270;
    for (const side of reverse ? [1, 0] : [0, 1]) {
      const crop = sideways ? { ...box, y: box.y + side * box.height / 2, height: box.height / 2 }
        : { ...box, x: box.x + side * box.width / 2, width: box.width / 2 };
      const width = sideways ? crop.height : crop.width;
      const height = sideways ? crop.width : crop.height;
      const page = out.addPage([width, height]);
      if (source.node.Contents()) await drawFittedPdf(page, source, { x: 0, y: 0, width, height }, 1, undefined, crop);
    }
  }
  return out.save();
}

export async function imposePdf(bytes: ArrayBuffer, mode: LayoutMode, paper: keyof typeof PAPER, landscape: boolean, border: boolean) {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const [short, long] = PAPER[paper];
  const horizontal = mode === 'booklet' || landscape;
  const [width, height] = horizontal ? [long, short] : [short, long];
  const grids: Record<LayoutMode, [number, number]> = { '1': [1, 1], '2': horizontal ? [2, 1] : [1, 2], '4': [2, 2], '6': horizontal ? [3, 2] : [2, 3], '9': [3, 3], booklet: [2, 1] };
  const [cols, rows] = grids[mode];
  const perSheet = cols * rows;
  const margin = 18;
  const gap = 10;
  const w = (width - margin * 2 - (cols - 1) * gap) / cols;
  const h = (height - margin * 2 - (rows - 1) * gap) / rows;
  const order = mode === 'booklet' ? bookletOrder(src.getPageCount()) : src.getPageIndices();
  for (let i = 0; i < order.length; i += perSheet) {
    const page = out.addPage([width, height]);
    for (let slot = 0; slot < perSheet; slot++) {
      const index = order[i + slot];
      if (index == null) continue;
      const box = {
        x: margin + (slot % cols) * (w + gap),
        y: height - margin - Math.floor(slot / cols) * (h + gap) - h,
        width: w, height: h,
      };
      const source = src.getPage(index);
      if (source.node.Contents()) await drawFittedPdf(page, source, box);
      if (border) page.drawRectangle({ ...box, borderWidth: 0.5, borderColor: rgb(0.6, 0.65, 0.7) });
    }
  }
  return out.save();
}

export async function overlayPdf(bytes: ArrayBuffer, layerBytes: ArrayBuffer, sequence: string, opacity: number) {
  if (!Number.isFinite(opacity) || opacity <= 0 || opacity > 1) throw new Error('Độ đậm phải lớn hơn 0 và tối đa 100%.');
  const doc = await PDFDocument.load(bytes);
  const layer = await PDFDocument.load(layerBytes);
  const source = layer.getPages()[0];
  if (!source?.node.Contents()) throw new Error('Trang đầu của PDF chồng lớp không có nội dung.');
  let embedded: PDFEmbeddedPage | undefined;
  for (const index of new Set(parsePageSequence(sequence, doc.getPageCount()))) {
    const page = doc.getPage(index);
    embedded = await drawFittedPdf(page, source, page.getCropBox(), opacity, embedded);
  }
  return doc.save();
}

export async function flattenPdfFields(bytes: ArrayBuffer) {
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  if (!form.getFields().length) throw new Error('Tệp không có biểu mẫu có thể khóa.');
  if (form.getFields().some((field) => field.acroField.dict.lookupMaybe(PDFName.of('FT'), PDFName)?.asString() === '/Sig')) {
    throw new Error('Biểu mẫu có trường ký số. Hãy giữ tệp gốc.');
  }
  form.flatten({ updateFieldAppearances: false });
  return doc.save();
}
