// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
use tauri::ipc::InvokeBody;

pub fn read_binary(body: &InvokeBody, limit: usize) -> Option<Vec<u8>> {
    match body {
        InvokeBody::Raw(bytes) if bytes.len() <= limit => Some(bytes.clone()),
        // If the custom protocol is unavailable, WebView2 sends a JSON array.
        InvokeBody::Json(value) => {
            let bytes = value.as_array().filter(|items| items.len() <= limit)?;
            bytes.iter().map(|item| u8::try_from(item.as_u64()?).ok()).collect()
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn accepts_bounded_raw_and_json_bytes() {
        assert_eq!(read_binary(&InvokeBody::Raw(vec![0, 255]), 2), Some(vec![0, 255]));
        assert_eq!(read_binary(&InvokeBody::Json(json!([0, 255])), 2), Some(vec![0, 255]));
        assert_eq!(read_binary(&InvokeBody::Json(json!([0, 255])), 1), None);
        assert_eq!(read_binary(&InvokeBody::Json(json!([256, -1])), 2), None);
    }
}
