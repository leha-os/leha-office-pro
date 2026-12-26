// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useEffect, useState } from 'react';
import { FileDown, Plus, Play, Trash2, Copy, X } from 'lucide-react';
import { downloadBlob, exportDeckToPptx, type DeckSlide } from '@infrastructure/fileAdapters';
import { useAppStore } from '@application/appStore';
import { DECK_TEMPLATES } from '@domain/presentation/templates';
import { toFileSlug } from '@domain/shared/vietnamese';

const THEMES = [
  { id: 'navy', label: 'Executive Navy', primary: '#0F2544', accent: '#1D4ED8', bg: '#FFFFFF', text: '#0F172A' },
  { id: 'teal', label: 'Emerald Finance', primary: '#065F46', accent: '#0D9488', bg: '#F8FAFC', text: '#0F172A' },
  { id: 'slate', label: 'Corporate Slate', primary: '#1E293B', accent: '#0284C7', bg: '#FFFFFF', text: '#1E293B' },
  { id: 'dark', label: 'Dark Boardroom', primary: '#F8FAFC', accent: '#38BDF8', bg: '#0F172A', text: '#E2E8F0' },
];

const INITIAL_SLIDES: DeckSlide[] = [
  {
    id: 's1',
    title: 'Báo cáo quản trị tài chính Quý 4/2026',
    subtitle: 'Tổng hợp kết quả kinh doanh, thuế và nhân sự',
    bullets: ['Doanh thu thuần và biên lợi nhuận gộp theo mảng hoạt động', 'Tình hình khấu trừ và nghĩa vụ thuế GTGT/TNDN', 'Kế hoạch chi phí nhân sự và ngân sách năm 2027'],
    notes: 'Giới thiệu phạm vi số liệu và nhấn mạnh các thay đổi chính sách năm 2027.',
    kpis: [
      { label: 'Kỳ báo cáo', value: 'Q4/2026' },
      { label: 'Thuế GTGT', value: '8% → 10%' },
      { label: 'Trạng thái', value: 'Dự thảo' },
    ],
  },
  {
    id: 's2',
    title: 'Trọng tâm tuân thủ Thuế & Hóa đơn',
    subtitle: 'Rà soát trước kỳ quyết toán năm',
    bullets: ['Kiểm tra điều kiện khấu trừ thanh toán không dùng tiền mặt', 'Loại trừ hóa đơn bị thay thế/bị hủy khỏi bảng kê', 'Đối chiếu chỉ tiêu [43] chuyển kỳ sang [22]'],
    notes: 'Cần xác nhận từ kế toán trưởng trước khi ký nộp tờ khai chính thức.',
  },
];

export function PresentationModule({ action }: { action?: string } = {}) {
  const company = useAppStore((s) => s.activeCompanyId);
  return <DeckEditor key={company} storageKey={`leha-deck-${company}`} action={action} />;
}

function DeckEditor({ storageKey, action }: { storageKey: string; action?: string }) {
  const showToast = useAppStore((s) => s.showToast);
  const [saved] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const deck = raw ? JSON.parse(raw) as { deckTitle: string; themeId: string; slides: DeckSlide[] } : undefined;
      return deck?.slides?.length ? deck : undefined;
    } catch { return undefined; }
  });
  const [deckTitle, setDeckTitle] = useState(saved?.deckTitle ?? 'Báo cáo quản trị');
  const [themeId, setThemeId] = useState(saved?.themeId ?? 'navy');
  const [slides, setSlides] = useState<DeckSlide[]>(saved?.slides ?? INITIAL_SLIDES);
  const [templateIdx, setTemplateIdx] = useState(0);
  const [activeIdx, setActiveIdx] = useState(0);
  const [presenting, setPresenting] = useState(false);
  useEffect(() => { if (action === 'present') setPresenting(true); }, [action]);
  const [elapsedSec, setElapsedSec] = useState(0);

  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const current = slides[activeIdx] ?? slides[0];

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify({ deckTitle, themeId, slides })); }
    catch { showToast('Không thể lưu bản trình chiếu trên máy. Hãy xuất PPTX để giữ bản hiện tại.'); }
  }, [storageKey, deckTitle, themeId, slides, showToast]);

  useEffect(() => {
    if (!presenting) return;
    setElapsedSec(0);
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPresenting(false);
      if (e.key === 'ArrowLeft') setActiveIdx((i) => Math.max(0, i - 1));
      if (e.key === 'ArrowRight') setActiveIdx((i) => Math.min(slides.length - 1, i + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [presenting, slides.length]);

  function updateCurrent(patch: Partial<DeckSlide>) {
    setSlides((prev) => prev.map((s, idx) => (idx === activeIdx ? { ...s, ...patch } : s)));
  }

  async function handleExport() {
    try {
      const blob = await exportDeckToPptx(deckTitle, slides, theme);
      const file = `${toFileSlug(deckTitle) || 'trinh-chieu'}.pptx`;
      downloadBlob(blob, file);
      showToast(`Đã xuất ${file} (${slides.length} slide).`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không thể xuất PPTX.');
    }
  }

  function openTemplate() {
    if (!window.confirm('Dùng mẫu này để thay nội dung đang soạn?')) return;
    const template = DECK_TEMPLATES[templateIdx];
    setDeckTitle(template.name);
    setSlides(template.slides);
    setThemeId(template.theme);
    setActiveIdx(0);
  }

  function moveSlide(offset: number) {
    const next = activeIdx + offset;
    if (next < 0 || next >= slides.length) return;
    const reordered = [...slides];
    reordered.splice(activeIdx, 1);
    reordered.splice(next, 0, current);
    setSlides(reordered);
    setActiveIdx(next);
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Trình chiếu & Báo cáo quản trị (PPTX)</h1>
          <p className="module-subtitle">Xuất file .pptx tương thích Microsoft PowerPoint · Presenter View tích hợp bộ đếm giờ</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <select value={themeId} onChange={(e) => setThemeId(e.target.value)} style={{ height: 28, border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-surface)', padding: '0 6px' }}>
            {THEMES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <button type="button" className="tool-btn bordered" onClick={() => setPresenting(true)}><Play size={13} /> Trình chiếu</button>
          <button type="button" className="tool-btn primary" onClick={() => void handleExport()}><FileDown size={13} /> Xuất PPTX</button>
        </div>
      </div>

      <div className="form-row" style={{ padding: '8px 12px', margin: 0 }}>
        <div className="field"><label htmlFor="deck-template">Thư viện mẫu trình chiếu</label>
          <select data-launch-target="templates" id="deck-template" value={templateIdx} onChange={(e) => setTemplateIdx(Number(e.target.value))}>
            {DECK_TEMPLATES.map((item, i) => <option key={item.name} value={i}>{item.name} · {item.slides.length} slide</option>)}
          </select>
        </div>
        <button type="button" className="tool-btn bordered" onClick={openTemplate}>Dùng mẫu</button>
      </div>

      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {/* Slide List */}
        <div style={{ width: 200, borderRight: '1px solid var(--border)', padding: 10, overflowY: 'auto', background: 'var(--bg-subtle)' }}>
          <button
            type="button"
            className="tool-btn primary"
            style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }}
            onClick={() => {
              const s: DeckSlide = { id: `s-${Date.now()}`, title: `Slide ${slides.length + 1}`, subtitle: '', bullets: ['Nội dung chính...'], notes: '' };
              setSlides([...slides, s]);
              setActiveIdx(slides.length);
            }}
          >
            <Plus size={13} /> Thêm Slide
          </button>
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              style={{
                width: '100%',
                textAlign: 'left',
                padding: 8,
                marginBottom: 6,
                borderRadius: 6,
                border: idx === activeIdx ? '2px solid var(--brand-blue)' : '1px solid var(--border)',
                background: theme.bg,
                color: theme.text,
                fontSize: 11,
              }}
            >
              <div style={{ opacity: 0.65, fontSize: 10 }}>Slide {idx + 1}</div>
              <div style={{ fontWeight: 600, marginTop: 2 }}>{s.title || '(Trống)'}</div>
            </button>
          ))}
        </div>

        {/* Canvas + Editor */}
        <div className="module-scroll" style={{ flex: 1 }}>
          <div className="card" style={{ background: theme.bg, color: theme.text, borderTop: `5px solid ${theme.accent}`, padding: 24, marginBottom: 14 }}>
            <h2 style={{ margin: 0, color: theme.primary, fontSize: 22 }}>{current.title}</h2>
            {current.subtitle && <p style={{ margin: '6px 0 14px', opacity: 0.72 }}>{current.subtitle}</p>}
            {current.kpis?.length ? (
              <div className="grid-3" style={{ marginBottom: 14 }}>
                {current.kpis.map((k, i) => (
                  <div key={i} style={{ background: themeId === 'dark' ? '#1E293B' : '#F1F5F9', padding: 12, borderRadius: 6 }}>
                    <div style={{ fontSize: 20, fontWeight: 700, color: theme.primary }}>{k.value}</div>
                    <div style={{ fontSize: 11.5, opacity: 0.75 }}>{k.label}</div>
                  </div>
                ))}
              </div>
            ) : null}
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.7 }}>
              {current.bullets.map((b, i) => <li key={i}>{b}</li>)}
            </ul>
          </div>

          <div className="card">
            <div className="form-row">
              <div className="field"><label>Tên file PPTX</label><input value={deckTitle} onChange={(e) => setDeckTitle(e.target.value)} /></div>
              <div className="field"><label>Tiêu đề slide</label><input value={current.title} onChange={(e) => updateCurrent({ title: e.target.value })} /></div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className="tool-btn bordered" disabled={activeIdx === 0} onClick={() => moveSlide(-1)}>Lên</button>
                <button type="button" className="tool-btn bordered" disabled={activeIdx === slides.length - 1} onClick={() => moveSlide(1)}>Xuống</button>
                <button type="button" className="tool-btn bordered" title="Nhân bản" onClick={() => setSlides([...slides, { ...current, id: `s-${Date.now()}` }])}><Copy size={13} /></button>
                <button
                  type="button"
                  className="tool-btn bordered"
                  title="Xóa"
                  disabled={slides.length <= 1}
                  onClick={() => {
                    const next = slides.filter((_, i) => i !== activeIdx);
                    setSlides(next);
                    setActiveIdx(Math.max(0, activeIdx - 1));
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
            <div className="field" style={{ marginBottom: 8 }}><label>Phụ đề</label><input value={current.subtitle ?? ''} onChange={(e) => updateCurrent({ subtitle: e.target.value })} /></div>
            <div className="field" style={{ marginBottom: 8 }}>
              <label>Nội dung gạch đầu dòng (mỗi dòng 1 ý)</label>
              <textarea rows={4} value={current.bullets.join('\n')} onChange={(e) => updateCurrent({ bullets: e.target.value.split('\n') })} />
            </div>
            <div className="field"><label>Ghi chú thuyết trình (Speaker Notes)</label><textarea rows={2} value={current.notes} onChange={(e) => updateCurrent({ notes: e.target.value })} /></div>
          </div>
        </div>
      </div>

      {presenting && (
        <div style={{ position: 'fixed', inset: 0, background: theme.bg, color: theme.text, zIndex: 1000, display: 'flex', flexDirection: 'column', padding: 36 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <span style={{ opacity: 0.7, fontSize: 13 }}>
              Slide {activeIdx + 1}/{slides.length} · Thời gian: {Math.floor(elapsedSec / 60)}:{String(elapsedSec % 60).padStart(2, '0')}
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="tool-btn bordered" disabled={activeIdx === 0} onClick={() => setActiveIdx((i) => i - 1)}>Trước</button>
              <button type="button" className="tool-btn bordered" disabled={activeIdx === slides.length - 1} onClick={() => setActiveIdx((i) => i + 1)}>Tiếp</button>
              <button type="button" className="tool-btn primary" onClick={() => setPresenting(false)}><X size={14} /> Thoát</button>
            </div>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', maxWidth: 980, margin: '0 auto', width: '100%' }}>
            <h1 style={{ fontSize: 38, color: theme.primary, margin: '0 0 10px' }}>{current.title}</h1>
            {current.subtitle && <p style={{ fontSize: 20, opacity: 0.75, margin: '0 0 24px' }}>{current.subtitle}</p>}
            <ul style={{ fontSize: 22, lineHeight: 1.8 }}>
              {current.bullets.map((b, i) => <li key={i}>{b}</li>)}
            </ul>
          </div>
          {current.notes && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, fontSize: 12.5, opacity: 0.8 }}>
              <strong>Ghi chú:</strong> {current.notes}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
