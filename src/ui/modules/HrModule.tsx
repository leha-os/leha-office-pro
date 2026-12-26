// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useMemo, useRef, useState } from 'react';
import { Upload, Download, AlertTriangle, Printer } from 'lucide-react';
import { useAppStore } from '@application/appStore';
import { useRuleUpdates } from '@application/ruleUpdates';
import {
  calculateGrossToNet,
  calculateNetToGross,
  calculateOvertimePay,
  detectEmployeeAnomalies,
  type EmployeeRecord,
  type PayrollBreakdown,
} from '@domain/hr/payroll';
import { formatVnd } from '@domain/shared/types';
import { parseCsvToRecords } from '@domain/data/toolkit';
import { downloadText, exportRecordsToXlsx } from '@infrastructure/fileAdapters';

type HrTab = 'calc' | 'batch' | 'scenarios';

export function HrModule({ action }: { action?: string } = {}) {
  const employees = useAppStore((s) => s.employees);
  const setEmployees = useAppStore((s) => s.setEmployees);
  const showToast = useAppStore((s) => s.showToast);
  const ruleRevision = useRuleUpdates((s) => s.revision);

  const [tab, setTab] = useState<HrTab>('calc');
  const [mode, setMode] = useState<'g2n' | 'n2g'>('g2n');
  useEffect(() => {
    if (action === 'batch' || action === 'scenarios') setTab(action);
    if (action === 'gross' || action === 'net') {
      setTab('calc');
      setMode(action === 'gross' ? 'g2n' : 'n2g');
    }
  }, [action]);
  const [salaryInput, setSalaryInput] = useState(25_000_000);
  const [dependents, setDependents] = useState(1);
  const [region, setRegion] = useState<1 | 2 | 3 | 4>(1);
  const [payrollDate, setPayrollDate] = useState(() => new Date().toLocaleDateString('sv-SE'));
  const [nonTaxAllow, setNonTaxAllow] = useState(1_000_000);
  const [taxableBonus, setTaxableBonus] = useState(0);
  const [insuranceBase, setInsuranceBase] = useState('');
  const [union, setUnion] = useState(true);
  const [otBase, setOtBase] = useState(25_000_000);
  const [otWk, setOtWk] = useState(0);
  const [otWeekend, setOtWeekend] = useState(0);
  const [otHoliday, setOtHoliday] = useState(0);
  const [standardDays, setStandardDays] = useState(22);
  const csvRef = useRef<HTMLInputElement>(null);

  const otSample = calculateOvertimePay(otBase, standardDays, otWk, otWeekend, otHoliday, payrollDate);
  const options = {
    dependents, region, payrollDateIso: payrollDate,
    insuranceBaseSalary: insuranceBase === '' ? undefined : Number(insuranceBase),
    nonTaxableAllowance: nonTaxAllow + otSample.exemptOt,
    taxableBonus: taxableBonus + otSample.taxableOt,
    includeUnionFee: union,
  };
  const breakdown = mode === 'g2n'
    ? calculateGrossToNet({ ...options, grossSalary: salaryInput })
    : calculateNetToGross(salaryInput, options);
  const anomalies = useMemo(() => detectEmployeeAnomalies(employees), [employees]);

  const batchPayroll = useMemo(
    () =>
      employees.map((emp) => {
        const prorated = (emp.baseGross * emp.workingDays) / Math.max(1, emp.standardDays);
        const ot = calculateOvertimePay(emp.baseGross, emp.standardDays, emp.otWeekdayHours, emp.otWeekendHours, emp.otHolidayHours, payrollDate);
        const calc = calculateGrossToNet({
          grossSalary: prorated + ot.taxableOt,
          insuranceBaseSalary: emp.baseGross,
          nonTaxableAllowance: (emp.nonTaxableAllowance ?? 0) + ot.exemptOt,
          dependents: emp.dependents,
          region,
          payrollDateIso: payrollDate,
        });
        return { emp, calc, ot };
      }),
    [employees, region, payrollDate, ruleRevision]
  );

  async function handleImportEmployees(file: File) {
    const records = parseCsvToRecords(await file.text());
    const mapped: EmployeeRecord[] = records.map((r, i) => ({
      employeeCode: r.employeeCode ?? r['Mã NV'] ?? `NV${String(i + 1).padStart(3, '0')}`,
      fullName: r.fullName ?? r['Họ tên'] ?? '',
      department: r.department ?? r['Phòng ban'] ?? '',
      position: r.position ?? r['Chức danh'] ?? '',
      taxCode: r.taxCode ?? r['MST'] ?? '',
      cccd: r.cccd ?? r['CCCD'] ?? '',
      bankAccount: r.bankAccount ?? r['STK'] ?? '',
      baseGross: Number(r.baseGross ?? r['Lương'] ?? 0) || 0,
      dependents: Number(r.dependents ?? r['NPT'] ?? 0) || 0,
      workingDays: Math.max(0, Number(r.workingDays || r['Ngày công'] || 22) || 0),
      standardDays: Math.max(1, Number(r.standardDays || r['Công chuẩn'] || 22) || 22),
      otWeekdayHours: Number(r.otWeekdayHours ?? r['OT'] ?? 0) || 0,
      otWeekendHours: Math.max(0, Number(r.otWeekendHours) || 0),
      otHolidayHours: Math.max(0, Number(r.otHolidayHours) || 0),
      nonTaxableAllowance: Math.max(0, Number(r.nonTaxableAllowance) || 0),
    }));
    setEmployees(mapped);
    showToast(`Đã nạp ${mapped.length} nhân sự từ ${file.name}.`);
  }

  function handleExportPayslipHtml(emp: EmployeeRecord, calc: PayrollBreakdown) {
    const safe = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu lương ${safe(emp.employeeCode)}</title><style>body{font-family:Arial,sans-serif;max-width:600px;margin:24px auto;padding:20px;border:1px solid #cbd5e1}table{width:100%;border-collapse:collapse;margin-top:12px}td,th{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}.r{text-align:right}</style></head><body><h2>PHIẾU LƯƠNG NHÂN VIÊN</h2><p><strong>${safe(emp.fullName)}</strong> (${safe(emp.employeeCode)}) · ${safe(emp.department)} · ${safe(emp.position)}</p><p>Kỳ lương ${safe(payrollDate)} · ${safe(calc.ruleVersion)}</p><table><tr><th>Khoản mục</th><th class="r">Số tiền (VND)</th></tr><tr><td>Tổng thu nhập trước khấu trừ</td><td class="r">${formatVnd(calc.grossTotal)}</td></tr><tr><td>Bảo hiểm NLĐ</td><td class="r">-${formatVnd(calc.employeeInsuranceTotal)}</td></tr><tr><td>Thuế TNCN tạm tính</td><td class="r">-${formatVnd(calc.pitAmount)}</td></tr><tr><td><strong>Thực nhận (NET)</strong></td><td class="r"><strong>${formatVnd(calc.netSalary)}</strong></td></tr></table></body></html>`;
    downloadText(html, `PhieuLuong_${emp.employeeCode.replace(/[^\w-]/g, '_')}_${payrollDate}.html`, 'text/html;charset=utf-8');
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Trung tâm Nhân sự & Tiền lương</h1>
          <p className="module-subtitle">Gross ↔ Net chính xác · Chấm công & OT · Phát hiện trùng MST/CCCD · Phiếu lương</p>
        </div>
        <span className="tag info">{breakdown.ruleVersion} · {breakdown.pitLegalBasis}</span>
      </div>

      <div className="subtabs">
        <button type="button" className={`subtab ${tab === 'calc' ? 'active' : ''}`} onClick={() => setTab('calc')}>Tính lương Gross ↔ Net</button>
        <button type="button" className={`subtab ${tab === 'batch' ? 'active' : ''}`} onClick={() => setTab('batch')}>Bảng lương hàng loạt ({employees.length})</button>
        <button type="button" className={`subtab ${tab === 'scenarios' ? 'active' : ''}`} onClick={() => setTab('scenarios')}>So sánh phương án lương</button>
      </div>

      <div className="module-scroll">
        {tab === 'calc' && (
          <div className="grid-2" style={{ alignItems: 'start' }}>
            <div className="card">
              <h2 className="card-title">Tham số tính lương</h2>
              <div className="form-row">
                <div className="field">
                  <label>Chiều tính</label>
                  <select value={mode} onChange={(e) => setMode(e.target.value as 'g2n' | 'n2g')}>
                    <option value="g2n">Gross → Net</option>
                    <option value="n2g">Net → Gross</option>
                  </select>
                </div>
                <div className="field"><label>Ngày kỳ lương (áp dụng Rule Engine)</label><input type="date" value={payrollDate} onChange={(e) => setPayrollDate(e.target.value)} /></div>
              </div>
              <div className="form-row">
                <div className="field"><label>{mode === 'g2n' ? 'Lương Gross (VND)' : 'Lương Net mục tiêu (VND)'}</label><input type="number" value={salaryInput} onChange={(e) => setSalaryInput(Number(e.target.value))} /></div>
                <div className="field"><label>Phụ cấp miễn thuế</label><input type="number" value={nonTaxAllow} onChange={(e) => setNonTaxAllow(Number(e.target.value))} /></div>
              </div>
              <div className="form-row">
                <div className="field"><label>Số người phụ thuộc</label><input type="number" min={0} value={dependents} onChange={(e) => setDependents(Number(e.target.value))} /></div>
                <div className="field">
                  <label>Vùng lương tối thiểu</label>
                  <select value={region} onChange={(e) => setRegion(Number(e.target.value) as 1 | 2 | 3 | 4)}>
                    <option value={1}>Vùng I</option><option value={2}>Vùng II</option><option value={3}>Vùng III</option><option value={4}>Vùng IV</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <label className="field">Thưởng chịu thuế<input type="number" min={0} value={taxableBonus} onChange={(e) => setTaxableBonus(Math.max(0, Number(e.target.value)))} /></label>
                <label className="field">Lương đóng bảo hiểm<input type="number" min={0} value={insuranceBase} placeholder="Theo lương cơ bản" onChange={(e) => setInsuranceBase(e.target.value)} /></label>
              </div>
              <label><input type="checkbox" checked={union} onChange={(e) => setUnion(e.target.checked)} /> Tính kinh phí công đoàn vào chi phí doanh nghiệp</label>
              <details style={{ marginTop: 10 }}>
                <summary>Làm thêm giờ ban ngày đủ điều kiện miễn thuế</summary>
                <div className="form-row">
                  <label className="field">Lương làm cơ sở OT<input type="number" min={0} value={otBase} onChange={(e) => setOtBase(Math.max(0, Number(e.target.value)))} /></label>
                  <label className="field">Công chuẩn (8 giờ/ngày)<input type="number" min={1} value={standardDays} onChange={(e) => setStandardDays(Math.max(1, Number(e.target.value)))} /></label>
                </div>
                <div className="form-row">
                  <label className="field">Ngày thường (150%)<input type="number" min={0} value={otWk} onChange={(e) => setOtWk(Math.max(0, Number(e.target.value)))} /></label>
                  <label className="field">Nghỉ hằng tuần (200%)<input type="number" min={0} value={otWeekend} onChange={(e) => setOtWeekend(Math.max(0, Number(e.target.value)))} /></label>
                  <label className="field">Ngày lễ (300%)<input type="number" min={0} value={otHoliday} onChange={(e) => setOtHoliday(Math.max(0, Number(e.target.value)))} /></label>
                </div>
              </details>
              {breakdown.belowMinWageWarning && (
                <div style={{ color: 'var(--danger)', fontSize: 12 }}>
                  <AlertTriangle size={13} style={{ verticalAlign: 'middle' }} /> Cảnh báo: mức đóng bảo hiểm thấp hơn lương tối thiểu vùng ({formatVnd(breakdown.regionalMinWage, true)}).
                </div>
              )}
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 8 }}>
                Khoản OT đã cộng vào tổng thu nhập <strong>{formatVnd(otSample.totalOt, true)}</strong> · OT miễn thuế {formatVnd(otSample.exemptOt, true)}.
              </div>
            </div>

            <div className="card">
              <div className="grid-2" style={{ marginBottom: 10 }}>
                <div className="kpi-card"><div className="kpi-label">Lương Gross tổng</div><div className="kpi-value" style={{ fontSize: 16 }}>{formatVnd(breakdown.grossTotal, true)}</div></div>
                <div className="kpi-card"><div className="kpi-label">Thực nhận (NET)</div><div className="kpi-value" style={{ fontSize: 16, color: 'var(--success)' }}>{formatVnd(breakdown.netSalary, true)}</div></div>
              </div>
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Khoản mục</th><th className="num">Số tiền (VND)</th></tr></thead>
                  <tbody>
                    <tr><td>BHXH (8%)</td><td className="num">-{formatVnd(breakdown.employeeSi)}</td></tr>
                    <tr><td>BHYT (1.5%)</td><td className="num">-{formatVnd(breakdown.employeeHi)}</td></tr>
                    <tr><td>BHTN (1%)</td><td className="num">-{formatVnd(breakdown.employeeUi)}</td></tr>
                    <tr><td>Giảm trừ bản thân</td><td className="num">{formatVnd(breakdown.selfDeduction)}</td></tr>
                    <tr><td>Giảm trừ người phụ thuộc</td><td className="num">{formatVnd(breakdown.dependentDeduction)}</td></tr>
                    <tr><td>Thu nhập tính thuế</td><td className="num">{formatVnd(breakdown.taxableIncome)}</td></tr>
                    <tr><td><strong>Thuế TNCN phải nộp</strong></td><td className="num"><strong style={{ color: 'var(--danger)' }}>-{formatVnd(breakdown.pitAmount)}</strong></td></tr>
                    <tr><td>Chi phí DN (BHXH+BHYT+BHTN+KPCĐ)</td><td className="num">{formatVnd(breakdown.employerTotalCost)}</td></tr>
                    <tr><td><strong>Tổng chi phí công ty</strong></td><td className="num"><strong>{formatVnd(breakdown.totalCompanyExpense)}</strong></td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'batch' && (
          <div className="card">
            <input ref={csvRef} type="file" accept=".csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImportEmployees(f); e.target.value = ''; }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Cột CSV hỗ trợ: employeeCode, fullName, department, position, taxCode, cccd, bankAccount, baseGross, dependents, workingDays, standardDays, otWeekdayHours</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="tool-btn primary" onClick={() => csvRef.current?.click()}><Upload size={13} /> Nạp danh sách CSV</button>
                <button type="button" className="tool-btn bordered" onClick={() => downloadText(
                  '\uFEFFemployeeCode,fullName,department,position,taxCode,cccd,bankAccount,baseGross,dependents,workingDays,standardDays,otWeekdayHours,otWeekendHours,otHolidayHours,nonTaxableAllowance\r\nNV001,Nhân viên mẫu,Hành chính,,,,,20000000,0,22,22,0,0,0,0\r\n',
                  'Mau-nhap-bang-luong.csv', 'text/csv;charset=utf-8',
                )}>Tải mẫu CSV</button>
                <button
                  type="button"
                  className="tool-btn bordered"
                  disabled={!batchPayroll.length}
                  onClick={() => exportRecordsToXlsx(batchPayroll.map((p) => ({ 'Mã NV': p.emp.employeeCode, 'Họ tên': p.emp.fullName, 'Phòng ban': p.emp.department, 'Gross': p.calc.grossTotal, 'BH NLĐ': p.calc.employeeInsuranceTotal, 'Thuế TNCN': p.calc.pitAmount, 'Net': p.calc.netSalary, 'Tổng CP Công ty': p.calc.totalCompanyExpense })), 'BangLuong', `BangLuong_${payrollDate}.xlsx`)}
                >
                  <Download size={13} /> Xuất bảng lương Excel
                </button>
              </div>
            </div>

            {anomalies.length > 0 && (
              <div style={{ marginBottom: 10, padding: 8, background: 'var(--warning-bg)', borderRadius: 6, fontSize: 12 }}>
                <strong>Phát hiện {anomalies.length} bất thường hồ sơ:</strong>{' '}
                {anomalies.slice(0, 4).map((a) => `${a.employeeCode} (${a.field}: ${a.message})`).join(' · ')}
              </div>
            )}

            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Mã NV</th><th>Họ tên</th><th className="num">Gross</th><th className="num">BH NLĐ</th><th className="num">TNCN</th><th className="num">Net</th><th>Phiếu lương</th></tr></thead>
                <tbody>
                  {batchPayroll.map(({ emp, calc }, idx) => (
                    <tr key={idx}>
                      <td>{emp.employeeCode}</td>
                      <td>{emp.fullName}</td>
                      <td className="num">{formatVnd(calc.grossTotal)}</td>
                      <td className="num">{formatVnd(calc.employeeInsuranceTotal)}</td>
                      <td className="num">{formatVnd(calc.pitAmount)}</td>
                      <td className="num"><strong>{formatVnd(calc.netSalary)}</strong></td>
                      <td><button type="button" className="tool-btn bordered" onClick={() => handleExportPayslipHtml(emp, calc)}><Printer size={12} /> Xuất</button></td>
                    </tr>
                  ))}
                  {batchPayroll.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Chưa nạp danh sách nhân sự.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'scenarios' && (
          <div className="grid-3">
            {[20_000_000, 30_000_000, 45_000_000].map((g) => {
              const res = calculateGrossToNet({ grossSalary: g, dependents, region, payrollDateIso: payrollDate });
              return (
                <div key={g} className="card">
                  <div className="kpi-label">Kịch bản Gross</div>
                  <div className="kpi-value">{formatVnd(g, true)}</div>
                  <div style={{ marginTop: 10, fontSize: 12, lineHeight: 1.8 }}>
                    <div>Thực nhận (NET): <strong style={{ color: 'var(--success)' }}>{formatVnd(res.netSalary, true)}</strong></div>
                    <div>BH NLĐ: {formatVnd(res.employeeInsuranceTotal, true)}</div>
                    <div>Thuế TNCN: {formatVnd(res.pitAmount, true)}</div>
                    <div>Tổng chi phí công ty: <strong>{formatVnd(res.totalCompanyExpense, true)}</strong></div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
