// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { downloadBlob } from '@infrastructure/fileAdapters';
import { isTauriRuntime, nativeBytes } from '@infrastructure/tauriBridge';

export function PdfEngineTools({ active, busy, run }: {
  active?: { name: string; bytes: ArrayBuffer }; busy: boolean; run: (work: () => Promise<void>) => Promise<void>;
}) {
  const [installed, setInstalled] = useState(false);
  const [source, setSource] = useState<File>();
  const [report, setReport] = useState('');
  const [operation, setOperation] = useState<'check' | 'repair' | 'optimize' | 'web'>('check');

  async function update() {
    if (!isTauriRuntime()) return;
    const { invoke } = await import('@tauri-apps/api/core');
    setInstalled(await invoke<boolean>('pdf_engine_available'));
  }
  useEffect(() => { void update().catch(() => setInstalled(false)); }, []);

  async function process() {
    const input = source ? { name: source.name, bytes: await source.arrayBuffer() } : active;
    if (!input) return;
    setReport('');
    const { invoke } = await import('@tauri-apps/api/core');
    const output = nativeBytes(await invoke<ArrayBuffer | number[]>('run_pdf_engine', input.bytes, {
      headers: { 'x-leha-pdf-tool': operation },
    }));
    if (operation === 'check') {
      setReport(new TextDecoder().decode(output));
      return;
    }
    if (operation === 'optimize' && output.byteLength >= input.bytes.byteLength) {
      setReport('Bản tối ưu không nhỏ hơn bản gốc. Có thể giữ nguyên tệp.');
      return;
    }
    downloadBlob(new Blob([output], { type: 'application/pdf' }), `qpdf-${operation}-${input.name}`);
    setReport(`Đã xuất bản PDF mới · ${Math.round(output.byteLength / 1024)} KiB.`);
  }

  return <section className="card">
    <h2 className="card-title">Kiểm tra, sửa và tối ưu bằng qpdf</h2>
    <p>{installed ? 'qpdf đã sẵn sàng.' : 'qpdf là bộ công cụ cài thêm cho Windows. Giải nén bản chính thức vào thư mục qpdf cạnh tệp chạy để dùng.'}</p>
    <div className="form-row">
      <a href="https://github.com/qpdf/qpdf/releases/tag/v12.4.4" target="_blank" rel="noreferrer">Tải qpdf Windows</a>
      <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => void run(update)}>Kiểm tra cài đặt</button>
    </div>
    <div className="form-row">
      <label className="field">Tệp PDF thay thế<input type="file" accept=".pdf" disabled={busy} onChange={(e) => setSource(e.target.files?.[0])} /></label>
      <label className="field">Thao tác<select value={operation} onChange={(e) => setOperation(e.target.value as typeof operation)}>
        <option value="check">Kiểm tra cấu trúc</option>
        <option value="repair">Thử sửa và tạo bản sao</option>
        <option value="optimize">Tối ưu giữ chất lượng</option>
        <option value="web">Tối ưu mở qua mạng</option>
      </select></label>
      <button className="tool-btn primary" type="button" disabled={busy || !installed || !(source || active)} onClick={() => void run(process)}>Chạy qpdf</button>
    </div>
    {active && !source && <p>Đang dùng tệp {active.name}. Có thể chọn trực tiếp PDF lỗi ở trên.</p>}
    {report && <pre className="scan-text" role="status">{report}</pre>}
  </section>;
}
