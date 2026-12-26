// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
use serde::Serialize;
use std::{fs::File, io::Read, path::PathBuf};
use tauri::ipc::Response;

const MAX_OPEN_BYTES: u64 = 128 * 1024 * 1024;

pub struct ExplorerLaunch(Option<PathBuf>);

impl ExplorerLaunch {
    pub fn from_args() -> Self {
        Self(std::env::args_os().skip(1).map(PathBuf::from).find(|path| {
            path.is_absolute() && module_for(path).is_some()
        }))
    }
}

fn module_for(path: &std::path::Path) -> Option<&'static str> {
    match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "docx" => Some("document"),
        "xlsx" | "xls" | "csv" => Some("spreadsheet"),
        "pdf" => Some("pdf"),
        "drawio" => Some("diagram"),
        _ => None,
    }
}

#[derive(Serialize)]
pub struct ExplorerFileInfo {
    filename: String,
    module: &'static str,
}

#[tauri::command]
pub fn explorer_file_info(launch: tauri::State<'_, ExplorerLaunch>) -> Option<ExplorerFileInfo> {
    let path = launch.0.as_ref()?;
    Some(ExplorerFileInfo {
        filename: path.file_name()?.to_string_lossy().into_owned(),
        module: module_for(path)?,
    })
}

#[tauri::command]
pub async fn read_explorer_file(launch: tauri::State<'_, ExplorerLaunch>) -> Result<Response, String> {
    let path = launch.0.clone().ok_or("Không có tệp từ Windows.")?;
    tauri::async_runtime::spawn_blocking(move || {
        let metadata = std::fs::metadata(&path).map_err(|e| e.to_string())?;
        if !metadata.is_file() || metadata.len() > MAX_OPEN_BYTES {
            return Err("Chỉ hỗ trợ tệp tối đa 128 MiB khi mở từ Windows.".into());
        }
        let file = File::open(path).map_err(|e| e.to_string())?;
        let mut bytes = Vec::with_capacity(metadata.len() as usize);
        file.take(MAX_OPEN_BYTES + 1).read_to_end(&mut bytes).map_err(|e| e.to_string())?;
        if bytes.len() as u64 > MAX_OPEN_BYTES {
            return Err("Tệp vượt giới hạn 128 MiB.".into());
        }
        Ok(Response::new(bytes))
    }).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_only_supported_explorer_extensions() {
        use std::path::Path;
        assert_eq!(module_for(Path::new("Biên bản đối soát.DOCX")), Some("document"));
        assert_eq!(module_for(Path::new("Bảng lương.XLSX")), Some("spreadsheet"));
        assert_eq!(module_for(Path::new("Hồ sơ.pdf")), Some("pdf"));
        assert_eq!(module_for(Path::new("Quy trình.drawio")), Some("diagram"));
        assert_eq!(module_for(Path::new("macro.docm")), None);
    }
}
