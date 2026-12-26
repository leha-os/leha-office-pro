// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { Plus, Trash2, CheckSquare, Clipboard, Calculator } from 'lucide-react';
import { useAppStore } from '@application/appStore';
import { formatVnd } from '@domain/shared/types';
import { evaluateExpression } from '@domain/spreadsheet/formulaEngine';

export function ProductivityModule() {
  const notes = useAppStore((s) => s.notes);
  const addNote = useAppStore((s) => s.addNote);
  const deleteNote = useAppStore((s) => s.deleteNote);
  const tasks = useAppStore((s) => s.tasks);
  const addTask = useAppStore((s) => s.addTask);
  const toggleTask = useAppStore((s) => s.toggleTask);
  const deleteTask = useAppStore((s) => s.deleteTask);
  const clipboardHistory = useAppStore((s) => s.clipboardHistory);
  const pushClipboard = useAppStore((s) => s.pushClipboard);
  const workbook = useAppStore((s) => s.workbook);

  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('2027-01-20');
  const [clipDraft, setClipDraft] = useState('');
  const [calcExpr, setCalcExpr] = useState('(15500000 + 6200000) * 12');
  const [pickedColor, setPickedColor] = useState('#1D4ED8');

  let calcResult = '';
  try {
    const val = evaluateExpression(calcExpr, {
      workbook,
      currentSheetName: workbook.sheets[0].name,
      visiting: new Set(),
      cache: new Map(),
      issues: [],
    });
    calcResult = typeof val === 'number' ? formatVnd(val) : String(val);
  } catch {
    calcResult = 'Biểu thức chưa hợp lệ';
  }

  return (
    <div className="module-page">
      <div className="module-header">
        <div>
          <h1 className="module-title">Tiện ích Desktop & Năng suất</h1>
          <p className="module-subtitle">Ghi chú nhanh · Nhắc việc · Lịch sử Clipboard chủ động · Máy tính công thức · Chọn màu · Phím tắt</p>
        </div>
      </div>

      <div className="module-scroll">
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="card">
            <h2 data-launch-target="notes" className="card-title">Ghi chú nhanh</h2>
            <div className="field" style={{ marginBottom: 6 }}><input value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} placeholder="Tiêu đề ghi chú..." /></div>
            <div className="field" style={{ marginBottom: 6 }}><textarea rows={2} value={noteBody} onChange={(e) => setNoteBody(e.target.value)} placeholder="Nội dung..." /></div>
            <button type="button" className="tool-btn primary" style={{ marginBottom: 10 }} onClick={() => { if (noteTitle.trim()) { addNote(noteTitle, noteBody); setNoteTitle(''); setNoteBody(''); } }}>
              <Plus size={13} /> Lưu ghi chú
            </button>
            {notes.map((n) => (
              <div key={n.id} style={{ padding: 8, background: 'var(--bg-subtle)', borderRadius: 4, marginBottom: 6, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div><strong>{n.title}</strong><div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{n.content}</div></div>
                <button type="button" className="tool-btn" onClick={() => deleteNote(n.id)}><Trash2 size={13} /></button>
              </div>
            ))}
          </div>

          <div className="card">
            <h2 data-launch-target="tasks" className="card-title"><CheckSquare size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Nhắc việc & Hạn công việc</h2>
            <div className="form-row">
              <div className="field"><input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Tên công việc..." /></div>
              <div className="field" style={{ maxWidth: 140 }}><input type="date" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} /></div>
              <button type="button" className="tool-btn primary" onClick={() => { if (taskTitle.trim()) { addTask(taskTitle, taskDue); setTaskTitle(''); } }}>Thêm</button>
            </div>
            {tasks.map((t) => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, fontSize: 12 }}>
                <input type="checkbox" checked={t.done} onChange={() => toggleTask(t.id)} />
                <span style={{ textDecoration: t.done ? 'line-through' : 'none', flex: 1 }}>{t.title}</span>
                <span className="tag info">{t.dueDate}</span>
                <button type="button" className="tool-btn" onClick={() => deleteTask(t.id)}><Trash2 size={12} /></button>
              </div>
            ))}
          </div>

          <div className="card">
            <h2 data-launch-target="calculator" className="card-title"><Calculator size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Máy tính công thức & Chọn màu</h2>
            <div className="field" style={{ marginBottom: 6 }}>
              <label>Biểu thức (hỗ trợ cả hàm Excel như PMT, VAT_FROM_NET...)</label>
              <input value={calcExpr} onChange={(e) => setCalcExpr(e.target.value)} style={{ fontFamily: 'var(--font-mono)' }} />
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--brand-blue)', marginBottom: 12 }}>{calcResult}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <input type="color" value={pickedColor} onChange={(e) => setPickedColor(e.target.value)} />
              <code>{pickedColor.toUpperCase()}</code>
            </div>
          </div>

          <div className="card">
            <h2 data-launch-target="clipboard" className="card-title"><Clipboard size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} /> Clipboard History & Phím tắt</h2>
            <div className="form-row">
              <div className="field"><input value={clipDraft} onChange={(e) => setClipDraft(e.target.value)} placeholder="Lưu nhanh đoạn văn bản..." /></div>
              <button type="button" className="tool-btn bordered" onClick={() => { pushClipboard(clipDraft); setClipDraft(''); }}>Lưu</button>
            </div>
            <div style={{ maxHeight: 110, overflowY: 'auto', marginBottom: 8 }}>
              {clipboardHistory.map((c, i) => (
                <div key={i} style={{ fontSize: 11.5, padding: '3px 6px', borderBottom: '1px solid var(--border)' }}>{c}</div>
              ))}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Phím tắt: <code>Ctrl+K</code> Tìm chức năng · <code>F2</code> Sửa ô · <code>Ctrl+Z/Ctrl+Y</code> Hoàn tác/Làm lại bảng tính.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
