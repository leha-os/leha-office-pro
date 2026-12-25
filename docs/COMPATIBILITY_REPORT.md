# Office & Document Format Compatibility Report (v0.1.0)

| Format | Import | Export | Engine | Fidelity & Caveats |
| --- | --- | --- | --- | --- |
| `.xlsx` | Yes | Yes | SheetJS CE 0.18.5 | Preserves cell values, formulas, sheets, and text (`@`) format for leading-zero IDs. Complex Excel charts/pivot caches/macros are not round-tripped in v0.1.0. |
| `.xls` | Yes | Yes | SheetJS CE 0.18.5 | Standard worksheets and values supported. Legacy Excel 4.0 macros stripped. |
| `.xlsm` | Yes (read data/formulas) | Export as `.xlsx` | SheetJS CE 0.18.5 | Macros are intentionally **not executed** for security. |
| `.ods` | Yes | Yes | SheetJS CE 0.18.5 | Basic tabular data and standard formulas. |
| `.csv` | Yes | Yes | SheetJS / Built-in RFC-4180 | UTF-8; quoted commas and newlines handled. |
| `.docx` | Text extraction | Real OOXML `.docx` | `mammoth` + `docx` | Exported Decree 30 `.docx` uses A4 page size, exact mm margins, Times New Roman, and 40/60 borderless header tables compatible with Microsoft Word. Full style/image round-trip editing is planned for Phase 2. |
| `.txt` / `.md` | Yes | Print / `.docx` | Built-in | Plain UTF-8 text. |
| `.pptx` | No (v0.1.0) | Yes | `pptxgenjs` | Generates editable 16:9 OOXML slides with speaker notes, shapes, and KPI cards compatible with Microsoft PowerPoint. |
| `.pdf` | Metadata/Pages/Form/Merge/Split | Yes | `pdf-lib` | Structural manipulation works offline. Full canvas rendering, redaction, encryption, OCR, and PAdES signing are Phase 2/3. |
| `.xml` (E-Invoice) | Yes | HTKK draft XML / archive ZIP | Browser `DOMParser` | Supports Vietnamese TT78/NĐ123 `<HDon>` structure and checks presence of `<SignatureValue>`. |
| `.zip` | Yes | Yes | `JSZip` | Preserves original XML invoice files unchanged in structured folders. |

> **Manual Microsoft Office verification**: Automated tests verify schema generation and round-trip parsing via JS/Rust engines. Final interactive testing inside Microsoft Excel/Word/PowerPoint desktop installations on Windows has **not** yet been executed inside this build environment and should be performed during UAT.
