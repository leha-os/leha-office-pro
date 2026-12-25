# Architecture

## Layered Design

LEHA Office Pro enforces strict separation across four layers on both frontend (TypeScript) and desktop backend (Rust):

1. **Domain (`src/domain/`, `src-tauri/src/domain.rs`)**
   - Pure business logic, types, deterministic calculation engines, parsers, and validators.
   - Zero UI imports, zero network side effects, zero `eval()`.
   - Single Source of Truth for formulas, tax rules, payroll, reconciliation, invoice validation, and Decree 30 checks.
2. **Application (`src/application/`)**
   - Workspace state store (Zustand), company/MST isolation, multi-tab lifecycle, Split View, Quick Access pinning, undo/redo stacks, audit log, and autosave snapshot orchestration.
3. **Infrastructure (`src/infrastructure/`, `src-tauri/src/infrastructure.rs`)**
   - File format adapters (SheetJS, docx, mammoth, pptxgenjs, pdf-lib, JSZip, QRCode).
   - Tauri IPC bridge with safe browser fallback for pure web tests.
   - SQLite workspace persistence (`rusqlite`), SHA-256 hashing & duplicate directory scanner, and opt-in GitHub Releases client (`reqwest`).
4. **Presentation (`src/ui/`, `src/App.tsx`)**
   - Tokenized light/dark Design System (`tokens.css`, `app.css`), Ribbon Toolbar, Formula Bar, interactive grid, lazy-loaded module panes (`React.lazy`).

## Versioned Regulatory Rule Engine

Tax, VAT, PIT, social insurance, and regional minimum wage parameters are **never hardcoded inside calculator functions**. Every calculation takes an effective date (`YYYY-MM-DD`) and resolves the latest matching rule pack (`effectiveFrom <= date <= effectiveTo`). Users can export/import future JSON rule packs (2027, 2028+) directly inside the Tax Center without rebuilding the application.

## Security & Privacy Invariants

- Local-first by default: no telemetry, no login server, no automatic external upload.
- Original XML invoices and source files are never overwritten; exports create new archives/files.
- AI Assistant runs a deterministic offline engine by default. Optional user-configured API keys live strictly in RAM during the session.
- Binary CSP restricts connections to `self`, `api.github.com` (manual update check), and explicit user-configured AI endpoints.
- Tax portal automation never stores credentials, bypasses CAPTCHAs, or submits/cancels returns automatically.
