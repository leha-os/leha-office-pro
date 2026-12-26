// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import { Download, ScanLine } from 'lucide-react';
import { foldSearch } from '@domain/accounting/scanReview';
import { downloadBlob, exportRecordsToXlsx } from '@infrastructure/fileAdapters';
import { installVietnameseOcr, isTauriRuntime, queryOcr, type OcrStatus } from '@infrastructure/tauriBridge';
import type { FileComparison } from '@infrastructure/fileComparison';
import type { ScanResult } from '@infrastructure/scanInvoices';

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function ScanReviewModule({ action }: { action?: string } = {}) {
  const [tab, setTab] = useState<'scan' | 'compare'>('scan');
  useEffect(() => {
    const target = (['scan', 'compare'] as const).find((item) => item === action);
    if (target) setTab(target);
  }, [action]);
  return <div className="module-page">
    <div className="module-header">
      <div>
        <h1 className="module-title">Scan hóa đơn & So sánh tệp</h1>
        <p className="module-subtitle">OCR tiếng Việt trên máy · Đối chiếu PDF, Word và Excel</p>
      </div>
    </div>
    <div className="subtabs">
      <button className={`subtab ${tab === 'scan' ? 'active' : ''}`} type="button" onClick={() => setTab('scan')}>Scan hóa đơn</button>
      <button className={`subtab ${tab === 'compare' ? 'active' : ''}`} type="button" onClick={() => setTab('compare')}>So sánh hai tệp</button>
    </div>
    <div className="module-scroll" hidden={tab !== 'scan'}><InvoiceScan /></div>
    <div className="module-scroll" hidden={tab !== 'compare'}><CompareTwoFiles /></div>
  </div>;
}

export function InvoiceScan() {
  const native = isTauriRuntime();
  const [settings, setSettings] = useState<OcrStatus>();
  const [checking, setChecking] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [period, setPeriod] = useState(() => new Date().toLocaleDateString('sv-SE').slice(0, 7));
  const [query, setQuery] = useState('');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState<ScanResult[]>([]);
  const [archive, setArchive] = useState<{ blob: Blob; name: string }>();
  const task = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let active = true;
    if (native) void queryOcr().then((status) => { if (active) setSettings(status); }, (e) => { if (active) setError(errorText(e)); });
    return () => { active = false; task.current?.abort(); };
  }, [native]);

  async function updateStatus(install: boolean) {
    setChecking(true);
    setError('');
    try { setSettings(await (install ? installVietnameseOcr() : queryOcr())); }
    catch (e) { setError(errorText(e)); }
    finally { setChecking(false); }
  }

  async function start() {
    if (task.current || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return;
    const controller = new AbortController();
    task.current = controller;
    setRunning(true);
    setError('');
    setResults([]);
    setArchive(undefined);
    setProgress('Đang nạp bộ xử lý…');
    try {
      const { archiveScans, scanInvoices } = await import('@infrastructure/scanInvoices');
      const rows = await scanInvoices(files, setProgress, controller.signal);
      setResults(rows);
      if (controller.signal.aborted) {
        setProgress(`Đã dừng. Có ${rows.filter((row) => row.pdf).length} bản PDF đã xử lý.`);
      } else {
        setProgress(`Đã xử lý ${rows.filter((row) => row.pdf).length}/${files.length} tệp.`);
      }
      if (rows.length) {
        const blob = await archiveScans(rows, period);
        const name = `Ho-so-hoa-don-${period}.zip`;
        setArchive({ blob, name });
        if (!controller.signal.aborted) downloadBlob(blob, name);
      }
    } catch (e) {
      setProgress('');
      setError(errorText(e));
    } finally { task.current = null; setRunning(false); }
  }

  const filtered = results.filter((row) => foldSearch([row.name, row.text, row.invoiceNumber, ...row.taxCodes].join(' ')).includes(foldSearch(query.trim())));

  return <>
    <div className="card">
      <h2 className="card-title">Thiết lập OCR tùy chọn</h2>
      {!native ? <p>Dùng bản Windows để nhận dạng ảnh và trang scan bằng Tesseract cài trên máy.</p> : <>
        <p>
          Tesseract {settings ? settings.engineInstalled ? 'đã cài' : 'chưa cài' : 'đang kiểm tra'}
          {' · '}Mô hình tiếng Việt {settings ? settings.vietnameseInstalled ? 'đã sẵn sàng' : 'chưa cài' : 'đang kiểm tra'}
        </p>
        <div className="form-row">
          <a href="https://github.com/tesseract-ocr/tesseract/releases/tag/5.5.3" target="_blank" rel="noreferrer">Bộ cài Tesseract Windows</a>
          <button className="tool-btn bordered" type="button" disabled={running || checking || settings?.vietnameseInstalled} onClick={() => void updateStatus(true)}>Tải mô hình tiếng Việt · 0,53 MB</button>
          <button className="tool-btn bordered" type="button" disabled={running || checking} onClick={() => void updateStatus(false)}>Kiểm tra lại</button>
        </div>
      </>}
    </div>

    <div className="card">
      <h2 className="card-title">Xử lý hóa đơn theo kỳ</h2>
      <p>Gói ZIP chứa PDF tìm kiếm được, bản chữ và bảng rà soát. Giữ PDF gốc nếu cần đối chiếu chữ ký. MST và số hóa đơn là gợi ý để duyệt.</p>
      <div className="form-row">
        <label className="field">Hóa đơn PDF hoặc ảnh
          <input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.bmp" disabled={running} onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        </label>
        <label className="field">Kỳ lưu hồ sơ<input type="month" value={period} disabled={running} onChange={(e) => setPeriod(e.target.value)} /></label>
        <button className="tool-btn primary" type="button" disabled={!files.length || !period || running} onClick={() => void start()}><ScanLine size={14} /> Scan và xuất hồ sơ</button>
        {running && <button className="tool-btn bordered" type="button" onClick={() => {
          task.current?.abort();
          setProgress('Đang dừng sau bước hiện tại…');
        }}>Dừng</button>}
        {archive && <button className="tool-btn bordered" type="button" onClick={() => downloadBlob(archive.blob, archive.name)}><Download size={14} /> Tải lại ZIP</button>}
      </div>
      {progress && <p role="status">{progress}</p>}
      {error && <p role="alert" className="tag err">{error}</p>}
    </div>

    {!!results.length && <div className="card">
      <label className="field">Tra cứu trong lô hóa đơn<input placeholder="Tên tệp, MST, số hóa đơn hoặc nội dung…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <div className="data-table-wrap" style={{ marginTop: 10 }}><table className="data-table">
        <thead><tr><th>Tệp</th><th>MST gợi ý</th><th>Số hóa đơn gợi ý</th><th>Trạng thái</th></tr></thead>
        <tbody>{filtered.map((row, index) => <tr key={`${row.name}-${index}`}>
          <td>{row.text ? <details><summary>{row.name}</summary><pre className="scan-text">{row.text}</pre></details> : row.name}</td>
          <td>{row.taxCodes.join('/') || '—'}</td><td>{row.invoiceNumber || '—'}</td>
          <td><span className={`tag ${row.state === 'ready' ? 'ok' : row.state === 'duplicate' ? 'warn' : 'err'}`}>{row.message}</span></td>
        </tr>)}</tbody>
      </table></div>
      {!filtered.length && <p>Không có hồ sơ khớp từ khóa.</p>}
    </div>}
  </>;
}

export function CompareTwoFiles() {
  const [left, setLeft] = useState<File>();
  const [right, setRight] = useState<File>();
  const [result, setResult] = useState<FileComparison>();
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [previews, setPreviews] = useState<[string, string]>();

  useEffect(() => () => { previews?.forEach(URL.revokeObjectURL); }, [previews]);

  function reset() {
    setResult(undefined);
    setPreviews(undefined);
    setError('');
    setPage(1);
  }

  async function compare() {
    if (!left || !right) return;
    reset();
    setBusy(true);
    try {
      const { compareFiles } = await import('@infrastructure/fileComparison');
      setResult(await compareFiles(left, right));
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  async function preview() {
    if (!left || !right) return;
    setBusy(true);
    setError('');
    setPreviews(undefined);
    try {
      const { previewPdfPage } = await import('@infrastructure/pdfViewer');
      const [a, b] = await Promise.allSettled([left, right].map(async (file) => previewPdfPage(await file.arrayBuffer(), page)));
      setPreviews([a.status === 'fulfilled' ? URL.createObjectURL(a.value) : '', b.status === 'fulfilled' ? URL.createObjectURL(b.value) : '']);
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  }

  const term = foldSearch(query.trim());
  const filtered = result?.differences.filter((diff) => foldSearch([diff.place, diff.before, diff.after].join(' ')).includes(term)) ?? [];

  return <div className="card">
    <h2 className="card-title">So sánh hai tệp</h2>
    <div className="form-row">
      <label className="field">Tệp A<input type="file" disabled={busy} onChange={(e) => { setLeft(e.target.files?.[0]); reset(); }} /></label>
      <label className="field">Tệp B<input type="file" disabled={busy} onChange={(e) => { setRight(e.target.files?.[0]); reset(); }} /></label>
      <button className="tool-btn primary" type="button" disabled={busy || !left || !right} onClick={() => void compare()}>So sánh</button>
    </div>
    {busy && <p role="status">Đang xử lý tệp…</p>}
    {error && <p role="alert" className="tag err">{error}</p>}
    {result && <>
      <p><strong>{result.sameBytes ? 'Hai tệp trùng từng byte' : 'Nội dung nhị phân của hai tệp khác nhau'}</strong> · {result.note}</p>
      <details><summary>Mã kiểm tra SHA-256</summary><pre className="scan-text">{result.hashes.join('\n')}</pre></details>
      {result.kind === 'pdf' && <>
        <div className="form-row" style={{ marginTop: 12 }}>
          <label className="field">Số trang<input type="number" value={page} min={1} onChange={(e) => { setPage(Math.max(1, Math.floor(Number(e.target.value)))); setPreviews(undefined); }} /></label>
          <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => void preview()}>Xem cạnh nhau</button>
        </div>
        {previews && <div className="grid-2">
          {previews.map((url, i) => <div key={i}>{url ? <img src={url} style={{ maxWidth: '100%' }} alt={`Tệp ${i ? 'B' : 'A'} · Trang ${page}`} /> : <p>Tệp {i ? 'B' : 'A'} không hiển thị được trang {page}.</p>}</div>)}
        </div>}
      </>}
      {result.kind !== 'binary' && <p>{result.differenceCount} khác biệt trong phần nội dung đối chiếu{result.differenceCount > result.differences.length ? ` · Giữ ${result.differences.length} khác biệt đầu tiên` : ''}</p>}
      {result.differences.length > 0 && <>
        <div className="form-row">
          <label className="field">Tìm trong các khác biệt<input value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <button className="tool-btn bordered" type="button" disabled={!filtered.length} onClick={() => exportRecordsToXlsx(
            filtered.map((diff) => ({ 'Vị trí': diff.place, 'Tệp A': diff.before, 'Tệp B': diff.after })), 'KhacBiet', 'So-sanh-tep.xlsx',
          )}>Xuất bảng khác biệt</button>
        </div>
        <div className="data-table-wrap"><table className="data-table">
          <thead><tr><th>Vị trí</th><th>Tệp A</th><th>Tệp B</th></tr></thead>
          <tbody>{filtered.map((diff, i) => <tr key={i}><td>{diff.place}</td><td className="scan-difference">{diff.before || '—'}</td><td className="scan-difference">{diff.after || '—'}</td></tr>)}</tbody>
        </table></div>
      </>}
    </>}
  </div>;
}
