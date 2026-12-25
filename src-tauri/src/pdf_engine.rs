// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
use serde::Deserialize;
use std::{path::{Path, PathBuf}, process::{Output, Stdio}, time::Duration};
use tauri::{ipc::{InvokeBody, Request, Response}, AppHandle, Manager};
use tokio::process::Command;

const MAX_INPUT: usize = 150 * 1024 * 1024;
const MAX_OUTPUT: u64 = 200 * 1024 * 1024;

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
enum Operation { Check, Repair, Optimize, Web }

fn engine_path(app: &AppHandle) -> Option<PathBuf> {
    if !cfg!(windows) { return None; }
    let local = app.path().app_local_data_dir().ok().map(|dir| dir.join("qpdf"));
    let alongside = std::env::current_exe().ok().and_then(|path| path.parent().map(|dir| dir.join("qpdf")));
    let programs = std::env::var_os("ProgramFiles").map(|dir| PathBuf::from(dir).join("qpdf"));
    [local, alongside, programs].into_iter().flatten()
        .flat_map(|location| [location.join("bin").join("qpdf.exe"), location.join("qpdf.exe")])
        .find(|file| file.is_file())
}

#[tauri::command]
pub fn pdf_engine_available(app: AppHandle) -> bool { engine_path(&app).is_some() }

async fn execute(engine: &Path, operation: Operation, data: Vec<u8>) -> Result<(Output, Option<Vec<u8>>), String> {
    if data.len() > MAX_INPUT || !data.windows(5).take(1024).any(|prefix| prefix == b"%PDF-") {
        return Err("Chọn PDF tối đa 150 MiB.".into());
    }
    let work = tempfile::Builder::new().prefix("leha-pdf-").tempdir().map_err(|e| e.to_string())?;
    std::fs::write(work.path().join("input.pdf"), data).map_err(|e| e.to_string())?;

    let args: &[&str] = match operation {
        Operation::Check => &["--check", "input.pdf"],
        Operation::Repair => &["input.pdf", "output.pdf"],
        Operation::Optimize => &["--object-streams=generate", "--recompress-flate", "--compression-level=9", "input.pdf", "output.pdf"],
        Operation::Web => &["--linearize", "input.pdf", "output.pdf"],
    };
    let mut command = Command::new(engine);
    command.args(args).current_dir(work.path()).stdin(Stdio::null()).kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x08000000);
    let result = tokio::time::timeout(Duration::from_secs(90), command.output()).await
        .map_err(|_| "qpdf xử lý quá 90 giây. Hãy chia nhỏ tài liệu rồi thử lại.".to_string())?
        .map_err(|err| format!("Không khởi động được qpdf: {err}"))?;
    let output = work.path().join("output.pdf");
    let bytes = if matches!(operation, Operation::Check) || !matches!(result.status.code(), Some(0 | 3)) {
        None
    } else {
        if std::fs::metadata(&output).map_err(|e| e.to_string())?.len() > MAX_OUTPUT {
            return Err("Tệp đầu ra vượt 200 MiB.".into());
        }
        Some(std::fs::read(output).map_err(|e| e.to_string())?)
    };
    Ok((result, bytes))
}

fn diagnostic(result: &Output) -> String {
    let details = format!("{}\n{}", String::from_utf8_lossy(&result.stdout), String::from_utf8_lossy(&result.stderr));
    details.trim().chars().take(2800).collect()
}

#[tauri::command]
pub async fn run_pdf_engine(app: AppHandle, request: Request<'_>) -> Result<Response, String> {
    let mode = request.headers().get("x-leha-pdf-tool").and_then(|value| value.to_str().ok());
    let operation = match mode {
        Some("check") => Operation::Check,
        Some("repair") => Operation::Repair,
        Some("optimize") => Operation::Optimize,
        Some("web") => Operation::Web,
        _ => return Err("Công cụ PDF chưa được hỗ trợ.".into()),
    };
    let data = match request.body() {
        InvokeBody::Raw(data) if data.len() <= MAX_INPUT => data.clone(),
        _ => return Err("Tệp PDF vượt giới hạn hoặc không đọc được.".into()),
    };
    let engine = engine_path(&app).ok_or("Cài qpdf tùy chọn để dùng công cụ này.")?;
    let (result, bytes) = execute(&engine, operation, data).await?;
    if matches!(operation, Operation::Check) {
        let summary = format!("Mã kết quả qpdf: {}\n{}", result.status.code().unwrap_or(-1), diagnostic(&result));
        return Ok(Response::new(summary.into_bytes()));
    }
    bytes.map(Response::new).ok_or_else(|| format!("qpdf không tạo được bản PDF. {}", diagnostic(&result)))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test]
    #[ignore = "requires external qpdf and a PDF fixture"]
    async fn windows_qpdf_checks_and_rewrites_pdf() {
        let engine = PathBuf::from(std::env::var_os("LEHA_TEST_QPDF").unwrap());
        let input = std::fs::read(std::env::var_os("LEHA_TEST_QPDF_INPUT").unwrap()).unwrap();
        let (check, _) = execute(&engine, Operation::Check, input.clone()).await.unwrap();
        assert!(check.status.success(), "{}", diagnostic(&check));
        for op in [Operation::Repair, Operation::Optimize, Operation::Web] {
            let (result, output) = execute(&engine, op, input.clone()).await.unwrap();
            assert!(result.status.success(), "{}", diagnostic(&result));
            assert!(output.unwrap().starts_with(b"%PDF-"));
        }
    }
}
