# Changelog

All notable changes to **LEHA Office Pro** are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.6.2]

- Removed the hard-coded signing badge from the welcome screen and About dialog. The release page documents the actual installer signing status.
- Updated the app introduction and GitHub home page with Vietnamese workflow and download information.

## [0.6.1] - 2026-12-26

- Fixed Windows WebView2 binary requests for one-button invoice OCR and optional qpdf tools.
- Included a native Excel review workbook alongside the CSV in scanned invoice ZIPs.

## [0.6.0] - 2026-12-26

- Added a searchable diagram launcher and an offline React Flow editor with five business templates.
- Import compressed and uncompressed diagrams.net files or select a page from a multipage file. Export editable .drawio and SVG.
- The Windows installer registers the app as an option for opening .drawio files.

## [0.5.1] - 2026-12-26

- Read raw Windows WebView2 byte responses correctly when opening documents from Explorer or using optional PDF engines.
- Open PDF Studio directly on the first page of an associated PDF.

## [0.5.0] - 2026-12-25

- Start directly in a searchable office launcher with categories and pinned apps. Every module opens its own launcher.
- PDF Studio presents 31 searchable tool entries, each with a dedicated workflow.
- Added rotated-page-aware spread splitting and page numbering, selectable rotation, blank-page detection, metadata editing, attachment ZIP export, Vietnamese watermarks, grayscale and ZIP batch compression.
- Removed spaces around slash separators in built-in UI text while preserving imported document content.
- Added 23 templates across Word, Excel, presentations and projects, including administrative forms, recruiting, cash-flow and asset tracking.
- Added offline batch image conversion and resize presets with ZIP export.
- The Windows installer registers for Open with and Default apps for DOCX, XLSX, XLS, CSV and PDF.

## [0.4.0] - 2026-12-25

- PDF Studio toolbox with page assembly, split-to-ZIP, N-up/booklet layout, crop, overlay, form flattening, Unicode labels, PNG stamps, raster redaction, DOCX text and XLSX table extraction, and direct OCR and comparison tabs.
- Optional qpdf for structure checks, repair copies, lossless recompression and web linearization.
- Word find and replace, four new internal templates and a direct comparison entry point. Excel cell search, guarded bulk replacement, and filtered rows copied to a value-only sheet.
- Accounting export bundles uploaded XML and PDF originals in one ZIP with an invoice and attachment index.

## [0.3.0] - 2026-12-25

- Optional offline Tesseract and a verified Vietnamese language pack.
- Invoice scan workflow with searchable PDF, text, ZIP review pack, exact duplicate detection and batch search.
- Two-file comparison for PDF, DOCX, spreadsheets, text and binary files.
- LEHA icon on the NSIS setup executable and independent GitHub regulatory pack workflow.

## [0.2.0] - 2026-12-25

- Six editable slide decks, local draft recovery and PPTX export. Four spreadsheet templates and a payroll import template.
- Project planning with Gantt, finish-to-start dependencies, milestones, critical path, Excel and Project XML.
- PDF preview, ordered page export, scan compression, document information removal, JPEG/text export and filling supported AcroForm fields.
- Five-tier resident employment PIT from tax year 2026, eligible overtime treatment, additional payroll inputs and CIT estimates.
- Persistent rule packs with validation, source preview, opt-in GitHub checks and manual approval before activation.
- Stripped Windows binaries and on-demand document, presentation and PDF libraries.

## [0.1.0] - 2026-12-25

### Added
- Initial MVP release of **LEHA Office Pro** (`unsigned`, Windows 10/11 x64).
- Brand identity asset pack: master SVG, light/dark/transparent variants, multi-resolution PNGs, Windows `.ico`, favicons, and Android adaptive/legacy mipmaps.
- Familiar Office UX shell with Top Quick Access Toolbar (pinnable tools), multi-tab documents, collapsible module sidebar, Split View, `Ctrl+K` global command palette, Light/Dark themes, bundled Inter font, and workspace isolation per company/MST.
- **Spreadsheet**: Multi-sheet editor, Ribbon Toolbar, Formula Bar, 80+ deterministic Excel/lookup/dynamic-array/date/financial/Vietnamese formulas, circular-reference detection, identifier leading-zero protection, Pivot Table & Recharts chart, sheet diff, MST/CCCD/duplicate anomaly finder, Unicode/VNI/TCVN3 cell cleaner, XLSX/XLS/ODS/CSV import/export, and print-to-PDF.
- **Document**: Decree 30/2020/NĐ-CP templates (7 types), live A4 preview, compliance checker, Vietnamese spacing/punctuation linter, DOCX import/export, and batch Mail Merge to ZIP.
- **Presentation**: Slide editor, 4 corporate themes, KPI/bullet layouts, full-screen Presenter View with timer, and PPTX export.
- **Accounting Center**: Local e-invoice XML/ZIP/PDF parser & pairing, duplicate/arithmetic/signature/non-cash-threshold warnings, Excel summary & line-item exports, original XML ZIP archival, MISA AMIS/SME mapping & export, exact-vs-suggested reconciliation, aging report, depreciation schedule, and financial calculators.
- **Tax Center**: Versioned effective-date Regulatory Rule Engine (PIT, VAT, SI, regional wages; importable JSON packs for 2027+), Form `01/GTGT` draft aggregator & HTKK XML export, batch tax XML parser, tax calendar, searchable Legal Library, old-vs-new comparisons, and compliance checklist.
- **HR Center**: Exact Gross↔Net / Net↔Gross solver driven by Rule Engine, overtime multiplier calculator, batch CSV payroll processor, anomaly detection, printable payslip export, and salary scenario comparison.
- **PDF Studio, Image & Scan Studio, Data & File Toolkit, Productivity Toolkit, Smart Workflow, and Local-first AI Assistant**.
- Rust Tauri v2 backend commands for SHA-256 hashing, duplicate file scanning, safe batch rename, SQLite workspace KV storage, and opt-in GitHub Releases update checking.
- Automated Vitest unit test suite (16 tests), Rust unit tests, secret scanner, one-command Windows release script, and GitHub Actions CI/Release workflows.
