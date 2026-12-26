// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
pub mod commands;
pub mod domain;
pub mod infrastructure;
mod binary_ipc;
mod explorer;
mod ocr;
mod pdf_engine;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(explorer::ExplorerLaunch::from_args())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            explorer::explorer_file_info,
            explorer::read_explorer_file,
            commands::get_system_info,
            commands::compute_sha256_bytes,
            commands::compute_sha256_file,
            commands::find_duplicate_files,
            commands::apply_batch_rename,
            commands::save_workspace_snapshot,
            commands::load_workspace_snapshot,
            commands::check_github_release,
            commands::fetch_regulatory_pack,
            ocr::ocr_status,
            ocr::install_ocr_vietnamese,
            ocr::ocr_scan_page,
            pdf_engine::pdf_engine_available,
            pdf_engine::run_pdf_engine,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LEHA Office Pro");
}
