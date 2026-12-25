// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { diffSheets } from '@domain/spreadsheet/analytics';
import { diffArrays } from 'diff';
import { createEmptySheet, type WorkbookData } from '@domain/spreadsheet/types';
import { importSpreadsheetBuffer, readDocxAsPlainText } from './fileAdapters';
import { hashFileBytesNative } from './tauriBridge';

export interface Difference {
  place: string;
  before: string;
  after: string;
}

export interface FileComparison {
  sameBytes: boolean;
  hashes: [string, string];
  kind: 'binary' | 'pdf' | 'word' | 'spreadsheet' | 'text';
  differences: Difference[];
  differenceCount: number;
  note: string;
}

const MAX_DIFFERENCES = 1000;
const MAX_FILE_BYTES = 75 * 1024 * 1024;

function compareLines(a: string, b: string, record: (difference: Difference) => void, label: string) {
  const lines = (text: string) => text.normalize('NFC').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const left = lines(a);
  const right = lines(b);
  const changes = diffArrays(left, right, { maxEditLength: 1500, timeout: 300 });
  if (!changes) {
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const before = left[i] ?? '';
      const after = right[i] ?? '';
      if (before !== after) record({ place: `${label} ${i + 1} / ${i + 1}`, before, after });
    }
    return;
  }

  let i = 1;
  let j = 1;
  for (let part = 0; part < changes.length; part++) {
    const change = changes[part];
    if (!change.added && !change.removed) {
      i += change.value.length;
      j += change.value.length;
      continue;
    }
    const next = changes[part + 1];
    const removed = change.removed ? change.value : [];
    const added = change.added ? change.value : next?.added ? changes[++part].value : [];
    for (let index = 0; index < Math.max(added.length, removed.length); index++) {
      record({
        place: `${label} ${index < removed.length ? i + index : '–'} / ${index < added.length ? j + index : '–'}`,
        before: removed[index] ?? '', after: added[index] ?? '',
      });
    }
    i += removed.length;
    j += added.length;
  }
}

function compareWorkbooks(left: WorkbookData, right: WorkbookData, record: (difference: Difference) => void) {
  const sheetNames = new Set([...left.sheets, ...right.sheets].map((sheet) => sheet.name));
  for (const name of sheetNames) {
    const before = left.sheets.find((sheet) => sheet.name === name);
    const after = right.sheets.find((sheet) => sheet.name === name);
    if (!before || !after) record({ place: name, before: before ? 'Có sheet' : '', after: after ? 'Có sheet' : '' });
    for (const diff of diffSheets(before ?? createEmptySheet(name), after ?? createEmptySheet(name))) {
      record({ place: `${name}!${diff.address}`, before: diff.oldValue, after: diff.newValue });
    }
  }
}

export async function compareFiles(left: File, right: File): Promise<FileComparison> {
  if (Math.max(left.size, right.size) > MAX_FILE_BYTES) throw new Error('Mỗi tệp so sánh hỗ trợ tối đa 75 MiB.');
  const [a, b] = await Promise.all([left.arrayBuffer(), right.arrayBuffer()]);
  const [first, second] = await Promise.all([hashFileBytesNative(new Uint8Array(a)), hashFileBytesNative(new Uint8Array(b))]);
  const leftBytes = new Uint8Array(a);
  const rightBytes = new Uint8Array(b);
  const sameBytes = a.byteLength === b.byteLength && first.sha256 === second.sha256 && leftBytes.every((value, i) => value === rightBytes[i]);
  const both = (pattern: RegExp) => pattern.test(left.name) && pattern.test(right.name);
  const result: FileComparison = { sameBytes, hashes: [first.sha256, second.sha256], kind: 'binary', differences: [], differenceCount: 0, note: '' };

  const record = (difference: Difference) => {
    result.differenceCount++;
    if (result.differences.length < MAX_DIFFERENCES) result.differences.push(difference);
  };

  if (both(/\.(xlsx|xls|xlsm|ods|csv)$/i)) {
    result.kind = 'spreadsheet';
    result.note = 'Đối chiếu theo tên sheet và địa chỉ ô, gồm dữ liệu và công thức; định dạng và macro nằm ngoài phạm vi.';
    if (!sameBytes) compareWorkbooks(importSpreadsheetBuffer(a, left.name), importSpreadsheetBuffer(b, right.name), record);
  } else if (both(/\.docx$/i)) {
    result.kind = 'word';
    result.note = 'Đối chiếu văn bản trích từ DOCX. Bố cục, hình và định dạng cần xem riêng.';
    if (!sameBytes) {
      const [firstText, secondText] = await Promise.all([readDocxAsPlainText(a), readDocxAsPlainText(b)]);
      compareLines(firstText, secondText, record, 'Đoạn');
    }
  } else if (both(/\.pdf$/i)) {
    result.kind = 'pdf';
    const { getPdfPageTexts } = await import('./pdfViewer');
    const [pagesA, pagesB] = await Promise.all([getPdfPageTexts(a), sameBytes ? Promise.resolve(undefined) : getPdfPageTexts(b)]);
    if (pagesB) {
      const count = Math.max(pagesA.length, pagesB.length);
      for (let i = 0; i < count; i++) {
        if (pagesA[i] === undefined || pagesB[i] === undefined) {
          record({ place: `Trang ${i + 1}`, before: pagesA[i] !== undefined ? 'Có trang' : '', after: pagesB[i] !== undefined ? 'Có trang' : '' });
        } else {
          compareLines(pagesA[i], pagesB[i], record, `Trang ${i + 1} · Dòng`);
        }
      }
    }
    result.note = [...pagesA, ...(pagesB ?? [])].some((page) => !page)
      ? 'Có trang thiếu lớp chữ. Xem hai trang cạnh nhau hoặc tạo PDF có OCR trước khi đối chiếu văn bản.'
      : 'Đối chiếu lớp văn bản theo từng trang. Dùng xem cạnh nhau để kiểm tra hình và bố cục.';
  } else if (both(/\.(txt|md|log|xml|json)$/i)) {
    result.kind = 'text';
    result.note = 'Đối chiếu văn bản UTF-8 theo dòng.';
    if (!sameBytes) compareLines(new TextDecoder().decode(a), new TextDecoder().decode(b), record, 'Dòng');
  } else {
    result.note = 'Đối chiếu nội dung từng byte. So sánh chi tiết hỗ trợ hai PDF, hai DOCX hoặc hai bảng tính.';
  }
  return result;
}
