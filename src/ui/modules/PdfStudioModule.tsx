// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Upload, Download, Layers, Scissors, RotateCw, ShieldCheck, AlertCircle } from 'lucide-react';
import {
  downloadBlob,
  downloadText,
  imagesToPdf,
  inspectPdfMetadata,
  mergePdfs,
  rotateAndWatermarkPdf,
  splitPdfByRange,
} from '@infrastructure/fileAdapters';
import { useAppStore } from '@application/appStore';
import { getPdfFields, removePdfDocumentInfo, savePdfForm, selectPdfPages, type EditablePdfField } from '@infrastructure/pdfWorkbench';

const PdfProTools = lazy(() => import('./PdfProTools').then((module) => ({ default: module.PdfProTools })));
const InvoiceScan = lazy(() => import('./ScanReviewModule').then((module) => ({ default: module.InvoiceScan })));
const CompareTwoFiles = lazy(() => import('./ScanReviewModule').then((module) => ({ default: module.CompareTwoFiles })));
const PdfEngineTools = lazy(() => import('./PdfEngineTools').then((module) => ({ default: module.PdfEngineTools })));
const TOOL_TABS = [
  ['quick', 'Công cụ nhanh'], ['assemble', 'Lắp ghép trang'], ['layout', 'Dàn trang in'],
  ['markup', 'Đánh dấu và che thông tin'], ['ocr', 'OCR và ZIP hóa đơn'], ['compare', 'So sánh hai tệp'],
  ['repair', 'Sửa và tối ưu'],
] as const;

interface LoadedPdf {
  name: string;
  bytes: ArrayBuffer;
  pageCount: number;
  hasSig: boolean;
  formFields: string[];
}

export function PdfStudioModule() {
  const showToast = useAppStore((s) => s.showToast);
  const [tool, setTool] = useState<typeof TOOL_TABS[number][0]>('quick');
  const [pdfs, setPdfs] = useState<LoadedPdf[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [splitFrom, setSplitFrom] = useState(1);
  const [splitTo, setSplitTo] = useState(1);
  const [rotateDeg, setRotateDeg] = useState(90);
  const [watermarkText, setWatermarkText] = useState('BAN SAO LUU TRU');
  const [addPageNums, setAddPageNums] = useState(true);
  const [sequence, setSequence] = useState('');
  const [previewPage, setPreviewPage] = useState(1);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [compression, setCompression] = useState('readable');
  const [formFields, setFormFields] = useState<EditablePdfField[]>();
  const [formChanges, setFormChanges] = useState<Record<string, EditablePdfField>>({});
  const pdfRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);

  const active = pdfs[selectedIdx];

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try { await action(); }
    catch (error) { showToast(error instanceof Error ? error.message : String(error)); }
    finally { setBusy(false); }
  }

  function selectFile(index: number, count: number) {
    setSelectedIdx(index);
    setSplitFrom(1);
    setSplitTo(count);
    setSequence(count > 1 ? `1-${count}` : '1');
    setPreviewPage(1);
    setPreview('');
    setFormFields(undefined);
    setFormChanges({});
  }

  function savePdf(out: Uint8Array, name: string) {
    downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), name);
  }

  async function showPage(page: number) {
    if (!active || page < 1 || page > active.pageCount) return;
    const { previewPdfPage } = await import('@infrastructure/pdfViewer');
    setPreview(URL.createObjectURL(await previewPdfPage(active.bytes, page)));
    setPreviewPage(page);
  }

  async function handleAddPdfs(files: File[]) {
    const added: LoadedPdf[] = [];
    const rejected: string[] = [];
    for (const f of Array.from(files)) {
      try {
        const buf = await f.arrayBuffer();
        const meta = await inspectPdfMetadata(buf);
        added.push({ name: f.name, bytes: buf, pageCount: meta.pageCount, hasSig: meta.hasSignatureDictionary, formFields: meta.formFieldNames });
      } catch { rejected.push(f.name); }
    }
    setPdfs((prev) => [...prev, ...added]);
    if (added.length && !pdfs.length) selectFile(0, added[0].pageCount);
    showToast(`Đã nạp ${added.length} PDF.${rejected.length ? ` Không đọc được hoặc có mật khẩu: ${rejected.join(', ')}.` : ''}`);
  }

  async function handleMerge() {
    if (pdfs.length < 2) {
      showToast('Cần ít nhất 2 file PDF để gộp.');
      return;
    }
    const out = await mergePdfs(pdfs.map((p) => p.bytes.slice(0)));
    downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), 'LEHA_Merged.pdf');
    showToast(`Đã gộp ${pdfs.length} file PDF.`);
  }

  async function handleSplit() {
    if (!active) return;
    if (!Number.isInteger(splitFrom) || !Number.isInteger(splitTo) || splitFrom < 1 || splitTo > active.pageCount || splitFrom > splitTo) {
      throw new Error(`Chọn khoảng trang hợp lệ từ 1 đến ${active.pageCount}.`);
    }
    const out = await splitPdfByRange(active.bytes.slice(0), splitFrom, splitTo);
    downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), `Split_${splitFrom}-${splitTo}_${active.name}`);
    showToast(`Đã tách trang ${splitFrom}–${splitTo}.`);
  }

  async function handleWatermark() {
    if (!active) return;
    const out = await rotateAndWatermarkPdf(active.bytes.slice(0), {
      rotateDeg,
      watermarkText: watermarkText.trim() || undefined,
      addPageNumbers: addPageNums,
    });
    downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), `Processed_${active.name}`);
    showToast('Đã áp dụng xoay/watermark/đánh số trang.');
  }

  async function handleImagesToPdf(files: File[]) {
    const list: Array<{ name: string; bytes: ArrayBuffer; mime: string }> = [];
    for (const f of Array.from(files)) {
      list.push({ name: f.name, bytes: await f.arrayBuffer(), mime: f.type });
    }
    const out = await imagesToPdf(list);
    downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), 'Images_Combined.pdf');
    showToast(`Đã ghép ${list.length} ảnh thành PDF.`);
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">PDF Studio</h1>
          <p className="module-subtitle">Xem trước, sắp xếp, chuyển đổi và nén bản scan trên máy</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input ref={pdfRef} type="file" multiple accept=".pdf" hidden onChange={(e) => { const files = Array.from(e.target.files ?? []); if (files.length) void run(() => handleAddPdfs(files)); e.target.value = ''; }} />
          <input ref={imgRef} type="file" multiple accept=".png,.jpg,.jpeg" hidden onChange={(e) => { const files = Array.from(e.target.files ?? []); if (files.length) void run(() => handleImagesToPdf(files)); e.target.value = ''; }} />
          <button type="button" className="tool-btn bordered" disabled={busy} onClick={() => imgRef.current?.click()}>Ảnh → PDF</button>
          <button type="button" className="tool-btn primary" disabled={busy} onClick={() => pdfRef.current?.click()}><Upload size={13} /> Nạp PDF</button>
        </div>
      </div>

      <div className="subtabs">
        {TOOL_TABS.map(([id, label]) => <button className={`subtab ${tool === id ? 'active' : ''}`} type="button"
          key={id} disabled={busy} onClick={() => setTool(id)}>{label}</button>)}
      </div>
      <div className="module-scroll">
        {busy && <p role="status">Đang xử lý PDF…</p>}
        {tool !== 'quick' && <Suspense fallback={<p>Đang mở công cụ…</p>}>
          {tool !== 'ocr' && tool !== 'compare' && pdfs.length > 0 && <div className="form-row">
            <label className="field">Tệp đang dùng<select value={selectedIdx} disabled={busy}
              onChange={(e) => selectFile(Number(e.target.value), pdfs[Number(e.target.value)].pageCount)}>
              {pdfs.map((file, i) => <option key={i} value={i}>{file.name}</option>)}
            </select></label>
          </div>}
          {tool === 'ocr' ? <InvoiceScan /> : tool === 'compare' ? <CompareTwoFiles />
            : tool === 'repair' ? <PdfEngineTools active={active} busy={busy} run={run} />
            : <PdfProTools tool={tool} files={pdfs} selected={selectedIdx} busy={busy} run={run} />}
        </Suspense>}
        {tool === 'quick' &&
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card">
            <h2 className="card-title">Danh sách tệp PDF ({pdfs.length})</h2>
            <div className="data-table-wrap" style={{ marginBottom: 10 }}>
              <table className="data-table">
                <thead><tr><th>Tên file</th><th className="num">Trang</th><th>Chữ ký / Form</th></tr></thead>
                <tbody>
                  {pdfs.map((p, i) => (
                    <tr
                      key={i}
                      style={{ cursor: 'pointer', background: i === selectedIdx ? 'var(--bg-active)' : undefined }}
                    >
                      <td><button className="tool-btn" disabled={busy} type="button" onClick={() => selectFile(i, p.pageCount)}>{p.name}</button></td>
                      <td className="num">{p.pageCount}</td>
                      <td>
                        {p.hasSig ? <span className="tag ok"><ShieldCheck size={11} style={{ marginRight: 3 }} />Có /Sig</span> : <span className="tag info">Chưa ký</span>}
                        {p.formFields.length > 0 && <span className="tag warn" style={{ marginLeft: 4 }}>{p.formFields.length} Form</span>}
                      </td>
                    </tr>
                  ))}
                  {pdfs.length === 0 && <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Chưa nạp tệp PDF nào.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="form-row">
            <button type="button" className="tool-btn primary" disabled={busy || pdfs.length < 2} onClick={() => void run(handleMerge)}>
              <Layers size={13} /> Gộp toàn bộ PDF thành 1 file
            </button>
            <button type="button" className="tool-btn bordered" disabled={busy || selectedIdx === 0} onClick={() => {
              const reordered = [...pdfs];
              [reordered[selectedIdx], reordered[selectedIdx - 1]] = [reordered[selectedIdx - 1], reordered[selectedIdx]];
              setPdfs(reordered);
              setSelectedIdx(selectedIdx - 1);
            }}>Đưa tệp lên</button>
            <button type="button" className="tool-btn bordered" disabled={busy || !active} onClick={() => {
              const remaining = pdfs.filter((_, i) => selectedIdx !== i);
              setPdfs(remaining);
              selectFile(0, remaining[0]?.pageCount ?? 1);
            }}>Bỏ tệp đang chọn</button>
            </div>
            <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--text-muted)', display: 'flex', gap: 6 }}>
              <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>
                Dấu hiệu /Sig chỉ dùng để nhận diện trường chữ ký. Nếu cần giữ chữ ký số hợp lệ, hãy lưu tệp gốc. Gộp và tách trang có thể làm mất trường biểu mẫu hoặc dấu trang.
              </span>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">Thao tác trên tệp đang chọn {active ? `(${active.name})` : ''}</h2>
            <div className="form-row">
              <div className="field"><label>Tách từ trang</label><input type="number" min={1} value={splitFrom} onChange={(e) => setSplitFrom(Number(e.target.value))} /></div>
              <div className="field"><label>Đến trang</label><input type="number" min={1} value={splitTo} onChange={(e) => setSplitTo(Number(e.target.value))} /></div>
              <button type="button" className="tool-btn bordered" disabled={busy || !active} onClick={() => void run(handleSplit)}><Scissors size={13} /> Tách PDF</button>
            </div>
            <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '12px 0' }} />
            <div className="form-row">
              <div className="field">
                <label>Góc xoay trang</label>
                <select value={rotateDeg} onChange={(e) => setRotateDeg(Number(e.target.value))}>
                  <option value={0}>Không xoay (0°)</option>
                  <option value={90}>90° thuận chiều</option>
                  <option value={180}>180°</option>
                  <option value={270}>270°</option>
                </select>
              </div>
              <div className="field"><label>Watermark (không dấu)</label><input value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} /></div>
            </div>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, marginBottom: 10 }}>
              <input type="checkbox" checked={addPageNums} onChange={(e) => setAddPageNums(e.target.checked)} />
              Đánh số trang góc dưới phải
            </label>
            <button type="button" className="tool-btn primary" disabled={busy || !active} onClick={() => void run(handleWatermark)}>
              <RotateCw size={13} /> Áp dụng & Xuất PDF <Download size={13} />
            </button>
            {active?.formFields.length ? (
              <div style={{ marginTop: 12, fontSize: 11.5 }}>
                <strong>Trường AcroForm phát hiện:</strong> {active.formFields.join(', ')}
              </div>
            ) : null}
          </div>
          {active && <>
            <div className="card">
              <h2 className="card-title">Sắp xếp và trích trang</h2>
              <div className="form-row">
                <label className="field">Thứ tự trang (ví dụ 3, 1-2)<input value={sequence} onChange={(e) => setSequence(e.target.value)} /></label>
                <button type="button" className="tool-btn bordered" disabled={busy} onClick={() => void run(async () => {
                  savePdf(await selectPdfPages(active.bytes, sequence), `Trang_${active.name}`);
                })}>Xuất trang đã chọn</button>
              </div>
              <div className="form-row">
                <button type="button" className="tool-btn bordered" disabled={busy} onClick={() => void run(async () => {
                  const { downloadPdfImages } = await import('@infrastructure/pdfViewer');
                  downloadBlob(await downloadPdfImages(active.bytes), `${active.name}.jpg.zip`);
                })}>Xuất ảnh từng trang</button>
                <button type="button" className="tool-btn bordered" disabled={busy} onClick={() => void run(async () => {
                  const { readPdfText } = await import('@infrastructure/pdfViewer');
                  downloadText(await readPdfText(active.bytes), `${active.name}.txt`);
                })}>Trích văn bản</button>
                <button type="button" className="tool-btn bordered" disabled={busy} onClick={() => void run(async () => {
                  const { exportPdfTextToWord } = await import('@infrastructure/pdfToWord');
                  downloadBlob(await exportPdfTextToWord(active.bytes), `${active.name.replace(/\.pdf$/i, '')}-van-ban.docx`);
                })}>PDF → Word (văn bản)</button>
                <button type="button" className="tool-btn bordered" title="Trích dòng và cột theo vị trí chữ, mỗi trang thành một sheet" disabled={busy} onClick={() => void run(async () => {
                  const { exportPdfRowsToExcel } = await import('@infrastructure/pdfToExcel');
                  downloadBlob(await exportPdfRowsToExcel(active.bytes), `${active.name.replace(/\.pdf$/i, '')}-trich-bang.xlsx`);
                  showToast('Đã xuất các dòng và cột suy ra từ vị trí chữ. Kiểm tra lại cột dữ liệu trước khi dùng.');
                })}>PDF → Excel (trích bảng)</button>
                <button type="button" className="tool-btn bordered" disabled={busy} onClick={() => void run(async () => {
                  savePdf(await removePdfDocumentInfo(active.bytes), `Bo-thong-tin_${active.name}`);
                })}>Xóa thông tin tài liệu</button>
              </div>
              <div className="form-row">
                <label className="field">Nén bản scan<select value={compression} onChange={(e) => setCompression(e.target.value)}>
                  <option value="readable">Rõ chữ · 1.800 px</option>
                  <option value="small">Dung lượng thấp · 1.200 px</option>
                </select></label>
                <button type="button" className="tool-btn bordered" disabled={busy} onClick={() => {
                  if (!window.confirm('Bản nén chuyển mỗi trang thành ảnh. Văn bản tìm kiếm, liên kết, biểu mẫu và chữ ký số sẽ mất ở tệp xuất. Tiếp tục?')) return;
                  void run(async () => {
                    const { compressPdfScan } = await import('@infrastructure/pdfViewer');
                    const small = compression === 'small';
                    const out = await compressPdfScan(active.bytes, small ? 1200 : 1800, small ? 0.6 : 0.82);
                    savePdf(out, `Nen_${active.name}`);
                    showToast(`Đã giảm ${Math.round(100 * (1 - out.length / active.bytes.byteLength))}% dung lượng.`);
                  });
                }}>Nén bản scan</button>
              </div>
            </div>
            {active.formFields.length > 0 && <div className="card">
              <h2 className="card-title">Điền biểu mẫu PDF</h2>
              {formFields === undefined && <button type="button" disabled={busy} className="tool-btn bordered" onClick={() => void run(async () => {
                setFormFields(await getPdfFields(active.bytes));
              })}>Mở trường có thể sửa</button>}
              {formFields?.length === 0 && <p>Biểu mẫu này không có trường văn bản hoặc lựa chọn chỉnh sửa được.</p>}
              {formFields?.map((original) => {
                const field = Object.hasOwn(formChanges, original.name) ? formChanges[original.name] : original;
                const change = (next: EditablePdfField) => setFormChanges({ ...formChanges, [field.name]: next });
                return <label className="field" key={field.name} style={{ marginBottom: 8 }}>
                  {field.name}
                  {field.kind === 'text' && <input value={field.value} onChange={(e) => change({ ...field, value: e.target.value })} />}
                  {field.kind === 'check' && <input type="checkbox" checked={field.value} onChange={(e) => change({ ...field, value: e.target.checked })} />}
                  {field.kind === 'choice' && <select value={field.value} onChange={(e) => change({ ...field, value: e.target.value })}>
                    <option value="">Chưa chọn</option>{field.options.map((option) => <option key={option}>{option}</option>)}
                  </select>}
                </label>;
              })}
              {!!formFields?.length && <>
                <p>Trường văn bản hỗ trợ ký tự mà phông chuẩn của PDF mã hóa được. Nếu báo lỗi phông, hãy dùng bộ chữ không dấu.</p>
                <button className="tool-btn primary" type="button" disabled={busy || !Object.keys(formChanges).length} onClick={() => void run(async () => {
                  savePdf(await savePdfForm(active.bytes, Object.values(formChanges)), `Da-dien_${active.name}`);
                })}>Xuất biểu mẫu đã điền</button>
              </>}
            </div>}
            <div className="card">
              <h2 className="card-title">Xem trước</h2>
              <div className="form-row">
                <button type="button" className="tool-btn bordered" disabled={busy || !preview || previewPage === 1} onClick={() => void run(() => showPage(previewPage - 1))}>Trang trước</button>
                <button type="button" className="tool-btn bordered" disabled={busy} onClick={() => void run(() => showPage(previewPage))}>Xem trang {previewPage} / {active.pageCount}</button>
                <button type="button" className="tool-btn bordered" disabled={busy || !preview || previewPage === active.pageCount} onClick={() => void run(() => showPage(previewPage + 1))}>Trang sau</button>
              </div>
              {preview && <img src={preview} alt={`Trang ${previewPage} của ${active.name}`} style={{ maxWidth: '100%' }} />}
            </div>
          </>}
        </div>}
      </div>
    </div>
  );
}
