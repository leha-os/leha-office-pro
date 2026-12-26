// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Upload, Search, Calendar, CheckSquare, FileCode } from 'lucide-react';
import { useAppStore } from '@application/appStore';
import { defaultRuleEngine } from '@domain/rules/engine';
import type { LegalDomain } from '@domain/rules/schema';
import {
  aggregateVat01Return,
  buildHtkkDraftXml,
  generateTaxCalendar,
  parseTaxRecordXml,
  type ParsedTaxRecord,
} from '@domain/tax/vatReturn';
import { formatVnd } from '@domain/shared/types';
import { downloadText, exportRecordsToXlsx } from '@infrastructure/fileAdapters';
import { useRuleUpdates } from '@application/ruleUpdates';

type TaxTab = 'vat01' | 'cit' | 'records' | 'calendar' | 'library' | 'rules';

export function TaxModule({ action }: { action?: string } = {}) {
  const companies = useAppStore((s) => s.companies);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const invoices = useAppStore((s) => s.invoices);
  const rulePackVersion = useAppStore((s) => s.rulePackVersion);
  const refreshRulePackVersion = useAppStore((s) => s.refreshRulePackVersion);
  const showToast = useAppStore((s) => s.showToast);

  const activeCompany = companies.find((c) => c.id === activeCompanyId) ?? companies[0];
  const updates = useRuleUpdates();
  const [tab, setTab] = useState<TaxTab>(updates.candidate ? 'rules' : 'vat01');
  useEffect(() => {
    const target = (['vat01', 'cit', 'records', 'calendar', 'library', 'rules'] as const).find((item) => item === action);
    if (target) setTab(target);
  }, [action]);

  // VAT 01 state
  const [periodLabel, setPeriodLabel] = useState('Q4/2026');
  const [carryIn, setCarryIn] = useState(0);
  const [adjDec, setAdjDec] = useState(0);
  const [adjInc, setAdjInc] = useState(0);
  const [citIncome, setCitIncome] = useState(0);
  const [citRate, setCitRate] = useState(20);
  const [citPaid, setCitPaid] = useState(0);
  const citEstimate = Math.max(0, Math.round(citIncome * citRate / 100));
  const citBalance = citEstimate - citPaid;

  // Batch tax records XML parser
  const [taxRecords, setTaxRecords] = useState<ParsedTaxRecord[]>([]);
  const recordInputRef = useRef<HTMLInputElement>(null);
  const packInputRef = useRef<HTMLInputElement>(null);

  // Library filters
  const [libQuery, setLibQuery] = useState('');
  const [libDomain, setLibDomain] = useState<LegalDomain | 'ALL'>('ALL');
  const [libDate, setLibDate] = useState('');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [effectiveProbeDate, setEffectiveProbeDate] = useState('2026-08-01');

  const vat01 = useMemo(
    () =>
      aggregateVat01Return(invoices, {
        periodLabel,
        taxCode: activeCompany.taxCode || 'CHUA-KHAI-BAO',
        companyName: activeCompany.name,
        carryInPrevious: carryIn,
        adjustDecrease: adjDec,
        adjustIncrease: adjInc,
      }),
    [invoices, periodLabel, activeCompany, carryIn, adjDec, adjInc]
  );

  const calendar = useMemo(() => generateTaxCalendar(new Date().getFullYear()), []);
  const articles = useMemo(
    () => defaultRuleEngine.searchArticles(libQuery, libDomain, libDate || undefined),
    [libQuery, libDomain, libDate, updates.revision]
  );
  const bundle = defaultRuleEngine.getBundle();
  const probePit = defaultRuleEngine.resolvePitRule(effectiveProbeDate);
  const probeVat = defaultRuleEngine.resolveVatRule(effectiveProbeDate);
  const probeSi = defaultRuleEngine.resolveSiRule(effectiveProbeDate);

  async function handleReadTaxXmls(files: FileList) {
    const parsed: ParsedTaxRecord[] = [];
    for (const f of Array.from(files)) {
      if (!f.name.toLowerCase().endsWith('.xml')) continue;
      parsed.push(parseTaxRecordXml(await f.text(), f.name));
    }
    setTaxRecords((prev) => [...prev, ...parsed]);
    showToast(`Đã đọc ${parsed.length} hồ sơ thuế XML.`);
  }

  async function handleImportRulePack(file: File) {
    try {
      if (file.size > 512 * 1024) throw new Error('Gói quy tắc vượt quá 512 KiB.');
      updates.stage(await file.text());
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error));
    }
  }

  function changePack(action: () => void) {
    try { action(); refreshRulePackVersion(); }
    catch (error) { showToast(error instanceof Error ? error.message : String(error)); }
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Trung tâm Thuế & Thư viện pháp lý</h1>
          <p className="module-subtitle">Tổng hợp dự thảo 01/GTGT · Đọc hồ sơ XML thuế offline · Rule Engine động ({rulePackVersion})</p>
        </div>
        <span className="tag warn">Mọi tờ khai là bản dự thảo — cần duyệt trước khi nộp</span>
      </div>

      <div className="subtabs">
        <button type="button" className={`subtab ${tab === 'cit' ? 'active' : ''}`} onClick={() => setTab('cit')}>Dự tính TNDN</button>
        <button type="button" className={`subtab ${tab === 'vat01' ? 'active' : ''}`} onClick={() => setTab('vat01')}>Tờ khai 01/GTGT</button>
        <button type="button" className={`subtab ${tab === 'records' ? 'active' : ''}`} onClick={() => setTab('records')}>Hồ sơ XML thuế ({taxRecords.length})</button>
        <button type="button" className={`subtab ${tab === 'calendar' ? 'active' : ''}`} onClick={() => setTab('calendar')}>Lịch nghĩa vụ thuế</button>
        <button type="button" className={`subtab ${tab === 'library' ? 'active' : ''}`} onClick={() => setTab('library')}>Thư viện pháp lý</button>
        <button type="button" className={`subtab ${tab === 'rules' ? 'active' : ''}`} onClick={() => setTab('rules')}>Rule Engine & Cập nhật</button>
      </div>

      <div className="module-scroll">
        {tab === 'cit' && <div className="card">
          <h2 className="card-title">Ước tính TNDN theo thu nhập tính thuế đã xác định</h2>
          <p>Chọn thuế suất sau khi đối chiếu điều kiện áp dụng cho doanh nghiệp.</p>
          <div className="form-row">
            <label className="field">Thu nhập tính thuế (VND)<input type="number" value={citIncome} onChange={(e) => setCitIncome(Number(e.target.value) || 0)} /></label>
            <label className="field">Thuế suất<select value={citRate} onChange={(e) => setCitRate(Number(e.target.value))}>
              {[15, 17, 20].map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
            </select></label>
            <label className="field">Đã tạm nộp (VND)<input type="number" min={0} value={citPaid} onChange={(e) => setCitPaid(Math.max(0, Number(e.target.value) || 0))} /></label>
          </div>
          <p>Thuế dự tính <strong>{formatVnd(citEstimate, true)}</strong> · {citBalance < 0 ? 'Nộp thừa' : 'Còn phải nộp'} <strong>{formatVnd(Math.abs(citBalance), true)}</strong></p>
          <div className="form-row">
            <button type="button" className="tool-btn bordered" onClick={() => exportRecordsToXlsx([{
              'Thu nhập tính thuế': citIncome, 'Thuế suất (%)': citRate, 'Thuế dự tính': citEstimate, 'Đã tạm nộp': citPaid, 'Chênh lệch': citBalance,
            }], 'DuTinhTNDN', 'Du-tinh-TNDN.xlsx')}>Xuất bảng dự tính</button>
            <a href="https://xaydungchinhsach.chinhphu.vn/luat-thue-thu-nhap-doanh-nghiep-11926122414504936.htm" target="_blank" rel="noreferrer">Văn bản hợp nhất 191/2026</a>
          </div>
        </div>}
        {tab === 'vat01' && (
          <div className="card">
            <div className="form-row">
              <div className="field"><label>Kỳ kê khai</label><input value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} /></div>
              <div className="field"><label>Chỉ tiêu [22] chuyển kỳ trước</label><input type="number" value={carryIn} onChange={(e) => setCarryIn(Number(e.target.value))} /></div>
              <div className="field"><label>[37] Điều chỉnh giảm</label><input type="number" value={adjDec} onChange={(e) => setAdjDec(Number(e.target.value))} /></div>
              <div className="field"><label>[38] Điều chỉnh tăng</label><input type="number" value={adjInc} onChange={(e) => setAdjInc(Number(e.target.value))} /></div>
              <button
                type="button"
                className="tool-btn primary"
                onClick={() => {
                  downloadText(buildHtkkDraftXml(vat01), `01GTGT_DRAFT_${periodLabel.replace(/\//g, '-')}.xml`, 'application/xml');
                  showToast('Đã xuất XML dự thảo tương thích HTKK.');
                }}
              >
                <FileCode size={13} /> Xuất XML HTKK (Dự thảo)
              </button>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Chỉ tiêu</th><th>Nội dung</th><th className="num">Giá trị (VND)</th></tr></thead>
                <tbody>
                  <tr><td><strong>[22]</strong></td><td>Thuế GTGT còn được khấu trừ kỳ trước chuyển sang</td><td className="num">{formatVnd(vat01.c22_carryInPrevious)}</td></tr>
                  <tr><td><strong>[23]</strong></td><td>Giá trị hàng hóa, dịch vụ mua vào</td><td className="num">{formatVnd(vat01.c23_inputValue)}</td></tr>
                  <tr><td><strong>[24]</strong></td><td>Thuế GTGT của hàng hóa, dịch vụ mua vào</td><td className="num">{formatVnd(vat01.c24_inputTax)}</td></tr>
                  <tr><td><strong>[25]</strong></td><td>Tổng số thuế GTGT được khấu trừ kỳ này</td><td className="num">{formatVnd(vat01.c25_inputTaxDeductible)}</td></tr>
                  <tr><td><strong>[26]</strong></td><td>Hàng hóa, dịch vụ bán ra không chịu thuế</td><td className="num">{formatVnd(vat01.c26_outputExempt)}</td></tr>
                  <tr><td><strong>[32]</strong></td><td>Hàng hóa, dịch vụ bán ra chịu thuế suất 8%/10%</td><td className="num">{formatVnd(vat01.c32_output10Value)}</td></tr>
                  <tr><td><strong>[33]</strong></td><td>Thuế GTGT bán ra 8%/10%</td><td className="num">{formatVnd(vat01.c33_output10Tax)}</td></tr>
                  <tr><td><strong>[34]</strong></td><td>Tổng doanh thu hàng hóa, dịch vụ bán ra</td><td className="num">{formatVnd(vat01.c34_totalRevenue)}</td></tr>
                  <tr><td><strong>[35]</strong></td><td>Tổng thuế GTGT hàng hóa, dịch vụ bán ra</td><td className="num">{formatVnd(vat01.c35_totalOutputTax)}</td></tr>
                  <tr><td><strong>[40]</strong></td><td><strong>Thuế GTGT còn phải nộp trong kỳ</strong></td><td className="num"><strong style={{ color: 'var(--danger)' }}>{formatVnd(vat01.c40_vatPayable)}</strong></td></tr>
                  <tr><td><strong>[43]</strong></td><td><strong>Thuế GTGT còn được khấu trừ chuyển kỳ sau</strong></td><td className="num"><strong style={{ color: 'var(--success)' }}>{formatVnd(vat01.c43_carryForwardNext)}</strong></td></tr>
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 0 }}>
              Tính từ {vat01.includedInvoiceCount} hóa đơn hợp lệ (đã loại trừ {vat01.excludedInvoiceCount} hóa đơn hủy/bị thay thế).
            </p>
          </div>
        )}

        {tab === 'records' && (
          <div className="card">
            <input ref={recordInputRef} type="file" multiple accept=".xml" hidden onChange={(e) => { if (e.target.files) void handleReadTaxXmls(e.target.files); e.target.value = ''; }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Đọc hàng loạt XML tờ khai, thông báo CQT và giấy nộp tiền cục bộ. Không lưu mật khẩu cổng thuế, không tự động vượt CAPTCHA hoặc nộp/hủy hồ sơ.
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="tool-btn primary" onClick={() => recordInputRef.current?.click()}><Upload size={13} /> Nạp XML thuế</button>
                <button
                  type="button"
                  className="tool-btn bordered"
                  disabled={!taxRecords.length}
                  onClick={() => exportRecordsToXlsx(taxRecords.map((r) => ({ 'File': r.fileName, 'Loại': r.recordType, 'Mã mẫu': r.formCode, 'Tên hồ sơ': r.formName, 'MST': r.taxCode, 'Kỳ': r.period, 'Lần nộp': r.submissionType, 'Số tiền': r.amountVnd, 'Trạng thái': r.status })), 'HoSoThue', 'BangKe_HoSoThue.xlsx')}
                >
                  <Download size={13} /> Xuất Excel
                </button>
              </div>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Tệp</th><th>Loại</th><th>Mã mẫu</th><th>Kỳ</th><th>Chính thức/BS</th><th className="num">Số tiền</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {taxRecords.map((r, i) => (
                    <tr key={i}><td>{r.fileName}</td><td>{r.recordType}</td><td>{r.formCode}</td><td>{r.period}</td><td>{r.submissionType === 'official' ? 'Chính thức' : 'Bổ sung'}</td><td className="num">{formatVnd(r.amountVnd)}</td><td>{r.status}</td></tr>
                  ))}
                  {taxRecords.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Chưa nạp file XML hồ sơ thuế.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'calendar' && (
          <div className="card">
            <h2 className="card-title"><Calendar size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Lịch nghĩa vụ thuế năm {new Date().getFullYear()}</h2>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Hạn chót</th><th>Loại kỳ</th><th>Nghĩa vụ</th><th>Căn cứ</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {calendar.map((c) => (
                    <tr key={c.id}>
                      <td><strong>{c.dueDate}</strong></td>
                      <td>{c.periodType}</td>
                      <td>{c.title}</td>
                      <td>{c.legalBasis}</td>
                      <td><span className={`tag ${c.daysLeft < 0 ? 'warn' : c.daysLeft <= 15 ? 'err' : 'ok'}`}>{c.daysLeft < 0 ? 'Đã qua mốc' : `Còn ${c.daysLeft} ngày`}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'library' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="card">
              <div className="form-row">
                <div className="field">
                  <label>Tìm kiếm số hiệu/từ khóa</label>
                  <div style={{ position: 'relative' }}>
                    <Search size={13} style={{ position: 'absolute', left: 8, top: 8, color: 'var(--text-muted)' }} />
                    <input style={{ paddingLeft: 26, width: '100%' }} value={libQuery} onChange={(e) => setLibQuery(e.target.value)} placeholder="VD: GTGT, 110/2025, Nghị định 30..." />
                  </div>
                </div>
                <div className="field" style={{ maxWidth: 180 }}>
                  <label>Lĩnh vực</label>
                  <select value={libDomain} onChange={(e) => setLibDomain(e.target.value as LegalDomain | 'ALL')}>
                    <option value="ALL">Tất cả lĩnh vực</option>
                    <option value="VAT">Thuế GTGT</option>
                    <option value="PIT">Thuế TNCN</option>
                    <option value="CIT">Thuế TNDN</option>
                    <option value="EINVOICE">Hóa đơn điện tử</option>
                    <option value="TAX_ADMIN">Quản lý thuế</option>
                    <option value="ACCOUNTING">Kế toán & Văn thư</option>
                    <option value="LABOR_SI">Lao động & BHXH</option>
                    <option value="TRANSFER_PRICING">Giao dịch liên kết</option>
                  </select>
                </div>
                <div className="field" style={{ maxWidth: 160 }}>
                  <label>Hiệu lực tại ngày</label>
                  <input type="date" value={libDate} onChange={(e) => setLibDate(e.target.value)} />
                </div>
              </div>

              <div className="grid-2">
                {articles.map((a) => (
                  <div key={a.id} className="card" style={{ background: 'var(--bg-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, marginBottom: 4 }}>
                      <span className="tag info">{a.documentNumber}</span>
                      <span className={`tag ${a.status === 'active' ? 'ok' : 'warn'}`}>{a.effectiveFrom}{a.effectiveTo ? ` → ${a.effectiveTo}` : ''}</span>
                    </div>
                    <strong style={{ fontSize: 12.5 }}>{a.title}</strong>
                    <p style={{ fontSize: 11.5, margin: '4px 0', color: 'var(--text-secondary)' }}>{a.summary}</p>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}><strong>Kế toán:</strong> {a.accountingImpact}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}><strong>HR:</strong> {a.hrImpact}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid-2">
              <div className="card">
                <h2 className="card-title">Đối chiếu chính sách cũ và mới</h2>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Chủ đề</th><th>Trước đây</th><th>Quy định mới</th><th>Hiệu lực</th></tr></thead>
                    <tbody>
                      {bundle.comparisons.map((c) => (
                        <tr key={c.id}><td><strong>{c.topic}</strong></td><td style={{ whiteSpace: 'normal', maxWidth: 160 }}>{c.oldRule}</td><td style={{ whiteSpace: 'normal', maxWidth: 180 }}>{c.newRule}</td><td>{c.effectiveFrom}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="card">
                <h2 className="card-title"><CheckSquare size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Checklist rà soát rủi ro tuân thủ</h2>
                {bundle.checklists.map((chk) => (
                  <label key={chk.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 8, fontSize: 12, cursor: 'pointer' }}>
                    <input type="checkbox" checked={Boolean(checkedIds[chk.id])} onChange={(e) => setCheckedIds({ ...checkedIds, [chk.id]: e.target.checked })} />
                    <div>
                      <strong>{chk.title}</strong> <span className={`tag ${chk.riskLevel === 'high' ? 'err' : 'warn'}`}>{chk.riskLevel}</span>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{chk.verificationPrompt} ({chk.legalBasis})</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'rules' && (
          <div className="card">
            <input ref={packInputRef} type="file" accept=".json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImportRulePack(f); e.target.value = ''; }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <h2 className="card-title" style={{ margin: 0 }}>Bộ quy tắc pháp lý động (Versioned Rule Engine)</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
                  Phiên bản đang chạy: <code>{bundle.bundleVersion}</code> · Cập nhật: {bundle.updatedAt}. Có thể nhập gói quy tắc JSON cho năm 2027, 2028+ mà không cần build lại phần mềm.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="tool-btn bordered" onClick={() => downloadText(JSON.stringify(bundle, null, 2), `leha-rules-${bundle.bundleVersion}.json`, 'application/json')}>
                  <Download size={13} /> Xuất Rule Pack JSON
                </button>
                <button type="button" className="tool-btn primary" onClick={() => packInputRef.current?.click()}>
                  <Upload size={13} /> Nhập Rule Pack JSON
                </button>
              </div>
            </div>

            <div className="form-row">
              <label><input type="checkbox" checked={updates.automatic} onChange={(e) => updates.setAutomatic(e.target.checked)} /> Tự kiểm tra gói trên GitHub mỗi ngày khi ứng dụng mở</label>
              <button type="button" className="tool-btn bordered" disabled={updates.checking} onClick={() => void updates.check()}>{updates.checking ? 'Đang kiểm tra…' : 'Kiểm tra ngay'}</button>
              <button type="button" className="tool-btn bordered" onClick={() => {
                if (window.confirm('Dùng lại gói đi kèm bản cài cho các lần tính tiếp theo?')) changePack(updates.restore);
              }}>Khôi phục gói đi kèm</button>
            </div>
            {updates.message && <p role="status">{updates.message}</p>}
            {updates.candidate && <div className="card">
              <h3 className="card-title">Gói {updates.candidate.bundleVersion} · {updates.candidate.updatedAt}</h3>
              <p>{updates.candidate.notes}</p>
              <div className="data-table-wrap"><table className="data-table">
                <thead><tr><th>Quy tắc</th><th>Từ ngày</th><th>Đến ngày</th><th>Căn cứ</th></tr></thead>
                <tbody>{[...updates.candidate.pitRules, ...updates.candidate.vatRules, ...updates.candidate.siRules].map((rule) => <tr key={rule.id}>
                  <td>{rule.id} · {rule.version}</td><td>{rule.effectiveFrom}</td><td>{rule.effectiveTo ?? '—'}</td>
                  <td><a href={rule.legalBasis.sourceUrl} target="_blank" rel="noreferrer">{rule.legalBasis.documentNumber}</a></td>
                </tr>)}</tbody>
              </table></div>
              <div className="form-row" style={{ marginTop: 10 }}>
                <button type="button" className="tool-btn primary" onClick={() => changePack(updates.apply)}>Áp dụng gói</button>
                <button type="button" className="tool-btn bordered" onClick={updates.discard}>Bỏ qua</button>
              </div>
            </div>}

            <div className="field" style={{ maxWidth: 240, marginBottom: 12 }}>
              <label>Kiểm tra chính sách áp dụng tại ngày:</label>
              <input type="date" value={effectiveProbeDate} onChange={(e) => setEffectiveProbeDate(e.target.value)} />
            </div>

            <div className="grid-3">
              <div className="kpi-card">
                <div className="kpi-label">Thuế TNCN ({probePit.legalBasis.documentNumber})</div>
                <div className="kpi-value" style={{ fontSize: 15 }}>{formatVnd(probePit.selfDeductionMonthly, true)}/tháng</div>
                <div className="kpi-hint">Người phụ thuộc: {formatVnd(probePit.dependentDeductionMonthly, true)} · {probePit.brackets.length} bậc</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Thuế GTGT ({probeVat.legalBasis.documentNumber})</div>
                <div className="kpi-value" style={{ fontSize: 15 }}>{probeVat.reducedRate ? `${probeVat.reducedRate * 100}% (giảm)` : `${probeVat.standardRate * 100}% (chuẩn)`}</div>
                <div className="kpi-hint">Ngưỡng CK không tiền mặt: {formatVnd(probeVat.nonCashPaymentThresholdVnd, true)}</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-label">Lương cơ sở & BHXH ({probeSi.legalBasis.documentNumber})</div>
                <div className="kpi-value" style={{ fontSize: 15 }}>{formatVnd(probeSi.baseSalaryVnd, true)}</div>
                <div className="kpi-hint">Trần BHXH/BHYT: {formatVnd(probeSi.baseSalaryVnd * probeSi.siHiCapMultiplier, true)} · Vùng I: {formatVnd(probeSi.regionalMinWage[1], true)}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
