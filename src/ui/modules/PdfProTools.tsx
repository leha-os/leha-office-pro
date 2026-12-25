// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, RotateCw, Trash2 } from 'lucide-react';
import { downloadBlob } from '@infrastructure/fileAdapters';
import { assemblePdf, cropPdf, flattenPdfFields, imposePdf, overlayPdf, splitPdfIntoZip, type PageEdit, type PAPER } from '@infrastructure/pdfLayout';
import { annotatePdf, selectionBox, type Area, type PdfMark } from '@infrastructure/pdfMarkups';
import { parsePageSequence } from '@infrastructure/pdfWorkbench';

export type PdfSource = { name: string; bytes: ArrayBuffer; pageCount: number };
type PdfTool = 'assemble' | 'layout' | 'markup';
type Run = (work: () => Promise<void>) => Promise<void>;
const outputPdf = (bytes: Uint8Array, name: string) => downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);

export function PdfProTools({ tool, files, selected, busy, run }: { tool: PdfTool; files: PdfSource[]; selected: number; busy: boolean; run: Run }) {
  const active = files[selected];
  if (!active) return <div className="card"><p>Nạp PDF để bắt đầu.</p></div>;
  return tool === 'assemble'
    ? <PdfPageEditor key={selected} files={files} selected={selected} busy={busy} run={run} />
    : tool === 'layout'
      ? <PdfLayoutTools key={selected} file={active} busy={busy} run={run} />
      : <PdfVisualEditor key={selected} file={active} busy={busy} run={run} />;
}

function usePagePreview(file: PdfSource | undefined, page: number, rotation = 0) {
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    setPreview('');
    setError('');
    if (!file) return;
    let alive = true;
    let url = '';
    void import('@infrastructure/pdfViewer').then(({ previewPdfPage }) => previewPdfPage(file.bytes, page, rotation))
      .then((image) => {
        if (!alive) return;
        url = URL.createObjectURL(image);
        setPreview(url);
      }, (err) => { if (alive) setError(err instanceof Error ? err.message : String(err)); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [file, page, rotation]);
  return { preview, error };
}

function PdfPageEditor({ files, selected, busy, run }: { files: PdfSource[]; selected: number; busy: boolean; run: Run }) {
  const active = files[selected];
  const [plan, setPlan] = useState<PageEdit[]>(() => Array.from({ length: active.pageCount }, (_, page) => ({ source: selected, page: page + 1, rotation: 0 })));
  const [cursor, setCursor] = useState(0);
  const [addSource, setAddSource] = useState(selected);
  const [pages, setPages] = useState('');
  const [splitSize, setSplitSize] = useState(5);
  const selectedPage = plan[cursor];
  const view = selectedPage && 'source' in selectedPage ? selectedPage : undefined;
  const { preview, error } = usePagePreview(view ? files[view.source] : undefined, view?.page ?? 1, view?.rotation ?? 0);

  function move(delta: number) {
    const destination = cursor + delta;
    if (!selectedPage || destination < 0 || destination >= plan.length) return;
    const next = [...plan];
    next.splice(cursor, 1);
    next.splice(destination, 0, selectedPage);
    setPlan(next);
    setCursor(destination);
  }
  function insert(rows: PageEdit[]) {
    const at = Math.min(cursor + 1, plan.length);
    setPlan([...plan.slice(0, at), ...rows, ...plan.slice(at)]);
    setCursor(at);
  }

  return <div className="grid-2 pdf-workspace">
    <section className="card">
      <h2 className="card-title">Lắp ghép và sắp xếp trang</h2>
      <div className="form-row">
        <label className="field">Nguồn<select value={addSource} onChange={(e) => setAddSource(Number(e.target.value))}>{files.map((file, i) => <option key={i} value={i}>{file.name}</option>)}</select></label>
        <label className="field">Trang chèn<input placeholder="Tất cả hoặc 1-3, 5" value={pages} onChange={(e) => setPages(e.target.value)} /></label>
        <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => void run(async () => {
          const count = files[addSource].pageCount;
          const range = pages.trim() || (count > 1 ? `1-${count}` : '1');
          insert(parsePageSequence(range, count).map((page) => ({ source: addSource, page: page + 1, rotation: 0 })));
        })}>Chèn trang</button>
        <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => insert([{ blank: true }])}>Chèn trang trắng</button>
      </div>
      <div className="form-row">
        <button className="tool-btn bordered" type="button" disabled={busy || cursor === 0} onClick={() => move(-1)}><ArrowUp size={13} /> Lên</button>
        <button className="tool-btn bordered" type="button" disabled={busy || cursor >= plan.length - 1} onClick={() => move(1)}><ArrowDown size={13} /> Xuống</button>
        <button className="tool-btn bordered" type="button" disabled={busy || !view} onClick={() => {
          if (view) setPlan(plan.map((item, i) => i === cursor ? { ...view, rotation: (view.rotation + 90) % 360 } : item));
        }}><RotateCw size={13} /> Xoay</button>
        <button className="tool-btn bordered" type="button" disabled={busy || !selectedPage} onClick={() => insert([selectedPage])}><Copy size={13} /> Nhân bản</button>
        <button className="tool-btn bordered" type="button" disabled={busy || !selectedPage} onClick={() => {
          setPlan(plan.filter((_, i) => i !== cursor));
          setCursor(Math.max(0, Math.min(cursor, plan.length - 2)));
        }}><Trash2 size={13} /> Bỏ trang</button>
        <button className="tool-btn bordered" type="button" disabled={busy || plan.length < 2} onClick={() => {
          setPlan([...plan].reverse()); setCursor(plan.length - 1 - cursor);
        }}>Đảo thứ tự</button>
      </div>
      <ol className="pdf-page-list">{plan.map((item, index) => <li key={index}>
        <button className={`tool-btn ${index === cursor ? 'primary' : 'bordered'}`} type="button" disabled={busy} onClick={() => setCursor(index)}>
          {'blank' in item ? 'Trang trắng A4' : `${files[item.source].name} · Trang ${item.page}${item.rotation ? ` · ${item.rotation}°` : ''}`}
        </button>
      </li>)}</ol>
      <button className="tool-btn primary" type="button" disabled={busy || !plan.length} onClick={() => void run(async () =>
        outputPdf(await assemblePdf(files.map((file) => ({ bytes: file.bytes, count: file.pageCount })), plan), 'LEHA-Lap-ghep.pdf')
      )}>Xuất {plan.length} trang</button>
      <hr />
      <h3 className="card-title">Tách thành ZIP từ tệp đang chọn</h3>
      <div className="form-row">
        <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => void run(async () =>
          downloadBlob(await splitPdfIntoZip(active.bytes, 'each'), `${active.name}-tung-trang.zip`)
        )}>Từng trang</button>
        <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => void run(async () =>
          downloadBlob(await splitPdfIntoZip(active.bytes, 'odd-even'), `${active.name}-chan-le.zip`)
        )}>Trang chẵn và lẻ</button>
        <label className="field">Trang mỗi phần<input type="number" min={1} value={splitSize} onChange={(e) => setSplitSize(Number(e.target.value))} /></label>
        <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => void run(async () =>
          downloadBlob(await splitPdfIntoZip(active.bytes, splitSize), `${active.name}-tach-phan.zip`)
        )}>Tách theo nhóm</button>
      </div>
    </section>
    <section className="card">
      <h2 className="card-title">Xem trang trong bản ghép</h2>
      {error && <p role="alert">{error}</p>}
      {preview ? <img className="pdf-page-preview" src={preview} alt={`Trang ghép ${cursor + 1}`} /> : <p>{view ? 'Đang tạo bản xem trước…' : 'Trang trắng hoặc chưa chọn trang.'}</p>}
    </section>
  </div>;
}

function PdfLayoutTools({ file, busy, run }: { file: PdfSource; busy: boolean; run: Run }) {
  const [range, setRange] = useState(file.pageCount === 1 ? '1' : `1-${file.pageCount}`);
  const [margins, setMargins] = useState({ top: 0, right: 0, bottom: 0, left: 0 });
  const [paper, setPaper] = useState<keyof typeof PAPER>('A4');
  const [layout, setLayout] = useState<Parameters<typeof imposePdf>[1]>('2');
  const [landscape, setLandscape] = useState(false);
  const [border, setBorder] = useState(false);
  const [overlay, setOverlay] = useState<File>();
  const [opacity, setOpacity] = useState(30);
  const labels = { top: 'Trên', right: 'Phải', bottom: 'Dưới', left: 'Trái' };
  return <div className="grid-2 pdf-workspace">
    <section className="card">
      <h2 className="card-title">Chỉnh khổ giấy và dàn trang in</h2>
      <div className="form-row">
        <label className="field">Khổ giấy<select value={paper} onChange={(e) => setPaper(e.target.value as typeof paper)}>{['A4', 'A3', 'Letter'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="field">Bố cục<select value={layout} onChange={(e) => setLayout(e.target.value as typeof layout)}>
          {([1, 2, 4, 6, 9] as const).map((n) => <option key={n} value={n}>{n} trang mỗi mặt giấy</option>)}
          <option value="booklet">Sách gập hai mặt</option>
        </select></label>
      </div>
      <div className="form-row">
        <label><input type="checkbox" checked={landscape || layout === 'booklet'} disabled={layout === 'booklet'} onChange={(e) => setLandscape(e.target.checked)} /> Giấy ngang</label>
        <label><input type="checkbox" checked={border} onChange={(e) => setBorder(e.target.checked)} /> Viền trang</label>
        <button className="tool-btn primary" type="button" disabled={busy} onClick={() => void run(async () =>
          outputPdf(await imposePdf(file.bytes, layout, paper, landscape, border), `Dan-trang-${file.name}`)
        )}>Xuất PDF dàn trang</button>
      </div>
      <p>{layout === 'booklet' ? 'Thứ tự sách gập. Khi in hai mặt trên giấy ngang, chọn lật cạnh ngắn.' : 'Bố cục mới dùng nội dung trang để in. Tệp xuất được thiết kế cho in và xem.'}</p>
    </section>
    <section className="card">
      <h2 className="card-title">Cắt lề và chồng lớp PDF</h2>
      <label className="field">Áp dụng cho trang<input value={range} onChange={(e) => setRange(e.target.value)} /></label>
      <div className="form-row">
        {(Object.keys(margins) as (keyof typeof margins)[]).map((side) => <label className="field" key={side}>{labels[side]} (mm)<input type="number" min={0} value={margins[side]} onChange={(e) => setMargins({ ...margins, [side]: Number(e.target.value) })} /></label>)}
        <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => void run(async () =>
          outputPdf(await cropPdf(file.bytes, range, margins), `Cat-le-${file.name}`)
        )}>Xuất PDF đã cắt lề</button>
      </div>
      <p>Cắt lề chỉ thay đổi vùng hiển thị. Muốn bỏ nội dung nhạy cảm, dùng Che thông tin trong mục Đánh dấu.</p>
      <div className="form-row">
        <label className="field">PDF chồng lớp (trang đầu)<input type="file" accept=".pdf" onChange={(e) => setOverlay(e.target.files?.[0])} /></label>
        <label className="field">Độ đậm (%)<input type="number" min={1} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /></label>
        <button className="tool-btn bordered" type="button" disabled={busy || !overlay} onClick={() => void run(async () => {
          if (overlay) outputPdf(await overlayPdf(file.bytes, await overlay.arrayBuffer(), range, opacity / 100), `Chong-lop-${file.name}`);
        })}>Chồng lớp</button>
      </div>
      <button className="tool-btn bordered" type="button" disabled={busy} onClick={() => void run(async () =>
        outputPdf(await flattenPdfFields(file.bytes), `Khoa-bieu-mau-${file.name}`)
      )}>Chuyển trường biểu mẫu thành nội dung trang</button>
    </section>
  </div>;
}

function PdfVisualEditor({ file, busy, run }: { file: PdfSource; busy: boolean; run: Run }) {
  const [page, setPage] = useState(1);
  const [kind, setKind] = useState<PdfMark['kind']>('highlight');
  const [text, setText] = useState('');
  const [stamp, setStamp] = useState<Uint8Array>();
  const [marks, setMarks] = useState<PdfMark[]>([]);
  const [start, setStart] = useState<{ x: number; y: number }>();
  const [draft, setDraft] = useState<Area>();
  const { preview, error } = usePagePreview(file, page);
  const redacting = marks.some((mark) => mark.kind === 'redact');
  const conflict = marks.some((mark) => (mark.kind === 'redact') !== (kind === 'redact'));

  function point(e: React.PointerEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    return { x: clamp((e.clientX - rect.left) / rect.width), y: clamp((e.clientY - rect.top) / rect.height) };
  }

  function drawMark(area: Area, color: string, key: string | number) {
    return <span key={key} className="pdf-mark" style={{
      left: `${area.x * 100}%`, top: `${area.y * 100}%`,
      width: `${area.width * 100}%`, height: `${area.height * 100}%`, background: color,
    }} />;
  }

  return <section className="card">
    <h2 className="card-title">Đánh dấu, đóng dấu ảnh và che thông tin</h2>
    <div className="form-row">
      <button className="tool-btn bordered" type="button" disabled={busy || page <= 1} onClick={() => setPage(page - 1)}>Trang trước</button>
      <span>Trang {page}/{file.pageCount}</span>
      <button className="tool-btn bordered" type="button" disabled={busy || page >= file.pageCount} onClick={() => setPage(page + 1)}>Trang sau</button>
      <label className="field">Công cụ<select value={kind} onChange={(e) => setKind(e.target.value as PdfMark['kind'])}>
        <option value="highlight">Tô sáng</option><option value="text">Nhãn chữ tiếng Việt</option><option value="stamp">Ảnh PNG chữ ký hoặc con dấu</option><option value="redact">Che thông tin để chia sẻ</option>
      </select></label>
      {kind === 'text' && <label className="field">Nhãn<input maxLength={120} value={text} onChange={(e) => setText(e.target.value)} /></label>}
      {kind === 'stamp' && <label className="field">Ảnh PNG<input type="file" accept=".png" onChange={(e) => {
        const image = e.target.files?.[0];
        setStamp(undefined);
        if (image) void run(async () => {
          if (image.size > 10 * 1024 * 1024) throw new Error('Dấu ảnh hỗ trợ PNG tối đa 10 MiB.');
          setStamp(new Uint8Array(await image.arrayBuffer()));
        });
      }} /></label>}
    </div>
    <p>{conflict
      ? 'Xuất hoặc xóa nhóm đánh dấu hiện tại trước khi đổi giữa đánh dấu và che thông tin.'
      : kind === 'redact' || redacting
        ? 'Kéo vùng cần che rồi kiểm tra lại. Bản xuất được dựng từ ảnh đã che, văn bản tìm kiếm, biểu mẫu và chữ ký điện tử sẽ mất.'
        : 'Kéo trên trang để khoanh vùng. Bản xuất tạo dấu ảnh hoặc ghi chú trên nội dung PDF.'}</p>
    {error && <p role="alert">{error}</p>}
    {preview && <div className="pdf-mark-canvas" onPointerDown={(e) => {
      if (busy || conflict || (kind === 'text' && !text.trim()) || (kind === 'stamp' && !stamp)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setStart(point(e));
    }} onPointerMove={(e) => { if (start) setDraft(selectionBox(start, point(e))); }}
    onPointerUp={(e) => {
      if (start) {
        const area = selectionBox(start, point(e));
        if (area.width > 0.008 && area.height > 0.008) setMarks((items) => [...items, { ...area, page, kind, text, image: stamp }]);
      }
      setStart(undefined); setDraft(undefined);
    }} onPointerCancel={() => { setStart(undefined); setDraft(undefined); }}>
      <img className="pdf-page-preview" src={preview} alt={`Trang ${page} để đánh dấu`} draggable={false} />
      {marks.map((mark, i) => mark.page === page && drawMark(mark, mark.kind === 'redact' ? '#000' : mark.kind === 'highlight' ? '#ffdc4d65' : '#2d7dd353', i))}
      {draft && drawMark(draft, kind === 'redact' ? '#000' : '#2d7dd353', 'draft')}
    </div>}
    <div className="form-row">
      <span>{marks.length} vùng đã đặt</span>
      <button className="tool-btn bordered" type="button" disabled={busy || !marks.length} onClick={() => setMarks(marks.slice(0, -1))}>Hoàn tác vùng cuối</button>
      <button className="tool-btn bordered" type="button" disabled={busy || !marks.length} onClick={() => setMarks([])}>Xóa vùng đã đặt</button>
      <button className="tool-btn primary" type="button" disabled={busy || !marks.length} onClick={() => {
        if (redacting && !window.confirm('Xuất bản chỉ gồm ảnh đã che để chia sẻ?')) return;
        void run(async () => outputPdf(await annotatePdf(file.bytes, marks), `${redacting ? 'Da-che' : 'Da-danh-dau'}-${file.name}`));
      }}>{redacting ? 'Xuất PDF đã che' : 'Xuất PDF đánh dấu'}</button>
    </div>
  </section>;
}
