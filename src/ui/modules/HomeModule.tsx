// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Presentation,
  ReceiptText,
  Scale,
  Users,
  FileBox,
  Image as ImageIcon,
  Database,
  Workflow,
  Bot,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { useAppStore, type ModuleId } from '@application/appStore';
import { generateTaxCalendar } from '@domain/tax/vatReturn';
import { formatVnd } from '@domain/shared/types';
import { validateVietnameseTaxCode } from '@domain/shared/vietnamese';

const QUICK_LAUNCH: Array<{ id: ModuleId; title: string; desc: string; icon: typeof FileSpreadsheet }> = [
  { id: 'spreadsheet', title: 'Bảng tính', desc: 'XLSX/XLS/ODS/CSV, 80+ hàm, Pivot, Diff', icon: FileSpreadsheet },
  { id: 'document', title: 'Văn bản (NĐ 30)', desc: 'DOCX, mẫu hành chính, Mail Merge', icon: FileText },
  { id: 'presentation', title: 'Trình chiếu', desc: 'PPTX, báo cáo quản trị, Presenter View', icon: Presentation },
  { id: 'accounting', title: 'Kế toán & HĐĐT', desc: 'XML/ZIP, MISA AMIS/SME, đối soát, tài chính', icon: ReceiptText },
  { id: 'tax', title: 'Thuế & Pháp lý', desc: '01/GTGT, HTKK XML, Rule Engine có phiên bản', icon: Scale },
  { id: 'hr', title: 'Nhân sự & Lương', desc: 'Gross↔Net, OT, bất thường, phiếu lương', icon: Users },
  { id: 'pdf', title: 'PDF Studio', desc: 'Gộp, tách, xoay, watermark, Form, ảnh→PDF', icon: FileBox },
  { id: 'image', title: 'Ảnh & Scan', desc: 'Tách nền chữ ký, làm trắng scan, xóa EXIF', icon: ImageIcon },
  { id: 'data', title: 'Dữ liệu & Tệp', desc: 'Gộp/tách Excel, VNI/TCVN3, QR, SHA-256', icon: Database },
  { id: 'workflow', title: 'Smart Workflow', desc: 'Chạy quy trình liên phân hệ có xem trước', icon: Workflow },
  { id: 'ai', title: 'Trợ lý AI nội bộ', desc: 'Local-first offline, không gửi dữ liệu mật', icon: Bot },
];

export function HomeModule() {
  const openModule = useAppStore((s) => s.openModule);
  const companies = useAppStore((s) => s.companies);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const updateActiveCompany = useAppStore((s) => s.updateActiveCompany);
  const addCompany = useAppStore((s) => s.addCompany);
  const invoices = useAppStore((s) => s.invoices);
  const employees = useAppStore((s) => s.employees);
  const formulaIssues = useAppStore((s) => s.formulaIssues);
  const rulePackVersion = useAppStore((s) => s.rulePackVersion);
  const auditLogs = useAppStore((s) => s.auditLogs);
  const showToast = useAppStore((s) => s.showToast);

  const activeCompany = companies.find((c) => c.id === activeCompanyId) ?? companies[0];
  const [newName, setNewName] = useState('');
  const [newMst, setNewMst] = useState('');

  const deadlines = generateTaxCalendar(new Date().getFullYear());
  const nextDeadline = deadlines.find((d) => d.daysLeft >= 0) ?? deadlines[deadlines.length - 1];
  const mstCheck = activeCompany.taxCode ? validateVietnameseTaxCode(activeCompany.taxCode) : null;

  const totalInvAmount = invoices.reduce((s, i) => s + i.totalPayment, 0);

  function handleAddCompany() {
    if (!newName.trim()) {
      showToast('Vui lòng nhập tên doanh nghiệp.');
      return;
    }
    addCompany({
      name: newName.trim(),
      taxCode: newMst.trim(),
      address: '',
      region: 1,
      defaultVatPeriod: 'quarter',
      fiscalYearStartMonth: 1,
    });
    setNewName('');
    setNewMst('');
    showToast('Đã tạo hồ sơ công ty mới (Workspace riêng).');
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Tổng quan không gian làm việc</h1>
          <p className="module-subtitle">
            {activeCompany.name} {activeCompany.taxCode ? `· MST: ${activeCompany.taxCode}` : '· Chưa khai báo MST'}
          </p>
        </div>
        <span className="tag ok">
          <ShieldCheck size={12} style={{ marginRight: 4 }} /> Dữ liệu lưu cục bộ (Offline)
        </span>
      </div>

      <div className="module-scroll">
        <div className="grid-4" style={{ marginBottom: 14 }}>
          <div className="kpi-card">
            <div className="kpi-label">Hóa đơn đã nạp</div>
            <div className="kpi-value">{invoices.length}</div>
            <div className="kpi-hint">{formatVnd(totalInvAmount, true)}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Nhân sự phiên hiện tại</div>
            <div className="kpi-value">{employees.length}</div>
            <div className="kpi-hint">Vùng lương tối thiểu: Vùng {activeCompany.region}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Cảnh báo công thức</div>
            <div className="kpi-value" style={{ color: formulaIssues.length ? 'var(--warning)' : 'var(--success)' }}>
              {formulaIssues.length}
            </div>
            <div className="kpi-hint">Rule Pack pháp lý: {rulePackVersion}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Mốc thuế kế tiếp</div>
            <div className="kpi-value" style={{ fontSize: 15 }}>{nextDeadline.dueDate}</div>
            <div className="kpi-hint">{nextDeadline.title}</div>
          </div>
        </div>

        <h2 className="card-title" style={{ marginBottom: 8 }}>Truy cập nhanh các phân hệ</h2>
        <div className="grid-4" style={{ marginBottom: 16 }}>
          {QUICK_LAUNCH.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="card"
                style={{ textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 5 }}
                onClick={() => openModule(item.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, color: 'var(--brand-blue)' }}>
                  <Icon size={16} />
                  <span>{item.title}</span>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{item.desc}</span>
              </button>
            );
          })}
        </div>

        <div className="grid-2">
          <div className="card">
            <h2 className="card-title">Hồ sơ công ty / Workspace theo MST</h2>
            <div className="form-row">
              <div className="field">
                <label>Tên doanh nghiệp</label>
                <input
                  value={activeCompany.name}
                  onChange={(e) => updateActiveCompany({ name: e.target.value })}
                />
              </div>
              <div className="field" style={{ maxWidth: 180 }}>
                <label>Mã số thuế (MST)</label>
                <input
                  value={activeCompany.taxCode}
                  placeholder="0100109106"
                  onChange={(e) => updateActiveCompany({ taxCode: e.target.value })}
                />
              </div>
            </div>
            {mstCheck && (
              <div style={{ fontSize: 11.5, marginBottom: 8, color: mstCheck.valid ? 'var(--success)' : 'var(--danger)' }}>
                {mstCheck.valid ? 'MST hợp lệ (đạt kiểm tra check digit mod-11).' : `MST cảnh báo: ${mstCheck.reason}`}
              </div>
            )}
            <div className="form-row">
              <div className="field">
                <label>Địa chỉ</label>
                <input value={activeCompany.address} onChange={(e) => updateActiveCompany({ address: e.target.value })} />
              </div>
              <div className="field" style={{ maxWidth: 120 }}>
                <label>Vùng lương</label>
                <select
                  value={activeCompany.region}
                  onChange={(e) => updateActiveCompany({ region: Number(e.target.value) as 1 | 2 | 3 | 4 })}
                >
                  <option value={1}>Vùng I</option>
                  <option value={2}>Vùng II</option>
                  <option value={3}>Vùng III</option>
                  <option value={4}>Vùng IV</option>
                </select>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 8 }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, marginBottom: 6 }}>Thêm Workspace công ty mới</div>
              <div className="form-row" style={{ marginBottom: 0 }}>
                <input
                  style={{ flex: 1, padding: '5px 8px', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-surface)' }}
                  placeholder="Tên công ty mới"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
                <input
                  style={{ width: 130, padding: '5px 8px', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-surface)' }}
                  placeholder="MST"
                  value={newMst}
                  onChange={(e) => setNewMst(e.target.value)}
                />
                <button type="button" className="tool-btn primary" onClick={handleAddCompany}>
                  <Plus size={14} /> Tạo
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">Nhật ký tác vụ gần đây</h2>
            <div className="data-table-wrap" style={{ maxHeight: 210 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Phân hệ</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.slice(0, 12).map((log) => (
                    <tr key={log.id}>
                      <td>{log.timestamp.slice(11, 19)}</td>
                      <td><span className="tag info">{log.module}</span></td>
                      <td>{log.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
