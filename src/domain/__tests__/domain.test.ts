// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
  convertVietnameseEncoding,
  normalizeVietnameseDate,
  normalizeVietnameseName,
  numberToEnglishWords,
  numberToVietnameseWords,
  stripVietnameseDiacritics,
  toFileSlug,
  validateVietnameseTaxCode,
} from '../shared/vietnamese';
import { isProtectedIdentifier, parseLocalizedNumber, roundMoney } from '../shared/types';
import { RegulatoryRuleEngine } from '../rules/engine';
import { evaluateWorkbook } from '../spreadsheet/formulaEngine';
import { createEmptySheet, type WorkbookData } from '../spreadsheet/types';
import { buildPivotSummary, diffSheets, joinRecordTables, scanSheetAnomalies } from '../spreadsheet/analytics';
import { buildMisaPurchaseRows, detectDuplicateInvoices, parseInvoiceXml } from '../accounting/invoice';
import { calculateAgingReport, generateDepreciationSchedule, reconcileTransactions } from '../accounting/reconciliation';
import { buildLoanSchedule, calculateBreakEven, calculateVat, evaluateInvestment } from '../accounting/finance';
import { aggregateVat01Return, buildHtkkDraftXml, generateTaxCalendar } from '../tax/vatReturn';
import { calculateGrossToNet, calculateNetToGross, calculateOvertimePay, detectEmployeeAnomalies } from '../hr/payroll';
import { applyMailMerge, checkDecree30Compliance, extractMergeFields, lintVietnameseText } from '../document/decree30';
import { parseCsvToRecords, previewBatchRename, recordsToCsv, recordsToXml } from '../data/toolkit';
import { runLocalAssistant } from '../ai/localAssistant';

describe('Vietnamese shared utilities', () => {
  it('converts numbers to Vietnamese and English words accurately', () => {
    expect(numberToVietnameseWords(0)).toBe('Không đồng chẵn.');
    expect(numberToVietnameseWords(1050000)).toBe('Một triệu không trăm năm mươi nghìn đồng chẵn.');
    expect(numberToVietnameseWords(21_000_000)).toBe('Hai mươi mốt triệu đồng chẵn.');
    expect(numberToVietnameseWords(15_405)).toBe('Mười lăm nghìn bốn trăm lẻ năm đồng chẵn.');
    expect(numberToEnglishWords(1250, 'USD')).toBe('One thousand two hundred fifty US Dollars only.');
  });

  it('validates Vietnamese tax codes using modulo-11 check digit', () => {
    expect(validateVietnameseTaxCode('0100109106').valid).toBe(true); // Valid base MST (VNPT)
    expect(validateVietnameseTaxCode('0100109106-001').valid).toBe(true); // Branch MST
    expect(validateVietnameseTaxCode('0100109107').valid).toBe(false);
    expect(validateVietnameseTaxCode('12345').valid).toBe(false);
  });

  it('protects leading-zero identifiers from numeric coercion', () => {
    expect(isProtectedIdentifier('0100109106')).toBe(true);
    expect(isProtectedIdentifier('001234')).toBe(true);
    expect(isProtectedIdentifier('079201001234')).toBe(true);
    expect(isProtectedIdentifier('125000')).toBe(false);
  });

  it('converts Unicode to VNI/TCVN3 and back cleanly', () => {
    const sample = 'hòa bình công ty kế toán';
    const vni = convertVietnameseEncoding(sample, 'UNICODE', 'VNI');
    expect(vni).not.toBe(sample);
    expect(convertVietnameseEncoding(vni, 'VNI', 'UNICODE')).toBe(sample);
    const tcvn = convertVietnameseEncoding(sample, 'UNICODE', 'TCVN3');
    expect(convertVietnameseEncoding(tcvn, 'TCVN3', 'UNICODE')).toBe(sample);
  });

  it('normalizes Vietnamese names, slugs, dates, and localized numbers', () => {
    expect(normalizeVietnameseName('  nguyễn   văn  an ')).toBe('Nguyễn Văn An');
    expect(stripVietnameseDiacritics('Đặng Thị Hồng')).toBe('Dang Thi Hong');
    expect(toFileSlug('Báo cáo Thuế Quý 4/2026')).toBe('bao-cao-thue-quy-4-2026');
    expect(normalizeVietnameseDate('25/12/2026')).toBe('2026-12-25');
    expect(parseLocalizedNumber('1.234.567,89')).toBe(1234567.89);
    expect(roundMoney(1000.5, 0, 'half-up')).toBe(1001);
  });
});

describe('Versioned Regulatory Rule Engine', () => {
  const engine = new RegulatoryRuleEngine();

  it('resolves PIT rules by effective date without hardcoding 2026', () => {
    const r2025 = engine.resolvePitRule('2025-11-15');
    expect(r2025.selfDeductionMonthly).toBe(11_000_000);
    expect(r2025.dependentDeductionMonthly).toBe(4_400_000);

    const r2026 = engine.resolvePitRule('2026-03-01');
    expect(r2026.selfDeductionMonthly).toBe(15_500_000);
    expect(r2026.dependentDeductionMonthly).toBe(6_200_000);
    expect(r2026.brackets.map(({ upTo, rate }) => [upTo, rate])).toEqual([
      [10_000_000, 0.05], [30_000_000, 0.1], [60_000_000, 0.2], [100_000_000, 0.3], [null, 0.35],
    ]);
  });

  it('resolves VAT rules across 2025, 2026, and 2027 transitions', () => {
    expect(engine.resolveVatRule('2025-05-01').nonCashPaymentThresholdVnd).toBe(20_000_000);
    expect(engine.resolveVatRule('2026-06-01').reducedRate).toBe(0.08);
    expect(engine.resolveVatRule('2026-06-01').nonCashPaymentThresholdVnd).toBe(5_000_000);
    expect(engine.resolveVatRule('2027-01-15').reducedRate).toBeUndefined();
  });

  it('resolves SI base salary mid-2026 adjustment', () => {
    expect(engine.resolveSiRule('2026-05-01').baseSalaryVnd).toBe(2_340_000);
    expect(engine.resolveSiRule('2026-08-01').baseSalaryVnd).toBe(2_530_000);
  });

  it('accepts custom JSON rule packs for future years', () => {
    const custom = new RegulatoryRuleEngine();
    const pack = structuredClone(custom.getBundle());
    pack.bundleVersion = '2028.1.0';
    pack.pitRules.push({
      ...pack.pitRules[1],
      id: 'pit-2028',
      version: '3.0.0',
      effectiveFrom: '2028-01-01',
      selfDeductionMonthly: 18_000_000,
    });
    expect(custom.loadCustomBundle(JSON.stringify(pack)).ok).toBe(true);
    expect(custom.resolvePitRule('2028-06-01').selfDeductionMonthly).toBe(18_000_000);
  });
});

describe('Spreadsheet Formula Engine and Analytics', () => {
  it('evaluates accounting, lookup, dynamic array, Vietnamese word, and cycle detection formulas', () => {
    const s1 = createEmptySheet('Data', 20, 8);
    s1.cells = {
      A1: { raw: 'Code' }, B1: { raw: 'Type' }, C1: { raw: 'Amount' },
      A2: { raw: '00101' }, B2: { raw: 'Mua vào' }, C2: { raw: '1000000' },
      A3: { raw: '00102' }, B3: { raw: 'Bán ra' }, C3: { raw: '2500000' },
      A4: { raw: '00103' }, B4: { raw: 'Mua vào' }, C4: { raw: '500000' },
      D1: { raw: '=SUM(C2:C4)' },
      D2: { raw: '=SUMIFS(C2:C4, B2:B4, "Mua vào")' },
      D3: { raw: '=XLOOKUP("00102", A2:A4, C2:C4, 0)' },
      D4: { raw: '=UNIQUE(B2:B4)' },
      D5: { raw: '=VAT_FROM_NET(C2, 0.08)' },
      D6: { raw: '=VN_WORDS(C2, "VND")' },
      D7: { raw: '=IFERROR(10/0, "SAFE")' },
      D8: { raw: '=D9+1' },
      D9: { raw: '=D8+1' },
    };
    const wb: WorkbookData = {
      id: 'wb-1',
      title: 'Test',
      sheets: [s1],
      activeSheetId: s1.id,
      namedRanges: [],
      updatedAt: new Date().toISOString(),
    };

    const { values, issues } = evaluateWorkbook(wb);
    expect(values.Data.A2).toBe('00101'); // Leading zero preserved
    expect(values.Data.D1).toBe(4_000_000);
    expect(values.Data.D2).toBe(1_500_000);
    expect(values.Data.D3).toBe(2_500_000);
    expect(values.Data.D4).toBe('Mua vào, Bán ra');
    expect(values.Data.D5).toBe(80_000);
    expect(values.Data.D6).toBe('Một triệu đồng chẵn.');
    expect(values.Data.D7).toBe('SAFE');
    expect(values.Data.D8).toBe('#CYCLE!');
    expect(issues.some((i) => i.error === '#CYCLE!')).toBe(true);

    const pivot = buildPivotSummary(s1, values.Data, 1, 2, 'sum');
    expect(pivot[0]).toEqual({ group: 'Bán ra', value: 2_500_000, count: 1 });
  });

  it('diffs sheets, detects anomalies, and joins record tables', () => {
    const a = createEmptySheet('A');
    const b = createEmptySheet('B');
    a.cells = { A1: { raw: 'MST' }, A2: { raw: '0100109106' }, A3: { raw: '0100109106' } };
    b.cells = { A1: { raw: 'MST' }, A2: { raw: '0100109106' }, A3: { raw: '0100109107' } };
    expect(diffSheets(a, b)).toHaveLength(1);
    expect(scanSheetAnomalies(a, {}, { checkColIndex: 0, mode: 'duplicate' })).toHaveLength(1);
    expect(scanSheetAnomalies(b, {}, { checkColIndex: 0, mode: 'mst' })).toHaveLength(1);

    const joined = joinRecordTables(
      [{ id: '1', name: 'Alpha' }],
      [{ id: '1', taxCode: '0100109106' }],
      'id',
      'id'
    );
    expect(joined[0].taxCode).toBe('0100109106');
  });
});

describe('Accounting, Invoice XML, Reconciliation, and Tax Engine', () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <HDon>
    <DLHDon>
      <TTChung>
        <KHMSHDon>1</KHMSHDon>
        <KHHDon>C26TAA</KHHDon>
        <SHDon>0000123</SHDon>
        <NLap>2026-08-15</NLap>
        <HTTToan>Tiền mặt</HTTToan>
      </TTChung>
      <NDHDon>
        <NBan><Ten>NCC ABC</Ten><MST>0100109106</MST><DChi>Ha Noi</DChi></NBan>
        <NMua><Ten>CTY LEHA</Ten><MST>0100109106-001</MST><DChi>HCM</DChi></NMua>
        <DSHHDVu>
          <HHDVu>
            <STT>1</STT><THHDVu>Dịch vụ phần mềm</THHDVu><DVTinh>Gói</DVTinh>
            <SLuong>1</SLuong><DGia>10000000</DGia><ThTien>10000000</ThTien>
            <TSuat>8%</TSuat><TThue>800000</TThue>
          </HHDVu>
        </DSHHDVu>
        <TToan><TgTCThue>10000000</TgTCThue><TgTThue>800000</TgTThue><TgTTTBSo>10800000</TgTTTBSo></TToan>
      </NDHDon>
    </DLHDon>
    <DSCKS><NBan><Signature><SignatureValue>VALIDBASE64SIGNATURESAMPLE123456</SignatureValue></Signature></NBan></DSCKS>
  </HDon>`;

  it('parses e-invoice XML, detects non-cash threshold warning, duplicates, and aggregates 01/GTGT', () => {
    const parsed = parseInvoiceXml(sampleXml, 'inv-123.xml', '0100109106-001');
    expect(parsed.ok).toBe(true);
    const inv = parsed.invoice!;
    expect(inv.direction).toBe('input');
    expect(inv.totalPayment).toBe(10_800_000);
    expect(inv.hasDigitalSignature).toBe(true);
    expect(inv.warnings.some((w) => w.includes('5.000.000'))).toBe(true);

    const dupes = detectDuplicateInvoices([inv, { ...inv, id: 'dup-2' }]);
    expect(dupes.size).toBe(2);

    const misa = buildMisaPurchaseRows([inv], [], 'MISA_AMIS');
    expect(misa[0]['Tổng thanh toán']).toBe(10_800_000);

    const vat01 = aggregateVat01Return([inv], {
      periodLabel: 'Q3/2026',
      taxCode: '0100109106-001',
      companyName: 'CTY LEHA',
      carryInPrevious: 200_000,
    });
    expect(vat01.c24_inputTax).toBe(800_000);
    expect(vat01.c41_vatRemaining).toBe(1_000_000);
    expect(buildHtkkDraftXml(vat01)).toContain('<ct43>1000000</ct43>');
    expect(generateTaxCalendar(2026, '2026-01-10').length).toBeGreaterThanOrEqual(6);
  });

  it('reconciles exact vs fuzzy matches, aging buckets, depreciation, and financial tools', () => {
    const rec = reconcileTransactions(
      [
        { id: 'l1', date: '2026-05-01', reference: 'HD01', description: 'Inv 1', amount: 1_000_000 },
        { id: 'l2', date: '2026-05-02', reference: 'HD02', description: 'Inv 2', amount: 500_000 },
      ],
      [
        { id: 'r1', date: '2026-05-01', reference: 'HD01', description: 'Bank 1', amount: 1_000_000 },
        { id: 'r2', date: '2026-05-04', reference: '', description: 'Transfer', amount: 499_500 },
      ]
    );
    expect(rec.exactMatches).toHaveLength(1);
    expect(rec.suggestedMatches).toHaveLength(1);

    const aging = calculateAgingReport([{ partnerName: 'A', invoiceNo: '1', dueDate: '2026-01-01', amount: 5_000_000 }], '2026-05-01');
    expect(aging.over90).toBe(5_000_000);

    const dep = generateDepreciationSchedule(120_000_000, 0, 12, 'straight-line');
    expect(dep).toHaveLength(12);
    expect(dep[11].closingValue).toBe(0);

    expect(calculateVat(10_000_000, 0.08, 'net-to-gross').gross).toBe(10_800_000);
    expect(calculateVat(10_800_000, 0.08, 'gross-to-net').net).toBe(10_000_000);
    expect(buildLoanSchedule(120_000_000, 0.12, 12, 'reducing-principal').rows[11].closingBalance).toBe(0);
    expect(evaluateInvestment(100, [60, 60, 60], 0.1).npv).toBeGreaterThan(0);
    expect(calculateBreakEven(100_000_000, 500_000, 300_000).breakEvenUnits).toBe(500);
  });
});

describe('HR Payroll, Document Decree 30, Toolkit, and Local Assistant', () => {
  it('solves Gross-to-Net and Net-to-Gross round-trip accurately', () => {
    const g2n = calculateGrossToNet({
      grossSalary: 30_000_000,
      dependents: 1,
      region: 1,
      payrollDateIso: '2026-08-01',
    });
    expect(g2n.selfDeduction).toBe(15_500_000);
    expect(g2n.dependentDeduction).toBe(6_200_000);
    expect(g2n.netSalary).toBeGreaterThan(20_000_000);

    const n2g = calculateNetToGross(g2n.netSalary, {
      dependents: 1,
      region: 1,
      payrollDateIso: '2026-08-01',
    });
    expect(Math.abs(n2g.grossTotal - 30_000_000)).toBeLessThanOrEqual(5);

    const ot = calculateOvertimePay(22_000_000, 22, 4, 0, 0);
    expect(ot.totalOt).toBeGreaterThan(ot.taxableBaseOt);

    const anomalies = detectEmployeeAnomalies([
      { employeeCode: 'NV01', fullName: 'A', department: 'IT', position: 'Dev', taxCode: '0100109106', cccd: '079201001234', bankAccount: '123', baseGross: 20_000_000, dependents: 0, workingDays: 22, standardDays: 22 },
      { employeeCode: 'NV01', fullName: 'B', department: 'IT', position: 'Dev', taxCode: '0100109106', cccd: '123', bankAccount: '', baseGross: 20_000_000, dependents: 0, workingDays: 22, standardDays: 22 },
    ]);
    expect(anomalies.length).toBeGreaterThanOrEqual(4);
  });

  it('validates Decree 30 format, lints text, and performs mail merge', () => {
    const issues = checkDecree30Compliance({
      issuingOrg: 'CÔNG TY LEHA',
      docNumber: 'Số: 01/TB-HC',
      placeAndDate: 'TP. Hồ Chí Minh, ngày 25 tháng 12 năm 2026',
      title: 'THÔNG BÁO',
      subject: 'Về việc...',
      bodyText: 'Nội dung hoàn chỉnh./.',
      recipients: '- Lưu: VT.',
      signerRole: 'GIÁM ĐỐC',
      marginsMm: { top: 20, bottom: 20, left: 30, right: 15 },
    });
    expect(issues.every((i) => i.severity === 'ok')).toBe(true);
    expect(lintVietnameseText('Xin chào  bạn ,chúc vui {{ho_ten}}').length).toBeGreaterThanOrEqual(3);
    expect(extractMergeFields('Chào {{ho_ten}}, lương {{luong}}')).toEqual(['ho_ten', 'luong']);
    expect(applyMailMerge('Chào {{ho_ten}}', { ho_ten: 'An' })).toBe('Chào An');
  });

  it('handles CSV/XML conversions, batch rename preview, and local AI assistant', () => {
    const rows = [{ Code: '001', Name: 'Báo cáo, Q4' }];
    const csv = recordsToCsv(rows);
    expect(parseCsvToRecords(csv)).toEqual(rows);
    expect(recordsToXml(rows)).toContain('<Code>001</Code>');

    const renamed = previewBatchRename(['Hóa đơn 1.xml'], {
      prefix: '2026_',
      suffix: '_clean',
      find: '',
      replace: '',
      slugify: true,
      startIndex: 1,
      addSequence: true,
      padDigits: 2,
    });
    expect(renamed[0].renamed).toBe('2026_01_hoa-don-1_clean.xml');

    const reply = runLocalAssistant('Hướng dẫn hàm XLOOKUP', { activeModule: 'spreadsheet' });
    expect(reply.mode).toBe('local-offline');
    expect(reply.suggestedFormula).toContain('XLOOKUP');
  });
});
