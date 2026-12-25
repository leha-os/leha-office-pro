// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
use serde::Serialize;
use std::{path::PathBuf, process::Stdio, time::Duration};
use tauri::{ipc::{InvokeBody, Request, Response}, AppHandle, Manager};
use tokio::{io::AsyncWriteExt, process::Command};
use crate::infrastructure::sha256_bytes;

const MODEL_URL: &str = "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/65727574dfcd264acbb0c3e07860e4e9e9b22185/vie.traineddata";
const MODEL_SHA256: &str = "79df64caf7bcfb2a27df5042ecb6121e196eada34da774956995747636d5bfa1";
const MODEL_SIZE: usize = 531_275;
const MAX_IMAGE_BYTES: usize = 12 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrStatus {
    engine_installed: bool,
    vietnamese_installed: bool,
}

fn engine_path(app: &AppHandle) -> Option<PathBuf> {
    if !cfg!(windows) { return None; }
    let base = app.path().app_local_data_dir().ok();
    let portable = std::env::current_exe().ok().and_then(|file|
        file.parent().map(|dir| dir.join("Tesseract-OCR").join("tesseract.exe")));
    let installed = ["ProgramW6432", "ProgramFiles", "ProgramFiles(x86)"]
        .into_iter().filter_map(std::env::var_os)
        .map(|dir| PathBuf::from(dir).join("Tesseract-OCR").join("tesseract.exe"));
    base.into_iter().map(|dir| dir.join("ocr").join("engine").join("tesseract.exe"))
        .chain(portable).chain(installed).find(|file| file.is_file())
}

fn local_model(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(app.path().app_local_data_dir().map_err(|e| e.to_string())?
        .join("ocr").join("tessdata").join("vie.traineddata"))
}

fn model_dir(app: &AppHandle, engine: Option<&PathBuf>) -> Option<PathBuf> {
    let local = local_model(app).ok().filter(|p| std::fs::metadata(p).is_ok_and(|m| m.is_file() && m.len() == MODEL_SIZE as u64));
    let bundled = engine.and_then(|p| p.parent()).map(|p| p.join("tessdata").join("vie.traineddata")).filter(|p| p.is_file());
    local.or(bundled).and_then(|p| p.parent().map(|p| p.to_path_buf()))
}

#[tauri::command]
pub fn ocr_status(app: AppHandle) -> OcrStatus {
    let engine = engine_path(&app);
    OcrStatus { engine_installed: engine.is_some(), vietnamese_installed: model_dir(&app, engine.as_ref()).is_some() }
}

#[tauri::command]
pub async fn install_ocr_vietnamese(app: AppHandle) -> Result<OcrStatus, String> {
    let client = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(30)).build().map_err(|e| e.to_string())?;
    let mut response = client.get(MODEL_URL).send().await.map_err(|e| e.to_string())?
        .error_for_status().map_err(|e| e.to_string())?;
    let mut bytes = Vec::with_capacity(MODEL_SIZE);
    while let Some(chunk) = response.chunk().await.map_err(|e| e.to_string())? {
        if bytes.len() + chunk.len() > MODEL_SIZE { return Err("Gói OCR có kích thước không hợp lệ.".into()); }
        bytes.extend_from_slice(&chunk);
    }
    if bytes.len() != MODEL_SIZE || sha256_bytes(&bytes) != MODEL_SHA256 {
        return Err("Gói OCR không khớp mã kiểm tra.".into());
    }
    let destination = local_model(&app)?;
    let directory = destination.parent().ok_or("Không tìm thấy thư mục OCR.")?;
    std::fs::create_dir_all(directory).map_err(|e| e.to_string())?;
    let mut stage = tempfile::NamedTempFile::new_in(directory).map_err(|e| e.to_string())?;
    std::io::Write::write_all(&mut stage, &bytes).map_err(|e| e.to_string())?;
    stage.persist(&destination).map_err(|e| e.to_string())?;
    Ok(ocr_status(app))
}

async fn recognize(engine: PathBuf, tessdata: PathBuf, image: Vec<u8>) -> Result<Vec<u8>, String> {
    if image.len() > MAX_IMAGE_BYTES || !image.starts_with(&[0xff, 0xd8, 0xff]) {
        return Err("OCR cần ảnh JPEG tối đa 12 MiB mỗi trang.".into());
    }
    let engine_dir = engine.parent().ok_or("Không tìm thấy thư mục Tesseract.")?;
    let mut command = Command::new(&engine);
    command.current_dir(engine_dir)
        .args(["stdin", "stdout", "-l", "vie", "--oem", "1", "--psm", "3", "--dpi", "300", "--tessdata-dir"])
        .arg(tessdata).arg("pdf")
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
    #[cfg(windows)]
    command.creation_flags(0x08000000);
    let mut child = command.spawn().map_err(|e| format!("Không thể chạy Tesseract: {e}"))?;
    let mut stdin = child.stdin.take().ok_or("Không mở được đầu vào OCR.")?;
    let writer = tokio::spawn(async move { stdin.write_all(&image).await });
    let output = match tokio::time::timeout(Duration::from_secs(90), child.wait_with_output()).await {
        Ok(output) => output.map_err(|e| e.to_string())?,
        Err(_) => { writer.abort(); return Err("Nhận dạng trang vượt quá 90 giây.".into()); }
    };
    let sent = writer.await.map_err(|e| e.to_string())?;
    if !output.status.success() || !output.stdout.starts_with(b"%PDF-") {
        let detail: String = String::from_utf8_lossy(&output.stderr).chars().take(500).collect();
        return Err(format!("Tesseract không tạo được PDF. {detail}"));
    }
    sent.map_err(|e| e.to_string())?;
    Ok(output.stdout)
}

#[tauri::command]
pub async fn ocr_scan_page(app: AppHandle, request: Request<'_>) -> Result<Response, String> {
    let data = match request.body() {
        InvokeBody::Raw(data) if data.len() <= MAX_IMAGE_BYTES => data.clone(),
        _ => return Err("Ảnh OCR vượt giới hạn hoặc sai định dạng.".into()),
    };
    let engine = engine_path(&app).ok_or("Hãy cài Tesseract OCR cho Windows.")?;
    let tessdata = model_dir(&app, Some(&engine)).ok_or("Hãy cài gói OCR tiếng Việt.")?;
    let pdf = recognize(engine, tessdata, data).await?;
    Ok(Response::new(pdf))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    #[ignore = "requires the optional Windows Tesseract engine and OCR fixture"]
    async fn windows_tesseract_writes_pdf() {
        let engine = PathBuf::from(std::env::var_os("LEHA_TEST_OCR_ENGINE").unwrap());
        let models = PathBuf::from(std::env::var_os("LEHA_TEST_OCR_DATA").unwrap());
        let image = std::fs::read(std::env::var_os("LEHA_TEST_OCR_IMAGE").unwrap()).unwrap();
        let pdf = recognize(engine, models, image).await.unwrap();
        assert!(pdf.starts_with(b"%PDF-"));
        if let Some(path) = std::env::var_os("LEHA_TEST_OCR_RESULT") { std::fs::write(path, pdf).unwrap(); }
    }
}
