// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { Send, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useAppStore } from '@application/appStore';
import { runLocalAssistant, type AssistantReply } from '@domain/ai/localAssistant';

export function AiAssistantModule() {
  const workbook = useAppStore((s) => s.workbook);
  const formulaIssues = useAppStore((s) => s.formulaIssues);
  const invoices = useAppStore((s) => s.invoices);
  const activeDocText = useAppStore((s) => s.activeDocText);
  const aiSettings = useAppStore((s) => s.aiSettings);
  const setAiSettings = useAppStore((s) => s.setAiSettings);

  const [prompt, setPrompt] = useState('');
  const [history, setHistory] = useState<Array<{ q: string; a: AssistantReply }>>([]);

  function handleAsk() {
    if (!prompt.trim()) return;
    const reply = runLocalAssistant(prompt, {
      activeModule: 'ai',
      sheetName: workbook.sheets[0]?.name,
      formulaIssues,
      invoices,
      documentPreview: activeDocText,
    });
    setHistory((prev) => [{ q: prompt, a: reply }, ...prev]);
    setPrompt('');
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Trợ lý thông minh (Local-first AI)</h1>
          <p className="module-subtitle">Mặc định chạy 100% cục bộ — không gửi dữ liệu kế toán, lương hay hợp đồng ra ngoài</p>
        </div>
        <span className="tag ok"><ShieldCheck size={12} style={{ marginRight: 4 }} /> Chế độ Offline mặc định</span>
      </div>

      <div className="module-scroll">
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card">
            <h2 data-launch-target="ask" className="card-title">Hỏi đáp trên dữ liệu đang mở</h2>
            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              <input
                style={{ flex: 1, padding: '6px 10px', border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-surface)' }}
                placeholder="VD: Gợi ý hàm XLOOKUP, kiểm tra lỗi bảng tính, phân tích hóa đơn, giảm trừ gia cảnh..."
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleAsk(); }}
              />
              <button type="button" className="tool-btn primary" onClick={handleAsk}><Send size={13} /> Hỏi</button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 12 }}>
              {['Gợi ý hàm SUMIFS', 'Đọc số thành chữ', 'Kiểm tra lỗi bảng tính', 'Phân tích hóa đơn', 'Giảm trừ gia cảnh 2026', 'Nghị định 30'].map((s) => (
                <button key={s} type="button" className="tool-btn bordered" onClick={() => setPrompt(s)}>{s}</button>
              ))}
            </div>
            {history.map((item, i) => (
              <div key={i} className="card" style={{ background: 'var(--bg-subtle)', marginBottom: 8 }}>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 4 }}>Bạn: {item.q}</div>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{item.a.title}</div>
                <div style={{ fontSize: 12, whiteSpace: 'pre-wrap' }}>{item.a.body}</div>
                {item.a.suggestedFormula && (
                  <pre style={{ marginTop: 6, padding: 6, background: 'var(--bg-surface)', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
                    {item.a.suggestedFormula}
                  </pre>
                )}
              </div>
            ))}
          </div>

          <div className="card">
            <h2 data-launch-target="settings" className="card-title">Cấu hình AI nâng cao (Tùy chọn)</h2>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, marginBottom: 10 }}>
              <input type="checkbox" checked={aiSettings.externalEnabled} onChange={(e) => setAiSettings({ externalEnabled: e.target.checked })} />
              Cho phép cấu hình endpoint AI riêng (Ollama nội bộ/API cá nhân)
            </label>
            <div style={{ fontSize: 11.5, color: 'var(--warning)', display: 'flex', gap: 6, marginBottom: 10 }}>
              <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>API Key chỉ giữ trong bộ nhớ phiên làm việc, không bao giờ ghi ra mã nguồn hay repository. Công thức và phép tính tài chính/thuế/lương luôn chạy bằng engine xác định, không phụ thuộc AI.</span>
            </div>
            <div className="field" style={{ marginBottom: 6 }}>
              <label>Nhà cung cấp</label>
              <select disabled={!aiSettings.externalEnabled} value={aiSettings.provider} onChange={(e) => setAiSettings({ provider: e.target.value as typeof aiSettings.provider })}>
                <option value="ollama">Ollama (Local LAN)</option>
                <option value="openai-compatible">OpenAI-Compatible</option>
                <option value="gemini">Google Gemini</option>
              </select>
            </div>
            <div className="field" style={{ marginBottom: 6 }}>
              <label>Endpoint URL</label>
              <input disabled={!aiSettings.externalEnabled} value={aiSettings.endpoint} onChange={(e) => setAiSettings({ endpoint: e.target.value })} />
            </div>
            <div className="field" style={{ marginBottom: 6 }}>
              <label>Model</label>
              <input disabled={!aiSettings.externalEnabled} value={aiSettings.model} onChange={(e) => setAiSettings({ model: e.target.value })} />
            </div>
            <div className="field">
              <label>API Key (chỉ trong phiên RAM)</label>
              <input type="password" disabled={!aiSettings.externalEnabled} value={aiSettings.apiKeySessionOnly} onChange={(e) => setAiSettings({ apiKeySessionOnly: e.target.value })} placeholder="Không lưu xuống đĩa" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
