// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
use std::path::Path;
use tauri::{AppHandle, Manager};
use crate::domain::{compare_semver, DuplicateGroup, HashResult, RenameOperation, SystemInfo, UpdateCheckResult};
use crate::infrastructure::{load_kv, save_kv, scan_duplicates, sha256_bytes, sha256_file};

#[tauri::command]
pub fn get_system_info() -> SystemInfo {
    SystemInfo {
        app_name: "LEHA Office Pro".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

#[tauri::command]
pub fn compute_sha256_bytes(data: Vec<u8>) -> HashResult {
    HashResult {
        sha256: sha256_bytes(&data),
        size: data.len() as u64,
    }
}

#[tauri::command]
pub fn compute_sha256_file(path: String) -> Result<HashResult, String> {
    let (sha256, size) = sha256_file(Path::new(&path))?;
    Ok(HashResult { sha256, size })
}

#[tauri::command]
pub fn find_duplicate_files(directory: String) -> Result<Vec<DuplicateGroup>, String> {
    scan_duplicates(Path::new(&directory))
}

#[tauri::command]
pub fn apply_batch_rename(operations: Vec<RenameOperation>) -> Result<Vec<RenameOperation>, String> {
    let mut completed = Vec::new();
    for op in operations {
        let from = Path::new(&op.from);
        let to = Path::new(&op.to);
        if to.exists() {
            return Err(format!("Target already exists: {}", op.to));
        }
        std::fs::rename(from, to).map_err(|e| format!("Failed to rename {} -> {}: {}", op.from, op.to, e))?;
        completed.push(op);
    }
    Ok(completed)
}

#[tauri::command]
pub fn save_workspace_snapshot(app: AppHandle, company_id: String, key: String, value: String) -> Result<(), String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db_path = dir.join("workspace.sqlite");
    save_kv(&db_path, &company_id, &key, &value)
}

#[tauri::command]
pub fn load_workspace_snapshot(app: AppHandle, company_id: String, key: String) -> Result<Option<String>, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    let db_path = dir.join("workspace.sqlite");
    load_kv(&db_path, &company_id, &key)
}

#[tauri::command]
pub async fn check_github_release(current_version: String) -> Result<UpdateCheckResult, String> {
    let client = reqwest::Client::builder()
        .user_agent(concat!("LEHA-Office-Pro/", env!("CARGO_PKG_VERSION")))
        .timeout(std::time::Duration::from_secs(12))
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get("https://api.github.com/repos/leha-os/leha-office-pro/releases/latest")
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Network error checking releases: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("GitHub Releases returned HTTP {}", resp.status()));
    }

    let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let latest_raw = json.get("tag_name").and_then(|v| v.as_str()).unwrap_or(&current_version);
    let latest = latest_raw.trim_start_matches(['v', 'V']).to_string();
    let has_update = compare_semver(&latest, &current_version) == std::cmp::Ordering::Greater;

    Ok(UpdateCheckResult {
        has_update,
        current_version,
        latest_version: latest,
        release_url: json
            .get("html_url")
            .and_then(|v| v.as_str())
            .unwrap_or("https://github.com/leha-os/leha-office-pro/releases")
            .to_string(),
        release_notes: json.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string(),
        published_at: json.get("published_at").and_then(|v| v.as_str()).unwrap_or("").to_string(),
    })
}

#[tauri::command]
pub async fn fetch_regulatory_pack() -> Result<String, String> {
    const MAX_BYTES: usize = 512 * 1024;
    let client = reqwest::Client::builder()
        .user_agent("LEHA Office Pro")
        .timeout(std::time::Duration::from_secs(12))
        .redirect(reqwest::redirect::Policy::custom(|attempt| {
            let url = attempt.url();
            if attempt.previous().len() < 5 && url.scheme() == "https"
                && matches!(url.host_str(), Some("github.com" | "release-assets.githubusercontent.com" | "objects.githubusercontent.com"))
            {
                attempt.follow()
            } else {
                attempt.error("Unexpected GitHub release redirect")
            }
        }))
        .build().map_err(|err| err.to_string())?;
    let mut response = client
        .get("https://github.com/leha-os/leha-office-pro/releases/download/regulatory-rules/leha-rules.json")
        .send().await.map_err(|err| err.to_string())?;
    if response.status() == reqwest::StatusCode::NOT_FOUND {
        response = client
        .get("https://github.com/leha-os/leha-office-pro/releases/latest/download/leha-rules.json")
        .send().await.map_err(|err| err.to_string())?;
    }
    if !response.status().is_success() {
        return Err(format!("Kho gói quy tắc GitHub trả về HTTP {}.", response.status()));
    }
    let mut data = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|err| err.to_string())? {
        if data.len() + chunk.len() > MAX_BYTES {
            return Err("Gói quy tắc vượt quá 512 KiB.".into());
        }
        data.extend_from_slice(&chunk);
    }
    String::from_utf8(data).map_err(|err| err.to_string())
}
