// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, lazy, Suspense, useRef, useState } from 'react';
import { FileDown, Upload, CheckCircle2, AlertTriangle, Printer, Layers } from 'lucide-react';
import {
  applyMailMerge,
  checkDecree30Compliance,
  DECREE30_TEMPLATES,
  extractMergeFields,
  lintVietnameseText,
} from '@domain/document/decree30';
import {
  createZipArchive,
  downloadBlob,
  downloadText,
  generateDecree30DocxBlob,
  readDocxAsPlainText,
  recordsFromWorkbookSheet,
} from '@infrastructure/fileAdapters';
import { parseCsvToRecords } from '@domain/data/toolkit';
import { useAppStore } from '@application/appStore';
import { findTextMatches, literalSearch } from '@domain/shared/textSearch';

const DocumentCompare = lazy(() => import('./ScanReviewModule').then((module) => ({ default: module.CompareTwoFiles })));

export function DocumentModule({ action, launchFile }: { action?: string; launchFile?: File } = {}) {
  const companies = useAppStore((s) => s.companies);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const workbook = useAppStore((s) => s.workbook);
  const computedValues = useAppStore((s) => s.computedValues);
  const setActiveDocText = useAppStore((s) => s.setActiveDocText);
  const showToast = useAppStore((s) => s.showToast);

  const activeCompany = companies.find((c) => c.id === activeCompanyId) ?? companies[0];
  const fileRef = useRef<HTMLInputElement>(null);
  const mergeCsvRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const initialTpl = DECREE30_TEMPLATES[0];
  const [selectedTplId, setSelectedTplId] = useState(initialTpl.id);
  const [issuingOrg, setIssuingOrg] = useState(initialTpl.issuingOrg.replace('{{ten_cong_ty}}', activeCompany.name.toUpperCase()));
  const [docNumber, setDocNumber] = useState(initialTpl.docNumber);
  const [placeAndDate, setPlaceAndDate] = useState(initialTpl.placeAndDate);
  const [title, setTitle] = useState(initialTpl.title);
  const [subject, setSubject] = useState(initialTpl.subject);
  const [bodyText, setBodyText] = useState(initialTpl.bodyParagraphs.join('\n'));
  const [recipients, setRecipients] = useState(initialTpl.recipients.join('\n'));
  const [signerRole, setSignerRole] = useState(initialTpl.signerRole);
  const [signerName, setSignerName] = useState(initialTpl.signerName);
  const [marginsMm, setMarginsMm] = useState(initialTpl.marginsMm);
  const [mergeRecords, setMergeRecords] = useState<Record<string, string>[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  useEffect(() => {
    if (action) setCompareOpen(action === 'compare');
  }, [action]);
  const [search, setSearch] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [previousBody, setPreviousBody] = useState<string>();
  const matches = findTextMatches(bodyText, search, matchCase);
  const words = bodyText.trim() ? bodyText.trim().split(/\s+/u).length : 0;

  function focusNext() {
    const editor = bodyRef.current;
    if (!editor || !matches.length) return;
    const match = matches.find((item) => item.start >= editor.selectionEnd) ?? matches[0];
    editor.focus();
    editor.setSelectionRange(match.start, match.start + match.length);
  }

  function replaceText(undo = false) {
    const pattern = literalSearch(search, matchCase);
    const next = undo ? previousBody : pattern ? bodyText.replace(pattern, () => replacement) : undefined;
    if (next === undefined) return;
    setPreviousBody(undo ? undefined : bodyText);
    setBodyText(next);
    setActiveDocText(next);
  }

  function loadTemplate(id: typeof selectedTplId) {
    const tpl = DECREE30_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setPreviousBody(undefined);
    setSelectedTplId(id);
    setIssuingOrg(tpl.issuingOrg.replace('{{ten_cong_ty}}', activeCompany.name.toUpperCase()));
    setDocNumber(tpl.docNumber);
    setPlaceAndDate(tpl.placeAndDate);
    setTitle(tpl.title);
    setSubject(tpl.subject);
    setBodyText(tpl.bodyParagraphs.join('\n'));
    setRecipients(tpl.recipients.join('\n'));
    setSignerRole(tpl.signerRole);
    setSignerName(tpl.signerName);
    setMarginsMm(tpl.marginsMm);
    setActiveDocText(`${tpl.title}\n${tpl.subject}\n${tpl.bodyParagraphs.join('\n')}`);
  }

  const checks = checkDecree30Compliance({
    issuingOrg,
    docNumber,
    placeAndDate,
    title,
    subject,
    bodyText,
    recipients,
    signerRole,
    marginsMm,
  });
  const lintWarnings = lintVietnameseText(`${subject}\n${bodyText}`);
  const mergeFields = extractMergeFields(`${docNumber}\n${subject}\n${bodyText}\n${signerName}`);

  useEffect(() => {
    if (launchFile) void handleOpenDocx(launchFile);
  }, [launchFile]);

  async function handleOpenDocx(file: File) {
    try {
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'docx') {
        const text = await readDocxAsPlainText(await file.arrayBuffer());
        setBodyText(text);
        setActiveDocText(text);
      } else {
        const text = await file.text();
        setBodyText(text);
        setActiveDocText(text);
      }
      setPreviousBody(undefined);
      showToast(`Đã nạp ${file.name}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi đọc tài liệu.');
    }
  }

  async function handleExportDocx() {
    const blob = await generateDecree30DocxBlob({
      issuingOrg,
      docNumber,
      placeAndDate,
      title,
      subject,
      bodyText,
      recipients,
      signerRole,
      signerName,
      marginsMm,
    });
    downloadBlob(blob, `${selectedTplId}-ND30.docx`);
    showToast('Đã xuất file .docx chuẩn thể thức Nghị định 30/2020/NĐ-CP.');
  }

  async function handleRunMailMerge() {
    const source =
      mergeRecords.length > 0
        ? mergeRecords
        : recordsFromWorkbookSheet(workbook, workbook.sheets[0].name, computedValues[workbook.sheets[0].name] ?? {});
    if (!source.length) {
      showToast('Chưa có dữ liệu CSV hoặc Bảng tính để trộn thư.');
      return;
    }
    const entries: Array<{ path: string; content: Blob }> = [];
    for (let i = 0; i < source.length; i++) {
      const rec = source[i];
      const blob = await generateDecree30DocxBlob({
        issuingOrg: applyMailMerge(issuingOrg, rec),
        docNumber: applyMailMerge(docNumber, rec),
        placeAndDate: applyMailMerge(placeAndDate, rec),
        title: applyMailMerge(title, rec),
        subject: applyMailMerge(subject, rec),
        bodyText: applyMailMerge(bodyText, rec),
        recipients: applyMailMerge(recipients, rec),
        signerRole: applyMailMerge(signerRole, rec),
        signerName: applyMailMerge(signerName, rec),
        marginsMm,
      });
      entries.push({ path: `${String(i + 1).padStart(3, '0')}_${selectedTplId}.docx`, content: blob });
    }
    const zipBlob = await createZipArchive(entries);
    downloadBlob(zipBlob, `MailMerge_${selectedTplId}_${source.length}_docs.zip`);
    showToast(`Đã trộn và đóng gói ${source.length} văn bản .docx.`);
  }

  return (
    <div className="module-page">
      <div className="module-header no-print">
        <div>
          <h1 className="module-title">Soạn thảo văn bản & Thể thức Nghị định 30</h1>
          <p className="module-subtitle">Đọc DOCX/TXT/MD · Xuất .docx chuẩn Word (bảng 40/60, lề A4 20-30-20-15mm) · Mail Merge hàng loạt</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input ref={fileRef} type="file" accept=".docx,.txt,.md" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleOpenDocx(f); e.target.value = ''; }} />
          <input ref={mergeCsvRef} type="file" accept=".csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setMergeRecords(parseCsvToRecords(await f.text())); showToast(`Đã nạp CSV trộn thư: ${f.name}`); } e.target.value = ''; }} />
          <button type="button" className="tool-btn bordered" onClick={() => fileRef.current?.click()}><Upload size={14} /> Mở DOCX/TXT</button>
          <button type="button" className={`tool-btn bordered ${compareOpen ? 'active' : ''}`} onClick={() => setCompareOpen((open) => !open)}>So sánh tệp</button>
          <button type="button" className="tool-btn bordered" onClick={() => downloadText(bodyText, 'Noi-dung.txt')}>Xuất TXT</button>
          <button type="button" className="tool-btn bordered" onClick={() => window.print()}><Printer size={14} /> In/PDF</button>
          <button type="button" className="tool-btn primary" onClick={() => void handleExportDocx()}><FileDown size={14} /> Xuất DOCX</button>
        </div>
      </div>

      <div className="module-scroll">
        {compareOpen && <Suspense fallback={<p>Đang mở đối chiếu…</p>}><DocumentCompare /></Suspense>}
        <div className="grid-2" style={{ alignItems: 'start' }}>
          {/* Editor */}
          <div className="card no-print">
            <div className="field" style={{ marginBottom: 10 }}>
              <label data-launch-target="templates">Mẫu văn bản doanh nghiệp (Nghị định 30/2020/NĐ-CP)</label>
              <select value={selectedTplId} onChange={(e) => loadTemplate(e.target.value as typeof selectedTplId)}>
                {DECREE30_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="field"><label>Cơ quan/Công ty ban hành</label><input value={issuingOrg} onChange={(e) => setIssuingOrg(e.target.value)} /></div>
              <div className="field"><label>Số, ký hiệu</label><input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} /></div>
            </div>
            <div className="form-row">
              <div className="field"><label>Địa danh & Ngày tháng</label><input value={placeAndDate} onChange={(e) => setPlaceAndDate(e.target.value)} /></div>
              <div className="field"><label>Tên loại văn bản</label><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Để trống nếu là Công văn" /></div>
            </div>
            <div className="field" style={{ marginBottom: 8 }}>
              <label>Trích yếu nội dung</label>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} />
            </div>
            <div className="field" style={{ marginBottom: 8 }}>
              <label>Nội dung chính</label>
              <textarea ref={bodyRef} rows={9} value={bodyText} onChange={(e) => { setPreviousBody(undefined); setBodyText(e.target.value); setActiveDocText(e.target.value); }} />
            </div>
            <details data-launch-target="find" style={{ marginBottom: 10 }}>
              <summary>Tìm và thay thế · {words} từ theo khoảng trắng · {bodyText.length} ký tự</summary>
              <div className="form-row">
                <label className="field">Từ cần tìm<input value={search} onChange={(e) => setSearch(e.target.value)} /></label>
                <label className="field">Thay bằng<input value={replacement} onChange={(e) => setReplacement(e.target.value)} /></label>
              </div>
              <div className="form-row">
                <label><input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Phân biệt hoa thường</label>
                <button type="button" className="tool-btn bordered" disabled={!matches.length} onClick={focusNext}>Tìm tiếp</button>
                <button type="button" className="tool-btn bordered" disabled={!matches.length} onClick={() => replaceText()}>Thay {matches.length} chỗ</button>
                <button type="button" className="tool-btn bordered" disabled={previousBody === undefined} onClick={() => replaceText(true)}>Hoàn tác thay</button>
              </div>
            </details>
            <div className="form-row">
              <div className="field"><label>Nơi nhận (mỗi dòng 1 mục)</label><textarea rows={3} value={recipients} onChange={(e) => setRecipients(e.target.value)} /></div>
              <div className="field">
                <label>Chức danh & Người ký</label>
                <input value={signerRole} onChange={(e) => setSignerRole(e.target.value)} style={{ marginBottom: 6 }} />
                <input value={signerName} onChange={(e) => setSignerName(e.target.value)} placeholder="Họ tên người ký" />
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: 12 }}>Mail Merge hàng loạt (DOCX → ZIP)</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="tool-btn bordered" onClick={() => mergeCsvRef.current?.click()}>Nạp CSV</button>
                  <button data-launch-target="merge" type="button" className="tool-btn primary" onClick={() => void handleRunMailMerge()}><Layers size={13} /> Trộn văn bản</button>
                </div>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Trường phát hiện: {mergeFields.length ? mergeFields.map((f) => `{{${f}}}`).join(', ') : 'Chưa có trường {{...}}'} · Nguồn: {mergeRecords.length ? `${mergeRecords.length} dòng CSV` : 'Sheet đầu tiên của Bảng tính'}
              </div>
            </div>
          </div>

          {/* Live A4 Preview + Checks */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              className="card"
              style={{
                background: '#FFFFFF',
                color: '#000000',
                fontFamily: '"Times New Roman", serif',
                padding: '22px 26px',
                minHeight: 380,
                border: '1px solid #CBD5E1',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '42% 58%', textAlign: 'center', fontSize: 11.5, marginBottom: 16 }}>
                <div>
                  <div style={{ fontWeight: 700 }}>{issuingOrg.toUpperCase()}</div>
                  <div>{docNumber}</div>
                </div>
                <div>
                  <div style={{ fontWeight: 700 }}>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                  <div style={{ fontWeight: 700, textDecoration: 'underline' }}>Độc lập - Tự do - Hạnh phúc</div>
                  <div style={{ fontStyle: 'italic', marginTop: 4 }}>{placeAndDate}</div>
                </div>
              </div>
              {title && <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 14, marginBottom: 4 }}>{title.toUpperCase()}</div>}
              {subject && <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 12, marginBottom: 12 }}>{subject}</div>}
              <div style={{ fontSize: 12.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{bodyText}</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', marginTop: 22, fontSize: 11.5 }}>
                <div>
                  <div style={{ fontWeight: 700, fontStyle: 'italic' }}>Nơi nhận:</div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{recipients}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontWeight: 700 }}>{signerRole.toUpperCase()}</div>
                  <div style={{ height: 42 }} />
                  <div style={{ fontWeight: 700 }}>{signerName}</div>
                </div>
              </div>
            </div>

            <div className="card no-print">
              <h3 className="card-title">Kiểm tra thể thức Nghị định 30 & Chính tả</h3>
              {checks.map((c) => (
                <div key={c.rule} style={{ display: 'flex', gap: 6, fontSize: 11.5, marginBottom: 4, alignItems: 'center' }}>
                  {c.severity === 'ok' ? <CheckCircle2 size={13} color="var(--success)" /> : <AlertTriangle size={13} color="var(--warning)" />}
                  <strong>{c.rule}:</strong> <span>{c.message}</span>
                </div>
              ))}
              {lintWarnings.map((w, i) => (
                <div key={i} style={{ display: 'flex', gap: 6, fontSize: 11.5, color: 'var(--warning)', marginTop: 4 }}>
                  <AlertTriangle size={13} /> {w}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
