// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { createZipArchive, downloadBlob } from '@infrastructure/fileAdapters';

const presets = [
  { label: 'Đính kèm email', width: 1280, format: 'image/jpeg', quality: 0.82 },
  { label: 'Ảnh chứng từ rõ chữ', width: 2000, format: 'image/png', quality: 1 },
  { label: 'Ảnh dùng nội bộ', width: 1600, format: 'image/webp', quality: 0.88 },
] as const;

export function ImageBatchTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [preset, setPreset] = useState(0);
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState(false);

  async function convert() {
    const { width, format, quality } = presets[preset];
    const entries: Array<{ path: string; content: Blob }> = [];
    const failed: string[] = [];
    setBusy(true);
    try {
      for (const [index, file] of files.entries()) {
        setProgress(`Đang xử lý ${index + 1}/${files.length}…`);
        try {
          const bitmap = await createImageBitmap(file);
          const canvas = document.createElement('canvas');
          try {
            const scale = Math.min(1, width / Math.max(bitmap.width, bitmap.height));
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('Không khởi tạo được bộ xử lý ảnh.');
            if (format === 'image/jpeg') {
              ctx.fillStyle = '#fff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const content = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format, quality));
            if (content?.type !== format) throw new Error('Định dạng đầu ra chưa được hỗ trợ.');
            const name = file.name.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*\x00-\x1F]/g, '_').slice(0, 120);
            entries.push({ path: `${index + 1}_${name}.${format.split('/')[1]}`, content });
          } finally {
            bitmap.close();
            canvas.width = canvas.height = 0;
          }
        } catch {
          failed.push(file.name);
        }
      }
      if (entries.length) downloadBlob(await createZipArchive(entries), 'LEHA-anh-da-xu-ly.zip');
      setProgress(`Đã xuất ${entries.length}/${files.length} ảnh.${failed.length ? ` Không đọc được ${failed.slice(0, 8).join(', ')}.` : ''}`);
    } catch (error) {
      setProgress(error instanceof Error ? error.message : 'Không thể tạo ZIP.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="module-page">
    <div className="module-scroll"><section className="card">
      <h2 className="card-title">Chuyển đổi ảnh hàng loạt</h2>
      <p>Chọn ảnh JPEG, PNG hoặc WebP. Ảnh xuất được chuẩn hóa kích thước và loại bỏ metadata bằng cách mã hóa lại.</p>
      <div className="form-row">
        <label className="field">Ảnh nguồn
          <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => {
            const selected = Array.from(event.currentTarget.files ?? []);
            if (selected.length > 30 || selected.reduce((sum, file) => sum + file.size, 0) > 150 * 1024 * 1024) {
              setFiles([]);
              setProgress('Mỗi lượt tối đa 30 ảnh và 150 MiB.');
              event.currentTarget.value = '';
              return;
            }
            setFiles(selected);
            setProgress('');
          }} />
        </label>
        <label className="field">Mẫu xử lý
          <select value={preset} disabled={busy} onChange={(event) => setPreset(Number(event.target.value))}>
            {presets.map(({ label, width, format }, index) => <option key={label} value={index}>
              {label} · {width} px · {format.split('/')[1].toUpperCase()}
            </option>)}
          </select>
        </label>
        <button className="tool-btn primary" type="button" disabled={busy || !files.length} onClick={() => void convert()}>Xuất ZIP</button>
      </div>
      <p role="status">{progress}</p>
    </section></div>
  </div>;
}
