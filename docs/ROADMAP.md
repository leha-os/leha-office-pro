# Phased Implementation Roadmap & MVP Prioritization

## MVP Prioritization Criteria

Every requested capability across the 14 specifications is evaluated using a weighted score (1–5 scale, max weighted score = `5.0`):

| Criterion | Weight | Rationale |
| --- | --- | --- |
| **Daily Frequency & Pain Saved** | 30% | Tasks accountants, HR, and admin staff perform daily/monthly across fragmented websites |
| **Data Accuracy & Compliance Risk Reduction** | 25% | Eliminates silent MST/leading-zero corruption, wrong tax-year rules, and reconciliation errors |
| **Offline Local-First Feasibility** | 20% | Works reliably on Windows without servers, credentials, or external API dependencies |
| **Low Licensing & Maintenance Risk** | 15% | Built on verified permissive OSS libraries without reinventing fragile binary engines |
| **Independent Hardware / Portal Coupling** | 10% | Items requiring USB tokens, WIA scanners, or volatile government portals are deferred safely |

Features scoring **>= 4.0** without external hardware/portal blockers form **Phase 1 (MVP v0.1.0)**.

---

## Phased Delivery Plan

### Phase 1 — MVP Release (`v0.1.0` · Current)
- Brand identity pack, Office Ribbon shell, multi-tab, Split View, Command Palette (`Ctrl+K`), Dark/Light theme, Inter font, workspace/MST isolation.
- **Spreadsheet core**: 80+ formulas, cycle detection, leading-zero protection, Pivot + chart, Sheet Diff, anomaly scanner, VNI/TCVN3 cleaner, XLSX/XLS/ODS/CSV I/O.
- **Document core**: Decree 30/2020/NĐ-CP templates, checker, linter, DOCX import/export, batch Mail Merge → ZIP.
- **Presentation core**: Slide builder, corporate themes, Presenter View, PPTX export.
- **Accounting core**: Local XML/ZIP/PDF invoice parser & pairing, duplicate/signature/non-cash warnings, Excel summary/lines, XML archive ZIP, MISA AMIS/SME export, reconciliation, aging, depreciation, financial calculators.
- **Tax core**: Versioned Rule Engine (`2026.12.1`), Form `01/GTGT` draft + HTKK XML, batch tax XML parser, tax calendar, Legal Library, old-vs-new comparison, compliance checklist.
- **HR core**: Exact Gross↔Net / Net↔Gross solver, OT calculator, batch CSV payroll, anomaly detection, printable payslips, scenario comparison.
- **Supporting studios**: PDF merge/split/rotate/watermark/inspect, offline image background removal & scan whitening, Unicode/VNI/TCVN3/QR/SHA-256/rename preview, Productivity tools, Smart Workflows, Local-first AI assistant.
- **Engineering & Packaging**: Unit tests (TS + Rust), secret scanner, one-command Windows release script, GitHub Actions CI/Release pipelines.

### Phase 2 — Enterprise Depth & Native Hardware (`v0.2.0`)
- Native **Digital Sign (`PAdES` / `PKCS#7`)** via Windows Certificate Store (`CryptoAPI`/`CNG`), `.pfx`/`.p12` signing, USB Token (`PKCS#11`: VGCA, VNPT-CA, Viettel-CA, BKAV-CA, FPT-CA), multi-position drag-to-sign, and independent SHA-256/timestamp validation.
- **Spreadsheet Power Tools**: Multi-workbook comparison, full Power Query visual pipeline editor, Print Area / Repeat Header Rows page setup, richer Excel chart types, Flash Fill & AutoFill handle.
- **Document Rich Editing**: Full formatted DOCX round-trip preserving tables/styles/images, Track Changes & Comments, TOC auto-generation.
- **PDF Studio Expansion**: Embedded `pdfjs-dist` canvas viewer with annotations, drag-reorder pages, true PDF redaction, password encryption, PDF↔Excel table extraction.

### Phase 3 — OCR, LAN Collaboration & Scale (`v0.3.0`)
- Offline **Tesseract OCR** (Vietnamese + English traineddata) for scanned PDFs/images and screen-region OCR capture.
- **LAN & Wi-Fi QR Transfer + Presentation Phone Remote** (local HTTP/WebSocket listener with ephemeral PIN, opt-in firewall notice).
- **WIA/TWAIN Scanner integration** and perspective deskew correction.
- Virtualized spreadsheet viewport targeting 100k+ rows via Web Worker formula evaluation.
- Windows Global Shortcuts, desktop floating pin notes, and screenshot annotation tool.

### Phase 4 — Production Hardening & Ecosystem (`v1.0.0`)
- Code-signed Windows EV/OV certificate for SmartScreen-clean Setup EXE + signed auto-update verification.
- Optional **assisted browser companion** for authorized Tax Portal / E-Invoice Portal downloads using the user's own logged-in session (strictly no stored passwords, no CAPTCHA bypass, rate-limited pause/resume).
- Verified cross-version **Microsoft Excel / Word / PowerPoint / HTKK / MISA** round-trip automated regression suite on Windows VMs.
- Independent security audit, performance benchmark report, and crash-recovery power-loss test matrix.
