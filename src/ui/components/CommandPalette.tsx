// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { MODULE_LABELS, useAppStore, type ModuleId } from '@application/appStore';

const ALL_COMMANDS: Array<{ id: string; label: string; module: ModuleId; hint: string }> = [
  { id: 'cmd-diagram', label: 'Sơ đồ tổ chức và lưu đồ', module: 'diagram', hint: 'Visio, drawio, quy trình, lưu đồ' },
  { id: 'cmd-scan', label: 'Scan hóa đơn và so sánh hai tệp', module: 'scan', hint: 'OCR tiếng Việt, tra cứu, PDF, Word, Excel' },
  { id: 'cmd-project', label: 'Quản lý dự án (Project)', module: 'project', hint: 'Gantt, đường găng, Excel, Project XML' },
  { id: 'cmd-home', label: 'Tổng quan Workspace', module: 'home', hint: 'Bảng điều khiển' },
  { id: 'cmd-sheet', label: 'Bảng tính (Spreadsheet)', module: 'spreadsheet', hint: 'XLSX, công thức, Pivot, Diff' },
  { id: 'cmd-doc', label: 'Soạn thảo văn bản (Nghị định 30)', module: 'document', hint: 'DOCX, Mail Merge' },
  { id: 'cmd-deck', label: 'Trình chiếu (Presentation)', module: 'presentation', hint: 'PPTX, Presenter View' },
  { id: 'cmd-inv', label: 'Kế toán — Hóa đơn XML, MISA, Đối soát, Tài chính', module: 'accounting', hint: 'Accounting Center' },
  { id: 'cmd-tax', label: 'Thuế & Thư viện pháp lý (Rule Engine)', module: 'tax', hint: '01/GTGT, HTKK XML, Lịch thuế' },
  { id: 'cmd-hr', label: 'Nhân sự — Gross↔Net, Chấm công, Phiếu lương', module: 'hr', hint: 'HR Center' },
  { id: 'cmd-pdf', label: 'PDF Studio — Gộp, Tách, Xoay, Watermark, Form', module: 'pdf', hint: 'PDF Tools' },
  { id: 'cmd-img', label: 'Ảnh & Scan — Tách nền chữ ký, Làm trắng scan', module: 'image', hint: 'Image Studio' },
  { id: 'cmd-data', label: 'Dữ liệu & Tệp — Unicode/VNI/TCVN3, QR, Hash, Rename', module: 'data', hint: 'Data Toolkit' },
  { id: 'cmd-prod', label: 'Tiện ích Desktop — Ghi chú, Nhắc việc, Clipboard, Máy tính', module: 'productivity', hint: 'Productivity' },
  { id: 'cmd-wf', label: 'Smart Workflow — Quy trình tự động liên phân hệ', module: 'workflow', hint: 'Automation' },
  { id: 'cmd-ai', label: 'Trợ lý AI nội bộ (Local-first)', module: 'ai', hint: 'Offline default' },
];

export function CommandPalette() {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const openModule = useAppStore((s) => s.openModule);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!useAppStore.getState().commandPaletteOpen);
      }
      if (e.key === 'Escape' && useAppStore.getState().commandPaletteOpen) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filtered = ALL_COMMANDS.filter(
    (c) =>
      !q ||
      c.label.toLowerCase().includes(q) ||
      c.hint.toLowerCase().includes(q) ||
      MODULE_LABELS[c.module].toLowerCase().includes(q)
  );

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
          <Search size={16} color="var(--text-muted)" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm chức năng, phân hệ (Ctrl+K)..."
            style={{ flex: 1, border: 0, outline: 'none', background: 'transparent', fontSize: 13 }}
          />
          <button type="button" className="tool-btn" onClick={() => setOpen(false)}>
            <X size={14} />
          </button>
        </div>
        <div style={{ maxHeight: 340, overflowY: 'auto', padding: 6 }}>
          {filtered.map((cmd) => (
            <button
              key={cmd.id}
              type="button"
              className="nav-item"
              style={{ width: '100%', height: 38 }}
              onClick={() => {
                openModule(cmd.module);
                setOpen(false);
                setQuery('');
              }}
            >
              <span style={{ fontWeight: 600 }}>{cmd.label}</span>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-muted)' }}>{cmd.hint}</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
              Không tìm thấy lệnh phù hợp.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
