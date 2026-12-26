// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { create } from 'zustand';
import type { MisaMappingRule, ParsedInvoice } from '../domain/accounting/invoice';
import type { EmployeeRecord } from '../domain/hr/payroll';
import { defaultRuleEngine } from '../domain/rules/engine';
import type { AuditLogEntry, CompanyProfile } from '../domain/shared/types';
import { createEmptySheet, type SheetCell, type WorkbookData } from '../domain/spreadsheet/types';
import { evaluateWorkbook } from '../domain/spreadsheet/formulaEngine';
import { restoreSavedRulePack } from './ruleUpdates';

restoreSavedRulePack();

export type ModuleId =
  | 'home'
  | 'spreadsheet'
  | 'document'
  | 'presentation'
  | 'project'
  | 'diagram'
  | 'accounting'
  | 'tax'
  | 'hr'
  | 'pdf'
  | 'scan'
  | 'image'
  | 'data'
  | 'productivity'
  | 'workflow'
  | 'ai';

export interface OpenTab {
  id: string;
  module: ModuleId;
  title: string;
}

export interface QuickNote {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface TaskReminder {
  id: string;
  title: string;
  dueDate: string;
  done: boolean;
}

export interface WorkflowPreset {
  id: string;
  name: string;
  pipeline: 'invoice-to-misa-vat' | 'payroll-to-payslip' | 'excel-clean-merge' | 'hr-mail-merge';
  description: string;
  savedAt: string;
}

export interface AiSettings {
  externalEnabled: boolean;
  provider: 'ollama' | 'openai-compatible' | 'gemini';
  endpoint: string;
  model: string;
  apiKeySessionOnly: string; // Never persisted to disk or repo
}

const STORAGE_KEY = 'leha_office_pro_workspace_v1';

function buildStarterWorkbook(): WorkbookData {
  const sheet = createEmptySheet('TongHop', 45, 14);
  sheet.cells = {
    A1: { raw: 'Mã CT', style: { bold: true, bg: '#E2E8F0', format: 'text' } },
    B1: { raw: 'MST Đối tác', style: { bold: true, bg: '#E2E8F0', format: 'text' } },
    C1: { raw: 'Loại', style: { bold: true, bg: '#E2E8F0' } },
    D1: { raw: 'Diễn giải', style: { bold: true, bg: '#E2E8F0' } },
    E1: { raw: 'Tiền hàng', style: { bold: true, bg: '#E2E8F0', align: 'right' } },
    F1: { raw: 'Thuế suất', style: { bold: true, bg: '#E2E8F0', align: 'right' } },
    G1: { raw: 'Tiền VAT', style: { bold: true, bg: '#E2E8F0', align: 'right' } },
    H1: { raw: 'Tổng cộng', style: { bold: true, bg: '#E2E8F0', align: 'right' } },
    A2: { raw: '00001', style: { format: 'text' } },
    B2: { raw: '0100109106', style: { format: 'text' } },
    C2: { raw: 'Mua vào' },
    D2: { raw: 'Chi phí dịch vụ phần mềm tháng 12' },
    E2: { raw: '10000000', style: { format: 'currency', align: 'right' } },
    F2: { raw: '0.08', style: { format: 'percent', align: 'right' } },
    G2: { raw: '=VAT_FROM_NET(E2, F2)', style: { format: 'currency', align: 'right' }, locked: true },
    H2: { raw: '=E2+G2', style: { format: 'currency', align: 'right', bold: true }, locked: true },
    A3: { raw: '00002', style: { format: 'text' } },
    B3: { raw: '0100109106-001', style: { format: 'text' } },
    C3: { raw: 'Bán ra' },
    D3: { raw: 'Dịch vụ tư vấn triển khai ERP' },
    E3: { raw: '25000000', style: { format: 'currency', align: 'right' } },
    F3: { raw: '0.08', style: { format: 'percent', align: 'right' } },
    G3: { raw: '=VAT_FROM_NET(E3, F3)', style: { format: 'currency', align: 'right' }, locked: true },
    H3: { raw: '=E3+G3', style: { format: 'currency', align: 'right', bold: true }, locked: true },
    A4: { raw: '00003', style: { format: 'text' } },
    B4: { raw: '0100109106', style: { format: 'text' } },
    C4: { raw: 'Mua vào' },
    D4: { raw: 'Văn phòng phẩm & thiết bị in ấn' },
    E4: { raw: '3500000', style: { format: 'currency', align: 'right' } },
    F4: { raw: '0.08', style: { format: 'percent', align: 'right' } },
    G4: { raw: '=VAT_FROM_NET(E4, F4)', style: { format: 'currency', align: 'right' }, locked: true },
    H4: { raw: '=E4+G4', style: { format: 'currency', align: 'right', bold: true }, locked: true },
    D6: { raw: 'Tổng cộng', style: { bold: true } },
    E6: { raw: '=SUM(E2:E4)', style: { bold: true, format: 'currency', align: 'right', bg: '#F1F5F9' } },
    G6: { raw: '=SUM(G2:G4)', style: { bold: true, format: 'currency', align: 'right', bg: '#F1F5F9' } },
    H6: { raw: '=SUM(H2:H4)', style: { bold: true, format: 'currency', align: 'right', bg: '#DBEAFE' } },
    D7: { raw: 'Tổng Mua vào', style: { italic: true } },
    H7: { raw: '=SUMIFS(H2:H4, C2:C4, "Mua vào")', style: { format: 'currency', align: 'right' } },
    D8: { raw: 'Bằng chữ (VN)', style: { italic: true } },
    E8: { raw: '=VN_WORDS(H6, "VND")', style: { italic: true } },
  };
  sheet.colWidths = { 0: 88, 1: 128, 2: 96, 3: 260, 4: 132, 5: 88, 6: 120, 7: 138 };

  const sheet2 = createEmptySheet('SoSanhKyTruoc', 25, 10);
  sheet2.cells = { ...sheet.cells, E2: { raw: '9500000', style: { format: 'currency', align: 'right' } } };

  return {
    id: 'wb-starter',
    title: 'BangKe_Mau_LEHA',
    sheets: [sheet, sheet2],
    activeSheetId: sheet.id,
    namedRanges: [{ name: 'DoanhSo', sheetName: 'TongHop', range: 'H2:H4' }],
    updatedAt: new Date().toISOString(),
  };
}

interface PersistedState {
  theme: 'light' | 'dark';
  companies: CompanyProfile[];
  activeCompanyId: string;
  pinnedTools: ModuleId[];
  misaRulesByCompany: Record<string, MisaMappingRule[]>;
  notes: QuickNote[];
  tasks: TaskReminder[];
  workflows: WorkflowPreset[];
  auditLogs: AuditLogEntry[];
  lastSavedWorkbook?: WorkbookData;
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<PersistedState>) : {};
  } catch {
    return {};
  }
}

const persisted = loadPersisted();

const defaultCompany: CompanyProfile = {
  id: 'cmp-default',
  name: 'Doanh nghiệp của bạn',
  taxCode: '',
  address: '',
  region: 1,
  defaultVatPeriod: 'quarter',
  fiscalYearStartMonth: 1,
  createdAt: new Date().toISOString(),
};

const starterWb = persisted.lastSavedWorkbook ?? buildStarterWorkbook();
const initialEval = evaluateWorkbook(starterWb);

export interface AppState {
  showSplash: boolean;
  theme: 'light' | 'dark';
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  aboutOpen: boolean;
  splitView: boolean;
  secondaryModule: ModuleId;
  activeTabId: string;
  tabs: OpenTab[];
  pinnedTools: ModuleId[];

  companies: CompanyProfile[];
  activeCompanyId: string;

  workbook: WorkbookData;
  computedValues: Record<string, Record<string, string | number | boolean | null>>;
  formulaIssues: ReturnType<typeof evaluateWorkbook>['issues'];
  workbookUndoStack: WorkbookData[];
  workbookRedoStack: WorkbookData[];

  invoices: ParsedInvoice[];
  misaRulesByCompany: Record<string, MisaMappingRule[]>;
  employees: EmployeeRecord[];

  notes: QuickNote[];
  tasks: TaskReminder[];
  clipboardHistory: string[];
  workflows: WorkflowPreset[];
  auditLogs: AuditLogEntry[];
  activeDocText: string;
  rulePackVersion: string;
  toastMessage: string | null;
  aiSettings: AiSettings;

  // Actions
  dismissSplash: () => void;
  toggleTheme: () => void;
  toggleSidebar: () => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setAboutOpen: (open: boolean) => void;
  toggleSplitView: () => void;
  setSecondaryModule: (mod: ModuleId) => void;
  openModule: (mod: ModuleId, customTitle?: string) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  togglePinTool: (mod: ModuleId) => void;
  showToast: (msg: string) => void;

  // Company & Audit
  addCompany: (profile: Omit<CompanyProfile, 'id' | 'createdAt'>) => void;
  setActiveCompany: (id: string) => void;
  updateActiveCompany: (patch: Partial<CompanyProfile>) => void;
  logAction: (module: string, action: string, detail: string, severity?: 'info' | 'warning' | 'error') => void;

  // Workbook actions
  setWorkbook: (wb: WorkbookData, pushUndo?: boolean) => void;
  setActiveSheet: (sheetId: string) => void;
  updateCell: (sheetId: string, address: string, patch: Partial<SheetCell>) => void;
  addSheet: (name: string) => void;
  deleteSheet: (sheetId: string) => void;
  toggleSheetProtect: (sheetId: string) => void;
  setSheetFreeze: (sheetId: string, freezeRow: number, freezeCol: number) => void;
  setColWidth: (sheetId: string, colIdx: number, width: number) => void;
  undoWorkbook: () => void;
  redoWorkbook: () => void;

  // Domain data actions
  addInvoices: (items: ParsedInvoice[]) => void;
  clearInvoices: () => void;
  setMisaRules: (rules: MisaMappingRule[]) => void;
  setEmployees: (list: EmployeeRecord[]) => void;
  setActiveDocText: (text: string) => void;
  refreshRulePackVersion: () => void;

  // Productivity & Workflow
  addNote: (title: string, content: string) => void;
  deleteNote: (id: string) => void;
  addTask: (title: string, dueDate: string) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;
  pushClipboard: (text: string) => void;
  saveWorkflow: (preset: Omit<WorkflowPreset, 'id' | 'savedAt'>) => void;
  setAiSettings: (patch: Partial<AiSettings>) => void;
}

export const MODULE_LABELS: Record<ModuleId, string> = {
  diagram: 'Sơ đồ',
  scan: 'Scan & So sánh tệp',
  project: 'Quản lý dự án',
  home: 'Tổng quan',
  spreadsheet: 'Bảng tính',
  document: 'Văn bản',
  presentation: 'Trình chiếu',
  accounting: 'Kế toán',
  tax: 'Thuế & Pháp lý',
  hr: 'Nhân sự',
  pdf: 'PDF Studio',
  image: 'Ảnh & Scan',
  data: 'Dữ liệu & Tệp',
  productivity: 'Tiện ích',
  workflow: 'Workflow',
  ai: 'Trợ lý AI',
};

function persistSnapshot(state: AppState): void {
  try {
    const payload: PersistedState = {
      theme: state.theme,
      companies: state.companies,
      activeCompanyId: state.activeCompanyId,
      pinnedTools: state.pinnedTools,
      misaRulesByCompany: state.misaRulesByCompany,
      notes: state.notes,
      tasks: state.tasks,
      workflows: state.workflows,
      auditLogs: state.auditLogs.slice(0, 200),
      lastSavedWorkbook: state.workbook,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Storage quota exceeded — ignore gracefully without crashing UI
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  showSplash: false,
  theme: persisted.theme ?? 'light',
  sidebarCollapsed: false,
  commandPaletteOpen: false,
  aboutOpen: false,
  splitView: false,
  secondaryModule: 'tax',
  activeTabId: 'tab-home',
  tabs: [
    { id: 'tab-home', module: 'home', title: 'Ứng dụng' },
    { id: 'tab-spreadsheet', module: 'spreadsheet', title: starterWb.title },
  ],
  pinnedTools: persisted.pinnedTools ?? ['spreadsheet', 'accounting', 'tax', 'hr', 'pdf'],

  companies: persisted.companies?.length ? persisted.companies : [defaultCompany],
  activeCompanyId: persisted.activeCompanyId ?? defaultCompany.id,

  workbook: starterWb,
  computedValues: initialEval.values,
  formulaIssues: initialEval.issues,
  workbookUndoStack: [],
  workbookRedoStack: [],

  invoices: [],
  misaRulesByCompany: persisted.misaRulesByCompany ?? {},
  employees: [],

  notes: persisted.notes ?? [
    { id: 'n1', title: 'Ghi chú đối soát kỳ này', content: 'Kiểm tra chứng từ không dùng tiền mặt cho hóa đơn mua vào theo ngưỡng hiệu lực.', updatedAt: new Date().toISOString() },
  ],
  tasks: persisted.tasks ?? [
    { id: 't1', title: 'Rà soát bảng kê hóa đơn điện tử tháng', dueDate: '2026-12-31', done: false },
    { id: 't2', title: 'Đối chiếu số dư [43] kỳ trước sang [22]', dueDate: '2027-01-20', done: false },
  ],
  clipboardHistory: [],
  workflows: persisted.workflows ?? [
    {
      id: 'wf-1',
      name: 'Hóa đơn XML → Kiểm tra → 01/GTGT & MISA',
      pipeline: 'invoice-to-misa-vat',
      description: 'Quét hóa đơn đang nạp, lập tổng hợp tờ khai GTGT và xuất file Excel + MISA + ZIP lưu trữ.',
      savedAt: '2026-12-25',
    },
    {
      id: 'wf-2',
      name: 'Danh sách NV → Hợp đồng Word hàng loạt',
      pipeline: 'hr-mail-merge',
      description: 'Tạo file Hợp đồng lao động .docx cho toàn bộ nhân sự đã nạp và đóng gói ZIP.',
      savedAt: '2026-12-25',
    },
  ],
  auditLogs: persisted.auditLogs ?? [
    {
      id: 'log-init',
      timestamp: new Date().toISOString(),
      companyId: defaultCompany.id,
      module: 'system',
      action: 'startup',
      detail: 'LEHA Office Pro workspace initialized offline.',
      severity: 'info',
    },
  ],
  activeDocText: '',
  rulePackVersion: defaultRuleEngine.getBundle().bundleVersion,
  toastMessage: null,
  aiSettings: {
    externalEnabled: false,
    provider: 'ollama',
    endpoint: 'http://127.0.0.1:11434/api/chat',
    model: 'qwen2.5:7b',
    apiKeySessionOnly: '',
  },

  dismissSplash: () => set({ showSplash: false }),
  toggleTheme: () => {
    set((s) => {
      const next = { ...s, theme: (s.theme === 'light' ? 'dark' : 'light') as 'light' | 'dark' };
      persistSnapshot(next);
      return { theme: next.theme };
    });
  },
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  setAboutOpen: (open) => set({ aboutOpen: open }),
  toggleSplitView: () => set((s) => ({ splitView: !s.splitView })),
  setSecondaryModule: (mod) => set({ secondaryModule: mod }),

  openModule: (mod, customTitle) => {
    const state = get();
    const existing = state.tabs.find((t) => t.module === mod);
    if (existing) {
      set({ activeTabId: existing.id });
      return;
    }
    const tab: OpenTab = { id: `tab-${mod}-${Date.now()}`, module: mod, title: customTitle ?? MODULE_LABELS[mod] };
    set({ tabs: [...state.tabs, tab], activeTabId: tab.id });
  },

  closeTab: (tabId) => {
    const state = get();
    if (state.tabs.length <= 1) return;
    const nextTabs = state.tabs.filter((t) => t.id !== tabId);
    const nextActive = state.activeTabId === tabId ? nextTabs[nextTabs.length - 1].id : state.activeTabId;
    set({ tabs: nextTabs, activeTabId: nextActive });
  },

  setActiveTab: (tabId) => set({ activeTabId: tabId }),

  togglePinTool: (mod) => {
    set((s) => {
      const pinnedTools = s.pinnedTools.includes(mod) ? s.pinnedTools.filter((p) => p !== mod) : [...s.pinnedTools, mod];
      const next = { ...s, pinnedTools };
      persistSnapshot(next);
      return { pinnedTools };
    });
  },

  showToast: (msg) => {
    set({ toastMessage: msg });
    setTimeout(() => {
      if (get().toastMessage === msg) set({ toastMessage: null });
    }, 3200);
  },

  addCompany: (profile) => {
    const created: CompanyProfile = { ...profile, id: `cmp-${Date.now()}`, createdAt: new Date().toISOString() };
    set((s) => {
      const next = { ...s, companies: [...s.companies, created], activeCompanyId: created.id };
      persistSnapshot(next);
      return { companies: next.companies, activeCompanyId: next.activeCompanyId };
    });
  },

  setActiveCompany: (id) => {
    set((s) => {
      const next = { ...s, activeCompanyId: id };
      persistSnapshot(next);
      return { activeCompanyId: id };
    });
  },

  updateActiveCompany: (patch) => {
    set((s) => {
      const companies = s.companies.map((c) => (c.id === s.activeCompanyId ? { ...c, ...patch } : c));
      const next = { ...s, companies };
      persistSnapshot(next);
      return { companies };
    });
  },

  logAction: (module, action, detail, severity = 'info') => {
    const entry: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      companyId: get().activeCompanyId,
      module,
      action,
      detail,
      severity,
    };
    set((s) => {
      const auditLogs = [entry, ...s.auditLogs].slice(0, 200);
      const next = { ...s, auditLogs };
      persistSnapshot(next);
      return { auditLogs };
    });
  },

  setWorkbook: (wb, pushUndo = true) => {
    const evalRes = evaluateWorkbook(wb);
    set((s) => {
      const workbookUndoStack = pushUndo ? [...s.workbookUndoStack.slice(-20), s.workbook] : s.workbookUndoStack;
      const next = {
        ...s,
        workbook: wb,
        computedValues: evalRes.values,
        formulaIssues: evalRes.issues,
        workbookUndoStack,
        workbookRedoStack: [],
        tabs: s.tabs.map((t) => (t.module === 'spreadsheet' ? { ...t, title: wb.title } : t)),
      };
      persistSnapshot(next);
      return next;
    });
  },

  setActiveSheet: (sheetId) => {
    set((s) => ({ workbook: { ...s.workbook, activeSheetId: sheetId } }));
  },

  updateCell: (sheetId, address, patch) => {
    const state = get();
    const sheet = state.workbook.sheets.find((sh) => sh.id === sheetId);
    if (!sheet) return;
    const existing = sheet.cells[address] ?? { raw: '' };
    if (sheet.protected && existing.locked && patch.raw !== undefined) {
      state.showToast(`Ô ${address} đang được khóa công thức/bảo vệ.`);
      return;
    }
    const updatedWb: WorkbookData = {
      ...state.workbook,
      updatedAt: new Date().toISOString(),
      sheets: state.workbook.sheets.map((sh) =>
        sh.id !== sheetId
          ? sh
          : {
              ...sh,
              cells: {
                ...sh.cells,
                [address]: {
                  ...existing,
                  ...patch,
                  style: patch.style ? { ...existing.style, ...patch.style } : existing.style,
                },
              },
            }
      ),
    };
    state.setWorkbook(updatedWb, true);
  },

  addSheet: (name) => {
    const state = get();
    const cleanName = name.trim() || `Sheet${state.workbook.sheets.length + 1}`;
    const sh = createEmptySheet(cleanName);
    state.setWorkbook({ ...state.workbook, sheets: [...state.workbook.sheets, sh], activeSheetId: sh.id }, true);
  },

  deleteSheet: (sheetId) => {
    const state = get();
    if (state.workbook.sheets.length <= 1) return;
    const nextSheets = state.workbook.sheets.filter((sh) => sh.id !== sheetId);
    const activeSheetId = state.workbook.activeSheetId === sheetId ? nextSheets[0].id : state.workbook.activeSheetId;
    state.setWorkbook({ ...state.workbook, sheets: nextSheets, activeSheetId }, true);
  },

  toggleSheetProtect: (sheetId) => {
    const state = get();
    state.setWorkbook({
      ...state.workbook,
      sheets: state.workbook.sheets.map((sh) => (sh.id === sheetId ? { ...sh, protected: !sh.protected } : sh)),
    }, false);
  },

  setSheetFreeze: (sheetId, freezeRow, freezeCol) => {
    const state = get();
    state.setWorkbook({
      ...state.workbook,
      sheets: state.workbook.sheets.map((sh) => (sh.id === sheetId ? { ...sh, freezeRow, freezeCol } : sh)),
    }, false);
  },

  setColWidth: (sheetId, colIdx, width) => {
    const state = get();
    state.setWorkbook({
      ...state.workbook,
      sheets: state.workbook.sheets.map((sh) =>
        sh.id === sheetId ? { ...sh, colWidths: { ...sh.colWidths, [colIdx]: Math.max(56, width) } } : sh
      ),
    }, false);
  },

  undoWorkbook: () => {
    const s = get();
    if (!s.workbookUndoStack.length) return;
    const prev = s.workbookUndoStack[s.workbookUndoStack.length - 1];
    const evalRes = evaluateWorkbook(prev);
    set({
      workbook: prev,
      computedValues: evalRes.values,
      formulaIssues: evalRes.issues,
      workbookUndoStack: s.workbookUndoStack.slice(0, -1),
      workbookRedoStack: [...s.workbookRedoStack, s.workbook],
    });
  },

  redoWorkbook: () => {
    const s = get();
    if (!s.workbookRedoStack.length) return;
    const next = s.workbookRedoStack[s.workbookRedoStack.length - 1];
    const evalRes = evaluateWorkbook(next);
    set({
      workbook: next,
      computedValues: evalRes.values,
      formulaIssues: evalRes.issues,
      workbookUndoStack: [...s.workbookUndoStack, s.workbook],
      workbookRedoStack: s.workbookRedoStack.slice(0, -1),
    });
  },

  addInvoices: (items) => {
    set((s) => ({ invoices: [...s.invoices, ...items] }));
    get().logAction('accounting', 'import-invoices', `Imported ${items.length} XML invoice(s).`);
  },
  clearInvoices: () => set({ invoices: [] }),
  setMisaRules: (rules) => {
    set((s) => {
      const misaRulesByCompany = { ...s.misaRulesByCompany, [s.activeCompanyId]: rules };
      const next = { ...s, misaRulesByCompany };
      persistSnapshot(next);
      return { misaRulesByCompany };
    });
  },
  setEmployees: (list) => set({ employees: list }),
  setActiveDocText: (text) => set({ activeDocText: text }),
  refreshRulePackVersion: () => set({ rulePackVersion: defaultRuleEngine.getBundle().bundleVersion }),

  addNote: (title, content) => {
    const note: QuickNote = { id: `n-${Date.now()}`, title, content, updatedAt: new Date().toISOString() };
    set((s) => {
      const notes = [note, ...s.notes];
      const next = { ...s, notes };
      persistSnapshot(next);
      return { notes };
    });
  },
  deleteNote: (id) => {
    set((s) => {
      const notes = s.notes.filter((n) => n.id !== id);
      const next = { ...s, notes };
      persistSnapshot(next);
      return { notes };
    });
  },
  addTask: (title, dueDate) => {
    const task: TaskReminder = { id: `t-${Date.now()}`, title, dueDate, done: false };
    set((s) => {
      const tasks = [task, ...s.tasks];
      const next = { ...s, tasks };
      persistSnapshot(next);
      return { tasks };
    });
  },
  toggleTask: (id) => {
    set((s) => {
      const tasks = s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t));
      const next = { ...s, tasks };
      persistSnapshot(next);
      return { tasks };
    });
  },
  deleteTask: (id) => {
    set((s) => {
      const tasks = s.tasks.filter((t) => t.id !== id);
      const next = { ...s, tasks };
      persistSnapshot(next);
      return { tasks };
    });
  },
  pushClipboard: (text) => {
    if (!text.trim()) return;
    set((s) => ({ clipboardHistory: [text, ...s.clipboardHistory.filter((c) => c !== text)].slice(0, 30) }));
  },
  saveWorkflow: (preset) => {
    const item: WorkflowPreset = { ...preset, id: `wf-${Date.now()}`, savedAt: new Date().toISOString().slice(0, 10) };
    set((s) => {
      const workflows = [item, ...s.workflows];
      const next = { ...s, workflows };
      persistSnapshot(next);
      return { workflows };
    });
  },
  setAiSettings: (patch) => set((s) => ({ aiSettings: { ...s.aiSettings, ...patch } })),
}));
