// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { Play, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAppStore } from '@application/appStore';
import { buildMisaPurchaseRows } from '@domain/accounting/invoice';
import { aggregateVat01Return, buildHtkkDraftXml } from '@domain/tax/vatReturn';
import { applyMailMerge, DECREE30_TEMPLATES } from '@domain/document/decree30';
import { recordsToCsv } from '@domain/data/toolkit';
import { createZipArchive, downloadBlob, generateDecree30DocxBlob } from '@infrastructure/fileAdapters';

export function WorkflowModule() {
  const workflows = useAppStore((s) => s.workflows);
  const invoices = useAppStore((s) => s.invoices);
  const employees = useAppStore((s) => s.employees);
  const companies = useAppStore((s) => s.companies);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const misaRulesByCompany = useAppStore((s) => s.misaRulesByCompany);
  const logAction = useAppStore((s) => s.logAction);
  const showToast = useAppStore((s) => s.showToast);

  const activeCompany = companies.find((c) => c.id === activeCompanyId) ?? companies[0];
  const [lastReport, setLastReport] = useState<string | null>(null);

  async function runWorkflow(pipeline: string, name: string) {
    if (pipeline === 'invoice-to-misa-vat') {
      if (!invoices.length) {
        showToast('Hãy nạp ít nhất 1 hóa đơn XML ở phân hệ Kế toán trước khi chạy.');
        return;
      }
      const vat01 = aggregateVat01Return(invoices, {
        periodLabel: 'DRAFT',
        taxCode: activeCompany.taxCode || 'CHUA-KHAI-BAO',
        companyName: activeCompany.name,
        carryInPrevious: 0,
      });
      const misaRows = buildMisaPurchaseRows(invoices, misaRulesByCompany[activeCompanyId] ?? [], 'MISA_AMIS');
      const zip = await createZipArchive([
        { path: '01GTGT_DRAFT.xml', content: buildHtkkDraftXml(vat01) },
        { path: 'MISA_AMIS_Import.csv', content: recordsToCsv(misaRows) },
        ...invoices.map((inv) => ({ path: `original-xml/${inv.sourceFileName}`, content: inv.originalXml })),
      ]);
      downloadBlob(zip, `Workflow_HoaDon_${activeCompany.taxCode || 'LEHA'}.zip`);
      setLastReport(`Hoàn thành "${name}": ${invoices.length} hóa đơn gốc + 01GTGT_DRAFT.xml + ${misaRows.length} dòng MISA CSV trong 1 file ZIP.`);
      logAction('workflow', 'run', `Completed ${name} (${invoices.length} invoices).`);
      return;
    }

    if (pipeline === 'hr-mail-merge') {
      if (!employees.length) {
        showToast('Hãy nạp danh sách nhân sự CSV ở phân hệ Nhân sự trước khi chạy.');
        return;
      }
      const tpl = DECREE30_TEMPLATES.find((t) => t.id === 'hop-dong-ld') ?? DECREE30_TEMPLATES[0];
      const entries: Array<{ path: string; content: Blob }> = [];
      for (const emp of employees) {
        const rec: Record<string, string> = {
          ten_cong_ty: activeCompany.name,
          mst_cong_ty: activeCompany.taxCode,
          ma_nv: emp.employeeCode,
          ho_ten: emp.fullName,
          cccd: emp.cccd,
          chuc_vu: emp.position,
          phong_ban: emp.department,
          luong: emp.baseGross.toLocaleString('vi-VN'),
          ten_giam_doc: '',
        };
        const blob = await generateDecree30DocxBlob({
          issuingOrg: applyMailMerge(tpl.issuingOrg, rec),
          docNumber: applyMailMerge(tpl.docNumber, rec),
          placeAndDate: tpl.placeAndDate,
          title: tpl.title,
          subject: tpl.subject,
          bodyText: applyMailMerge(tpl.bodyParagraphs.join('\n'), rec),
          recipients: tpl.recipients.join('\n'),
          signerRole: tpl.signerRole,
          signerName: '',
          marginsMm: tpl.marginsMm,
        });
        entries.push({ path: `HDLD_${emp.employeeCode}.docx`, content: blob });
      }
      const zip = await createZipArchive(entries);
      downloadBlob(zip, `Workflow_HDLD_${employees.length}_NV.zip`);
      setLastReport(`Hoàn thành "${name}": đã tạo ${employees.length} hợp đồng .docx trong ZIP.`);
      logAction('workflow', 'run', `Completed ${name} (${employees.length} contracts).`);
      return;
    }

    showToast('Workflow này đang sử dụng dữ liệu từ Bảng tính/Nhân sự.');
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Smart Workflow — Tự động hóa liên phân hệ</h1>
          <p className="module-subtitle">Chạy quy trình hàng loạt có xác nhận trước khi xuất file, giữ nguyên chứng từ gốc</p>
        </div>
      </div>

      <div className="module-scroll">
        <div data-launch-target="presets" className="grid-2">
          {workflows.map((wf) => (
            <div key={wf.id} className="card">
              <h2 className="card-title">{wf.name}</h2>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '0 0 12px' }}>{wf.description}</p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Lưu ngày: {wf.savedAt}</span>
                <button type="button" className="tool-btn primary" onClick={() => void runWorkflow(wf.pipeline, wf.name)}>
                  <Play size={13} /> Chạy & Xuất ZIP
                </button>
              </div>
            </div>
          ))}
        </div>

        {lastReport && (
          <div className="card" style={{ marginTop: 12, background: 'var(--success-bg)', borderColor: 'var(--success)', display: 'flex', gap: 8, alignItems: 'center' }}>
            <CheckCircle2 size={16} color="var(--success)" />
            <span style={{ fontSize: 12.5 }}>{lastReport}</span>
          </div>
        )}

        <div className="card" style={{ marginTop: 12, display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, color: 'var(--text-secondary)' }}>
          <AlertTriangle size={15} color="var(--warning)" />
          <span>Workflow không bao giờ tự ghi đè file nguồn trên máy. Toàn bộ đầu ra đều đóng gói thành tệp tải xuống mới.</span>
        </div>
      </div>
    </div>
  );
}
