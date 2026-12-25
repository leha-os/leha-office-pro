// Copyright (c) 2026 Le Ha. SPDX-License-Identifier: Apache-2.0
import { useState } from 'react';
import { Info, RefreshCw, X, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  ABOUT_SUMMARY,
  APP_NAME,
  APP_VERSION,
  COPYRIGHT_LINE,
  GITHUB_REPO,
} from '@domain/shared/types';
import { useAppStore } from '@application/appStore';
import { checkForUpdatesFromGitHub, type TauriUpdateResult } from '@infrastructure/tauriBridge';

export function SplashOverlay() {
  const showSplash = useAppStore((s) => s.showSplash);
  const dismissSplash = useAppStore((s) => s.dismissSplash);
  const theme = useAppStore((s) => s.theme);

  if (!showSplash) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-label={APP_NAME}>
      <div className="modal-card" style={{ maxWidth: 460, textAlign: 'center' }}>
        <div className="modal-body" style={{ padding: '28px 24px 22px' }}>
          <img
            src={theme === 'dark' ? '/brand/logo-dark.svg' : '/brand/logo-light.svg'}
            alt={APP_NAME}
            style={{ width: '100%', maxWidth: 320, height: 'auto', margin: '0 auto 14px', display: 'block' }}
          />
          <p style={{ margin: '0 0 16px', color: 'var(--text-secondary)', fontSize: 12.5 }}>
            Bộ phần mềm văn phòng tích hợp Offline-first dành cho Kế toán, Tài chính, Thuế, Nhân sự và Hành chính doanh nghiệp Việt Nam.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 14 }}>
            <span className="tag info">Version {APP_VERSION}</span>
            <span className="tag ok">Local-first · Offline</span>
            <span className="tag warn">Bản chưa ký</span>
          </div>
          <button type="button" className="tool-btn primary" style={{ height: 34, padding: '0 22px', fontWeight: 600 }} onClick={dismissSplash}>
            Mở không gian làm việc
          </button>
          <div style={{ marginTop: 14, fontSize: 11, color: 'var(--text-muted)' }}>
            {COPYRIGHT_LINE}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AboutModal() {
  const aboutOpen = useAppStore((s) => s.aboutOpen);
  const setAboutOpen = useAppStore((s) => s.setAboutOpen);
  const rulePackVersion = useAppStore((s) => s.rulePackVersion);
  const theme = useAppStore((s) => s.theme);

  const [checking, setChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<TauriUpdateResult | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);

  if (!aboutOpen) return null;

  async function handleCheckUpdate() {
    setChecking(true);
    setUpdateError(null);
    setUpdateResult(null);
    try {
      const res = await checkForUpdatesFromGitHub();
      setUpdateResult(res);
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Không thể kiểm tra bản cập nhật.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-label="Thông tin ứng dụng">
      <div className="modal-card">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
            <Info size={16} /> Thông tin ứng dụng
          </div>
          <button type="button" className="tool-btn" onClick={() => setAboutOpen(false)}>
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          <img
            src={theme === 'dark' ? '/brand/logo-dark.svg' : '/brand/logo-light.svg'}
            alt={APP_NAME}
            style={{ width: 240, height: 'auto', marginBottom: 10 }}
          />
          <p style={{ margin: '0 0 8px', fontWeight: 600 }}>{ABOUT_SUMMARY}</p>
          <p style={{ margin: '0 0 12px', fontSize: 12, color: 'var(--text-secondary)' }}>
            Repository: <code>https://github.com/{GITHUB_REPO}</code> · Rule Pack: <code>{rulePackVersion}</code> · Giấy phép: <code>Apache-2.0</code> · Trạng thái ký mã nhị phân: <strong>Unsigned (MVP)</strong>
          </p>

          <div className="card" style={{ background: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Kiểm tra phiên bản mới (GitHub Releases)</span>
              <button type="button" className="tool-btn bordered" onClick={handleCheckUpdate} disabled={checking}>
                <RefreshCw size={13} /> {checking ? 'Đang kiểm tra...' : 'Kiểm tra ngay'}
              </button>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: 11, color: 'var(--text-muted)' }}>
              Ứng dụng chỉ kiểm tra khi bạn bấm nút và không bao giờ tự cập nhật hoặc tự tải lại âm thầm.
            </p>
            {updateResult && (
              <div style={{ marginTop: 8, fontSize: 12, display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                <CheckCircle2 size={15} color="var(--success)" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  {updateResult.hasUpdate ? (
                    <>
                      Có bản mới <strong>v{updateResult.latestVersion}</strong>.{' '}
                      <a href={updateResult.releaseUrl} target="_blank" rel="noreferrer">Mở trang tải</a>
                    </>
                  ) : (
                    <>Bạn đang dùng phiên bản mới nhất (v{updateResult.currentVersion}).</>
                  )}
                  {updateResult.releaseNotes && (
                    <pre style={{ margin: '4px 0 0', fontSize: 11, whiteSpace: 'pre-wrap' }}>{updateResult.releaseNotes.slice(0, 400)}</pre>
                  )}
                </div>
              </div>
            )}
            {updateError && (
              <div style={{ marginTop: 8, fontSize: 12, color: 'var(--danger)', display: 'flex', gap: 6, alignItems: 'center' }}>
                <AlertCircle size={15} /> {updateError}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
