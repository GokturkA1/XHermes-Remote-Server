import React, { useMemo, useRef, useState } from 'react';
import { generateQrSvg } from '../services/qrGenerator';

interface SettingsModalProps {
  t: (key: string) => string;
  token: string;
  hasDevice: boolean;
  onClose: () => void;
  onRotateToken: (newToken: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  t,
  token,
  hasDevice,
  onClose,
  onRotateToken,
  onExportBackup,
  onImportBackup,
}) => {
  const [nextToken, setNextToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1600);
    } catch {
      // ignore
    }
  };

  const pairUri = useMemo(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/device`;
    return `xhermes://pair?url=${encodeURIComponent(wsUrl)}&token=${encodeURIComponent(token)}`;
  }, [token]);

  const qrSvg = useMemo(() => {
    try {
      return token ? generateQrSvg(pairUri, 4) : '';
    } catch {
      return '';
    }
  }, [pairUri, token]);

  const mcpSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            xhermes: {
              url: `${window.location.origin}/mcp`,
              headers: {
                Authorization: `Bearer ${token || '<YOUR_XHERMES_TOKEN>'}`,
              },
            },
          },
        },
        null,
        2,
      ),
    [token],
  );

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.68)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 100,
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="panel-card form-stack"
        style={{ width: '100%', maxWidth: 640, maxHeight: '88vh', overflow: 'auto', padding: 20 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t('settings.title')}</h2>
          <button type="button" className="secondary small" onClick={onClose}>
            {t('settings.close')}
          </button>
        </div>

        <div className="panel-card form-stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong style={{ fontSize: 13 }}>{t('settings.qrTitle')}</strong>
            {token && (
              <button type="button" className="secondary small" onClick={() => copyText('pair', pairUri)}>
                {copiedKey === 'pair' ? t('settings.copied') : t('settings.copy')}
              </button>
            )}
          </div>
          {qrSvg ? (
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <div className="qr-box" dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <code style={{ flex: 1, minWidth: 200, fontSize: 11, wordBreak: 'break-all', color: 'var(--muted)' }}>
                {pairUri.replace(encodeURIComponent(token), '••••••••')}
              </code>
            </div>
          ) : (
            <div className="empty-state">{t('settings.qrEmpty')}</div>
          )}
        </div>

        <div className="panel-card form-stack">
          <strong style={{ fontSize: 13 }}>{t('settings.tokenTitle')}</strong>
          <div className="row" style={{ gap: 8 }}>
            <input
              value={nextToken}
              onChange={(e) => setNextToken(e.target.value)}
              placeholder={t('settings.newToken')}
              style={{ flex: 1 }}
            />
            <button
              type="button"
              disabled={busy || nextToken.trim().length < 6}
              onClick={async () => {
                setBusy(true);
                try {
                  await onRotateToken(nextToken.trim());
                  setNextToken('');
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t('settings.saveToken')}
            </button>
          </div>
        </div>

        <div className="panel-card form-stack">
          <strong style={{ fontSize: 13 }}>{t('settings.backupTitle')}</strong>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="secondary" disabled={!hasDevice} onClick={onExportBackup}>
              {t('settings.exportBackup')}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={!hasDevice}
              onClick={() => backupInputRef.current?.click()}
            >
              {t('settings.importBackup')}
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json"
              disabled={!hasDevice}
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onImportBackup(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="panel-card form-stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong style={{ fontSize: 13 }}>{t('settings.mcpTitle')}</strong>
            <button type="button" className="secondary small" onClick={() => copyText('mcp', mcpSnippet)}>
              {copiedKey === 'mcp' ? t('settings.copied') : t('settings.copy')}
            </button>
          </div>
          <pre
            style={{
              margin: 0,
              padding: 12,
              borderRadius: 8,
              background: 'var(--bg)',
              fontFamily: 'var(--mono)',
              fontSize: 11,
              overflow: 'auto',
            }}
          >
            {token ? mcpSnippet.replace(token, '••••••••') : mcpSnippet}
          </pre>
        </div>
      </div>
    </div>
  );
};
