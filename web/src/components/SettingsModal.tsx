import React, { useEffect, useMemo, useRef, useState } from 'react';
import { generateQrSvg } from '../services/qrGenerator';

export interface NetworkInterfaceOption {
  name: string;
  address: string;
}

interface SettingsModalProps {
  t: (key: string) => string;
  token: string;
  hasDevice: boolean;
  serverPort: number;
  tlsEnabled: boolean;
  networkInterfaces: NetworkInterfaceOption[];
  onClose: () => void;
  onRotateToken: (newToken: string) => Promise<void>;
  onExportBackup: () => Promise<void>;
  onImportBackup: (file: File) => Promise<void>;
}

const CUSTOM_OPTION = '__custom__';
const LS_QR_SELECTED = 'xhermes_qr_selected_addr';
const LS_QR_CUSTOM = 'xhermes_qr_custom_addr';

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

function normalizeCustomWsUrl(raw: string, defaultPort: number, tlsEnabled: boolean): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let url = trimmed;
  if (/^https:\/\//i.test(url)) {
    url = 'wss://' + url.slice(8);
  } else if (/^http:\/\//i.test(url)) {
    url = 'ws://' + url.slice(7);
  } else if (!/^wss?:\/\//i.test(url)) {
    const lower = url.toLowerCase();
    const isTunnelOrHttps =
      lower.includes('ngrok') ||
      lower.includes('trycloudflare.com') ||
      lower.includes('loca.lt') ||
      lower.includes('serveo.net') ||
      lower.includes('pinggy') ||
      tlsEnabled;
    const scheme = isTunnelOrHttps ? 'wss://' : 'ws://';
    const hasPortOrPath = url.includes(':') || url.includes('/');
    url = `${scheme}${url}${!hasPortOrPath && !isTunnelOrHttps ? `:${defaultPort}` : ''}`;
  }

  // Strip trailing slashes and ensure /ws/device path
  url = url.replace(/\/+$/, '');
  if (!/\/ws(?:\/device)?$/i.test(url)) {
    url = `${url}/ws/device`;
  }
  return url;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  t,
  token,
  hasDevice,
  serverPort,
  tlsEnabled,
  networkInterfaces,
  onClose,
  onRotateToken,
  onExportBackup,
  onImportBackup,
}) => {
  const [nextToken, setNextToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const [customAddress, setCustomAddress] = useState(() => {
    try {
      return localStorage.getItem(LS_QR_CUSTOM) || '';
    } catch {
      return '';
    }
  });

  const wsProto = tlsEnabled || window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const effectivePort = serverPort || Number(window.location.port) || 8787;

  const addressOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];
    const seenUrls = new Set<string>();

    const currentHost = window.location.host;
    const currentWsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${currentHost}/ws/device`;
    const currentIsLoopback = isLoopbackHost(window.location.hostname);

    // If opened via ngrok / public domain / LAN IP, put current host first
    if (!currentIsLoopback && currentHost) {
      seenUrls.add(currentWsUrl);
      opts.push({
        value: currentWsUrl,
        label: `${t('settings.qrCurrentHost')} — ${currentHost}`,
      });
    }

    // Add all non-internal IPv4 network adapters reported by the server
    for (const iface of networkInterfaces) {
      const url = `${wsProto}//${iface.address}:${effectivePort}/ws/device`;
      if (seenUrls.has(url)) continue;
      seenUrls.add(url);
      opts.push({
        value: url,
        label: `${iface.name} — ${iface.address}:${effectivePort}`,
      });
    }

    // Include localhost as fallback option (at the bottom before custom)
    if (!seenUrls.has(currentWsUrl) && currentHost) {
      seenUrls.add(currentWsUrl);
      opts.push({
        value: currentWsUrl,
        label: `localhost — ${currentHost}`,
      });
    }

    // Always place Custom Address entry at the end
    opts.push({
      value: CUSTOM_OPTION,
      label: t('settings.qrCustomOption'),
    });

    return opts;
  }, [networkInterfaces, wsProto, effectivePort, t]);

  const [selectedOption, setSelectedOption] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(LS_QR_SELECTED);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return addressOptions[0]?.value || CUSTOM_OPTION;
  });

  // Keep selectedOption valid when networkInterfaces load asynchronously
  useEffect(() => {
    if (selectedOption === CUSTOM_OPTION) return;
    if (addressOptions.some((o) => o.value === selectedOption)) return;
    setSelectedOption(addressOptions[0]?.value || CUSTOM_OPTION);
  }, [addressOptions, selectedOption]);

  const resolvedWsUrl = useMemo(() => {
    if (selectedOption === CUSTOM_OPTION) {
      return normalizeCustomWsUrl(customAddress, effectivePort, tlsEnabled);
    }
    return selectedOption || null;
  }, [selectedOption, customAddress, effectivePort, tlsEnabled]);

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
    if (!resolvedWsUrl) return '';
    return `xhermes://pair?url=${encodeURIComponent(resolvedWsUrl)}&token=${encodeURIComponent(token)}`;
  }, [resolvedWsUrl, token]);

  const qrSvg = useMemo(() => {
    try {
      return token && pairUri ? generateQrSvg(pairUri, 4) : '';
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
            {token && pairUri && (
              <button type="button" className="secondary small" onClick={() => copyText('pair', pairUri)}>
                {copiedKey === 'pair' ? t('settings.copied') : t('settings.copy')}
              </button>
            )}
          </div>

          <div className="form-stack" style={{ gap: 6 }}>
            <label style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              {t('settings.qrAddressLabel')}
            </label>
            <select
              value={selectedOption}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedOption(next);
                try {
                  localStorage.setItem(LS_QR_SELECTED, next);
                } catch {
                  // ignore
                }
              }}
              style={{ width: '100%' }}
            >
              {addressOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {selectedOption === CUSTOM_OPTION && (
              <input
                value={customAddress}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomAddress(val);
                  try {
                    localStorage.setItem(LS_QR_CUSTOM, val);
                  } catch {
                    // ignore
                  }
                }}
                placeholder={t('settings.qrCustomPlaceholder')}
                style={{ width: '100%' }}
              />
            )}
          </div>

          {!token ? (
            <div className="empty-state">{t('settings.qrEmpty')}</div>
          ) : !qrSvg ? (
            <div className="empty-state">{t('settings.qrCustomEmpty')}</div>
          ) : (
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
              <div className="qr-box" dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11.5, fontFamily: 'var(--mono)', color: 'var(--primary)', wordBreak: 'break-all' }}>
                  {resolvedWsUrl}
                </div>
                <code style={{ fontSize: 11, wordBreak: 'break-all', color: 'var(--muted)' }}>
                  {pairUri.replace(encodeURIComponent(token), '••••••••')}
                </code>
              </div>
            </div>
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
