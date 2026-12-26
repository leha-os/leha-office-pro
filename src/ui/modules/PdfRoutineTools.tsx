// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { Download, ImagePlus } from 'lucide-react';
import { downloadBlob, downloadText, imagesToPdf } from '@infrastructure/fileAdapters';
import { addPdfAttachments, getPdfInfo, numberPdfPages, rotatePdfPages, setPdfInfo, watermarkPdfPages } from '@infrastructure/pdfExtra';
import { flattenPdfFields, splitPdfIntoZip, splitPdfSpreads } from '@infrastructure/pdfLayout';
import { getPdfFields, removePdfDocumentInfo, savePdfForm, selectPdfPages, type EditablePdfField } from '@infrastructure/pdfWorkbench';
import type { PdfToolId } from './pdfCatalog';
import type { PdfSource } from './PdfProTools';

type Source = PdfSource & { hasSig: boolean; formFields: string[] };
type Run = (task: () => Promise<void>) => Promise<void>;
type Routine = Exclude<PdfToolId, 'ocr' | 'compare' | 'repair' | 'merge' | 'assemble' | 'impose' | 'booklet' | 'crop' | 'overlay' | 'markup' | 'redact'>;
const convertIds = new Set<PdfToolId>(['word', 'excel', 'images', 'text']);
const rangeIds = new Set<PdfToolId>(['split', 'extract', 'rotate', 'halves', 'numbers', 'watermark']);

function output(bytes: Uint8Array, name: string) {
  downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);
}

export function PdfRoutineTools({ tool, file, files, busy, run, notice }: {
  tool: Routine; file?: Source; files: Source[]; busy: boolean; run: Run; notice: (text: string) => void;
}) {
  if (tool === 'from-images') return <ImagesInput busy={busy} run={run} />;
  if (!file) return null;
  if (tool === 'view') return <PdfPreview file={file} busy={busy} run={run} />;
  if (tool === 'form') return <PdfForm file={file} busy={busy} run={run} />;
  if (tool === 'metadata') return <PdfMetadata file={file} busy={busy} run={run} />;
  return <PdfOperations key={tool} tool={tool} file={file} files={files} busy={busy} run={run} notice={notice} />;
}

function ImagesInput({ busy, run }: { busy: boolean; run: Run }) {
  const [images, setImages] = useState<File[]>([]);
  return <section className="card pdf-task-card">
    <label className="field">Ảnh JPEG hoặc PNG<input type="file" multiple accept=".jpg,.jpeg,.png" disabled={busy} onChange={(e) => setImages(Array.from(e.target.files ?? []))} /></label>
    <p>{images.length ? `${images.length} ảnh đã chọn, xuất theo thứ tự trong hộp chọn tệp.` : 'Mỗi ảnh được đưa vào một trang PDF.'}</p>
    <button className="tool-btn primary" type="button" disabled={busy || !images.length} onClick={() => void run(async () => {
      if (images.length > 100 || images.reduce((sum, file) => sum + file.size, 0) > 200 * 1024 * 1024) throw new Error('Chọn tối đa 100 ảnh, tổng dưới 200 MiB.');
      const data = await Promise.all(images.map(async (file) => ({
        name: file.name, bytes: await file.arrayBuffer(), mime: /\.png$/i.test(file.name) ? 'image/png' : 'image/jpeg',
      })));
      output(await imagesToPdf(data), 'LEHA-anh.pdf');
    })}><ImagePlus size={15} /> Tạo PDF</button>
  </section>;
}

function PdfPreview({ file, busy, run }: { file: Source; busy: boolean; run: Run }) {
  const [page, setPage] = useState(1);
  const [shown, setShown] = useState(0);
  const [image, setImage] = useState('');
  const [initializing, setInitializing] = useState(true);
  const [previewError, setPreviewError] = useState('');
  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);
  useEffect(() => {
    let active = true;
    void import('@infrastructure/pdfViewer')
      .then(({ previewPdfPage }) => previewPdfPage(file.bytes, 1))
      .then((preview) => {
        if (active) {
          setImage(URL.createObjectURL(preview));
          setShown(1);
        }
      })
      .catch((error: unknown) => { if (active) setPreviewError(String(error)); })
      .finally(() => { if (active) setInitializing(false); });
    return () => { active = false; };
  }, [file]);
  async function render(next: number) {
    if (!Number.isInteger(next) || next < 1 || next > file.pageCount) throw new Error(`Chọn trang từ 1 đến ${file.pageCount}.`);
    const { previewPdfPage } = await import('@infrastructure/pdfViewer');
    setImage(URL.createObjectURL(await previewPdfPage(file.bytes, next)));
    setPreviewError('');
    setPage(next);
    setShown(next);
  }
  return <section className="card pdf-task-card">
    <div className="form-row">
      <button className="tool-btn bordered" type="button" disabled={busy || shown <= 1} onClick={() => void run(() => render(shown - 1))}>Trang trước</button>
      <label className="field">Trang (1–{file.pageCount})<input type="number" min={1} max={file.pageCount} value={page} onChange={(e) => setPage(Number(e.target.value))} /></label>
      <button className="tool-btn primary" type="button" disabled={busy || initializing} onClick={() => void run(() => render(page))}>Xem trang</button>
      <button className="tool-btn bordered" type="button" disabled={busy || !shown || shown >= file.pageCount} onClick={() => void run(() => render(shown + 1))}>Trang sau</button>
    </div>
    {initializing && <p role="status">Đang nạp trang đầu…</p>}
    {previewError && <p role="alert">{previewError}</p>}
    <p>{file.hasSig ? 'Có dấu hiệu trường chữ ký. Hãy dùng công cụ xác minh chữ ký để kiểm tra hiệu lực.' : 'Không phát hiện dấu hiệu trường chữ ký bằng kiểm tra nhanh.'}</p>
    {image && <img className="pdf-page-preview" src={image} alt={`Trang ${shown}`} />}
  </section>;
}

function PdfMetadata({ file, busy, run }: { file: Source; busy: boolean; run: Run }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof getPdfInfo>>>();
  const labels = { title: 'Tiêu đề', author: 'Tác giả', subject: 'Chủ đề', keywords: 'Từ khóa, cách nhau bằng dấu phẩy' };
  return <section className="card pdf-task-card">
    {info ? <>
      <div className="pdf-field-grid">{(Object.keys(labels) as (keyof typeof labels)[]).map((field) => <label className="field" key={field}>{labels[field]}
        <input value={info[field]} onChange={(e) => setInfo({ ...info, [field]: e.target.value })} />
      </label>)}</div>
      <button className="tool-btn primary" type="button" disabled={busy} onClick={() => void run(async () => output(await setPdfInfo(file.bytes, info), `Thong-tin-${file.name}`))}>Lưu bản sao</button>
    </> : <button className="tool-btn primary" type="button" disabled={busy} onClick={() => void run(async () => setInfo(await getPdfInfo(file.bytes)))}>Đọc thông tin PDF</button>}
  </section>;
}

function PdfForm({ file, busy, run }: { file: Source; busy: boolean; run: Run }) {
  const [fields, setFields] = useState<EditablePdfField[]>();
  const [changes, setChanges] = useState<Record<string, EditablePdfField>>({});
  return <section className="card pdf-task-card">
    {!fields && <button className="tool-btn primary" type="button" disabled={busy} onClick={() => void run(async () => setFields(await getPdfFields(file.bytes)))}>Mở biểu mẫu</button>}
    {fields?.length === 0 && <p>Tệp này không có trường biểu mẫu được hỗ trợ.</p>}
    {fields?.map((original) => {
      const field = Object.hasOwn(changes, original.name) ? changes[original.name] : original;
      const update = (next: EditablePdfField) => setChanges((before) => ({ ...before, [field.name]: next }));
      return <label className="field" key={field.name}>{field.name}
        {field.kind === 'text' && <input value={field.value} onChange={(e) => update({ ...field, value: e.target.value })} />}
        {field.kind === 'check' && <input type="checkbox" checked={field.value} onChange={(e) => update({ ...field, value: e.target.checked })} />}
        {field.kind === 'choice' && <select value={field.value} onChange={(e) => update({ ...field, value: e.target.value })}>
          <option value="">Chưa chọn</option>{field.options.map((option) => <option key={option}>{option}</option>)}
        </select>}
      </label>;
    })}
    {fields && fields.length > 0 && <>
      <p>Trường chữ hiện dùng bộ ký tự của phông chuẩn PDF. Nếu phông báo lỗi với tên có dấu, dùng công cụ Nhãn chữ trong mục Đánh dấu.</p>
      <button className="tool-btn primary" type="button" disabled={busy || !Object.keys(changes).length}
        onClick={() => void run(async () => output(await savePdfForm(file.bytes, Object.values(changes)), `Da-dien-${file.name}`))}>Xuất biểu mẫu</button>
    </>}
  </section>;
}

function PdfOperations({ tool, file, files, busy, run, notice }: {
  tool: Routine; file: Source; files: Source[]; busy: boolean; run: Run; notice: (text: string) => void;
}) {
  const [pages, setPages] = useState(file.pageCount > 1 ? `1-${file.pageCount}` : '1');
  const [format, setFormat] = useState<'range' | 'each' | 'odd-even' | 'groups'>('range');
  const [group, setGroup] = useState(5);
  const [rotation, setRotation] = useState<90 | 180 | 270>(90);
  const [startNumber, setStartNumber] = useState(1);
  const [watermark, setWatermark] = useState('BẢN SAO');
  const [opacity, setOpacity] = useState(22);
  const [quality, setQuality] = useState<'readable' | 'small'>('readable');
  const [batch, setBatch] = useState(false);
  const [attachments, setAttachments] = useState<File[]>([]);
  const [blank, setBlank] = useState<number[]>();
  const stem = file.name.replace(/\.pdf$/i, '');
  const showRange = rangeIds.has(tool) && (tool !== 'split' || format === 'range');

  async function action() {
    const bytes = file.bytes;
    switch (tool) {
      case 'split':
        if (format === 'range') output(await selectPdfPages(bytes, pages), `Tach-${file.name}`);
        else downloadBlob(await splitPdfIntoZip(bytes, format === 'groups' ? group : format), `Tach-${stem}.zip`);
        break;
      case 'extract': output(await selectPdfPages(bytes, pages), `Trich-trang-${file.name}`); break;
      case 'rotate': output(await rotatePdfPages(bytes, pages, rotation), `Xoay-${file.name}`); break;
      case 'halves': output(await splitPdfSpreads(bytes, pages), `Tach-trang-doi-${file.name}`); break;
      case 'numbers': output(await numberPdfPages(bytes, pages, startNumber), `So-trang-${file.name}`); break;
      case 'watermark': output(await watermarkPdfPages(bytes, pages, watermark.trim(), opacity / 100), `Dau-chim-${file.name}`); break;
      case 'flatten': output(await flattenPdfFields(bytes), `Bieu-mau-co-dinh-${file.name}`); break;
      case 'clean': output(await removePdfDocumentInfo(bytes), `Bo-metadata-${file.name}`); break;
      case 'word': downloadBlob(await (await import('@infrastructure/pdfToWord')).exportPdfTextToWord(bytes), `${stem}.docx`); break;
      case 'excel': downloadBlob(await (await import('@infrastructure/pdfToExcel')).exportPdfRowsToExcel(bytes), `${stem}.xlsx`); break;
      case 'images': downloadBlob(await (await import('@infrastructure/pdfViewer')).downloadPdfImages(bytes), `${stem}-JPG.zip`); break;
      case 'text': downloadText(await (await import('@infrastructure/pdfViewer')).readPdfText(bytes), `${stem}.txt`); break;
      case 'attachments':
        if (attachments.length) output(await addPdfAttachments(bytes, attachments), `Dinh-kem-${file.name}`);
        else downloadBlob(await (await import('@infrastructure/pdfViewer')).exportPdfAttachments(bytes), `${stem}-dinh-kem.zip`);
        break;
      case 'blanks': {
        if (!blank) {
          setBlank(await (await import('@infrastructure/pdfViewer')).findBlankPdfPages(bytes));
          return;
        }
        const keep = Array.from({ length: file.pageCount }, (_, i) => i + 1).filter((page) => !blank.includes(page));
        if (!keep.length) throw new Error('Tất cả trang đều được đánh dấu là trắng. Giữ ít nhất một trang.');
        output(await selectPdfPages(bytes, keep.join(',')), `Bo-trang-trang-${file.name}`);
        break;
      }
      case 'compress':
      case 'grayscale': {
        const { compressPdfScan } = await import('@infrastructure/pdfViewer');
        const small = quality === 'small';
        if (!batch || tool === 'grayscale') {
          output(await compressPdfScan(bytes, small ? 1200 : 1800, small ? 0.65 : 0.83, tool === 'grayscale'),
            `${tool === 'grayscale' ? 'Thang-xam' : 'Nen'}-${file.name}`);
          break;
        }
        const { default: JSZip } = await import('jszip');
        const zip = new JSZip();
        const report: string[] = [];
        for (const [i, item] of files.entries()) {
          try {
            const result = await compressPdfScan(item.bytes, small ? 1200 : 1800, small ? 0.65 : 0.83);
            zip.file(`${String(i + 1).padStart(3, '0')}-${item.name}`, result);
            report.push(`${item.name}: giảm ${Math.round((1 - result.byteLength / item.bytes.byteLength) * 100)}%`);
          } catch (error) {
            report.push(`${item.name}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
        zip.file('Ket-qua.txt', report.join('\r\n'));
        downloadBlob(await zip.generateAsync({ type: 'blob' }), 'LEHA-nen-PDF-theo-lo.zip');
        break;
      }
      default: return;
    }
    notice('Đã tạo tệp để tải về.');
  }

  const disabled = busy || (tool === 'watermark' && (!watermark.trim() || opacity < 1 || opacity > 100))
    || (tool === 'blanks' && Boolean(blank && !blank.length));

  return <section className="card pdf-task-card">
    {tool === 'split' && <label className="field">Cách tách<select value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
      <option value="range">Theo danh sách trang</option><option value="each">Mỗi trang một PDF</option>
      <option value="odd-even">Tệp chẵn và tệp lẻ</option><option value="groups">Chia đều theo nhóm</option>
    </select></label>}
    {tool === 'split' && format === 'groups' && <label className="field">Số trang mỗi phần<input type="number" min={1} value={group} onChange={(e) => setGroup(Number(e.target.value))} /></label>}
    {showRange && <label className="field">Trang áp dụng<input placeholder="Ví dụ 1–3, 5" value={pages} onChange={(e) => setPages(e.target.value)} /></label>}
    {tool === 'rotate' && <label className="field">Góc xoay<select value={rotation} onChange={(e) => setRotation(Number(e.target.value) as typeof rotation)}>
      <option value={90}>90° sang phải</option><option value={180}>180°</option><option value={270}>90° sang trái</option>
    </select></label>}
    {tool === 'numbers' && <label className="field">Số bắt đầu<input type="number" min={0} value={startNumber} onChange={(e) => setStartNumber(Number(e.target.value))} /></label>}
    {tool === 'watermark' && <div className="form-row">
      <label className="field">Nhãn chữ<input maxLength={98} value={watermark} onChange={(e) => setWatermark(e.target.value)} /></label>
      <label className="field">Độ đậm (%)<input type="number" min={1} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /></label>
    </div>}
    {(tool === 'compress' || tool === 'grayscale') && <>
      <label className="field">Chất lượng ảnh<select value={quality} onChange={(e) => setQuality(e.target.value as typeof quality)}>
        <option value="readable">Rõ chữ · 1.800 px</option><option value="small">Nhẹ hơn · 1.200 px</option>
      </select></label>
      {tool === 'compress' && files.length > 1 && <label><input type="checkbox" checked={batch} onChange={(e) => setBatch(e.target.checked)} /> Nén {files.length} tệp đang mở thành một ZIP</label>}
      <p>Trang được dựng lại thành ảnh. Bản xuất bỏ lớp chữ, liên kết, biểu mẫu và chữ ký điện tử.</p>
    </>}
    {tool === 'blanks' && <p role="status">{blank ? blank.length ? `Trang dự kiến bỏ: ${blank.join(', ')}. Soát số trang trước khi xuất.` : 'Không phát hiện trang trắng.' : 'Dò trang gần như trắng hoàn toàn và bỏ qua trang có lớp chữ hoặc chú thích.'}</p>}
    {tool === 'attachments' && <label className="field">Chọn tệp để thêm vào PDF<input type="file" multiple disabled={busy} onChange={(e) => setAttachments(Array.from(e.target.files ?? []))} /></label>}
    {tool === 'word' && <p>Xuất văn bản có sẵn trong PDF thành DOCX. Dùng OCR trước nếu tệp chỉ gồm ảnh scan.</p>}
    {tool === 'excel' && <p>Mỗi trang có chữ thành một sheet. Hãy rà lại cột vì bố cục được suy ra từ vị trí văn bản.</p>}
    {tool === 'clean' && <p>Bỏ thông tin ở cấp tài liệu. Dùng Che thông tin nếu cần xóa dữ liệu nằm trên trang.</p>}
    <button type="button" className="tool-btn primary" disabled={disabled} onClick={() => {
      if ((tool === 'compress' || tool === 'grayscale') && !window.confirm('Tiếp tục tạo bản PDF dạng ảnh?')) return;
      void run(action);
    }}>
      <Download size={16} /> {tool === 'attachments' ? attachments.length ? 'Xuất PDF có đính kèm' : 'Tải ZIP tệp đính kèm'
        : tool === 'blanks' ? blank ? 'Xuất bản đã bỏ trang' : 'Dò trang trắng'
        : convertIds.has(tool) || (tool === 'split' && format !== 'range') || (tool === 'compress' && batch) ? 'Xuất tệp' : 'Xuất PDF'}
    </button>
  </section>;
}
