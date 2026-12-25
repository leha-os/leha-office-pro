# User Guide — LEHA Office Pro v0.1.0

## Getting Started

1. Launch **LEHA Office Pro** (`leha-office-pro.exe` or installed shortcut).
2. Click **Mở không gian làm việc** on the Welcome screen.
3. Open **Tổng quan (Home)** and set your company name, **MST (Tax Code)**, and minimum wage region (`Vùng I–IV`). You can create separate workspaces per company/MST from the same card and switch via the top bar dropdown.
4. Use **`Ctrl+K`** anytime to search all modules and commands. Pin favorite tools from the sidebar star/pin icon onto the top Quick Access Toolbar.
5. Click the **Split View** button in the top right to work with two modules side by side (e.g., Spreadsheet + Tax Center).

## Updating Tax & Labor Legal Rules (2027, 2028+)

LEHA Office Pro uses an effective-date **Versioned Rule Engine**. To adopt future laws without reinstalling or rebuilding the application:

1. Open **Thuế & Pháp lý → Rule Engine & Cập nhật**.
2. Click **Xuất Rule Pack JSON** to download the current template.
3. Add new effective-date entries (`effectiveFrom`, `effectiveTo`, deductions, brackets, VAT rates, non-cash threshold, base salary, regional wages) citing the official Gazette.
4. Click **Nhập Rule Pack JSON** to load the updated pack immediately.

## Updating the Application

Open the **Info (About)** button in the top right bar and click **Kiểm tra ngay**. LEHA Office Pro queries GitHub Releases only on demand and displays the release link and notes. It never auto-updates or reloads silently.

## Backup & Restore

- Workspace settings, company profiles, MISA mappings, notes, tasks, workflows, and the active workbook are autosaved locally (`localStorage` on web preview / `workspace.sqlite` in Tauri app data directory).
- Export spreadsheets regularly to `.xlsx` and e-invoice sets to **ZIP file XML gốc** to keep immutable off-device backups.

## Reporting Issues

Include your app version (`0.1.0`), active Rule Pack version, Windows build, and sanitized reproduction steps. Never attach real company tax files, payroll sheets, or personal credentials.
