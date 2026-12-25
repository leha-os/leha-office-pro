// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const IGNORED_DIRS = new Set(['node_modules', 'dist', 'dist-release', 'target', '.git', 'assets']);
const IGNORED_EXTS = new Set(['.png', '.ico', '.svg', '.woff', '.woff2', '.ttf', '.pdf', '.zip', '.exe', '.lock']);
const PATTERNS = [
  { name: 'OpenAI API key', regex: /sk-[A-Za-z0-9]{20,}/g },
  { name: 'GitHub PAT', regex: /gh[pousr]_[A-Za-z0-9_]{30,}/g },
  { name: 'AWS Access Key', regex: /AKIA[0-9A-Z]{16}/g },
  { name: 'Private Key Block', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'Hardcoded Bearer Token', regex: /Bearer\s+[A-Za-z0-9\-._~+/]{24,}=*/g },
  { name: 'Google API Key', regex: /AIza[0-9A-Za-z\-_]{35}/g },
];

const findings = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (entry.name === 'scan-secrets.mjs') continue;
    if (IGNORED_EXTS.has(path.extname(entry.name).toLowerCase())) continue;
    let content;
    try {
      content = fs.readFileSync(full, 'utf8');
    } catch {
      continue;
    }
    for (const pattern of PATTERNS) {
      pattern.regex.lastIndex = 0;
      const match = pattern.regex.exec(content);
      if (match) {
        findings.push({
          file: path.relative(root, full),
          rule: pattern.name,
        });
      }
    }
  }
}

walk(root);

if (findings.length > 0) {
  console.error('Potential secrets detected:');
  for (const f of findings) {
    console.error(` - ${f.file}: ${f.rule}`);
  }
  process.exit(1);
}

console.log('Secret scan passed: 0 findings.');
