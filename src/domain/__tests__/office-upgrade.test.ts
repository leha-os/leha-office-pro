// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { getPdfFields, parsePageSequence, removePdfDocumentInfo, savePdfForm, selectPdfPages } from '@infrastructure/pdfWorkbench';
import { calculateGrossToNet, calculateOvertimePay } from '../hr/payroll';
import { exportProjectXml, scheduleProject, type ProjectTask } from '../project/schedule';
import { DEFAULT_REGULATORY_BUNDLE } from '../rules/defaultRules';
import { parseRuleBundle } from '../rules/validateBundle';

describe('Vietnam payroll 2026', () => {
  it('calculates tax at all five published thresholds without changing 2025', () => {
    const monthly = (grossSalary: number, payrollDateIso: string) =>
      calculateGrossToNet({ grossSalary, payrollDateIso, dependents: 0, region: 1, insuranceBaseSalary: 0 }).pitAmount;
    expect([10, 30, 60, 100, 110].map((millions) => monthly(15_500_000 + millions * 1e6, '2026-01-01')))
      .toEqual([500_000, 2_500_000, 8_500_000, 20_500_000, 24_000_000]);
    expect(monthly(21_000_000, '2025-12-31')).toBe(750_000);
  });

  it('distinguishes eligible overtime paid before and during the 2026 tax year', () => {
    expect(calculateOvertimePay(22e6, 22, 4, 0, 0, '2025-12-31').exemptOt).toBe(250_000);
    expect(calculateOvertimePay(22e6, 22, 4, 0, 0, '2026-01-01')).toMatchObject({ exemptOt: 750_000, taxableOt: 0 });
  });

  it('accepts the packaged rules and rejects empty rules and unsafe source links', () => {
    const pack = DEFAULT_REGULATORY_BUNDLE;
    expect(parseRuleBundle(JSON.stringify(pack), pack)).toEqual(pack);
    expect(() => parseRuleBundle(JSON.stringify({ ...pack, pitRules: [] }), pack)).toThrow('TNCN');
    expect(() => parseRuleBundle(JSON.stringify({
      ...pack, articles: [{ ...pack.articles[0], sourceUrl: 'javascript:void(0)' }],
    }), pack)).toThrow('văn bản');
  });
});

describe('Gantt scheduling', () => {
  const tasks: ProjectTask[] = [
    { id: 1, name: 'Đối chiếu A & B', owner: 'KT', days: 2, predecessors: [], progress: 25 },
    { id: 2, name: 'Duyệt', owner: 'KT', days: 1, predecessors: [1], progress: 0 },
    { id: 3, name: 'Việc song song', owner: 'HR', days: 1, predecessors: [], progress: 0 },
  ];
  it('skips weekends, identifies the critical chain, and exports linked tasks', () => {
    const rows = scheduleProject('2026-12-25', tasks);
    expect(rows[0]).toMatchObject({ start: '2026-12-25', finish: '2026-12-28', critical: true });
    expect(rows[1]).toMatchObject({ start: '2026-12-29', finish: '2026-12-29', critical: true });
    expect(rows[2].critical).toBe(false);
    const xml = new DOMParser().parseFromString(exportProjectXml('Chốt sổ', rows), 'application/xml');
    expect(xml.documentElement.namespaceURI).toBe('http://schemas.microsoft.com/project');
    expect(xml.getElementsByTagName('PredecessorUID')[0].textContent).toBe('1');
    expect(xml.getElementsByTagName('Name')[1].textContent).toBe(tasks[0].name);
  });
  it('reports circular and missing dependencies', () => {
    expect(() => scheduleProject('2026-12-25', [{ ...tasks[0], predecessors: [2] }, tasks[1]])).toThrow('vòng lặp');
    expect(() => scheduleProject('2026-12-25', [tasks[1]])).toThrow('#1');
  });
});

describe('PDF page export and form editing', () => {
  it('reorders, repeats and validates pages', async () => {
    const pdf = await PDFDocument.create();
    for (const width of [100, 200, 300]) pdf.addPage([width, 500]);
    const raw = (await pdf.save()).buffer as ArrayBuffer;
    const exported = await PDFDocument.load(await selectPdfPages(raw, '3-2, 2, 1'));
    expect(exported.getPages().map((page) => page.getWidth())).toEqual([300, 200, 200, 100]);
    expect(() => parsePageSequence('1,4', 3)).toThrow('1 đến 3');
  });

  it('writes a fillable form copy and removes document-level information', async () => {
    const pdf = await PDFDocument.create();
    const page = pdf.addPage();
    pdf.setAuthor('LEHA Test');
    const field = pdf.getForm().createTextField('code');
    field.addToPage(page);
    const raw = (await pdf.save()).buffer as ArrayBuffer;
    expect(await getPdfFields(raw)).toEqual([{ name: 'code', kind: 'text', value: '' }]);
    const output = await savePdfForm(raw, [{ name: 'code', kind: 'text', value: '00017' }]);
    expect((await PDFDocument.load(output)).getForm().getTextField('code').getText()).toBe('00017');
    const cleaned = await PDFDocument.load(await removePdfDocumentInfo(raw), { updateMetadata: false });
    expect(cleaned.context.trailerInfo.Info).toBeUndefined();
    expect(cleaned.getPageCount()).toBe(1);
  });
});
