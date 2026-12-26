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
  ArrowRight,
  CalendarDays,
  ScanText,
  GanttChartSquare,
  StickyNote,
  Building2,
  LayoutGrid,
  Network,
} from 'lucide-react';
import { useAppStore, type ModuleId } from '@application/appStore';
import { generateTaxCalendar } from '@domain/tax/vatReturn';
import { formatVnd } from '@domain/shared/types';
import { validateVietnameseTaxCode } from '@domain/shared/vietnamese';
import { ToolLauncher, type LauncherItem } from '@ui/components/ToolLauncher';

const QUICK_LAUNCH: readonly LauncherItem<ModuleId>[] = [
  { id: 'pdf', title: 'PDF Studio', description: 'Chuyển đổi, sắp xếp, che thông tin và nén PDF', category: 'Văn phòng', color: 'rose', icon: FileBox },
  { id: 'spreadsheet', title: 'Bảng tính', description: 'Công thức, bảng tổng hợp và đối chiếu dữ liệu', category: 'Văn phòng', color: 'green', icon: FileSpreadsheet, keywords: 'Excel XLSX' },
  { id: 'document', title: 'Văn bản', description: 'Soạn DOCX, mở mẫu hành chính và trộn thư', category: 'Văn phòng', color: 'blue', icon: FileText, keywords: 'Word nghị định 30' },
  { id: 'presentation', title: 'Trình chiếu', description: 'Mẫu báo cáo và bài chiếu PPTX', category: 'Văn phòng', color: 'amber', icon: Presentation },
  { id: 'project', title: 'Quản lý dự án', description: 'Gantt, mốc bàn giao và đường găng', category: 'Văn phòng', color: 'teal', icon: GanttChartSquare },
  { id: 'diagram', title: 'Sơ đồ và lưu đồ', description: 'Vẽ quy trình, sơ đồ tổ chức và mở tệp .drawio', category: 'Văn phòng', color: 'violet', icon: Network, keywords: 'Visio drawio diagrams.net' },
  { id: 'accounting', title: 'Kế toán và hóa đơn', description: 'Đối soát, bảng kê MISA và hồ sơ ZIP', category: 'Nghiệp vụ', color: 'teal', icon: ReceiptText },
  { id: 'tax', title: 'Thuế và pháp lý', description: 'Lịch nghĩa vụ, dự tính thuế và quy tắc', category: 'Nghiệp vụ', color: 'amber', icon: Scale },
  { id: 'hr', title: 'Nhân sự và tiền lương', description: 'Gross↔Net, làm thêm giờ và phiếu lương', category: 'Nghiệp vụ', color: 'violet', icon: Users },
  { id: 'scan', title: 'Scan và so sánh tệp', description: 'OCR hóa đơn và đối chiếu PDF, Word, Excel', category: 'Tiện ích', color: 'rose', icon: ScanText },
  { id: 'image', title: 'Ảnh và bản scan', description: 'Làm trắng nền và tách nền chữ ký', category: 'Tiện ích', color: 'blue', icon: ImageIcon },
  { id: 'data', title: 'Dữ liệu và tệp', description: 'Đổi bảng mã, tạo mã QR và kiểm tra tệp trùng', category: 'Tiện ích', color: 'green', icon: Database },
  { id: 'productivity', title: 'Ghi chú và nhắc việc', description: 'Ghi nhanh, tính toán và theo dõi việc cần làm', category: 'Tiện ích', color: 'amber', icon: StickyNote },
  { id: 'workflow', title: 'Quy trình', description: 'Chạy liên tiếp các bước xử lý nghiệp vụ', category: 'Tiện ích', color: 'teal', icon: Workflow },
  { id: 'ai', title: 'Trợ lý AI', description: 'Hỗ trợ công thức và thao tác văn phòng', category: 'Tiện ích', color: 'violet', icon: Bot },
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
  const pinnedTools = useAppStore((s) => s.pinnedTools);
  const togglePin = useAppStore((s) => s.togglePinTool);

  const activeCompany = companies.find((c) => c.id === activeCompanyId) ?? companies[0];
  const [newName, setNewName] = useState('');
  const [newMst, setNewMst] = useState('');
  const [workspace, setWorkspace] = useState(false);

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
    <div className="module-page launch-page">
      <div className="module-scroll launch-scroll">
        <div className="launch-shell">
          <header className="launch-hero launch-hero-home">
            <div>
              <div className="launch-context"><Building2 size={15} /> {activeCompany.name}{activeCompany.taxCode ? ` · MST ${activeCompany.taxCode}` : ''}</div>
              <h1>Không gian làm việc</h1>
              <div className="launch-hero-actions">
                <button className="launch-primary" type="button" onClick={() => openModule('pdf')}>Mở PDF Studio <ArrowRight size={17} /></button>
                <button className="launch-secondary" type="button" onClick={() => openModule('scan')}>Scan hóa đơn <ScanText size={17} /></button>
              </div>
            </div>
            <img className="launch-hero-mark" src="/brand/leha-office-pro-mark.svg" alt="" />
          </header>
          <nav className="launch-home-nav" aria-label="Không gian làm việc">
            <button type="button" className="launch-filter" aria-pressed={!workspace} onClick={() => setWorkspace(false)}><LayoutGrid size={15} /> Ứng dụng</button>
            <button type="button" className="launch-filter" aria-pressed={workspace} onClick={() => setWorkspace(true)}><Building2 size={15} /> Hồ sơ và nhật ký</button>
            {nextDeadline.daysLeft >= 0 && <button type="button" className="launch-calendar" onClick={() => openModule('tax')}><CalendarDays size={15} /> Hạn thuế {nextDeadline.dueDate}</button>}
          </nav>
          {!workspace && <ToolLauncher items={QUICK_LAUNCH} label="Ứng dụng văn phòng" onOpen={openModule} pinned={new Set(pinnedTools)} onPin={togglePin} />}
          {workspace && <>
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

        <div className="grid-2">
          <div className="card">
            <h2 className="card-title">Hồ sơ công ty/Workspace theo MST</h2>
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
        </div></>}
        </div>
      </div>
    </div>
  );
}
