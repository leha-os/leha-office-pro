// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import * as XLSX from 'xlsx';
import type { Paragraph as DocxParagraph, Table as DocxTable } from 'docx';
import { isProtectedIdentifier } from '../domain/shared/types';
import {
  createEmptySheet,
  toCellAddress,
  type SheetCell,
  type WorkbookData,
} from '../domain/spreadsheet/types';

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function downloadText(content: string, fileName: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([content], { type: mime }), fileName);
}

export function importSpreadsheetBuffer(buffer: ArrayBuffer, fileName: string): WorkbookData {
  const wb = XLSX.read(buffer, { type: 'array', cellFormula: true, cellNF: true, raw: false });
  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const ref = ws['!ref'] ?? 'A1:J30';
    const range = XLSX.utils.decode_range(ref);
    const rows = Math.max(40, range.e.r + 10);
    const cols = Math.max(16, range.e.c + 4);
    const sheet = createEmptySheet(name, rows, cols);

    for (const key of Object.keys(ws)) {
      if (key.startsWith('!')) continue;
      const cell = ws[key] as XLSX.CellObject;
      const rawText = cell.f ? `=${cell.f}` : cell.w ?? String(cell.v ?? '');
      const style = isProtectedIdentifier(rawText) || cell.t === 's' ? { format: 'text' as const } : undefined;
      sheet.cells[key] = {
        raw: rawText,
        value: cell.v as string | number | boolean | null,
        style,
      };
    }
    return sheet;
  });

  return {
    id: `wb-${Date.now()}`,
    title: fileName.replace(/\.(xlsx|xls|xlsm|ods|csv)$/i, ''),
    fileName,
    sheets: sheets.length ? sheets : [createEmptySheet('Sheet1')],
    activeSheetId: sheets[0]?.id ?? 'sheet-1',
    namedRanges: [],
    updatedAt: new Date().toISOString(),
  };
}

export function exportWorkbookToBuffer(
  workbook: WorkbookData,
  computedValues: Record<string, Record<string, string | number | boolean | null>>,
  format: 'xlsx' | 'xls' | 'ods' | 'csv' = 'xlsx'
): Uint8Array {
  const outWb = XLSX.utils.book_new();
  for (const sheet of workbook.sheets) {
    const ws: XLSX.WorkSheet = {};
    let maxR = 0;
    let maxC = 0;
    const addresses = new Set([...Object.keys(sheet.cells)]);
    for (const addr of addresses) {
      const cell: SheetCell = sheet.cells[addr];
      if (!cell || cell.raw === '') continue;
      const decoded = XLSX.utils.decode_cell(addr);
      if (decoded.r > maxR) maxR = decoded.r;
      if (decoded.c > maxC) maxC = decoded.c;

      const comp = computedValues[sheet.name]?.[addr];
      if (cell.raw.startsWith('=')) {
        ws[addr] = {
          f: cell.raw.slice(1),
          t: typeof comp === 'number' ? 'n' : typeof comp === 'boolean' ? 'b' : 's',
          v: comp ?? '',
        };
      } else if (cell.style?.format === 'text' || isProtectedIdentifier(cell.raw)) {
        ws[addr] = { t: 's', v: cell.raw, z: '@' };
      } else if (typeof comp === 'number') {
        ws[addr] = { t: 'n', v: comp };
      } else {
        ws[addr] = { t: 's', v: cell.raw };
      }
    }
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
    XLSX.utils.book_append_sheet(outWb, ws, sheet.name.slice(0, 31));
  }
  const arr = XLSX.write(outWb, { type: 'array', bookType: format });
  return new Uint8Array(arr);
}

export function exportRecordsToXlsx(rows: Record<string, string | number>[], sheetName: string, fileName: string): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const arr = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  downloadBlob(
    new Blob([arr], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`
  );
}

export function recordsFromWorkbookSheet(
  workbook: WorkbookData,
  sheetName: string,
  computedValues: Record<string, string | number | boolean | null>
): Record<string, string>[] {
  const sheet = workbook.sheets.find((s) => s.name === sheetName);
  if (!sheet) return [];
  const headers: string[] = [];
  for (let c = 0; c < sheet.cols; c++) {
    const h = String(computedValues[toCellAddress(0, c)] ?? sheet.cells[toCellAddress(0, c)]?.raw ?? '').trim();
    headers.push(h);
  }
  const records: Record<string, string>[] = [];
  for (let r = 1; r < sheet.rows; r++) {
    let any = false;
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      const addr = toCellAddress(r, c);
      const val = String(computedValues[addr] ?? sheet.cells[addr]?.raw ?? '').trim();
      if (val) any = true;
      rec[headers[c]] = val;
    }
    if (any) records.push(rec);
  }
  return records;
}

export async function readDocxAsPlainText(buffer: ArrayBuffer): Promise<string> {
  const { default: mammoth } = await import('mammoth');
  const input = typeof window === 'undefined' ? { buffer: Buffer.from(buffer) } : { arrayBuffer: buffer };
  const result = await mammoth.extractRawText(input);
  return result.value;
}

export async function generateDecree30DocxBlob(doc: {
  issuingOrg: string;
  docNumber: string;
  placeAndDate: string;
  title: string;
  subject: string;
  bodyText: string;
  recipients: string;
  signerRole: string;
  signerName: string;
  marginsMm: { top: number; bottom: number; left: number; right: number };
}): Promise<Blob> {
  const {
    Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun,
    WidthType, BorderStyle, AlignmentType, convertMillimetersToTwip,
  } = await import('docx');
  const noBorders = {
    top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
    right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  };

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 40, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: doc.issuingOrg.toUpperCase(), bold: true, size: 24, font: 'Times New Roman' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: doc.docNumber, size: 24, font: 'Times New Roman' })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 60, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', bold: true, size: 24, font: 'Times New Roman' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: 'Độc lập - Tự do - Hạnh phúc', bold: true, size: 26, underline: {}, font: 'Times New Roman' })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120 },
                children: [new TextRun({ text: doc.placeAndDate, italics: true, size: 24, font: 'Times New Roman' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const children: Array<DocxParagraph | DocxTable> = [headerTable, new Paragraph({ text: '', spacing: { after: 200 } })];
  if (doc.title.trim()) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: doc.title.toUpperCase(), bold: true, size: 28, font: 'Times New Roman', color: '000000' })],
      })
    );
  }
  if (doc.subject.trim()) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 240 },
        children: [new TextRun({ text: doc.subject, bold: true, size: 26, font: 'Times New Roman' })],
      })
    );
  }
  for (const para of doc.bodyText.split(/\r?\n/)) {
    children.push(
      new Paragraph({
        spacing: { after: 120, line: 276 },
        indent: para.trim() ? { firstLine: convertMillimetersToTwip(12) } : undefined,
        children: [new TextRun({ text: para, size: 26, font: 'Times New Roman' })],
      })
    );
  }

  const footerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                children: [new TextRun({ text: 'Nơi nhận:', bold: true, italics: true, size: 24, font: 'Times New Roman' })],
              }),
              ...doc.recipients.split(/\r?\n/).map(
                (line) =>
                  new Paragraph({
                    children: [new TextRun({ text: line, size: 22, font: 'Times New Roman' })],
                  })
              ),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: noBorders,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: doc.signerRole.toUpperCase(), bold: true, size: 26, font: 'Times New Roman' })],
              }),
              new Paragraph({ text: '', spacing: { after: 720 } }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: doc.signerName, bold: true, size: 26, font: 'Times New Roman' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
  children.push(new Paragraph({ text: '', spacing: { before: 240 } }), footerTable);

  const docxFile = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
            },
            margin: {
              top: convertMillimetersToTwip(doc.marginsMm.top),
              bottom: convertMillimetersToTwip(doc.marginsMm.bottom),
              left: convertMillimetersToTwip(doc.marginsMm.left),
              right: convertMillimetersToTwip(doc.marginsMm.right),
            },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBlob(docxFile);
}

export interface DeckSlide {
  id: string;
  title: string;
  subtitle?: string;
  bullets: string[];
  notes: string;
  kpis?: Array<{ label: string; value: string }>;
}

export async function exportDeckToPptx(
  title: string,
  slides: DeckSlide[],
  theme: { primary: string; accent: string; bg: string; text: string }
): Promise<Blob> {
  const { default: PptxGenJS } = await import('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'LEHA Office Pro';
  pptx.title = title;

  for (const s of slides) {
    const slide = pptx.addSlide();
    slide.background = { color: theme.bg.replace('#', '') };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.12, fill: { color: theme.accent.replace('#', '') } });
    slide.addText(s.title, {
      x: 0.7,
      y: 0.55,
      w: 11.9,
      h: 0.85,
      fontSize: 28,
      bold: true,
      color: theme.primary.replace('#', ''),
      fontFace: 'Arial',
    });
    if (s.subtitle) {
      slide.addText(s.subtitle, {
        x: 0.7,
        y: 1.35,
        w: 11.9,
        h: 0.5,
        fontSize: 16,
        color: '64748B',
        fontFace: 'Arial',
      });
    }
    if (s.kpis?.length) {
      const cardW = 11.9 / s.kpis.length - 0.25;
      s.kpis.forEach((k, idx) => {
        const x = 0.7 + idx * (cardW + 0.25);
        slide.addShape(pptx.ShapeType.roundRect, { x, y: 2.0, w: cardW, h: 1.45, fill: { color: 'F1F5F9' }, rectRadius: 0.1 });
        slide.addText(k.value, { x: x + 0.2, y: 2.25, w: cardW - 0.4, h: 0.65, fontSize: 26, bold: true, color: theme.primary.replace('#', '') });
        slide.addText(k.label, { x: x + 0.2, y: 2.9, w: cardW - 0.4, h: 0.4, fontSize: 13, color: '475569' });
      });
    }
    if (s.bullets.length) {
      slide.addText(
        s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
        {
          x: 0.8,
          y: s.kpis?.length ? 3.85 : 2.1,
          w: 11.6,
          h: 3.1,
          fontSize: 18,
          color: theme.text.replace('#', ''),
          fontFace: 'Arial',
          paraSpaceAfter: 10,
        }
      );
    }
    if (s.notes) slide.addNotes(s.notes);
  }

  return (await pptx.write({ outputType: 'blob' })) as Blob;
}

export async function mergePdfs(buffers: ArrayBuffer[]): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf);
    const pages = await merged.copyPages(src, src.getPageIndices());
    pages.forEach((p) => merged.addPage(p));
  }
  return merged.save();
}

export async function splitPdfByRange(buffer: ArrayBuffer, fromPage1: number, toPage1: number): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(buffer);
  const out = await PDFDocument.create();
  const total = src.getPageCount();
  const start = Math.max(0, fromPage1 - 1);
  const end = Math.min(total - 1, toPage1 - 1);
  const indices: number[] = [];
  for (let i = start; i <= end; i++) indices.push(i);
  const pages = await out.copyPages(src, indices);
  pages.forEach((p) => out.addPage(p));
  return out.save();
}

export async function rotateAndWatermarkPdf(
  buffer: ArrayBuffer,
  options: { rotateDeg?: number; watermarkText?: string; addPageNumbers?: boolean }
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb, degrees } = await import('pdf-lib');
  const pdf = await PDFDocument.load(buffer);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages = pdf.getPages();
  pages.forEach((page, idx) => {
    if (options.rotateDeg) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + options.rotateDeg) % 360));
    }
    const { width, height } = page.getSize();
    if (options.watermarkText) {
      page.drawText(options.watermarkText, {
        x: width * 0.16,
        y: height * 0.45,
        size: 36,
        font,
        color: rgb(0.55, 0.6, 0.68),
        opacity: 0.25,
        rotate: degrees(32),
      });
    }
    if (options.addPageNumbers) {
      page.drawText(`${idx + 1} / ${pages.length}`, {
        x: width - 64,
        y: 22,
        size: 10,
        font,
        color: rgb(0.35, 0.4, 0.48),
      });
    }
  });
  return pdf.save();
}

export async function imagesToPdf(files: Array<{ name: string; bytes: ArrayBuffer; mime: string }>): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  for (const f of files) {
    const img = f.mime.includes('png') ? await pdf.embedPng(f.bytes) : await pdf.embedJpg(f.bytes);
    const page = pdf.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  return pdf.save();
}

export async function inspectPdfMetadata(buffer: ArrayBuffer): Promise<{
  pageCount: number;
  title?: string;
  author?: string;
  producer?: string;
  hasSignatureDictionary: boolean;
  formFieldNames: string[];
}> {
  const { PDFDocument } = await import('pdf-lib');
  const textSample = new TextDecoder('latin1').decode(new Uint8Array(buffer));
  const hasSignatureDictionary = textSample.includes('/Type /Sig') || textSample.includes('/ByteRange');
  const pdf = await PDFDocument.load(buffer);
  const form = pdf.getForm();
  return {
    pageCount: pdf.getPageCount(),
    title: pdf.getTitle(),
    author: pdf.getAuthor(),
    producer: pdf.getProducer(),
    hasSignatureDictionary,
    formFieldNames: form.getFields().map((f) => f.getName()),
  };
}

export async function createZipArchive(entries: Array<{ path: string; content: string | Blob | Uint8Array }>): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.path, entry.content);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function extractZipEntries(buffer: ArrayBuffer): Promise<Array<{ name: string; ext: string; readText: () => Promise<string>; readBytes: () => Promise<ArrayBuffer> }>> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buffer);
  const out: Array<{ name: string; ext: string; readText: () => Promise<string>; readBytes: () => Promise<ArrayBuffer> }> = [];
  zip.forEach((relativePath, file) => {
    if (file.dir) return;
    const base = relativePath.split('/').pop() ?? relativePath;
    const dot = base.lastIndexOf('.');
    const ext = dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
    out.push({
      name: base,
      ext,
      readText: () => file.async('string'),
      readBytes: () => file.async('arraybuffer'),
    });
  });
  return out;
}

export async function generateQrDataUrl(text: string): Promise<string> {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toDataURL(text, { margin: 2, width: 280, color: { dark: '#0F172A', light: '#FFFFFF' } });
}

export async function generateQrSvg(text: string): Promise<string> {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toString(text, { type: 'svg', margin: 2 });
}
