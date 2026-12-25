// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { PDFCheckBox, PDFDocument, PDFDropdown, PDFName, PDFRadioGroup, PDFRef, PDFTextField } from 'pdf-lib';

export type EditablePdfField =
  | { name: string; kind: 'text'; value: string }
  | { name: string; kind: 'check'; value: boolean }
  | { name: string; kind: 'choice'; value: string; options: string[] };

export async function getPdfFields(bytes: ArrayBuffer) {
  const pdf = await PDFDocument.load(bytes);
  const result: EditablePdfField[] = [];
  for (const field of pdf.getForm().getFields()) {
    const name = field.getName();
    if (field.isReadOnly()) continue;
    if (field instanceof PDFTextField) result.push({ name, kind: 'text', value: field.getText() ?? '' });
    if (field instanceof PDFCheckBox) result.push({ name, kind: 'check', value: field.isChecked() });
    if (field instanceof PDFDropdown) result.push({ name, kind: 'choice', value: field.getSelected()[0] ?? '', options: field.getOptions() });
    if (field instanceof PDFRadioGroup) result.push({ name, kind: 'choice', value: field.getSelected() ?? '', options: field.getOptions() });
  }
  return result;
}

export async function savePdfForm(bytes: ArrayBuffer, changes: EditablePdfField[]) {
  const pdf = await PDFDocument.load(bytes);
  const form = pdf.getForm();
  for (const edit of changes) {
    const field = form.getField(edit.name);
    if (edit.kind === 'text' && field instanceof PDFTextField) field.setText(edit.value);
    if (edit.kind === 'check' && field instanceof PDFCheckBox) {
      if (edit.value) field.check(); else field.uncheck();
    }
    if (edit.kind === 'choice' && (field instanceof PDFDropdown || field instanceof PDFRadioGroup)) {
      if (edit.value) field.select(edit.value); else field.clear();
    }
  }
  return pdf.save();
}

export function parsePageSequence(sequence: string, count: number): number[] {
  const pages: number[] = [];
  for (const segment of sequence.split(',')) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(segment);
    if (!match) throw new Error('Nhập danh sách trang, ví dụ 3, 1-2, 5.');
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    if (start < 1 || start > count || end < 1 || end > count) throw new Error(`Trang phải từ 1 đến ${count}.`);
    const step = start <= end ? 1 : -1;
    for (let page = start; page !== end + step; page += step) {
      pages.push(page - 1);
      if (pages.length > 10_000) throw new Error('Kết quả vượt quá 10.000 trang.');
    }
  }
  return pages;
}

export async function selectPdfPages(bytes: ArrayBuffer, sequence: string) {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, parsePageSequence(sequence, src.getPageCount()));
  for (const page of pages) out.addPage(page);
  return out.save();
}

export async function removePdfDocumentInfo(bytes: ArrayBuffer) {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const info = pdf.context.trailerInfo.Info;
  const metadata = pdf.catalog.get(PDFName.of('Metadata'));
  pdf.context.trailerInfo.Info = undefined;
  pdf.catalog.delete(PDFName.of('Metadata'));
  for (const ref of [info, metadata]) if (ref instanceof PDFRef) pdf.context.delete(ref);
  return pdf.save();
}
