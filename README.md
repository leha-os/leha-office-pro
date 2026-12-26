# LEHA Office Pro

**Bộ công cụ văn phòng Windows dành cho kế toán, nhân sự và hành chính tại Việt Nam.**

![LEHA Office Pro](assets/brand/png/logo-light.png)

[Tải cho Windows x64](https://github.com/leha-os/leha-office-pro/releases/latest) · [Nhật ký phiên bản](CHANGELOG.md) · [Giấy phép Apache 2.0](LICENSE)

LEHA Office Pro tập hợp công cụ soạn thảo, bảng tính, PDF, kế toán và nhân sự trong một ứng dụng. Chọn việc cần làm từ launcher của từng phân hệ. Tài liệu được xử lý trên máy. Bộ nhận dạng chữ tiếng Việt cài thêm khi cần.

| Phân hệ | Công việc thường dùng |
| --- | --- |
| Văn bản và bảng tính | Soạn DOCX theo mẫu, trộn thư, kiểm tra công thức và so sánh hai tệp. |
| PDF và hóa đơn | Gộp, tách, nén PDF. Scan tiếng Việt và xuất hồ sơ ZIP có PDF tìm kiếm được và bảng Excel rà soát. |
| Kế toán, thuế và nhân sự | Đối soát hóa đơn, lập bảng kê, theo dõi lịch thuế và tính lương Gross/Net. |
| Trình chiếu, dự án và sơ đồ | Dùng mẫu PPTX, lập tiến độ Gantt, mở và lưu sơ đồ `.drawio`. |

Bản Windows 0.6.2 có bộ cài và bản portable. Bộ cài hiện chưa có chữ ký số Authenticode. Mã SHA-256 được đính kèm từng bản phát hành để đối chiếu tệp tải về.

Copyright © 2026 Le Ha.

## Overview

LEHA Office Pro consolidates everyday office productivity and Vietnamese compliance workflows inside a single local-first Windows desktop application (Tauri v2 + Rust + React + TypeScript). All documents, spreadsheets, invoices, payroll tables, and tax drafts are processed **locally on the user's machine** without requiring login, cloud storage, or a server.

## Core Capabilities

- **Office Suite**
  - **Spreadsheet (Priority #1)**: Multi-sheet grid, Excel-familiar Ribbon and Formula Bar, 80+ accounting/lookup/dynamic-array/date/financial formulas (plus `VN_WORDS`, `EN_WORDS`, `VAT_FROM_NET`, `VAT_FROM_GROSS`), circular-reference detection, identifier protection (MST/CCCD/employee code leading zeros preserved), Pivot Table + chart, sheet diff, duplicate/MST/CCCD anomaly scanner, Unicode/VNI/TCVN3 cell cleaner, XLSX/XLS/ODS/CSV import & export, print-to-PDF.
  - **Document**: Decree 30/2020/NĐ-CP templates (Official Letter, Decision, Notice, Proposal, Minutes, Labor Contract, Offer Letter), live A4 preview, compliance checker, Vietnamese spacing/punctuation linter, DOCX import (`mammoth`), DOCX export (`docx` with 40/60 borderless header table), batch Mail Merge to ZIP.
  - **Presentation**: Eleven editable starter decks for HR, finance, tax and projects, four themes, local draft recovery, presenting mode and PPTX export.
  - **Project**: Seven starter plans, working-day Gantt scheduling, milestones, critical path, Excel and Project XML export.
  - **Diagrams**: Local diagram editor powered by React Flow, with five HR, accounting and administration templates. Open compressed or uncompressed diagrams.net files, edit common shapes and connectors, and export editable `.drawio` or SVG. For a multipage file, choose the page to edit.
- **Accounting Center**: Local batch e-invoice XML/ZIP/PDF parser (TT78/NĐ123 `<HDon>`), auto input/output classification by company MST, duplicate/arithmetic/signature-node/non-cash-threshold warnings, Excel summary & line-item exports, original XML ZIP archival, MISA AMIS/SME mapping rules & export, exact vs suggested reconciliation, aging report, depreciation schedule, VAT/loan/break-even/NPV/IRR/ROI calculators, Vietnamese & English number-to-words.
- **Tax Center**: Dynamic **Versioned Regulatory Rule Engine** (effective-date lookup for PIT, VAT, SI, regional wages — importable JSON rule packs for 2027+ with no rebuild required), Form `01/GTGT` draft aggregator & HTKK-compatible XML draft export, batch tax XML reader, tax obligation calendar, searchable Legal Library with old-vs-new policy comparisons and compliance checklist.
- **HR Center**: Exact Gross↔Net & Net↔Gross bisection solver powered by the Rule Engine, overtime multiplier calculator, batch CSV payroll processor, duplicate MST/CCCD/employee ID anomaly scanner, printable payslip HTML export, HR scenario comparison.
- **PDF Studio**: Preview, merge, split, reorder, rotate, stamp, number pages, fill supported AcroForm fields, export to images or text, compress scans and remove document-level information.
- **Invoice Scan & File Compare**: Optional offline Vietnamese OCR, searchable PDFs and ZIP review packs, duplicate detection, batch lookup, and two-file comparisons for PDF, DOCX and spreadsheets.
- **Image & Scan Studio**: Offline resize/rotate/contrast, white-background removal (signatures & stamps to transparent PNG), scan whitening, EXIF/metadata stripping, PNG & PDF export, and batch JPEG/PNG/WebP conversion to ZIP with three resize presets.
- **Data & File Toolkit**: Unicode ↔ VNI ↔ TCVN3 converter, diacritic stripping, name normalization, CSV/JSON/XML/XLSX conversion, split-by-column ZIP, QR code generator (PNG/SVG), SHA-256 hashing & duplicate detection, batch rename preview with JSON undo manifest.
- **Productivity, Smart Workflow & Local AI**: Quick notes, task reminders, clipboard history, formula calculator, color picker, cross-module ZIP workflows (Invoice→01/GTGT+MISA, HR→Contracts), deterministic offline AI assistant with opt-in user-configured API settings (off by default, API key kept in RAM only).

## Architecture & Tech Stack

- **Desktop Runtime**: Tauri v2 (`Rust`) + Microsoft Edge WebView2 (`x86_64-pc-windows-gnu` / `msvc`)
- **Frontend**: React 19, TypeScript 5, Vite 6, Zustand, Inter (`@fontsource/inter`), Lucide Icons
- **Core Libraries**: SheetJS (`xlsx`), `docx`, `mammoth`, `pptxgenjs`, `pdf-lib`, `jszip`, `qrcode`, `recharts`, `rusqlite`, `sha2`, `image`
- **Layered Architecture**: `src/domain` (pure engines) → `src/application` (state & orchestration) → `src/infrastructure` (file/Tauri adapters) → `src/ui` (Ribbon UX & views), mirrored in `src-tauri/src/{domain,infrastructure,commands}.rs`.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/ROADMAP.md](docs/ROADMAP.md), [docs/FEATURE_MATRIX.md](docs/FEATURE_MATRIX.md), and [docs/COMPATIBILITY_REPORT.md](docs/COMPATIBILITY_REPORT.md).

## Installation & Downloads

Download the latest release from GitHub Releases (`https://github.com/leha-os/leha-office-pro/releases`), verify checksums against `SHA256SUMS.txt`, and run either:
- `LEHA-Office-Pro-0.6.2-setup.exe` (Windows installer, NSIS — **unsigned**)
- `LEHA-Office-Pro-0.6.2-portable-win-x64.zip` (extract and run `leha-office-pro.exe`)

See [OCR setup and release instructions](docs/OCR_AND_RELEASE.md) for the optional engine, file comparisons, and standalone regulatory updates.

The installer registers LEHA Office Pro under Windows **Open with** and **Settings → Apps → Default apps** for DOCX, XLSX, XLS, CSV, PDF and DRAWIO. Choose the default for each extension in Windows. DOCX opens as editable text, spreadsheets open in the workbook editor, PDF opens in the page viewer, and DRAWIO opens in the diagram editor. The source file is kept intact.

## Build From Source (One Command)

Prerequisites: Node.js 22.18+, Rust stable toolchain, Windows 10/11 x64 with WebView2.

```powershell
# Install dependencies, run tests, scan for secrets, and build release artifacts
./scripts/build-release.ps1
```

For a trusted Windows release, run `./scripts/build-release.ps1 -SigningThumbprint <thumbprint>` on a Windows signing workstation with a valid Authenticode certificate in the current user's Personal store. For managed hardware or cloud signing, pass `-SigningCommand` with the configured signer and the Tauri `%1` path placeholder. The release script verifies trust and timestamp on the application and installer. The tag workflow stores unsigned Windows builds as drafts.

Manual steps:

```bash
npm install
npm run brand:generate
npm test
npm run scan:secrets
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

## Security & Privacy

- Offline-first and local-first: zero telemetry, zero mandatory login, zero background daemons.
- Tax portal passwords are never requested or stored; no CAPTCHA bypassing or automated tax submission is performed.
- Application update checks are manual. Tax rule checks can also run daily while the app is open if enabled under **Thuế → Cập nhật quy tắc**. The app previews each pack and applies it after approval. The independent regulatory workflow publishes `leha-rules.json` when the reviewed rule source changes. The bundled pack and local JSON import are also available.

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE), [NOTICE](NOTICE), and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
