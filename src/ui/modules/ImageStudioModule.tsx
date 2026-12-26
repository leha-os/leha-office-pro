// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import { Upload, Download, Eraser, Sun } from 'lucide-react';
import { downloadBlob, imagesToPdf } from '@infrastructure/fileAdapters';
import { useAppStore } from '@application/appStore';

import { ImageBatchTool } from './ImageBatchTool';

export function ImageStudioModule({ action }: { action?: string } = {}) {
  return <><div className="module-page" hidden={action === 'batch'}><ImageEditor action={action} /></div>
    {action === 'batch' && <ImageBatchTool />}</>;
}

function ImageEditor({ action }: { action?: string }) {
  const showToast = useAppStore((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [imgObj, setImgObj] = useState<HTMLImageElement | null>(null);
  const [fileName, setFileName] = useState('image');
  const [rotateDeg, setRotateDeg] = useState(0);
  const [removeBg, setRemoveBg] = useState(false);
  const [bgThreshold, setBgThreshold] = useState(215);
  const [whitenScan, setWhitenScan] = useState(false);
  const [contrast, setContrast] = useState(1.0);
  const [maxWidth, setMaxWidth] = useState(1600);
  useEffect(() => {
    if (action === 'background' || action === 'whiten' || action === 'adjust') {
      setRemoveBg(action === 'background');
      setWhitenScan(action === 'whiten');
    }
  }, [action]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imgObj) return;
    const scale = imgObj.width > maxWidth ? maxWidth / imgObj.width : 1;
    const w = Math.round(imgObj.width * scale);
    const h = Math.round(imgObj.height * scale);
    const rotated = rotateDeg === 90 || rotateDeg === 270;
    canvas.width = rotated ? h : w;
    canvas.height = rotated ? w : h;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotateDeg * Math.PI) / 180);
    ctx.drawImage(imgObj, -w / 2, -h / 2, w, h);
    ctx.restore();

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];

      if (contrast !== 1.0) {
        r = Math.min(255, Math.max(0, (r - 128) * contrast + 128));
        g = Math.min(255, Math.max(0, (g - 128) * contrast + 128));
        b = Math.min(255, Math.max(0, (b - 128) * contrast + 128));
      }

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (whitenScan) {
        const gray = lum > 175 ? 255 : lum < 90 ? lum * 0.6 : lum;
        r = gray;
        g = gray;
        b = gray;
      }

      if (removeBg && lum >= bgThreshold) {
        d[i + 3] = 0;
      }

      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }

    ctx.putImageData(imageData, 0, 0);
  }, [imgObj, rotateDeg, removeBg, bgThreshold, whitenScan, contrast, maxWidth]);

  function handleLoad(file: File) {
    setFileName(file.name.replace(/\.[^.]+$/, ''));
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => setImgObj(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  function handleExportPng() {
    canvasRef.current?.toBlob((blob) => {
      if (!blob) return;
      downloadBlob(blob, `${fileName}_clean.png`);
      showToast('Đã xuất PNG sạch (đã loại bỏ metadata EXIF).');
    }, 'image/png');
  }

  async function handleExportPdf() {
    canvasRef.current?.toBlob(async (blob) => {
      if (!blob) return;
      const pdfBytes = await imagesToPdf([{ name: `${fileName}.png`, bytes: await blob.arrayBuffer(), mime: 'image/png' }]);
      downloadBlob(new Blob([pdfBytes as BlobPart], { type: 'application/pdf' }), `${fileName}_scan.pdf`);
      showToast('Đã xuất tài liệu scan sang PDF.');
    }, 'image/png');
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Ảnh & Scan Studio (Offline)</h1>
          <p className="module-subtitle">Tách nền chữ ký/con dấu sang PNG trong suốt · Làm trắng nền tài liệu chụp · Xóa metadata nhạy cảm</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) handleLoad(f); e.target.value = ''; }} />
          <button type="button" className="tool-btn primary" onClick={() => fileRef.current?.click()}><Upload size={13} /> Chọn ảnh</button>
          <button data-launch-target="export" type="button" className="tool-btn bordered" disabled={!imgObj} onClick={handleExportPng}><Download size={13} /> Xuất PNG sạch</button>
          <button type="button" className="tool-btn bordered" disabled={!imgObj} onClick={() => void handleExportPdf()}>Xuất PDF</button>
        </div>
      </div>

      <div className="module-scroll">
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card">
            <h2 className="card-title">Điều chỉnh ảnh</h2>
            <div className="form-row">
              <div className="field">
                <label>Góc xoay</label>
                <select value={rotateDeg} onChange={(e) => setRotateDeg(Number(e.target.value))}>
                  <option value={0}>0°</option><option value={90}>90°</option><option value={180}>180°</option><option value={270}>270°</option>
                </select>
              </div>
              <div className="field"><label>Chiều rộng tối đa (px)</label><input type="number" value={maxWidth} onChange={(e) => setMaxWidth(Number(e.target.value))} /></div>
            </div>
            <div className="field" style={{ marginBottom: 10 }}>
              <label>Độ tương phản: {contrast.toFixed(2)}</label>
              <input type="range" min={0.6} max={2.0} step={0.05} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} />
            </div>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8, fontSize: 12.5 }}>
              <input type="checkbox" checked={removeBg} onChange={(e) => setRemoveBg(e.target.checked)} />
              <Eraser size={14} /> Tách nền trắng (chữ ký/con dấu → PNG trong suốt)
            </label>
            {removeBg && (
              <div className="field" style={{ marginBottom: 10 }}>
                <label>Ngưỡng tách nền: {bgThreshold}</label>
                <input type="range" min={120} max={250} value={bgThreshold} onChange={(e) => setBgThreshold(Number(e.target.value))} />
              </div>
            )}
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
              <input type="checkbox" checked={whitenScan} onChange={(e) => setWhitenScan(e.target.checked)} />
              <Sun size={14} /> Làm trắng nền & rõ chữ tài liệu chụp
            </label>
          </div>

          <div className="card" style={{ textAlign: 'center', minHeight: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'repeating-conic-gradient(#e2e8f0 0% 25%, #ffffff 0% 50%) 50% / 16px 16px' }}>
            {imgObj ? (
              <canvas ref={canvasRef} style={{ maxWidth: '100%', maxHeight: 420, borderRadius: 4 }} />
            ) : (
              <div style={{ color: '#475569', background: 'rgba(255,255,255,0.9)', padding: '12px 18px', borderRadius: 6, fontSize: 12 }}>
                Chọn ảnh chữ ký, con dấu hoặc hóa đơn chụp để xử lý offline.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
