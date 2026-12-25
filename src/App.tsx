// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { lazy, Suspense, useEffect } from 'react';
import {
  Home,
  FileSpreadsheet,
  FileText,
  Presentation,
  GanttChartSquare,
  ReceiptText,
  Scale,
  ScanLine,
  Users,
  FileBox,
  Image as ImageIcon,
  Database,
  Wrench,
  Workflow,
  Bot,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Columns2,
  Sun,
  Moon,
  Info,
  Pin,
  X,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { MODULE_LABELS, useAppStore, type ModuleId } from '@application/appStore';
import { APP_NAME, ABOUT_SUMMARY } from '@domain/shared/types';
import { AboutModal, SplashOverlay } from '@ui/components/Overlays';
import { CommandPalette } from '@ui/components/CommandPalette';
import { useRuleUpdates } from '@application/ruleUpdates';

const HomeModule = lazy(() => import('@ui/modules/HomeModule').then((m) => ({ default: m.HomeModule })));
const SpreadsheetModule = lazy(() => import('@ui/modules/SpreadsheetModule').then((m) => ({ default: m.SpreadsheetModule })));
const DocumentModule = lazy(() => import('@ui/modules/DocumentModule').then((m) => ({ default: m.DocumentModule })));
const PresentationModule = lazy(() => import('@ui/modules/PresentationModule').then((m) => ({ default: m.PresentationModule })));
const ProjectModule = lazy(() => import('@ui/modules/ProjectModule').then((m) => ({ default: m.ProjectModule })));
const AccountingModule = lazy(() => import('@ui/modules/AccountingModule').then((m) => ({ default: m.AccountingModule })));
const TaxModule = lazy(() => import('@ui/modules/TaxModule').then((m) => ({ default: m.TaxModule })));
const HrModule = lazy(() => import('@ui/modules/HrModule').then((m) => ({ default: m.HrModule })));
const PdfStudioModule = lazy(() => import('@ui/modules/PdfStudioModule').then((m) => ({ default: m.PdfStudioModule })));
const ScanReviewModule = lazy(() => import('@ui/modules/ScanReviewModule').then((m) => ({ default: m.ScanReviewModule })));
const ImageStudioModule = lazy(() => import('@ui/modules/ImageStudioModule').then((m) => ({ default: m.ImageStudioModule })));
const DataToolkitModule = lazy(() => import('@ui/modules/DataToolkitModule').then((m) => ({ default: m.DataToolkitModule })));
const ProductivityModule = lazy(() => import('@ui/modules/ProductivityModule').then((m) => ({ default: m.ProductivityModule })));
const WorkflowModule = lazy(() => import('@ui/modules/WorkflowModule').then((m) => ({ default: m.WorkflowModule })));
const AiAssistantModule = lazy(() => import('@ui/modules/AiAssistantModule').then((m) => ({ default: m.AiAssistantModule })));

const MODULE_ICONS: Record<ModuleId, typeof Home> = {
  home: Home,
  spreadsheet: FileSpreadsheet,
  document: FileText,
  presentation: Presentation,
  project: GanttChartSquare,
  accounting: ReceiptText,
  tax: Scale,
  hr: Users,
  pdf: FileBox,
  scan: ScanLine,
  image: ImageIcon,
  data: Database,
  productivity: Wrench,
  workflow: Workflow,
  ai: Bot,
};

const SIDEBAR_GROUPS: Array<{ title: string; items: ModuleId[] }> = [
  { title: 'Văn phòng', items: ['home', 'spreadsheet', 'document', 'presentation', 'project'] },
  { title: 'Nghiệp vụ', items: ['accounting', 'tax', 'hr'] },
  { title: 'Công cụ', items: ['pdf', 'scan', 'image', 'data', 'productivity', 'workflow', 'ai'] },
];

function renderModule(module: ModuleId) {
  switch (module) {
    case 'home': return <HomeModule />;
    case 'spreadsheet': return <SpreadsheetModule />;
    case 'document': return <DocumentModule />;
    case 'presentation': return <PresentationModule />;
    case 'project': return <ProjectModule />;
    case 'accounting': return <AccountingModule />;
    case 'tax': return <TaxModule />;
    case 'hr': return <HrModule />;
    case 'pdf': return <PdfStudioModule />;
    case 'scan': return <ScanReviewModule />;
    case 'image': return <ImageStudioModule />;
    case 'data': return <DataToolkitModule />;
    case 'productivity': return <ProductivityModule />;
    case 'workflow': return <WorkflowModule />;
    case 'ai': return <AiAssistantModule />;
  }
}

export default function App() {
  const automaticRuleCheck = useRuleUpdates((s) => s.automatic);
  const pendingRulePack = useRuleUpdates((s) => s.candidate);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const tabs = useAppStore((s) => s.tabs);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openModule = useAppStore((s) => s.openModule);
  const closeTab = useAppStore((s) => s.closeTab);
  const pinnedTools = useAppStore((s) => s.pinnedTools);
  const togglePinTool = useAppStore((s) => s.togglePinTool);
  const splitView = useAppStore((s) => s.splitView);
  const toggleSplitView = useAppStore((s) => s.toggleSplitView);
  const secondaryModule = useAppStore((s) => s.secondaryModule);
  const setSecondaryModule = useAppStore((s) => s.setSecondaryModule);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setAboutOpen = useAppStore((s) => s.setAboutOpen);
  const companies = useAppStore((s) => s.companies);
  const activeCompanyId = useAppStore((s) => s.activeCompanyId);
  const setActiveCompany = useAppStore((s) => s.setActiveCompany);
  const formulaIssues = useAppStore((s) => s.formulaIssues);
  const rulePackVersion = useAppStore((s) => s.rulePackVersion);
  const toastMessage = useAppStore((s) => s.toastMessage);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!automaticRuleCheck) return;
    const check = () => { void useRuleUpdates.getState().check(true); };
    check();
    const timer = window.setInterval(check, 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [automaticRuleCheck]);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const activeCompany = companies.find((c) => c.id === activeCompanyId) ?? companies[0];

  return (
    <div className="app-shell">
      {/* Top Quick Access & Brand Bar */}
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="brand-mark-btn" onClick={() => openModule('home')} title={APP_NAME}>
            <img src="/brand/leha-office-pro-mark.svg" alt={APP_NAME} />
            <span>{APP_NAME}</span>
          </button>
          <button type="button" className="qat-btn" onClick={toggleSidebar} title="Thu gọn / Mở rộng thanh bên">
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
          <div className="topbar-divider" />
          {pinnedTools.map((mod) => {
            const Icon = MODULE_ICONS[mod];
            return (
              <button
                key={mod}
                type="button"
                className={`qat-btn ${activeTab.module === mod ? 'active' : ''}`}
                title={MODULE_LABELS[mod]}
                onClick={() => openModule(mod)}
              >
                <Icon size={14} />
              </button>
            );
          })}
        </div>

        <button type="button" className="search-trigger" onClick={() => setCommandPaletteOpen(true)}>
          <Search size={13} />
          <span>Tìm công cụ, phân hệ, chức năng...</span>
          <kbd>Ctrl+K</kbd>
        </button>

        <div className="topbar-right">
          <select
            className="company-select"
            value={activeCompanyId}
            onChange={(e) => setActiveCompany(e.target.value)}
            title="Chọn Workspace công ty / MST"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}{c.taxCode ? ` (${c.taxCode})` : ''}
              </option>
            ))}
          </select>
          <button type="button" className={`qat-btn ${splitView ? 'active' : ''}`} onClick={toggleSplitView} title="Chia đôi màn hình (Split View)">
            <Columns2 size={14} />
          </button>
          <button type="button" className="qat-btn" onClick={toggleTheme} title="Đổi giao diện Sáng / Tối">
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button type="button" className="qat-btn" onClick={() => setAboutOpen(true)} title="Thông tin ứng dụng & Cập nhật">
            <Info size={14} />
          </button>
        </div>
      </header>

      <div className="workspace-body">
        {/* Collapsible Sidebar */}
        <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
          {SIDEBAR_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="sidebar-group-title">{group.title}</div>
              {group.items.map((mod) => {
                const Icon = MODULE_ICONS[mod];
                const isPinned = pinnedTools.includes(mod);
                return (
                  <div
                    key={mod}
                    className={`nav-item ${activeTab.module === mod ? 'active' : ''}`}
                    role="button"
                    tabIndex={0}
                    title={MODULE_LABELS[mod]}
                    onClick={() => openModule(mod)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') openModule(mod); }}
                  >
                    <Icon size={15} style={{ flexShrink: 0 }} />
                    <span className="nav-label">{MODULE_LABELS[mod]}</span>
                    <span
                      className={`pin-icon ${isPinned ? 'pinned' : ''}`}
                      title={isPinned ? 'Bỏ ghim khỏi thanh trên' : 'Ghim lên thanh trên'}
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePinTool(mod);
                      }}
                    >
                      <Pin size={11} />
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </aside>

        {/* Main Content Column */}
        <div className="content-column">
          <div className="tab-strip">
            {tabs.map((tab) => {
              const Icon = MODULE_ICONS[tab.module];
              return (
                <div
                  key={tab.id}
                  className={`doc-tab ${tab.id === activeTab.id ? 'active' : ''}`}
                  role="tab"
                  aria-selected={tab.id === activeTab.id}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={12} />
                  <span>{tab.title}</span>
                  {tabs.length > 1 && (
                    <button
                      type="button"
                      className="doc-tab-close"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(tab.id);
                      }}
                    >
                      <X size={11} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="panes-container">
            <main className="pane-primary">
              <Suspense fallback={<div style={{ padding: 20, color: 'var(--text-muted)' }}>Đang nạp phân hệ...</div>}>
                {renderModule(activeTab.module)}
              </Suspense>
            </main>

            {splitView && (
              <section className="pane-secondary">
                <div className="pane-secondary-header">
                  <strong>Khung song song:</strong>
                  <select
                    value={secondaryModule}
                    onChange={(e) => setSecondaryModule(e.target.value as ModuleId)}
                    style={{ height: 22, border: '1px solid var(--border-strong)', borderRadius: 3, background: 'var(--bg-surface)', fontSize: 11.5 }}
                  >
                    {(Object.keys(MODULE_LABELS) as ModuleId[]).map((id) => (
                      <option key={id} value={id}>{MODULE_LABELS[id]}</option>
                    ))}
                  </select>
                  <button type="button" className="tool-btn" style={{ marginLeft: 'auto', height: 22 }} onClick={toggleSplitView}>
                    <X size={12} /> Đóng
                  </button>
                </div>
                <Suspense fallback={<div style={{ padding: 20, color: 'var(--text-muted)' }}>Đang nạp phân hệ...</div>}>
                  {renderModule(secondaryModule)}
                </Suspense>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* Status Bar & Compact Footer */}
      <footer className="statusbar">
        <div className="statusbar-group">
          <span className="status-badge ok"><ShieldCheck size={12} /> Offline / Local-first</span>
          <span>MST: {activeCompany.taxCode || 'Chưa cấu hình'}</span>
          <span>Rule Pack: {rulePackVersion}</span>
          {pendingRulePack && <button type="button" className="tool-btn" onClick={() => openModule('tax')}>Gói quy tắc chờ duyệt</button>}
          {formulaIssues.length > 0 && (
            <span className="status-badge warn"><AlertTriangle size={12} /> {formulaIssues.length} cảnh báo công thức</span>
          )}
        </div>
        <div className="statusbar-group">
          <span>{ABOUT_SUMMARY}</span>
        </div>
      </footer>

      <SplashOverlay />
      <AboutModal />
      <CommandPalette />
      {toastMessage && <div className="toast">{toastMessage}</div>}
    </div>
  );
}
