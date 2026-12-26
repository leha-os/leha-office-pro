// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import { Download, Hash, QrCode, RefreshCw } from 'lucide-react';
import {
  parseCsvToRecords,
  previewBatchRename,
  recordsToCsv,
  recordsToXml,
  sha256HexBrowser,
} from '@domain/data/toolkit';
import {
  convertVietnameseEncoding,
  normalizeVietnameseName,
  stripVietnameseDiacritics,
  type VietnameseEncoding,
} from '@domain/shared/vietnamese';
import {
  createZipArchive,
  downloadBlob,
  downloadText,
  exportRecordsToXlsx,
  generateQrDataUrl,
  generateQrSvg,
} from '@infrastructure/fileAdapters';
import { useAppStore } from '@application/appStore';

type DataTab = 'encoding' | 'convert' | 'qr' | 'hash' | 'rename';

export function DataToolkitModule({ action }: { action?: string } = {}) {
  const showToast = useAppStore((s) => s.showToast);
  const [tab, setTab] = useState<DataTab>('encoding');
  useEffect(() => {
    const target = (['encoding', 'convert', 'qr', 'hash', 'rename'] as const).find((item) => item === action);
    if (target) setTab(target);
  }, [action]);

  // Encoding state
  const [encInput, setEncInput] = useState('Cộng hòa xã hội chủ nghĩa Việt Nam — Độc lập, Tự do, Hạnh phúc');
  const [encFrom, setEncFrom] = useState<VietnameseEncoding>('UNICODE');
  const [encTo, setEncTo] = useState<VietnameseEncoding>('VNI');

  // Convert / Split state
  const [csvText, setCsvText] = useState('Nhom,Ma,Ten,Tien\nA,001,Sản phẩm A,100000\nB,002,Sản phẩm B,200000\nA,003,Sản phẩm C,300000');
  const [splitCol, setSplitCol] = useState('Nhom');

  // QR state
  const [qrText, setQrText] = useState('https://github.com/leha-os/leha-office-pro');
  const [qrDataUrl, setQrDataUrl] = useState('');

  // Hash & duplicate state
  const [hashResults, setHashResults] = useState<Array<{ name: string; size: number; sha256: string; duplicate: boolean }>>([]);
  const hashRef = useRef<HTMLInputElement>(null);

  // Rename preview state
  const [renameNames, setRenameNames] = useState('Hóa đơn tháng 1.xml\nBáo cáo thuế Q4.xlsx\nHợp đồng lao động.docx');
  const [prefix, setPrefix] = useState('2026_');
  const [slugify, setSlugify] = useState(true);
  const [addSeq, setAddSeq] = useState(true);

  const encOutput = convertVietnameseEncoding(encInput, encFrom, encTo);
  const renamePreview = previewBatchRename(
    renameNames.split('\n').map((s) => s.trim()).filter(Boolean),
    { prefix, suffix: '', find: '', replace: '', slugify, startIndex: 1, addSequence: addSeq, padDigits: 2 }
  );

  async function handleGenerateQr() {
    const url = await generateQrDataUrl(qrText);
    setQrDataUrl(url);
  }

  async function handleHashFiles(files: FileList) {
    const counts = new Map<string, number>();
    const temp: Array<{ name: string; size: number; sha256: string }> = [];
    for (const f of Array.from(files)) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const sha256 = await sha256HexBrowser(bytes);
      counts.set(sha256, (counts.get(sha256) ?? 0) + 1);
      temp.push({ name: f.name, size: f.size, sha256 });
    }
    setHashResults(temp.map((t) => ({ ...t, duplicate: (counts.get(t.sha256) ?? 0) > 1 })));
    showToast(`Đã tính SHA-256 cho ${temp.length} file.`);
  }

  async function handleSplitByColumn() {
    const rows = parseCsvToRecords(csvText);
    const groups = new Map<string, Record<string, string>[]>();
    for (const row of rows) {
      const k = row[splitCol] || 'KhongXacDinh';
      const arr = groups.get(k) ?? [];
      arr.push(row);
      groups.set(k, arr);
    }
    const blob = await createZipArchive(
      Array.from(groups.entries()).map(([k, list]) => ({
        path: `${k}.csv`,
        content: recordsToCsv(list),
      }))
    );
    downloadBlob(blob, `Split_by_${splitCol}.zip`);
    showToast(`Đã tách thành ${groups.size} file CSV trong ZIP.`);
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Công cụ Dữ liệu & Tệp</h1>
          <p className="module-subtitle">Unicode/VNI/TCVN3 · Chuyển đổi CSV/JSON/XML/XLSX · Tách theo nhóm · QR · SHA-256 trùng file · Đổi tên hàng loạt</p>
        </div>
      </div>

      <div className="subtabs">
        <button type="button" className={`subtab ${tab === 'encoding' ? 'active' : ''}`} onClick={() => setTab('encoding')}>Unicode/VNI/TCVN3</button>
        <button type="button" className={`subtab ${tab === 'convert' ? 'active' : ''}`} onClick={() => setTab('convert')}>Chuyển đổi & Tách</button>
        <button type="button" className={`subtab ${tab === 'qr' ? 'active' : ''}`} onClick={() => setTab('qr')}>Mã QR</button>
        <button type="button" className={`subtab ${tab === 'hash' ? 'active' : ''}`} onClick={() => setTab('hash')}>SHA-256 & Tìm trùng</button>
        <button type="button" className={`subtab ${tab === 'rename' ? 'active' : ''}`} onClick={() => setTab('rename')}>Xem trước đổi tên</button>
      </div>

      <div className="module-scroll">
        {tab === 'encoding' && (
          <div className="card">
            <div className="form-row">
              <div className="field">
                <label>Từ bảng mã</label>
                <select value={encFrom} onChange={(e) => setEncFrom(e.target.value as VietnameseEncoding)}>
                  <option value="UNICODE">Unicode</option><option value="VNI">VNI-Windows</option><option value="TCVN3">TCVN3 (ABC)</option>
                </select>
              </div>
              <div className="field">
                <label>Sang bảng mã</label>
                <select value={encTo} onChange={(e) => setEncTo(e.target.value as VietnameseEncoding)}>
                  <option value="UNICODE">Unicode</option><option value="VNI">VNI-Windows</option><option value="TCVN3">TCVN3 (ABC)</option>
                </select>
              </div>
            </div>
            <div className="grid-2">
              <div className="field"><label>Văn bản đầu vào</label><textarea rows={5} value={encInput} onChange={(e) => setEncInput(e.target.value)} /></div>
              <div className="field"><label>Kết quả chuyển đổi</label><textarea rows={5} readOnly value={encOutput} /></div>
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <button type="button" className="tool-btn bordered" onClick={() => setEncInput(stripVietnameseDiacritics(encInput))}>Xóa dấu tiếng Việt</button>
              <button type="button" className="tool-btn bordered" onClick={() => setEncInput(normalizeVietnameseName(encInput))}>Chuẩn hóa họ tên (Title Case)</button>
            </div>
          </div>
        )}

        {tab === 'convert' && (
          <div className="card">
            <div className="field" style={{ marginBottom: 8 }}>
              <label>Dữ liệu CSV đầu vào</label>
              <textarea rows={7} value={csvText} onChange={(e) => setCsvText(e.target.value)} style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }} />
            </div>
            <div className="form-row">
              <button type="button" className="tool-btn bordered" onClick={() => downloadText(JSON.stringify(parseCsvToRecords(csvText), null, 2), 'converted.json', 'application/json')}>CSV → JSON</button>
              <button type="button" className="tool-btn bordered" onClick={() => downloadText(recordsToXml(parseCsvToRecords(csvText)), 'converted.xml', 'application/xml')}>CSV → XML</button>
              <button type="button" className="tool-btn bordered" onClick={() => exportRecordsToXlsx(parseCsvToRecords(csvText), 'Data', 'converted.xlsx')}>CSV → Excel (.xlsx)</button>
              <input style={{ width: 140, padding: '4px 8px', border: '1px solid var(--border-strong)', borderRadius: 4 }} value={splitCol} onChange={(e) => setSplitCol(e.target.value)} placeholder="Tên cột tách" />
              <button type="button" className="tool-btn primary" onClick={() => void handleSplitByColumn()}>Tách theo cột → ZIP</button>
            </div>
          </div>
        )}

        {tab === 'qr' && (
          <div className="card" style={{ maxWidth: 520 }}>
            <div className="field" style={{ marginBottom: 8 }}>
              <label>Nội dung/URL/Mã tham chiếu QR</label>
              <input value={qrText} onChange={(e) => setQrText(e.target.value)} />
            </div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
              <button type="button" className="tool-btn primary" onClick={() => void handleGenerateQr()}><QrCode size={13} /> Tạo mã QR</button>
              <button type="button" className="tool-btn bordered" onClick={async () => downloadText(await generateQrSvg(qrText), 'leha-qr.svg', 'image/svg+xml')}>Tải SVG</button>
            </div>
            {qrDataUrl && <img src={qrDataUrl} alt="QR Code" style={{ width: 220, height: 220, border: '1px solid var(--border)', borderRadius: 6 }} />}
          </div>
        )}

        {tab === 'hash' && (
          <div className="card">
            <input ref={hashRef} type="file" multiple hidden onChange={(e) => { if (e.target.files) void handleHashFiles(e.target.files); e.target.value = ''; }} />
            <div style={{ marginBottom: 10 }}>
              <button type="button" className="tool-btn primary" onClick={() => hashRef.current?.click()}><Hash size={13} /> Chọn nhiều tệp để kiểm tra SHA-256 & trùng</button>
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Tệp</th><th className="num">Kích thước</th><th>SHA-256</th><th>Trạng thái</th></tr></thead>
                <tbody>
                  {hashResults.map((h, i) => (
                    <tr key={i}>
                      <td>{h.name}</td>
                      <td className="num">{h.size.toLocaleString('vi-VN')} B</td>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>{h.sha256}</td>
                      <td>{h.duplicate ? <span className="tag err">Trùng nội dung</span> : <span className="tag ok">Duy nhất</span>}</td>
                    </tr>
                  ))}
                  {hashResults.length === 0 && <tr><td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>Chọn tệp để tính mã băm SHA-256 cục bộ.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'rename' && (
          <div className="card">
            <div className="form-row">
              <div className="field"><label>Tiền tố (Prefix)</label><input value={prefix} onChange={(e) => setPrefix(e.target.value)} /></div>
              <label style={{ display: 'flex', gap: 5, alignItems: 'center', fontSize: 12 }}><input type="checkbox" checked={slugify} onChange={(e) => setSlugify(e.target.checked)} /> Bỏ dấu (slug)</label>
              <label style={{ display: 'flex', gap: 5, alignItems: 'center', fontSize: 12 }}><input type="checkbox" checked={addSeq} onChange={(e) => setAddSeq(e.target.checked)} /> Đánh số thứ tự</label>
            </div>
            <div className="field" style={{ marginBottom: 10 }}>
              <label>Danh sách tên file gốc (mỗi dòng 1 tên)</label>
              <textarea rows={4} value={renameNames} onChange={(e) => setRenameNames(e.target.value)} />
            </div>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Tên gốc</th><th><RefreshCw size={11} /> Tên sau khi chuẩn hóa</th></tr></thead>
                <tbody>
                  {renamePreview.map((item, i) => (
                    <tr key={i}><td>{item.original}</td><td><strong>{item.renamed}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 8 }}>
              <button type="button" className="tool-btn bordered" onClick={() => downloadText(JSON.stringify(renamePreview, null, 2), 'rename-manifest.json', 'application/json')}>
                <Download size={13} /> Xuất bảng ánh xạ JSON (an toàn/hoàn tác)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
