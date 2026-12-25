# Feature Matrix (Reference, Upgraded & New)

Status key:
- **Implemented (v0.1.0)**: Real working logic shipped and available in UI.
- **Planned (Phase 2/3/4)**: Explicitly scheduled in [ROADMAP.md](ROADMAP.md); **no fake/dead UI buttons**.

| Domain | Capability | Source Classification | v0.1.0 Status | Notes |
| --- | --- | --- | --- | --- |
| Spreadsheet | XLSX/XLS/ODS/CSV read & export | Reference + Upgraded | Implemented | SheetJS CE (`xlsx`) |
| Spreadsheet | 80+ Excel, lookup, dynamic array, date & financial formulas | Reference + Upgraded | Implemented | Deterministic parser (no `eval()`) |
| Spreadsheet | `VN_WORDS`, `EN_WORDS`, `VAT_FROM_NET`, `VAT_FROM_GROSS` | Upgraded | Implemented | Vietnamese accounting rules |
| Spreadsheet | Leading-zero identifier protection (MST/CCCD/Emp ID) | New | Implemented | Prevents silent numeric truncation |
| Spreadsheet | Pivot Table + live bar chart, Sheet Diff, Formula Audit | Upgraded | Implemented | Cycle detection included |
| Spreadsheet | Conditional formatting (duplicates), anomaly scanner (MST/CCCD) | New | Implemented | Mod-11 MST check |
| Spreadsheet | Unicode/VNI/TCVN3 cell cleaner | New | Implemented | Inside Spreadsheet & Data Toolkit |
| Spreadsheet | 100k+ row virtualized grid & Web Worker calc | New | Planned (Phase 3) | Standard DOM table in v0.1.0 |
| Document | Decree 30/2020/NĐ-CP templates & checker | Reference (`mroffice`) | Implemented | 7 templates + A4 margins check |
| Document | DOCX import/export (40/60 borderless header) | Reference (`mroffice`) | Implemented | `mammoth` + `docx` |
| Document | Batch Mail Merge CSV/Spreadsheet → DOCX ZIP | Upgraded | Implemented | Generates real `.docx` files |
| Document | Track Changes, visual WYSIWYG DOCX round-trip | New | Planned (Phase 2) | Text/template editor in v0.1.0 |
| Presentation | Slide builder, themes, KPI layouts, Presenter View, PPTX export | Reference (`mroffice`) | Implemented | `pptxgenjs` |
| Presentation | Phone remote via LAN/Wi-Fi QR | Reference (`mroffice`) | Planned (Phase 3) | Deferred for security & LAN listener |
| Accounting | E-invoice XML/ZIP/PDF batch import & pairing | Reference (`xu-ly-hoa-don`) | Implemented | TT78/NĐ123 `<HDon>` schema |
| Accounting | Duplicate, arithmetic, signature-node & non-cash warnings | Upgraded | Implemented | Dynamic threshold from Rule Engine |
| Accounting | Excel summary/line-item export + original XML ZIP archive | Reference + Upgraded | Implemented | Source XML untouched |
| Accounting | MISA AMIS/SME mapping rules per company & export | Reference + Upgraded | Implemented | Persisted per workspace |
| Accounting | Exact vs suggested reconciliation, Aging, Depreciation | New | Implemented | Exports variance Excel |
| Accounting | Financial tools (VN/EN words, VAT, Loan, BEP, NPV/IRR/ROI) | New | Implemented | Loan exports to Excel |
| Accounting | Authorized Tax Portal batch download | Reference (`xu-ly-hoa-don`) | Planned (Phase 4) | Requires user-logged-in session companion |
| Tax | Versioned Regulatory Rule Engine (JSON import/export) | New (Upgraded vs 2026-only) | Implemented | Zero hardcoded 2026 constants |
| Tax | Form `01/GTGT` draft aggregator & HTKK XML export | Reference (`xu-ly-hoa-don`) | Implemented | Clearly marked Draft |
| Tax | Batch tax XML parser (tờ khai, thông báo, GNT) | Reference (`tai-to-khai`) | Implemented | Offline XML reader |
| Tax | Legal Library, Old-vs-New comparison, Compliance checklist | Reference (`cam-nang-thue-2026`) | Implemented | Multi-year effective-date filter |
| HR | Gross↔Net & Net↔Gross exact solver via Rule Engine | Upgraded | Implemented | Bisection to ≤ 1 VND |
| HR | Batch CSV payroll, OT exemptions, anomaly detection, payslips | New | Implemented | Duplicate MST/CCCD/code |
| PDF Studio | Merge, split, rotate, watermark, page numbers, images→PDF, `/Sig` check | Reference + Upgraded | Implemented | `pdf-lib` |
| PDF Studio | USB Token / PKCS#11 / PAdES signing & redaction/OCR | Reference (`mroffice`) | Planned (Phase 2/3) | Requires hardware certs & native crypto |
| Image Studio | Resize, rotate, contrast, white-BG removal, scan whitening, strip EXIF | Reference (`mroffice`) + New | Implemented | Offline Canvas |
| Data Toolkit | Unicode/VNI/TCVN3, CSV/JSON/XML/XLSX, split ZIP, QR, SHA-256, rename preview | New | Implemented | Manifest JSON for safe undo |
| Productivity | Notes, tasks, clipboard history, formula calc, color picker | New | Implemented | Persisted locally |
| Workflow | Invoice→01/GTGT+MISA ZIP & HR→Contracts DOCX ZIP | New | Implemented | Non-destructive outputs |
| AI Assistant | Local deterministic offline assistant + opt-in API config | New | Implemented | API key RAM-only, off by default |
