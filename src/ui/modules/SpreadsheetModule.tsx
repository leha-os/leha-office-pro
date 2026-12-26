// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Italic,
  Underline,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Lock,
  Unlock,
  Upload,
  Download,
  Undo2,
  Redo2,
  Printer,
  Plus,
  Trash2,
  AlertTriangle,
  GitCompare,
  BarChart3,
  SearchCheck,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useAppStore } from '@application/appStore';
import {
  colIndexToLetter,
  expandRangeAddresses,
  toCellAddress,
  type CellFormatKind,
  type FormulaScalar,
} from '@domain/spreadsheet/types';
import {
  buildPivotSummary,
  diffSheets,
  evaluateConditionalStyle,
  scanSheetAnomalies,
  type PivotAggregation,
} from '@domain/spreadsheet/analytics';
import { SUPPORTED_FORMULA_NAMES } from '@domain/spreadsheet/formulaEngine';
import { appendTemplateSheet, SHEET_TEMPLATE_NAMES } from '@domain/spreadsheet/templates';
import { extractFilteredRows, replaceSheetText, searchSheet } from '@domain/spreadsheet/workbench';
import { convertVietnameseEncoding, type VietnameseEncoding } from '@domain/shared/vietnamese';
import { formatVnd } from '@domain/shared/types';
import {
  downloadBlob,
  exportWorkbookToBuffer,
  importSpreadsheetBuffer,
} from '@infrastructure/fileAdapters';

type RibbonTab = 'home' | 'insert' | 'data' | 'formulas' | 'review' | 'view';
type SidePanel = 'none' | 'pivot' | 'diff' | 'audit' | 'anomalies' | 'functions' | 'clean' | 'workbench';
const SpreadsheetCompare = lazy(() => import('./ScanReviewModule').then((module) => ({ default: module.CompareTwoFiles })));

export function SpreadsheetModule({ action, launchFile }: { action?: string; launchFile?: File } = {}) {
  const workbook = useAppStore((s) => s.workbook);
  const computedValues = useAppStore((s) => s.computedValues);
  const formulaIssues = useAppStore((s) => s.formulaIssues);
  const setWorkbook = useAppStore((s) => s.setWorkbook);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const updateCell = useAppStore((s) => s.updateCell);
  const addSheet = useAppStore((s) => s.addSheet);
  const deleteSheet = useAppStore((s) => s.deleteSheet);
  const toggleSheetProtect = useAppStore((s) => s.toggleSheetProtect);
  const setSheetFreeze = useAppStore((s) => s.setSheetFreeze);
  const undoWorkbook = useAppStore((s) => s.undoWorkbook);
  const redoWorkbook = useAppStore((s) => s.redoWorkbook);
  const showToast = useAppStore((s) => s.showToast);
  const logAction = useAppStore((s) => s.logAction);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ribbonTab, setRibbonTab] = useState<RibbonTab>('home');
  const [sidePanel, setSidePanel] = useState<SidePanel>('none');
  const [selected, setSelected] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [editing, setEditing] = useState(false);
  const [draftValue, setDraftValue] = useState('');
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; row: number; col: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileCompare, setFileCompare] = useState(false);
  useEffect(() => {
    if (!action) return;
    const routes: Record<string, [RibbonTab, SidePanel]> = {
      edit: ['home', 'none'], templates: ['home', 'none'], find: ['data', 'workbench'], pivot: ['insert', 'pivot'],
      clean: ['data', 'clean'], audit: ['review', 'audit'], compare: ['review', 'none'],
    };
    const route = routes[action];
    if (route) {
      setRibbonTab(route[0]);
      setSidePanel(route[1]);
      setFileCompare(action === 'compare');
    }
  }, [action]);
  const [needle, setNeedle] = useState('');
  const [substitute, setSubstitute] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [filterCol, setFilterCol] = useState(0);
  const [filterText, setFilterText] = useState('');
  const [filterExact, setFilterExact] = useState(false);

  // Side panel controls
  const [pivotRowCol, setPivotRowCol] = useState(2);
  const [pivotValCol, setPivotValCol] = useState(7);
  const [pivotAgg, setPivotAgg] = useState<PivotAggregation>('sum');
  const [diffTargetId, setDiffTargetId] = useState<string>(workbook.sheets[1]?.id ?? workbook.sheets[0].id);
  const [anomalyCol, setAnomalyCol] = useState(1);
  const [anomalyMode, setAnomalyMode] = useState<'duplicate' | 'missing' | 'mst' | 'cccd' | 'number'>('mst');
  const [encFrom, setEncFrom] = useState<VietnameseEncoding>('TCVN3');
  const [encTo, setEncTo] = useState<VietnameseEncoding>('UNICODE');

  const sheet = workbook.sheets.find((s) => s.id === workbook.activeSheetId) ?? workbook.sheets[0];
  const sheetValues = computedValues[sheet.name] ?? {};
  const activeAddress = toCellAddress(selected.row, selected.col);
  const activeCell = sheet.cells[activeAddress];
  const formulaBarVal = editing ? draftValue : (activeCell?.raw ?? '');
  const matches = useMemo(() => sidePanel === 'workbench' ? searchSheet(sheet, needle, matchCase) : [], [sidePanel, sheet, needle, matchCase]);

  function handleReplaceText() {
    try {
      const result = replaceSheetText(sheet, needle, substitute, matchCase);
      if (!result.replaced) { showToast('Không có ô văn bản cần thay.'); return; }
      setWorkbook({ ...workbook, updatedAt: new Date().toISOString(), sheets: workbook.sheets.map((item) => item.id === sheet.id ? result.sheet : item) });
      setEditing(false);
      showToast(`Đã thay nội dung trong ${result.replaced} ô. Có thể hoàn tác bằng Ctrl+Z.`);
    } catch (error) { showToast(error instanceof Error ? error.message : String(error)); }
  }

  function handleExtractRows() {
    try {
      const result = extractFilteredRows(workbook, sheet, sheetValues, filterCol, filterText, filterExact);
      setWorkbook(result.workbook);
      setSelected({ row: 0, col: 0 });
      setEditing(false);
      showToast(`Đã tạo sheet kết quả với ${result.count} dòng.`);
    } catch (error) { showToast(error instanceof Error ? error.message : String(error)); }
  }

  // Precompute conditional duplicate sets
  const dupSets = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const rule of sheet.conditionalRules) {
      if (rule.type !== 'duplicate') continue;
      const seen = new Set<string>();
      const dups = new Set<string>();
      for (const addr of expandRangeAddresses(rule.range)) {
        const v = String(sheetValues[addr] ?? sheet.cells[addr]?.raw ?? '').toLowerCase();
        if (!v) continue;
        if (seen.has(v)) dups.add(v);
        seen.add(v);
      }
      map.set(rule.id, dups);
    }
    return map;
  }, [sheet.conditionalRules, sheet.cells, sheetValues]);

  const pivotRows = useMemo(
    () => (sidePanel === 'pivot' ? buildPivotSummary(sheet, sheetValues, pivotRowCol, pivotValCol, pivotAgg) : []),
    [sidePanel, sheet, sheetValues, pivotRowCol, pivotValCol, pivotAgg]
  );

  const diffTarget = workbook.sheets.find((s) => s.id === diffTargetId) ?? sheet;
  const diffs = useMemo(
    () => (sidePanel === 'diff' ? diffSheets(sheet, diffTarget) : []),
    [sidePanel, sheet, diffTarget]
  );

  const anomalies = useMemo(
    () => (sidePanel === 'anomalies' ? scanSheetAnomalies(sheet, sheetValues, { checkColIndex: anomalyCol, mode: anomalyMode }) : []),
    [sidePanel, sheet, sheetValues, anomalyCol, anomalyMode]
  );

  function selectCell(row: number, col: number) {
    if (editing) commitEdit();
    setSelected({ row, col });
    setContextMenu(null);
  }

  function startEdit(row: number, col: number, initial?: string) {
    const addr = toCellAddress(row, col);
    setSelected({ row, col });
    setDraftValue(initial ?? sheet.cells[addr]?.raw ?? '');
    setEditing(true);
  }

  function commitEdit() {
    if (!editing) return;
    updateCell(sheet.id, activeAddress, { raw: draftValue });
    setEditing(false);
  }

  function formatDisplay(val: FormulaScalar, format?: CellFormatKind, decimals = 0): string {
    if (val === null || val === undefined || val === '') return '';
    if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
    if (typeof val === 'string') return val;
    if (format === 'currency') return formatVnd(val, false);
    if (format === 'percent') return `${(val * 100).toFixed(decimals)}%`;
    if (format === 'number') {
      return new Intl.NumberFormat('vi-VN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(val);
    }
    return Number.isInteger(val) ? new Intl.NumberFormat('vi-VN').format(val) : String(Math.round(val * 10000) / 10000);
  }

  useEffect(() => {
    if (launchFile) void handleImportFile(launchFile);
  }, [launchFile]);

  async function handleImportFile(file: File) {
    try {
      const buf = await file.arrayBuffer();
      const imported = importSpreadsheetBuffer(buf, file.name);
      setWorkbook(imported, true);
      logAction('spreadsheet', 'import', `Imported ${file.name} (${imported.sheets.length} sheet(s)).`);
      showToast(`Đã mở ${file.name} (${imported.sheets.length} sheet).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi đọc file bảng tính.');
    }
  }

  function handleExport(format: 'xlsx' | 'xls' | 'ods' | 'csv') {
    const bytes = exportWorkbookToBuffer(workbook, computedValues, format);
    const mimeMap = {
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      xls: 'application/vnd.ms-excel',
      ods: 'application/vnd.oasis.opendocument.spreadsheet',
      csv: 'text/csv;charset=utf-8',
    };
    downloadBlob(new Blob([bytes as BlobPart], { type: mimeMap[format] }), `${workbook.title}.${format}`);
    logAction('spreadsheet', 'export', `Exported ${workbook.title}.${format}`);
    showToast(`Đã xuất ${workbook.title}.${format}`);
  }

  function handleCleanActiveColumn() {
    const nextCells = { ...sheet.cells };
    let count = 0;
    for (let r = 1; r < sheet.rows; r++) {
      const addr = toCellAddress(r, selected.col);
      const cell = nextCells[addr];
      if (!cell || !cell.raw || cell.raw.startsWith('=')) continue;
      const converted = convertVietnameseEncoding(cell.raw.trim().replace(/\s+/g, ' '), encFrom, encTo);
      if (converted !== cell.raw) {
        nextCells[addr] = { ...cell, raw: converted };
        count += 1;
      }
    }
    setWorkbook(
      { ...workbook, sheets: workbook.sheets.map((s) => (s.id === sheet.id ? { ...s, cells: nextCells } : s)) },
      true
    );
    showToast(`Đã chuẩn hóa/chuyển mã ${count} ô trong cột ${colIndexToLetter(selected.col)}.`);
  }

  function onGridKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (editing) {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitEdit();
        setSelected((s) => ({ row: Math.min(sheet.rows - 1, s.row + 1), col: s.col }));
      } else if (e.key === 'Escape') {
        setEditing(false);
      }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoWorkbook();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redoWorkbook();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected((s) => ({ ...s, row: Math.min(sheet.rows - 1, s.row + 1) }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected((s) => ({ ...s, row: Math.max(0, s.row - 1) }));
    } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      setSelected((s) => ({ ...s, col: Math.min(sheet.cols - 1, s.col + 1) }));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelected((s) => ({ ...s, col: Math.max(0, s.col - 1) }));
    } else if (e.key === 'F2' || e.key === 'Enter') {
      e.preventDefault();
      startEdit(selected.row, selected.col);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      updateCell(sheet.id, activeAddress, { raw: '' });
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      startEdit(selected.row, selected.col, e.key);
    }
  }

  return (
    <div
      className="module-page"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void handleImportFile(file);
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.xlsm,.ods,.csv"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportFile(f);
          e.target.value = '';
        }}
      />

      {/* Ribbon Toolbar */}
      <div className="ribbon no-print">
        <div className="ribbon-tabs">
          {(
            [
              ['home', 'Trang chủ'],
              ['insert', 'Chèn'],
              ['data', 'Dữ liệu'],
              ['formulas', 'Công thức'],
              ['review', 'Kiểm tra'],
              ['view', 'Xem & In'],
            ] as Array<[RibbonTab, string]>
          ).map(([id, label]) => (
            <button key={id} type="button" className={`ribbon-tab ${ribbonTab === id ? 'active' : ''}`} onClick={() => setRibbonTab(id)}>
              {label}
            </button>
          ))}
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 4, paddingBottom: 2 }}>
            <select data-launch-target="templates" aria-label="Thêm bảng tính từ mẫu" value="" onChange={(e) => {
              if (!e.target.value) return;
              setWorkbook(appendTemplateSheet(workbook, Number(e.target.value)));
              setSelected({ row: 0, col: 0 });
              setEditing(false);
              setSidePanel('none');
            }}>
              <option value="">Thêm bảng từ mẫu</option>
              {SHEET_TEMPLATE_NAMES.map((name, i) => <option key={name} value={i}>{name}</option>)}
            </select>
            <button type="button" className="tool-btn bordered" onClick={() => fileInputRef.current?.click()}>
              <Upload size={13} /> Mở XLSX/CSV
            </button>
            <button type="button" className="tool-btn primary" onClick={() => handleExport('xlsx')}>
              <Download size={13} /> Xuất XLSX
            </button>
          </div>
        </div>

        <div className="ribbon-toolbar">
          {ribbonTab === 'home' && (
            <>
              <div className="ribbon-group">
                <button type="button" className="tool-btn" title="Hoàn tác (Ctrl+Z)" onClick={undoWorkbook}><Undo2 size={14} /></button>
                <button type="button" className="tool-btn" title="Làm lại (Ctrl+Y)" onClick={redoWorkbook}><Redo2 size={14} /></button>
              </div>
              <div className="ribbon-group">
                <button type="button" className={`tool-btn ${activeCell?.style?.bold ? 'active' : ''}`} onClick={() => updateCell(sheet.id, activeAddress, { style: { bold: !activeCell?.style?.bold } })}><Bold size={14} /></button>
                <button type="button" className={`tool-btn ${activeCell?.style?.italic ? 'active' : ''}`} onClick={() => updateCell(sheet.id, activeAddress, { style: { italic: !activeCell?.style?.italic } })}><Italic size={14} /></button>
                <button type="button" className={`tool-btn ${activeCell?.style?.underline ? 'active' : ''}`} onClick={() => updateCell(sheet.id, activeAddress, { style: { underline: !activeCell?.style?.underline } })}><Underline size={14} /></button>
              </div>
              <div className="ribbon-group">
                <button type="button" className={`tool-btn ${activeCell?.style?.align === 'left' ? 'active' : ''}`} onClick={() => updateCell(sheet.id, activeAddress, { style: { align: 'left' } })}><AlignLeft size={14} /></button>
                <button type="button" className={`tool-btn ${activeCell?.style?.align === 'center' ? 'active' : ''}`} onClick={() => updateCell(sheet.id, activeAddress, { style: { align: 'center' } })}><AlignCenter size={14} /></button>
                <button type="button" className={`tool-btn ${activeCell?.style?.align === 'right' ? 'active' : ''}`} onClick={() => updateCell(sheet.id, activeAddress, { style: { align: 'right' } })}><AlignRight size={14} /></button>
              </div>
              <div className="ribbon-group">
                <select
                  value={activeCell?.style?.format ?? 'general'}
                  onChange={(e) => updateCell(sheet.id, activeAddress, { style: { format: e.target.value as CellFormatKind } })}
                  style={{ height: 26, border: '1px solid var(--border-strong)', borderRadius: 4, background: 'var(--bg-surface)', fontSize: 11.5 }}
                >
                  <option value="general">General</option>
                  <option value="text">Text (Giữ số 0 đầu)</option>
                  <option value="number">Số (#,##0)</option>
                  <option value="currency">Tiền VND</option>
                  <option value="percent">Phần trăm (%)</option>
                  <option value="date">Ngày tháng</option>
                </select>
              </div>
              <div className="ribbon-group">
                <button type="button" className={`tool-btn ${activeCell?.locked ? 'active' : ''}`} onClick={() => updateCell(sheet.id, activeAddress, { locked: !activeCell?.locked })}>
                  {activeCell?.locked ? <Lock size={13} /> : <Unlock size={13} />} Khóa ô
                </button>
              </div>
            </>
          )}

          {ribbonTab === 'insert' && (
            <>
              <button type="button" className="tool-btn bordered" onClick={() => setSidePanel(sidePanel === 'pivot' ? 'none' : 'pivot')}>
                <BarChart3 size={14} /> Pivot Table & Biểu đồ
              </button>
              <button type="button" className="tool-btn bordered" onClick={() => addSheet(`Sheet${workbook.sheets.length + 1}`)}>
                <Plus size={14} /> Thêm Sheet
              </button>
              <button type="button" className="tool-btn bordered" onClick={() => handleExport('ods')}>Xuất ODS</button>
              <button type="button" className="tool-btn bordered" onClick={() => handleExport('xls')}>Xuất XLS</button>
              <button type="button" className="tool-btn bordered" onClick={() => handleExport('csv')}>Xuất CSV</button>
            </>
          )}

          {ribbonTab === 'data' && (
            <>
              <button type="button" className="tool-btn bordered" onClick={() => {
                setFilterCol(selected.col);
                setSidePanel(sidePanel === 'workbench' ? 'none' : 'workbench');
              }}><SearchCheck size={14} /> Tìm, thay và lọc</button>
              <button type="button" className="tool-btn bordered" onClick={() => setFileCompare(true)}><GitCompare size={14} /> So sánh hai tệp</button>
              <button type="button" className={`tool-btn bordered ${sidePanel === 'anomalies' ? 'active' : ''}`} onClick={() => setSidePanel(sidePanel === 'anomalies' ? 'none' : 'anomalies')}>
                <SearchCheck size={14} /> Tìm trùng/thiếu/sai MST
              </button>
              <button type="button" className={`tool-btn bordered ${sidePanel === 'clean' ? 'active' : ''}`} onClick={() => setSidePanel(sidePanel === 'clean' ? 'none' : 'clean')}>
                <Sparkles size={14} /> Làm sạch & Chuyển mã VNI/TCVN3
              </button>
              <button type="button" className="tool-btn bordered" onClick={() => {
                const next = {
                  ...workbook,
                  sheets: workbook.sheets.map((s) =>
                    s.id !== sheet.id
                      ? s
                      : {
                          ...s,
                          conditionalRules: [
                            ...s.conditionalRules,
                            {
                              id: `cf-${Date.now()}`,
                              range: `${colIndexToLetter(selected.col)}2:${colIndexToLetter(selected.col)}40`,
                              type: 'duplicate' as const,
                              bgColor: '#FEE2E2',
                              textColor: '#991B1B',
                            },
                          ],
                        }
                  ),
                };
                setWorkbook(next, false);
                showToast(`Đã tô màu cảnh báo trùng cột ${colIndexToLetter(selected.col)}.`);
              }}>
                Tô màu trùng cột hiện tại
              </button>
            </>
          )}

          {ribbonTab === 'formulas' && (
            <>
              <button type="button" className={`tool-btn bordered ${sidePanel === 'functions' ? 'active' : ''}`} onClick={() => setSidePanel(sidePanel === 'functions' ? 'none' : 'functions')}>
                Danh mục {SUPPORTED_FORMULA_NAMES.length} hàm
              </button>
              <button type="button" className={`tool-btn bordered ${sidePanel === 'audit' ? 'active' : ''}`} onClick={() => setSidePanel(sidePanel === 'audit' ? 'none' : 'audit')}>
                <AlertTriangle size={14} /> Kiểm toán công thức ({formulaIssues.length})
              </button>
              <button type="button" className="tool-btn" onClick={() => startEdit(selected.row, selected.col, '=SUM(')}>=SUM</button>
              <button type="button" className="tool-btn" onClick={() => startEdit(selected.row, selected.col, '=SUMIFS(')}>=SUMIFS</button>
              <button type="button" className="tool-btn" onClick={() => startEdit(selected.row, selected.col, '=XLOOKUP(')}>=XLOOKUP</button>
              <button type="button" className="tool-btn" onClick={() => startEdit(selected.row, selected.col, '=VN_WORDS(')}>=VN_WORDS</button>
              <button type="button" className="tool-btn" onClick={() => startEdit(selected.row, selected.col, '=VAT_FROM_NET(')}>=VAT_FROM_NET</button>
            </>
          )}

          {ribbonTab === 'review' && (
            <>
              <button type="button" className={`tool-btn bordered ${sidePanel === 'diff' ? 'active' : ''}`} onClick={() => setSidePanel(sidePanel === 'diff' ? 'none' : 'diff')}>
                <GitCompare size={14} /> So sánh hai Sheet
              </button>
              <button type="button" className={`tool-btn bordered ${sheet.protected ? 'active' : ''}`} onClick={() => toggleSheetProtect(sheet.id)}>
                {sheet.protected ? <Lock size={14} /> : <Unlock size={14} />}
                {sheet.protected ? 'Đang bảo vệ Sheet' : 'Bảo vệ công thức Sheet'}
              </button>
            </>
          )}

          {ribbonTab === 'view' && (
            <>
              <button type="button" className="tool-btn bordered" onClick={() => setSheetFreeze(sheet.id, sheet.freezeRow ? 0 : 1, 0)}>
                <Snowflake size={14} /> {sheet.freezeRow ? 'Bỏ đóng băng dòng đầu' : 'Đóng băng dòng đầu'}
              </button>
              <button type="button" className="tool-btn bordered" onClick={() => window.print()}>
                <Printer size={14} /> In/Xuất PDF
              </button>
            </>
          )}
        </div>
      </div>

      {/* Formula Bar */}
      <div className="formula-bar no-print">
        <input className="name-box" value={activeAddress} readOnly />
        <span className="fx-label">fx</span>
        <input
          className="formula-input"
          value={formulaBarVal}
          placeholder="Nhập giá trị hoặc công thức (VD: =SUM(E2:E4), =VN_WORDS(H6))"
          onFocus={() => {
            if (!editing) {
              setDraftValue(activeCell?.raw ?? '');
              setEditing(true);
            }
          }}
          onChange={(e) => setDraftValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitEdit();
            } else if (e.key === 'Escape') {
              setEditing(false);
            }
          }}
          onBlur={commitEdit}
        />
      </div>

      {/* Grid + Side Panel */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
        {dragging && (
          <div style={{ position: 'absolute', inset: 8, border: '2px dashed var(--brand-blue)', borderRadius: 8, background: 'rgba(29,78,216,0.08)', zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: 'var(--brand-blue)' }}>
            Thả file XLSX/XLS/ODS/CSV để mở
          </div>
        )}

        <div className="grid-wrapper" tabIndex={0} onKeyDown={onGridKeyDown} onClick={() => setContextMenu(null)}>
          <table className="sheet-table">
            <thead>
              <tr>
                <th className="corner-header">#</th>
                {Array.from({ length: sheet.cols }, (_, c) => (
                  <th key={c} style={{ width: sheet.colWidths[c] ?? 108 }}>
                    {colIndexToLetter(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: sheet.rows }, (_, r) => (
                <tr key={r}>
                  <th
                    className="row-header"
                    style={sheet.freezeRow && r < sheet.freezeRow ? { top: 24, zIndex: 2 } : undefined}
                  >
                    {r + 1}
                  </th>
                  {Array.from({ length: sheet.cols }, (_, c) => {
                    const addr = toCellAddress(r, c);
                    const cell = sheet.cells[addr];
                    const comp = sheetValues[addr] ?? cell?.raw ?? '';
                    const isSel = selected.row === r && selected.col === c;
                    const condStyle = evaluateConditionalStyle(addr, comp, sheet.conditionalRules, dupSets);
                    const display = formatDisplay(comp, cell?.style?.format, cell?.style?.decimals);

                    return (
                      <td
                        data-sheet-cell={addr}
                        key={c}
                        className={`${isSel ? 'selected' : ''} ${cell?.locked ? 'locked-cell' : ''}`}
                        style={{
                          fontWeight: cell?.style?.bold ? 700 : 400,
                          fontStyle: cell?.style?.italic ? 'italic' : 'normal',
                          textDecoration: cell?.style?.underline ? 'underline' : 'none',
                          textAlign: cell?.style?.align ?? (typeof comp === 'number' ? 'right' : 'left'),
                          backgroundColor: condStyle?.backgroundColor ?? cell?.style?.bg,
                          color: condStyle?.color ?? (typeof comp === 'string' && comp.startsWith('#') ? 'var(--danger)' : cell?.style?.color),
                          position: sheet.freezeRow && r < sheet.freezeRow ? 'sticky' : undefined,
                          top: sheet.freezeRow && r < sheet.freezeRow ? 24 : undefined,
                          zIndex: sheet.freezeRow && r < sheet.freezeRow ? 1 : undefined,
                        }}
                        onClick={() => selectCell(r, c)}
                        onDoubleClick={() => startEdit(r, c)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          selectCell(r, c);
                          setContextMenu({ x: e.clientX, y: e.clientY, row: r, col: c });
                        }}
                      >
                        {isSel && editing ? (
                          <input
                            autoFocus
                            value={draftValue}
                            onChange={(e) => setDraftValue(e.target.value)}
                            onBlur={commitEdit}
                            style={{ width: '100%', height: '100%', border: 0, outline: 'none', padding: 0, background: 'transparent', fontSize: 12 }}
                          />
                        ) : (
                          display
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Contextual Side Panel */}
        {sidePanel !== 'none' && (
          <div style={{ width: 320, borderLeft: '1px solid var(--border)', background: 'var(--bg-subtle)', padding: 12, overflowY: 'auto', flexShrink: 0 }} className="no-print">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontSize: 12.5 }}>
                {sidePanel === 'pivot' && 'Pivot Table & Biểu đồ'}
                {sidePanel === 'diff' && 'So sánh hai Sheet'}
                {sidePanel === 'audit' && 'Kiểm toán công thức'}
                {sidePanel === 'anomalies' && 'Tìm trùng/thiếu/sai định dạng'}
                {sidePanel === 'functions' && `Danh mục ${SUPPORTED_FORMULA_NAMES.length} hàm`}
                {sidePanel === 'clean' && 'Làm sạch & Chuyển mã'}
                {sidePanel === 'workbench' && 'Tìm, thay thế và trích dòng'}
              </strong>
              <button type="button" className="tool-btn" onClick={() => setSidePanel('none')}>Đóng</button>
            </div>

            {sidePanel === 'workbench' && <>
              <label className="field">Tìm nội dung ô<input value={needle} onChange={(e) => setNeedle(e.target.value)} /></label>
              <label className="field">Thay bằng<input value={substitute} onChange={(e) => setSubstitute(e.target.value)} /></label>
              <div className="form-row">
                <label><input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} /> Phân biệt hoa thường</label>
                <button type="button" className="tool-btn bordered" disabled={!matches.some((hit) => hit.editable)} onClick={handleReplaceText}>Thay trong ô văn bản</button>
              </div>
              <p>{matches.length} ô khớp · Giữ công thức và ô khóa</p>
              <div className="pdf-page-list">{matches.slice(0, 50).map((hit) => <div key={hit.address}>
                <button type="button" className="tool-btn" onClick={() => {
                  selectCell(hit.row, hit.col);
                  document.querySelector(`[data-sheet-cell="${hit.address}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                }}>{hit.address} · {hit.raw.slice(0, 42)}</button>
              </div>)}</div>
              <hr />
              <label className="field">Cột lọc<select value={filterCol} onChange={(e) => setFilterCol(Number(e.target.value))}>
                {Array.from({ length: sheet.cols }, (_, col) => <option key={col} value={col}>{colIndexToLetter(col)}</option>)}
              </select></label>
              <label className="field">Giá trị cần lọc<input value={filterText} onChange={(e) => setFilterText(e.target.value)} /></label>
              <div className="form-row">
                <label><input type="checkbox" checked={filterExact} onChange={(e) => setFilterExact(e.target.checked)} /> Khớp toàn ô</label>
                <button type="button" className="tool-btn bordered" disabled={!filterText.trim()} onClick={handleExtractRows}>Tạo sheet kết quả</button>
              </div>
              <p>Dòng 1 làm tiêu đề. Sheet kết quả lưu giá trị hiện tại của công thức.</p>
            </>}

            {sidePanel === 'pivot' && (
              <>
                <div className="form-row">
                  <div className="field">
                    <label>Cột nhóm (Row)</label>
                    <select value={pivotRowCol} onChange={(e) => setPivotRowCol(Number(e.target.value))}>
                      {Array.from({ length: sheet.cols }, (_, c) => (
                        <option key={c} value={c}>{colIndexToLetter(c)} — {String(sheet.cells[toCellAddress(0, c)]?.raw ?? '')}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Cột giá trị</label>
                    <select value={pivotValCol} onChange={(e) => setPivotValCol(Number(e.target.value))}>
                      {Array.from({ length: sheet.cols }, (_, c) => (
                        <option key={c} value={c}>{colIndexToLetter(c)} — {String(sheet.cells[toCellAddress(0, c)]?.raw ?? '')}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field" style={{ marginBottom: 10 }}>
                  <label>Phép tổng hợp</label>
                  <select value={pivotAgg} onChange={(e) => setPivotAgg(e.target.value as PivotAggregation)}>
                    <option value="sum">SUM (Tổng)</option>
                    <option value="count">COUNT (Đếm)</option>
                    <option value="avg">AVERAGE (Trung bình)</option>
                    <option value="min">MIN</option>
                    <option value="max">MAX</option>
                  </select>
                </div>
                <div className="data-table-wrap" style={{ marginBottom: 10 }}>
                  <table className="data-table">
                    <thead><tr><th>Nhóm</th><th className="num">Giá trị</th><th className="num">Dòng</th></tr></thead>
                    <tbody>
                      {pivotRows.map((p) => (
                        <tr key={p.group}><td>{p.group}</td><td className="num">{formatVnd(p.value)}</td><td className="num">{p.count}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div style={{ width: '100%', height: 180 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={pivotRows}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                      <XAxis dataKey="group" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} width={52} />
                      <Tooltip />
                      <Bar dataKey="value" fill="var(--brand-blue)" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}

            {sidePanel === 'diff' && (
              <>
                <div className="field" style={{ marginBottom: 10 }}>
                  <label>So sánh "{sheet.name}" với:</label>
                  <select value={diffTargetId} onChange={(e) => setDiffTargetId(e.target.value)}>
                    {workbook.sheets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Ô</th><th>Loại</th><th>Cũ</th><th>Mới</th></tr></thead>
                    <tbody>
                      {diffs.map((d) => (
                        <tr key={d.address}>
                          <td><strong>{d.address}</strong></td>
                          <td><span className={`tag ${d.kind === 'changed' ? 'warn' : 'info'}`}>{d.kind}</span></td>
                          <td>{d.oldValue}</td>
                          <td>{d.newValue}</td>
                        </tr>
                      ))}
                      {diffs.length === 0 && <tr><td colSpan={4} style={{ color: 'var(--text-muted)' }}>Hai sheet giống hệt nhau.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {sidePanel === 'audit' && (
              <div className="data-table-wrap">
                <table className="data-table">
                  <thead><tr><th>Ô</th><th>Lỗi</th><th>Chi tiết</th></tr></thead>
                  <tbody>
                    {formulaIssues.map((iss, i) => (
                      <tr key={i}>
                        <td>{iss.sheetName}!{iss.address}</td>
                        <td><span className="tag err">{iss.error}</span></td>
                        <td>{iss.message}</td>
                      </tr>
                    ))}
                    {formulaIssues.length === 0 && <tr><td colSpan={3} style={{ color: 'var(--success)' }}>Không phát hiện lỗi công thức hoặc vòng lặp.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}

            {sidePanel === 'anomalies' && (
              <>
                <div className="form-row">
                  <div className="field">
                    <label>Cột kiểm tra</label>
                    <select value={anomalyCol} onChange={(e) => setAnomalyCol(Number(e.target.value))}>
                      {Array.from({ length: sheet.cols }, (_, c) => <option key={c} value={c}>{colIndexToLetter(c)}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Kiểu kiểm tra</label>
                    <select value={anomalyMode} onChange={(e) => setAnomalyMode(e.target.value as typeof anomalyMode)}>
                      <option value="mst">MST không hợp lệ</option>
                      <option value="cccd">CCCD không hợp lệ</option>
                      <option value="duplicate">Giá trị trùng lặp</option>
                      <option value="missing">Ô bị bỏ trống</option>
                      <option value="number">Sai định dạng số</option>
                    </select>
                  </div>
                </div>
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Ô</th><th>Giá trị</th><th>Lý do</th></tr></thead>
                    <tbody>
                      {anomalies.map((a, i) => (
                        <tr key={i}><td>{a.address}</td><td>{a.value}</td><td>{a.message}</td></tr>
                      ))}
                      {anomalies.length === 0 && <tr><td colSpan={3} style={{ color: 'var(--success)' }}>Không có bất thường.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {sidePanel === 'functions' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {SUPPORTED_FORMULA_NAMES.map((fn) => (
                  <button
                    key={fn}
                    type="button"
                    className="tool-btn bordered"
                    style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}
                    onClick={() => startEdit(selected.row, selected.col, `=${fn}(`)}
                  >
                    {fn}
                  </button>
                ))}
              </div>
            )}

            {sidePanel === 'clean' && (
              <>
                <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 0 }}>
                  Áp dụng trên cột đang chọn: <strong>{colIndexToLetter(selected.col)}</strong> (loại bỏ khoảng trắng thừa & chuyển bảng mã tiếng Việt).
                </p>
                <div className="form-row">
                  <div className="field">
                    <label>Từ bảng mã</label>
                    <select value={encFrom} onChange={(e) => setEncFrom(e.target.value as VietnameseEncoding)}>
                      <option value="TCVN3">TCVN3 (ABC)</option>
                      <option value="VNI">VNI-Windows</option>
                      <option value="UNICODE">Unicode</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Sang bảng mã</label>
                    <select value={encTo} onChange={(e) => setEncTo(e.target.value as VietnameseEncoding)}>
                      <option value="UNICODE">Unicode</option>
                      <option value="TCVN3">TCVN3 (ABC)</option>
                      <option value="VNI">VNI-Windows</option>
                    </select>
                  </div>
                </div>
                <button type="button" className="tool-btn primary" onClick={handleCleanActiveColumn}>
                  Chuẩn hóa cột {colIndexToLetter(selected.col)}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Right-click context menu */}
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            top: contextMenu.y,
            left: contextMenu.x,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--border-strong)',
            borderRadius: 6,
            boxShadow: 'var(--shadow-lg)',
            padding: 4,
            zIndex: 800,
            minWidth: 168,
          }}
        >
          <button type="button" className="nav-item" onClick={() => { startEdit(contextMenu.row, contextMenu.col); setContextMenu(null); }}>Sửa ô ({activeAddress})</button>
          <button type="button" className="nav-item" onClick={() => { updateCell(sheet.id, activeAddress, { style: { format: 'text' } }); setContextMenu(null); }}>Định dạng Text (giữ số 0)</button>
          <button type="button" className="nav-item" onClick={() => { updateCell(sheet.id, activeAddress, { style: { format: 'currency', align: 'right' } }); setContextMenu(null); }}>Định dạng Tiền VND</button>
          <button type="button" className="nav-item" onClick={() => { updateCell(sheet.id, activeAddress, { locked: !activeCell?.locked }); setContextMenu(null); }}>{activeCell?.locked ? 'Bỏ khóa ô' : 'Khóa công thức ô'}</button>
          <button type="button" className="nav-item" style={{ color: 'var(--danger)' }} onClick={() => { updateCell(sheet.id, activeAddress, { raw: '' }); setContextMenu(null); }}>Xóa nội dung ô</button>
        </div>
      )}

      {/* Sheet Tabs Bar */}
      <div className="sheet-tabs-bar no-print">
        <button type="button" className="tool-btn" title="Thêm sheet" onClick={() => addSheet(`Sheet${workbook.sheets.length + 1}`)}>
          <Plus size={13} />
        </button>
        {workbook.sheets.map((sh) => (
          <div key={sh.id} style={{ display: 'inline-flex', alignItems: 'center' }}>
            <button
              type="button"
              className={`sheet-tab-btn ${sh.id === sheet.id ? 'active' : ''}`}
              onClick={() => setActiveSheet(sh.id)}
            >
              {sh.name} {sh.protected ? '(Khóa)' : ''}
            </button>
            {workbook.sheets.length > 1 && sh.id === sheet.id && (
              <button type="button" className="doc-tab-close" title="Xóa sheet" onClick={() => deleteSheet(sh.id)}>
                <Trash2 size={11} />
              </button>
            )}
          </div>
        ))}
        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-muted)' }}>
          Ô {activeAddress} · {sheet.protected ? 'Bảo vệ BẬT' : 'Chế độ chỉnh sửa'}
        </span>
      </div>
      {fileCompare && <div className="modal-backdrop" onClick={() => setFileCompare(false)}>
        <section className="modal-card" style={{ maxWidth: 900, width: '92%', overflow: 'auto', maxHeight: '85vh' }} onClick={(e) => e.stopPropagation()}>
          <div className="modal-header"><strong>Đối chiếu tệp Excel</strong><button className="tool-btn bordered" type="button" onClick={() => setFileCompare(false)}>Đóng</button></div>
          <Suspense fallback={<p>Đang mở đối chiếu…</p>}><SpreadsheetCompare /></Suspense>
        </section>
      </div>}
    </div>
  );
}
