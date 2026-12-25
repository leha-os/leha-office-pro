// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::path::Path;
use rusqlite::{params, Connection};
use sha2::{Digest, Sha256};
use crate::domain::DuplicateGroup;

pub fn sha256_bytes(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hex::encode(hasher.finalize())
}

pub fn sha256_file(path: &Path) -> Result<(String, u64), String> {
    let mut file = fs::File::open(path).map_err(|e| format!("Failed to open {}: {}", path.display(), e))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 65536];
    let mut total: u64 = 0;
    loop {
        let n = file.read(&mut buf).map_err(|e| format!("Read error: {}", e))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        total += n as u64;
    }
    Ok((hex::encode(hasher.finalize()), total))
}

pub fn scan_duplicates(root: &Path) -> Result<Vec<DuplicateGroup>, String> {
    let mut stack = vec![root.to_path_buf()];
    let mut by_size: HashMap<u64, Vec<std::path::PathBuf>> = HashMap::new();

    while let Some(dir) = stack.pop() {
        let entries = fs::read_dir(&dir).map_err(|e| format!("Cannot read {}: {}", dir.display(), e))?;
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                stack.push(p);
            } else if let Ok(meta) = p.metadata() {
                by_size.entry(meta.len()).or_default().push(p);
            }
        }
    }

    let mut by_hash: HashMap<(String, u64), Vec<String>> = HashMap::new();
    for (_size, candidates) in by_size {
        if candidates.len() < 2 {
            continue;
        }
        for path in candidates {
            if let Ok((hash, len)) = sha256_file(&path) {
                by_hash
                    .entry((hash, len))
                    .or_default()
                    .push(path.to_string_lossy().to_string());
            }
        }
    }

    let groups: Vec<DuplicateGroup> = by_hash
        .into_iter()
        .filter(|(_, paths)| paths.len() > 1)
        .map(|((sha256, size), paths)| DuplicateGroup { sha256, size, paths })
        .collect();
    Ok(groups)
}

pub fn open_workspace_db(db_path: &Path) -> Result<Connection, String> {
    if let Some(parent) = db_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS workspace_kv (
            company_id TEXT NOT NULL,
            key TEXT NOT NULL,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (company_id, key)
        );
        CREATE TABLE IF NOT EXISTS audit_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            company_id TEXT NOT NULL,
            module TEXT NOT NULL,
            action TEXT NOT NULL,
            detail TEXT NOT NULL,
            created_at TEXT NOT NULL
        );",
    )
    .map_err(|e| e.to_string())?;
    Ok(conn)
}

pub fn save_kv(db_path: &Path, company_id: &str, key: &str, value: &str) -> Result<(), String> {
    let conn = open_workspace_db(db_path)?;
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "INSERT INTO workspace_kv (company_id, key, value, updated_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(company_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        params![company_id, key, value, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn load_kv(db_path: &Path, company_id: &str, key: &str) -> Result<Option<String>, String> {
    let conn = open_workspace_db(db_path)?;
    let mut stmt = conn
        .prepare("SELECT value FROM workspace_kv WHERE company_id = ?1 AND key = ?2")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query(params![company_id, key]).map_err(|e| e.to_string())?;
    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        Ok(Some(row.get(0).map_err(|e| e.to_string())?))
    } else {
        Ok(None)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sha256_bytes() {
        let digest = sha256_bytes(b"LEHA Office Pro");
        assert_eq!(digest.len(), 64);
    }

    #[test]
    fn test_sqlite_roundtrip() {
        let dir = std::env::temp_dir().join("leha_office_pro_test.sqlite");
        let _ = fs::remove_file(&dir);
        save_kv(&dir, "cmp-1", "profile", r#"{"name":"Test"}"#).unwrap();
        let loaded = load_kv(&dir, "cmp-1", "profile").unwrap();
        assert_eq!(loaded.as_deref(), Some(r#"{"name":"Test"}"#));
        let _ = fs::remove_file(&dir);
    }
}
