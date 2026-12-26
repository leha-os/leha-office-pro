// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowDown, ArrowUp, FileBox, Files, Trash2, UploadCloud, X } from 'lucide-react';
import { useAppStore } from '@application/appStore';
import { downloadBlob, inspectPdfMetadata, mergePdfs } from '@infrastructure/fileAdapters';
import { ToolLauncher } from '@ui/components/ToolLauncher';
import { PDF_TOOLS, type PdfToolId } from './pdfCatalog';
import type { AdvancedPdfTool, PdfSource } from './PdfProTools';

const Advanced = lazy(() => import('./PdfProTools').then((module) => ({ default: module.PdfProTools })));
const Routine = lazy(() => import('./PdfRoutineTools').then((module) => ({ default: module.PdfRoutineTools })));
const InvoiceScan = lazy(() => import('./ScanReviewModule').then((module) => ({ default: module.InvoiceScan })));
const Compare = lazy(() => import('./ScanReviewModule').then((module) => ({ default: module.CompareTwoFiles })));
const Repair = lazy(() => import('./PdfEngineTools').then((module) => ({ default: module.PdfEngineTools })));
const standalone: readonly PdfToolId[] = ['ocr', 'compare', 'from-images'];
const advancedTools: readonly AdvancedPdfTool[] = ['assemble', 'impose', 'booklet', 'crop', 'overlay', 'markup', 'redact'];

function isAdvanced(tool: PdfToolId): tool is AdvancedPdfTool {
  return advancedTools.some((id) => id === tool);
}

interface LoadedPdf extends PdfSource {
  id: number;
  hasSig: boolean;
  formFields: string[];
}

export function PdfStudioModule({ launchFile }: { launchFile?: File } = {}) {
  const showToast = useAppStore((s) => s.showToast);
  const [tool, setTool] = useState<PdfToolId | undefined>(launchFile ? 'view' : undefined);
  const [files, setFiles] = useState<LoadedPdf[]>([]);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);
  const active = files.find((file) => file.id === selected) ?? files[0];
  const details = PDF_TOOLS.find((item) => item.id === tool);
  const Icon = details?.icon ?? FileBox;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  function open(id?: PdfToolId) {
    setError('');
    setTool(id);
    main.current?.scrollTo(0, 0);
  }

  function load(filesToAdd: File[]) {
    if (busy || !filesToAdd.length) return;
    void run(async () => {
      const outgoing: LoadedPdf[] = [];
      const rejected: string[] = [];
      let size = files.reduce((a, file) => a + file.bytes.byteLength, 0);
      for (const file of filesToAdd) {
        if (!/\.pdf$/i.test(file.name) || size + file.size > 300 * 1024 * 1024 || files.length + outgoing.length >= 50) {
          rejected.push(file.name);
          continue;
        }
        try {
          const bytes = await file.arrayBuffer();
          const meta = await inspectPdfMetadata(bytes);
          if (!meta.pageCount) { rejected.push(file.name); continue; }
          outgoing.push({ id: nextId.current++, name: file.name, bytes, pageCount: meta.pageCount, hasSig: meta.hasSignatureDictionary, formFields: meta.formFieldNames });
          size += bytes.byteLength;
        } catch { rejected.push(file.name); }
      }
      if (outgoing.length) {
        setFiles((old) => [...old, ...outgoing]);
        if (!active) setSelected(outgoing[0].id);
      }
      if (rejected.length) setError(`Chưa nạp: ${rejected.slice(0, 7).join(', ')}. Chọn PDF đọc được, tối đa 50 tệp và tổng dung lượng 300 MiB.`);
      if (outgoing.length) showToast(`Đã nạp ${outgoing.length} PDF.`);
    });
  }

  useEffect(() => {
    if (launchFile) load([launchFile]);
  }, [launchFile]);

  function move(file: LoadedPdf, shift: number) {
    const at = files.indexOf(file);
    const next = [...files];
    next.splice(at, 1);
    next.splice(at + shift, 0, file);
    setFiles(next);
  }

  const needsFile = tool && !standalone.includes(tool);
  const dropZone = (
    <button className={`pdf-launch-drop${dragging ? ' is-dragging' : ''}`} type="button" disabled={busy} onClick={() => input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); if (!busy) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); load(Array.from(e.dataTransfer.files)); }}>
      <span className="pdf-launch-upload"><UploadCloud size={22} aria-hidden /></span>
      <span><strong>Chọn hoặc kéo thả PDF</strong><small>Thêm tài liệu để dùng cho các công cụ</small></span>
    </button>
  );

  return <div className="module-page launch-page">
    <input type="file" multiple accept=".pdf" ref={input} hidden onChange={(e) => { load(Array.from(e.target.files ?? [])); e.target.value = ''; }} />
    <div className="module-scroll launch-scroll" ref={main}>
      <div className="launch-shell">
        <div hidden={Boolean(tool)}>
          <header className="launch-hero launch-hero-pdf">
            <div>
              <h1>PDF Studio</h1>
              <p>Chọn thao tác cần làm với tài liệu của chị.</p>
            </div>
            <div className="pdf-hero-icon"><FileBox size={70} strokeWidth={1.15} aria-hidden /><Files size={25} strokeWidth={1.5} aria-hidden /></div>
          </header>
          <div className="pdf-launch-sources">
            {dropZone}
            {files.length > 0 && <div className="pdf-launch-loaded"><Files size={19} aria-hidden /><span>{files.length} PDF đã nạp</span>
              <button className="tool-btn" disabled={busy} type="button" onClick={() => { setFiles([]); setSelected(0); setError(''); }}>Bỏ tất cả</button></div>}
          </div>
          {!tool && error && <p className="pdf-task-error" role="alert">{error}</p>}
          <ToolLauncher items={PDF_TOOLS} label="Công cụ PDF" onOpen={open} />
        </div>
        {tool && details && <>
          <button className="launch-back" type="button" disabled={busy} onClick={() => open()}><ArrowLeft size={17} aria-hidden /> Tất cả công cụ PDF</button>
          <div className="pdf-task-heading">
            <div className="launch-tile pdf-task-symbol" data-tone={details.color}><span className="launch-icon"><Icon size={25} aria-hidden /></span></div>
            <div><h1>{details.title}</h1><p>{details.description}</p></div>
          </div>
          {needsFile && <>
            {!active ? dropZone : <div className="pdf-task-source">
              <label className="field">Tệp đang dùng<select value={active.id} disabled={busy} onChange={(e) => setSelected(Number(e.target.value))}>
                {files.map((file) => <option key={file.id} value={file.id}>{file.name} · {file.pageCount} trang</option>)}
              </select></label>
              <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => input.current?.click()}><UploadCloud size={15} /> Nạp thêm</button>
              <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => setFiles(files.filter((file) => file.id !== active.id))}><X size={15} /> Bỏ tệp</button>
            </div>}
            {active?.hasSig && tool !== 'view' && tool !== 'repair' && <p className="pdf-task-notice">Tệp có dấu hiệu chữ ký. Bản chỉnh sửa có thể làm mất hiệu lực chữ ký.</p>}
          </>}
          {busy && <p role="status" className="pdf-task-notice">Đang xử lý PDF…</p>}
          {error && <p role="alert" className="pdf-task-error">{error}</p>}
          <Suspense fallback={<p>Đang mở công cụ…</p>}>
            {tool === 'ocr' ? <InvoiceScan />
              : tool === 'compare' ? <Compare />
              : tool === 'repair' ? <Repair active={active} busy={busy} run={run} />
              : tool === 'merge' ? files.length > 0 && <section className="card pdf-task-card">
                <ol className="pdf-merge-list">{files.map((file, i) => <li key={file.id}>
                  <span>{file.name}</span><small>{file.pageCount} trang</small>
                  <button className="tool-btn bordered" type="button" disabled={busy || !i} onClick={() => move(file, -1)} aria-label={`Đưa ${file.name} lên`}><ArrowUp size={15} /></button>
                  <button className="tool-btn bordered" type="button" disabled={busy || i === files.length - 1} onClick={() => move(file, 1)} aria-label={`Đưa ${file.name} xuống`}><ArrowDown size={15} /></button>
                  <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => setFiles(files.filter((item) => item.id !== file.id))} aria-label={`Bỏ ${file.name}`}><Trash2 size={15} /></button>
                </li>)}</ol>
                <button className="tool-btn primary" type="button" disabled={busy || files.length < 2} onClick={() => void run(async () => {
                  const merged = await mergePdfs(files.map(({ bytes }) => bytes));
                  downloadBlob(new Blob([merged as BlobPart], { type: 'application/pdf' }), 'LEHA-Gop-PDF.pdf');
                  showToast(`Đã gộp ${files.length} PDF.`);
                })}>Gộp {files.length} PDF</button>
              </section>
              : isAdvanced(tool) ? active && <Advanced key={active.id + '-' + tool} tool={tool} files={files} selected={files.indexOf(active)} busy={busy} run={run} />
              : <Routine key={(active?.id ?? 0) + '-' + tool} tool={tool} file={active} files={files} busy={busy} run={run} notice={showToast} />}
          </Suspense>
        </>}
      </div>
    </div>
  </div>;
}
