// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, Download, Archive, Trash2, AlertTriangle, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { useAppStore } from '@application/appStore';
import {
  buildMisaPurchaseRows,
  detectDuplicateInvoices,
  pairInvoicesWithPdfs,
  parseInvoiceXml,
  type MisaMappingRule,
  type ParsedInvoice,
} from '@domain/accounting/invoice';
import {
  calculateAgingReport,
  generateDepreciationSchedule,
  reconcileTransactions,
  type ReconciliationEntry,
} from '@domain/accounting/reconciliation';
import { buildLoanSchedule, calculateBreakEven, calculateVat, evaluateInvestment } from '@domain/accounting/finance';
import { numberToEnglishWords, numberToVietnameseWords } from '@domain/shared/vietnamese';
import { formatVnd } from '@domain/shared/types';
import { parseCsvToRecords } from '@domain/data/toolkit';
import { invoiceArchiveEntries, type InvoiceArchiveSources } from '@domain/accounting/invoiceArchive';
import {
  createZipArchive,
  downloadBlob,
  exportRecordsToXlsx,
  extractZipEntries,
} from '@infrastructure/fileAdapters';

type AccTab = 'invoices' | 'misa' | 'reconcile' | 'finance';
const sourcesByCompany = new Map<string, InvoiceArchiveSources>();

export function AccountingModule({ action }: { action?: string } = {}) {
  const companies = useAppStore((s) => s.companies);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const invoices = useAppStore((s) => s.invoices);
  const addInvoices = useAppStore((s) => s.addInvoices);
  const clearInvoices = useAppStore((s) => s.clearInvoices);
  const misaRulesByCompany = useAppStore((s) => s.misaRulesByCompany);
  const setMisaRules = useAppStore((s) => s.setMisaRules);
  const showToast = useAppStore((s) => s.showToast);

  const activeCompany = companies.find((c) => c.id === activeCompanyId) ?? companies[0];
  const misaRules = misaRulesByCompany[activeCompanyId] ?? [];

  const [tab, setTab] = useState<AccTab>('invoices');
  useEffect(() => {
    const target = (['invoices', 'misa', 'reconcile', 'finance'] as const).find((item) => item === action);
    if (target) setTab(target);
  }, [action]);
  const [dragging, setDragging] = useState(false);
  const [platform, setPlatform] = useState<'MISA_AMIS' | 'MISA_SME'>('MISA_AMIS');
  const [newRule, setNewRule] = useState<MisaMappingRule>({
    taxCode: '',
    partnerCode: '',
    defaultDebitAccount: '6422',
    defaultCreditAccount: '331',
    defaultTaxAccount: '1331',
    defaultItemCode: 'DV-KHAC',
    departmentCode: '',
    projectCode: '',
  });
  const xmlInputRef = useRef<HTMLInputElement>(null);
  const archiveTask = useRef(false);
  const [archiving, setArchiving] = useState(false);
  const [sourceRevision, setSourceRevision] = useState(0);
  const archiveSources = useMemo(() => sourcesByCompany.get(activeCompanyId) ?? { xml: {}, pdf: [] },
    [activeCompanyId, sourceRevision]);
  const archiveInvoices = invoices.filter((invoice) => Object.hasOwn(archiveSources.xml, invoice.id)
    || (activeCompany.taxCode && [invoice.sellerTaxCode, invoice.buyerTaxCode].includes(activeCompany.taxCode)));

  // Reconciliation state
  const [leftText, setLeftText] = useState('date,reference,description,amount,taxCode\n2026-08-01,HD001,Hoa don NCC A,10800000,0100109106\n2026-08-05,HD002,Dich vu van chuyen,5400000,0100109106');
  const [rightText, setRightText] = useState('date,reference,description,amount,taxCode\n2026-08-01,HD001,Chuyen khoan HD001,10800000,0100109106\n2026-08-07,,Thanh toan van chuyen,5399500,');
  const [depCost, setDepCost] = useState(120_000_000);
  const [depPeriods, setDepPeriods] = useState(24);
  const [depMethod, setDepMethod] = useState<'straight-line' | 'declining'>('straight-line');

  // Finance state
  const [wordsNum, setWordsNum] = useState(15450000);
  const [vatAmt, setVatAmt] = useState(10000000);
  const [vatRate, setVatRate] = useState(0.08);
  const [vatMode, setVatMode] = useState<'net-to-gross' | 'gross-to-net'>('net-to-gross');
  const [loanPrincipal, setLoanPrincipal] = useState(500_000_000);
  const [loanRate, setLoanRate] = useState(0.085);
  const [loanMonths, setLoanMonths] = useState(12);
  const [loanMethod, setLoanMethod] = useState<'annuity' | 'reducing-principal'>('annuity');
  const [beFixed, setBeFixed] = useState(200_000_000);
  const [bePrice, setBePrice] = useState(1_200_000);
  const [beVar, setBeVar] = useState(700_000);
  const [invInit, setInvInit] = useState(500_000_000);
  const [invRate, setInvRate] = useState(0.1);
  const [invFlowsStr, setInvFlowsStr] = useState('180000000, 220000000, 260000000, 280000000');

  const duplicateIds = useMemo(() => detectDuplicateInvoices(invoices), [invoices]);

  async function processFiles(fileList: FileList | File[]) {
    if (archiveTask.current) return;
    archiveTask.current = true;
    setArchiving(true);
    const parsedList: ParsedInvoice[] = [];
    const pdfNames: string[] = [];
    const errors: string[] = [];
    const previous = sourcesByCompany.get(activeCompanyId);
    const archive: InvoiceArchiveSources = previous ?? { xml: {}, pdf: [] };
    let archiveBytes = Object.values(archive.xml).reduce((sum, bytes) => sum + bytes.byteLength, 0)
      + archive.pdf.reduce((sum, file) => sum + file.bytes.byteLength, 0);
    function reserve(bytes: number) {
      if (archiveBytes + bytes > 300 * 1024 * 1024) throw new Error('Lô hóa đơn vượt 300 MiB. Hãy xuất ZIP hiện tại rồi xử lý theo từng lô.');
      archiveBytes += bytes;
    }
    async function addXml(name: string, bytes: ArrayBuffer) {
      const res = parseInvoiceXml(new TextDecoder().decode(bytes), name, activeCompany.taxCode);
      if (res.ok && res.invoice) {
        reserve(bytes.byteLength);
        parsedList.push(res.invoice);
        archive.xml[res.invoice.id] = new Uint8Array(bytes);
      } else if (res.error) {
        errors.push(res.error);
      }
    }
    function addPdf(name: string, bytes: ArrayBuffer) {
      reserve(bytes.byteLength);
      pdfNames.push(name);
      archive.pdf.push({ name, bytes: new Uint8Array(bytes) });
    }

    try {
      for (const file of Array.from(fileList)) {
        try {
          if (file.size > 300 * 1024 * 1024) throw new Error('Tệp vượt 300 MiB.');
          const ext = file.name.split('.').pop()?.toLowerCase();
          if (ext === 'xml') {
            await addXml(file.name, await file.arrayBuffer());
          } else if (ext === 'pdf') {
            addPdf(file.name, await file.arrayBuffer());
          } else if (ext === 'zip') {
            const entries = await extractZipEntries(await file.arrayBuffer());
            for (const entry of entries) {
              if (entry.ext === 'xml') await addXml(entry.name, await entry.readBytes());
              if (entry.ext === 'pdf') addPdf(entry.name, await entry.readBytes());
            }
          }
        } catch (error) {
          errors.push(`${file.name}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }

      sourcesByCompany.set(activeCompanyId, archive);
      setSourceRevision((version) => version + 1);
      const paired = pairInvoicesWithPdfs(parsedList, archive.pdf.map((file) => file.name));
      if (paired.length > 0) addInvoices(paired);
      showToast(`Đã xử lý ${paired.length} XML, nạp ${pdfNames.length} PDF.${errors.length ? ` ${errors.length} lỗi · ${errors[0]}` : ''}`);
    } finally {
      archiveTask.current = false;
      setArchiving(false);
    }
  }

  function handleExportSummaryExcel() {
    if (!invoices.length) return;
    exportRecordsToXlsx(
      invoices.map((i) => ({
        'Phân loại': i.direction === 'input' ? 'Mua vào' : i.direction === 'output' ? 'Bán ra' : 'Chưa xác định',
        'Trạng thái': i.lifecycle,
        'Mẫu số': i.invoiceFormCode,
        'Ký hiệu': i.invoiceSerial,
        'Số HĐ': i.invoiceNumber,
        'Ngày lập': i.issueDate,
        'MST bán': i.sellerTaxCode,
        'Tên người bán': i.sellerName,
        'MST mua': i.buyerTaxCode,
        'Tên người mua': i.buyerName,
        'Tiền chưa thuế': i.totalBeforeTax,
        'Tiền thuế': i.totalTax,
        'Tổng thanh toán': i.totalPayment,
        'Chữ ký số XML': i.hasDigitalSignature ? 'Có' : 'Không',
        'PDF ghép cặp': i.pairedPdfName ?? '',
        'Cảnh báo': i.warnings.join(' | '),
      })),
      'BangKeHoaDon',
      `BangKe_HoaDon_${activeCompany.taxCode || 'LEHA'}.xlsx`
    );
  }

  function handleExportLinesExcel() {
    if (!invoices.length) return;
    const rows: Record<string, string | number>[] = [];
    for (const inv of invoices) {
      for (const item of inv.items) {
        rows.push({
          'Số HĐ': inv.invoiceNumber,
          'Ký hiệu': inv.invoiceSerial,
          'Ngày lập': inv.issueDate,
          'MST bán': inv.sellerTaxCode,
          'Tên người bán': inv.sellerName,
          'STT dòng': item.lineNo,
          'Mã hàng': item.itemCode,
          'Tên hàng hóa/dịch vụ': item.itemName,
          'ĐVT': item.unit,
          'Số lượng': item.quantity,
          'Đơn giá': item.unitPrice,
          'Thành tiền': item.amountBeforeTax,
          'Thuế suất': item.taxRateLabel,
          'Tiền thuế': item.taxAmount,
          'Tổng dòng': item.totalAmount,
        });
      }
    }
    exportRecordsToXlsx(rows, 'ChiTietHangHoa', `ChiTiet_HoaDon_${activeCompany.taxCode || 'LEHA'}.xlsx`);
  }

  async function handleExportOriginalZip() {
    if (archiveTask.current || (!archiveInvoices.length && !archiveSources.pdf.length)) return;
    archiveTask.current = true;
    setArchiving(true);
    try {
      const blob = await createZipArchive(invoiceArchiveEntries(archiveInvoices, archiveSources));
      downloadBlob(blob, `Ho-so-hoa-don-${activeCompany.taxCode.replace(/[^\d-]/g, '') || 'LEHA'}.zip`);
      showToast('Đã xuất ZIP hồ sơ hóa đơn và bảng kê tệp.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error));
    } finally {
      archiveTask.current = false;
      setArchiving(false);
    }
  }

  function handleExportMisa() {
    const rows = buildMisaPurchaseRows(invoices, misaRules, platform);
    if (!rows.length) {
      showToast('Chưa có hóa đơn mua vào hợp lệ để xuất file MISA.');
      return;
    }
    exportRecordsToXlsx(rows, 'Import_MuaHang', `${platform}_Import_${activeCompany.taxCode || 'LEHA'}.xlsx`);
    showToast(`Đã xuất mẫu import ${platform} (${rows.length} dòng).`);
  }

  const reconciliation = useMemo(() => {
    const parseSide = (txt: string, prefix: string): ReconciliationEntry[] =>
      parseCsvToRecords(txt).map((r, i) => ({
        id: `${prefix}-${i}`,
        date: r.date ?? '',
        reference: r.reference ?? '',
        description: r.description ?? '',
        amount: Number(String(r.amount ?? 0).replace(/,/g, '')) || 0,
        taxCode: r.taxCode,
      }));
    return reconcileTransactions(parseSide(leftText, 'L'), parseSide(rightText, 'R'));
  }, [leftText, rightText]);

  const depSchedule = useMemo(
    () => generateDepreciationSchedule(depCost, 0, depPeriods, depMethod),
    [depCost, depPeriods, depMethod]
  );

  const agingDemo = useMemo(
    () =>
      calculateAgingReport(
        invoices
          .filter((i) => i.direction === 'output')
          .map((i) => ({ partnerName: i.buyerName, invoiceNo: i.invoiceNumber, dueDate: i.issueDate, amount: i.totalPayment })),
        new Date().toISOString().slice(0, 10)
      ),
    [invoices]
  );

  const vatCalc = calculateVat(vatAmt, vatRate, vatMode);
  const loanResult = buildLoanSchedule(loanPrincipal, loanRate, loanMonths, loanMethod);
  const beResult = calculateBreakEven(beFixed, bePrice, beVar);
  const invFlows = invFlowsStr
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  const invMetrics = evaluateInvestment(invInit, invFlows, invRate);

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Trung tâm Kế toán & Hóa đơn điện tử</h1>
          <p className="module-subtitle">Xử lý XML/PDF/ZIP cục bộ · Kết nối mẫu MISA AMIS/SME · Đối soát · Công cụ tài chính</p>
        </div>
        <span className="tag ok">Không gửi hóa đơn ra ngoài</span>
      </div>

      <div className="subtabs">
        {(
          [
            ['invoices', `Hóa đơn điện tử (${invoices.length})`],
            ['misa', 'Kết nối MISA'],
            ['reconcile', 'Đối soát & Khấu hao'],
            ['finance', 'Công cụ tài chính'],
          ] as Array<[AccTab, string]>
        ).map(([id, label]) => (
          <button key={id} type="button" className={`subtab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      <div className="module-scroll">
        {tab === 'invoices' && (
          <>
            <input
              ref={xmlInputRef}
              type="file"
              multiple
              accept=".xml,.zip,.pdf"
              hidden
              onChange={(e) => { const files = Array.from(e.target.files ?? []); if (files.length) void processFiles(files); e.target.value = ''; }}
            />
            <div
              className={`dropzone ${dragging ? 'dragging' : ''}`}
              style={{ marginBottom: 12 }}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files.length) void processFiles(e.dataTransfer.files); }}
            >
              <Upload size={22} color="var(--brand-blue)" />
              <div style={{ fontWeight: 600, marginTop: 4 }}>Kéo thả hàng loạt hóa đơn XML, PDF hoặc ZIP vào đây</div>
              <div style={{ fontSize: 11.5, margin: '3px 0 8px' }}>
                Tự động phân loại Mua vào/Bán ra theo MST công ty ({activeCompany.taxCode || 'chưa khai báo'}), phát hiện trùng, thiếu chữ ký số và ngưỡng thanh toán không dùng tiền mặt.
              </div>
              <button type="button" className="tool-btn primary" onClick={() => xmlInputRef.current?.click()}>Chọn file từ máy</button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              <button type="button" className="tool-btn bordered" disabled={!invoices.length} onClick={handleExportSummaryExcel}><FileSpreadsheet size={13} /> Xuất Bảng kê tổng hợp</button>
              <button type="button" className="tool-btn bordered" disabled={!invoices.length} onClick={handleExportLinesExcel}><Download size={13} /> Xuất Chi tiết dòng hàng</button>
              <button type="button" className="tool-btn bordered" disabled={archiving || (!archiveInvoices.length && !archiveSources.pdf.length)} onClick={() => void handleExportOriginalZip()}><Archive size={13} /> Tải chung ZIP XML + PDF</button>
              <button type="button" className="tool-btn bordered" disabled={archiving || (!invoices.length && !archiveSources.pdf.length)} onClick={() => {
                sourcesByCompany.clear();
                setSourceRevision((version) => version + 1);
                clearInvoices();
              }}><Trash2 size={13} /> Xóa danh sách phiên</button>
            </div>

            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Loại</th>
                    <th>Số HĐ</th>
                    <th>Ngày lập</th>
                    <th>Người bán/MST</th>
                    <th className="num">Tiền hàng</th>
                    <th className="num">Thuế GTGT</th>
                    <th className="num">Tổng TT</th>
                    <th>Chữ ký</th>
                    <th>Cảnh báo</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const isDup = duplicateIds.has(inv.id);
                    return (
                      <tr key={inv.id}>
                        <td><span className={`tag ${inv.direction === 'input' ? 'info' : inv.direction === 'output' ? 'ok' : 'warn'}`}>{inv.direction === 'input' ? 'Mua vào' : inv.direction === 'output' ? 'Bán ra' : '?'}</span></td>
                        <td>{inv.invoiceSerial}-{inv.invoiceNumber}</td>
                        <td>{inv.issueDate}</td>
                        <td>{inv.sellerName}<div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{inv.sellerTaxCode}</div></td>
                        <td className="num">{formatVnd(inv.totalBeforeTax)}</td>
                        <td className="num">{formatVnd(inv.totalTax)}</td>
                        <td className="num"><strong>{formatVnd(inv.totalPayment)}</strong></td>
                        <td>{inv.hasDigitalSignature ? <CheckCircle2 size={14} color="var(--success)" /> : <AlertTriangle size={14} color="var(--warning)" />}</td>
                        <td>
                          {isDup && <span className="tag err" style={{ marginRight: 4 }}>Trùng</span>}
                          {inv.warnings.length > 0 ? <span className="tag warn" title={inv.warnings.join('\n')}>{inv.warnings.length} lưu ý</span> : <span className="tag ok">Đạt</span>}
                        </td>
                      </tr>
                    );
                  })}
                  {invoices.length === 0 && (
                    <tr><td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 18 }}>Chưa có hóa đơn nào. Kéo thả file XML/ZIP ở trên để bắt đầu.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'misa' && (
          <div className="grid-2" style={{ alignItems: 'start' }}>
            <div className="card">
              <h2 className="card-title">Quy tắc mapping tài khoản theo công ty</h2>
              <div className="form-row">
                <div className="field"><label>MST đối tác</label><input value={newRule.taxCode} onChange={(e) => setNewRule({ ...newRule, taxCode: e.target.value })} /></div>
                <div className="field"><label>Mã NCC/KH</label><input value={newRule.partnerCode} onChange={(e) => setNewRule({ ...newRule, partnerCode: e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="field"><label>TK Nợ</label><input value={newRule.defaultDebitAccount} onChange={(e) => setNewRule({ ...newRule, defaultDebitAccount: e.target.value })} /></div>
                <div className="field"><label>TK Có</label><input value={newRule.defaultCreditAccount} onChange={(e) => setNewRule({ ...newRule, defaultCreditAccount: e.target.value })} /></div>
                <div className="field"><label>TK Thuế</label><input value={newRule.defaultTaxAccount} onChange={(e) => setNewRule({ ...newRule, defaultTaxAccount: e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="field"><label>Mã hàng mặc định</label><input value={newRule.defaultItemCode} onChange={(e) => setNewRule({ ...newRule, defaultItemCode: e.target.value })} /></div>
                <div className="field"><label>Phòng ban</label><input value={newRule.departmentCode} onChange={(e) => setNewRule({ ...newRule, departmentCode: e.target.value })} /></div>
              </div>
              <button
                type="button"
                className="tool-btn primary"
                onClick={() => {
                  if (!newRule.taxCode.trim()) return;
                  setMisaRules([...misaRules.filter((r) => r.taxCode !== newRule.taxCode), newRule]);
                  setNewRule({ ...newRule, taxCode: '', partnerCode: '' });
                  showToast('Đã lưu quy tắc mapping cho công ty hiện tại.');
                }}
              >
                Lưu quy tắc mapping
              </button>
            </div>

            <div className="card">
              <h2 className="card-title">Xuất mẫu import phần mềm kế toán</h2>
              <div className="form-row">
                <div className="field">
                  <label>Định dạng đích</label>
                  <select value={platform} onChange={(e) => setPlatform(e.target.value as 'MISA_AMIS' | 'MISA_SME')}>
                    <option value="MISA_AMIS">MISA AMIS Kế toán</option>
                    <option value="MISA_SME">MISA SME.NET</option>
                  </select>
                </div>
                <button type="button" className="tool-btn primary" onClick={handleExportMisa}><Download size={14} /> Xuất Excel import</button>
              </div>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead><tr><th>MST</th><th>Mã NCC</th><th>Nợ/Có/Thuế</th><th>Mã hàng</th></tr></thead>
                  <tbody>
                    {misaRules.map((r) => (
                      <tr key={r.taxCode}><td>{r.taxCode}</td><td>{r.partnerCode}</td><td>{r.defaultDebitAccount}/{r.defaultCreditAccount}/{r.defaultTaxAccount}</td><td>{r.defaultItemCode}</td></tr>
                    ))}
                    {misaRules.length === 0 && <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>Chưa có quy tắc tùy chỉnh (sẽ dùng mặc định 6422/331/1331).</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'reconcile' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card">
              <h2 className="card-title">Đối soát hai nguồn dữ liệu (Hóa đơn ↔ Sổ sách/Ngân hàng ↔ Sổ quỹ)</h2>
              <div className="grid-2" style={{ marginBottom: 10 }}>
                <div className="field"><label>Nguồn A (CSV: date,reference,description,amount,taxCode)</label><textarea rows={4} value={leftText} onChange={(e) => setLeftText(e.target.value)} style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }} /></div>
                <div className="field"><label>Nguồn B (CSV: date,reference,description,amount,taxCode)</label><textarea rows={4} value={rightText} onChange={(e) => setRightText(e.target.value)} style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }} /></div>
              </div>
              <div className="grid-4" style={{ marginBottom: 10 }}>
                <div className="kpi-card"><div className="kpi-label">Khớp chính xác</div><div className="kpi-value" style={{ color: 'var(--success)' }}>{reconciliation.exactMatches.length}</div></div>
                <div className="kpi-card"><div className="kpi-label">Đề xuất ghép (cần duyệt)</div><div className="kpi-value" style={{ color: 'var(--warning)' }}>{reconciliation.suggestedMatches.length}</div></div>
                <div className="kpi-card"><div className="kpi-label">Lệch tổng A - B</div><div className="kpi-value">{formatVnd(reconciliation.netVariance, true)}</div></div>
                <div className="kpi-card"><div className="kpi-label">Chưa khớp (A/B)</div><div className="kpi-value">{reconciliation.onlyInLeft.length}/{reconciliation.onlyInRight.length}</div></div>
              </div>
              <button
                type="button"
                className="tool-btn bordered"
                onClick={() =>
                  exportRecordsToXlsx(
                    [
                      ...reconciliation.exactMatches.map((m) => ({ 'Loại': 'Khớp chính xác', 'Nguồn A': m.left.reference || m.left.description, 'Tiền A': m.left.amount, 'Nguồn B': m.right.reference || m.right.description, 'Tiền B': m.right.amount, 'Chênh lệch': m.amountDiff })),
                      ...reconciliation.suggestedMatches.map((m) => ({ 'Loại': 'Đề xuất ghép', 'Nguồn A': m.left.reference || m.left.description, 'Tiền A': m.left.amount, 'Nguồn B': m.right.reference || m.right.description, 'Tiền B': m.right.amount, 'Chênh lệch': m.amountDiff })),
                    ],
                    'DoiSoat',
                    'BaoCao_DoiSoat.xlsx'
                  )
                }
              >
                <Download size={13} /> Xuất báo cáo đối soát Excel
              </button>
            </div>

            <div className="grid-2">
              <div className="card">
                <h2 className="card-title">Lịch khấu hao TSCĐ/Phân bổ CCDC</h2>
                <div className="form-row">
                  <div className="field"><label>Nguyên giá (VND)</label><input type="number" value={depCost} onChange={(e) => setDepCost(Number(e.target.value))} /></div>
                  <div className="field"><label>Số kỳ</label><input type="number" value={depPeriods} onChange={(e) => setDepPeriods(Number(e.target.value))} /></div>
                  <div className="field">
                    <label>Phương pháp</label>
                    <select value={depMethod} onChange={(e) => setDepMethod(e.target.value as 'straight-line' | 'declining')}>
                      <option value="straight-line">Đường thẳng</option>
                      <option value="declining">Số dư giảm dần</option>
                    </select>
                  </div>
                </div>
                <div className="data-table-wrap" style={{ maxHeight: 190 }}>
                  <table className="data-table">
                    <thead><tr><th>Kỳ</th><th className="num">Khấu hao</th><th className="num">Lũy kế</th><th className="num">Còn lại</th></tr></thead>
                    <tbody>
                      {depSchedule.slice(0, 12).map((d) => (
                        <tr key={d.period}><td>{d.period}</td><td className="num">{formatVnd(d.depreciation)}</td><td className="num">{formatVnd(d.accumulated)}</td><td className="num">{formatVnd(d.closingValue)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <h2 className="card-title">Tuổi nợ hóa đơn bán ra (từ dữ liệu đang nạp)</h2>
                <div className="grid-2" style={{ gap: 8 }}>
                  <div className="kpi-card"><div className="kpi-label">1–30 ngày</div><div className="kpi-value" style={{ fontSize: 15 }}>{formatVnd(agingDemo.days1To30, true)}</div></div>
                  <div className="kpi-card"><div className="kpi-label">31–60 ngày</div><div className="kpi-value" style={{ fontSize: 15 }}>{formatVnd(agingDemo.days31To60, true)}</div></div>
                  <div className="kpi-card"><div className="kpi-label">61–90 ngày</div><div className="kpi-value" style={{ fontSize: 15 }}>{formatVnd(agingDemo.days61To90, true)}</div></div>
                  <div className="kpi-card"><div className="kpi-label">&gt;90 ngày</div><div className="kpi-value" style={{ fontSize: 15, color: 'var(--danger)' }}>{formatVnd(agingDemo.over90, true)}</div></div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'finance' && (
          <div className="grid-2" style={{ alignItems: 'start' }}>
            <div className="card">
              <h2 className="card-title">Đổi số thành chữ (Việt & Anh)</h2>
              <div className="field" style={{ marginBottom: 8 }}>
                <label>Số tiền</label>
                <input type="number" value={wordsNum} onChange={(e) => setWordsNum(Number(e.target.value))} />
              </div>
              <div style={{ fontSize: 12.5, padding: 8, background: 'var(--bg-subtle)', borderRadius: 4, marginBottom: 6 }}>
                <strong>VN:</strong> {numberToVietnameseWords(wordsNum, 'VND')}
              </div>
              <div style={{ fontSize: 12.5, padding: 8, background: 'var(--bg-subtle)', borderRadius: 4 }}>
                <strong>EN:</strong> {numberToEnglishWords(wordsNum, 'USD')}
              </div>
            </div>

            <div className="card">
              <h2 className="card-title">Quy đổi giá trước/sau thuế GTGT</h2>
              <div className="form-row">
                <div className="field"><label>Số tiền</label><input type="number" value={vatAmt} onChange={(e) => setVatAmt(Number(e.target.value))} /></div>
                <div className="field">
                  <label>Thuế suất</label>
                  <select value={vatRate} onChange={(e) => setVatRate(Number(e.target.value))}>
                    <option value={0}>0%</option>
                    <option value={0.05}>5%</option>
                    <option value={0.08}>8%</option>
                    <option value={0.1}>10%</option>
                  </select>
                </div>
                <div className="field">
                  <label>Chiều tính</label>
                  <select value={vatMode} onChange={(e) => setVatMode(e.target.value as 'net-to-gross' | 'gross-to-net')}>
                    <option value="net-to-gross">Trước thuế → Sau thuế</option>
                    <option value="gross-to-net">Sau thuế → Trước thuế</option>
                  </select>
                </div>
              </div>
              <div className="grid-3">
                <div className="kpi-card"><div className="kpi-label">Trước thuế</div><div className="kpi-value" style={{ fontSize: 14 }}>{formatVnd(vatCalc.net, true)}</div></div>
                <div className="kpi-card"><div className="kpi-label">Tiền VAT</div><div className="kpi-value" style={{ fontSize: 14 }}>{formatVnd(vatCalc.vat, true)}</div></div>
                <div className="kpi-card"><div className="kpi-label">Sau thuế</div><div className="kpi-value" style={{ fontSize: 14 }}>{formatVnd(vatCalc.gross, true)}</div></div>
              </div>
            </div>

            <div className="card">
              <h2 className="card-title">Lịch trả nợ vay & Xuất Excel</h2>
              <div className="form-row">
                <div className="field"><label>Gốc vay (VND)</label><input type="number" value={loanPrincipal} onChange={(e) => setLoanPrincipal(Number(e.target.value))} /></div>
                <div className="field"><label>Lãi/năm (VD 0.085)</label><input type="number" step="0.005" value={loanRate} onChange={(e) => setLoanRate(Number(e.target.value))} /></div>
                <div className="field"><label>Tháng</label><input type="number" value={loanMonths} onChange={(e) => setLoanMonths(Number(e.target.value))} /></div>
              </div>
              <div className="form-row">
                <div className="field">
                  <label>Phương pháp</label>
                  <select value={loanMethod} onChange={(e) => setLoanMethod(e.target.value as 'annuity' | 'reducing-principal')}>
                    <option value="annuity">Trả đều hàng tháng (Annuity)</option>
                    <option value="reducing-principal">Gốc đều, lãi giảm dần</option>
                  </select>
                </div>
                <button
                  type="button"
                  className="tool-btn bordered"
                  onClick={() => exportRecordsToXlsx(loanResult.rows.map((r) => ({ 'Kỳ': r.month, 'Dư đầu kỳ': r.openingBalance, 'Trả gốc': r.principal, 'Trả lãi': r.interest, 'Tổng trả': r.payment, 'Dư cuối kỳ': r.closingBalance })), 'LichTraNo', 'LichTraNo_Vay.xlsx')}
                >
                  <Download size={13} /> Xuất Excel
                </button>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Tổng lãi phải trả: <strong>{formatVnd(loanResult.totalInterest, true)}</strong> · Tổng thanh toán: <strong>{formatVnd(loanResult.totalPayment, true)}</strong>
              </div>
            </div>

            <div className="card">
              <h2 className="card-title">Hòa vốn · NPV · IRR · ROI</h2>
              <div className="form-row">
                <div className="field"><label>Định phí</label><input type="number" value={beFixed} onChange={(e) => setBeFixed(Number(e.target.value))} /></div>
                <div className="field"><label>Giá bán/ĐV</label><input type="number" value={bePrice} onChange={(e) => setBePrice(Number(e.target.value))} /></div>
                <div className="field"><label>Biến phí/ĐV</label><input type="number" value={beVar} onChange={(e) => setBeVar(Number(e.target.value))} /></div>
              </div>
              <div style={{ fontSize: 12, marginBottom: 10 }}>
                Điểm hòa vốn: <strong>{beResult.breakEvenUnits ?? 'N/A'}</strong> đơn vị · Doanh thu hòa vốn: <strong>{beResult.breakEvenRevenue ? formatVnd(beResult.breakEvenRevenue, true) : 'N/A'}</strong>
              </div>
              <div className="form-row">
                <div className="field"><label>Vốn đầu tư ban đầu</label><input type="number" value={invInit} onChange={(e) => setInvInit(Number(e.target.value))} /></div>
                <div className="field"><label>Lãi chiết khấu</label><input type="number" step="0.01" value={invRate} onChange={(e) => setInvRate(Number(e.target.value))} /></div>
              </div>
              <div className="field" style={{ marginBottom: 8 }}><label>Dòng tiền các năm (cách nhau dấu phẩy)</label><input value={invFlowsStr} onChange={(e) => setInvFlowsStr(e.target.value)} /></div>
              <div style={{ fontSize: 12 }}>
                NPV: <strong>{formatVnd(invMetrics.npv, true)}</strong> · IRR: <strong>{invMetrics.irr !== null ? `${(invMetrics.irr * 100).toFixed(2)}%` : 'N/A'}</strong> · ROI: <strong>{(invMetrics.roi * 100).toFixed(1)}%</strong> · Hoàn vốn: <strong>{invMetrics.paybackPeriod ?? 'N/A'} năm</strong>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
