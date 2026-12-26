// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { APP_VERSION, GITHUB_RELEASES_API } from '../domain/shared/types';

export interface TauriUpdateResult {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  releaseNotes: string;
  publishedAt: string;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function invokeTauri<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(command, args);
}

// Windows WebView2 may deliver a raw Tauri response as a JSON byte array.
export function nativeBytes(value: ArrayBuffer | number[]): ArrayBuffer {
  return Array.isArray(value) ? Uint8Array.from(value).buffer : value;
}

export interface ExplorerFile {
  module: 'document' | 'spreadsheet' | 'pdf' | 'diagram';
  file: File;
}

let explorerFileRequest: Promise<ExplorerFile | undefined> | undefined;
export function takeExplorerFile(): Promise<ExplorerFile | undefined> {
  return explorerFileRequest ??= readExplorerFile();
}

async function readExplorerFile(): Promise<ExplorerFile | undefined> {
  if (!isTauriRuntime()) return;
  const info = await invokeTauri<{ filename: string; module: ExplorerFile['module'] } | null>('explorer_file_info');
  if (!info) return;
  const bytes = nativeBytes(await invokeTauri<ArrayBuffer | number[]>('read_explorer_file'));
  return { module: info.module, file: new File([bytes], info.filename) };
}

export type OcrStatus = { engineInstalled: boolean; vietnameseInstalled: boolean };

export function queryOcr(): Promise<OcrStatus> {
  return invokeTauri('ocr_status');
}

export function installVietnameseOcr(): Promise<OcrStatus> {
  return invokeTauri('install_ocr_vietnamese');
}

export async function recognizeScanPage(jpeg: Blob): Promise<ArrayBuffer> {
  const { invoke } = await import('@tauri-apps/api/core');
  return nativeBytes(await invoke<ArrayBuffer | number[]>('ocr_scan_page', await jpeg.arrayBuffer()));
}

export async function fetchPublishedRulePack(): Promise<string> {
  if (!isTauriRuntime()) throw new Error('Mở bản cài Windows để kiểm tra kho quy tắc GitHub.');
  return invokeTauri<string>('fetch_regulatory_pack');
}

export async function checkForUpdatesFromGitHub(): Promise<TauriUpdateResult> {
  if (isTauriRuntime()) {
    return invokeTauri<TauriUpdateResult>('check_github_release', { currentVersion: APP_VERSION });
  }
  const resp = await fetch(GITHUB_RELEASES_API, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!resp.ok) {
    throw new Error(`GitHub Releases check returned HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as {
    tag_name?: string;
    html_url?: string;
    body?: string;
    published_at?: string;
  };
  const latest = (data.tag_name ?? APP_VERSION).replace(/^v/i, '');
  return {
    hasUpdate: compareSemver(latest, APP_VERSION) > 0,
    currentVersion: APP_VERSION,
    latestVersion: latest,
    releaseUrl: data.html_url ?? 'https://github.com/leha-os/leha-office-pro/releases',
    releaseNotes: data.body ?? '',
    publishedAt: data.published_at ?? '',
  };
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}

export async function hashFileBytesNative(bytes: Uint8Array): Promise<{ sha256: string; size: number }> {
  if (globalThis.crypto?.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
    const sha256 = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, '0')).join('');
    return { sha256, size: bytes.byteLength };
  }
  if (isTauriRuntime()) {
    return invokeTauri<{ sha256: string; size: number }>('compute_sha256_bytes', {
      data: Array.from(bytes),
    });
  }
  throw new Error('Môi trường này không hỗ trợ tính SHA-256.');
}
