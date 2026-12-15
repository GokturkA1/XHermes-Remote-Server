import React, { useState } from 'react';
import type { Lang } from '../i18n';
import type { ConnectionStatus } from '../services/xhmpWsClient';

interface TopbarProps {
  t: (key: string) => string;
  lang: Lang;
  onToggleLang: () => void;
  tlsEnabled: boolean;
  mcpEnabled: boolean;
  mcpToolsCount: number;
  serverVersion: string;
  status: ConnectionStatus;
  token: string;
  onTokenChange: (val: string) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh: () => void;
  onOpenSettings: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({
  t,
  lang,
  onToggleLang,
  tlsEnabled,
  mcpEnabled,
  mcpToolsCount,
  serverVersion,
  status,
  token,
  onTokenChange,
  onConnect,
  onDisconnect,
  onRefresh,
  onOpenSettings,
}) => {
  const [showToken, setShowToken] = useState(false);

  const statusClass =
    status === 'connected' ? 'ok' : status === 'error' ? 'err' : status === 'connecting' ? 'warn' : '';
  const statusLabel =
    status === 'connected'
      ? t('topbar.connected')
      : status === 'connecting'
        ? t('topbar.connecting')
        : status === 'error'
          ? t('topbar.error')
          : t('topbar.disconnected');

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-logo">
          <img
            src="/favicon.svg"
            alt="XHermes"
            style={{ width: '100%', height: '100%', borderRadius: 10, display: 'block' }}
          />
        </div>
        <div>
          <h1>XHermes Remote Studio</h1>
          <small>
            {t('brand.subtitle')} {serverVersion ? `• v${serverVersion}` : ''}
          </small>
        </div>
      </div>

      <div className="auth-bar">
        <span className={`pill ${tlsEnabled ? 'ok' : ''}`}>{tlsEnabled ? 'HTTPS/WSS' : 'HTTP/WS'}</span>
        <span className={`pill ${mcpEnabled ? 'info' : ''}`}>
          {mcpEnabled ? `MCP (${mcpToolsCount})` : 'MCP Off'}
        </span>
        <span className={`pill ${statusClass}`}>
          <span className="status-dot" />
          <span>{statusLabel}</span>
        </span>

        <div className="token-field">
          <input
            type={showToken ? 'text' : 'password'}
            value={token}
            onChange={(e) => onTokenChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && status !== 'connected') onConnect();
            }}
            placeholder={t('topbar.tokenPlaceholder')}
            autoComplete="off"
          />
          <button
            type="button"
            className="eye-btn"
            title={t('topbar.toggleToken')}
            onClick={() => setShowToken((v) => !v)}
          >
            {showToken ? '🙈' : '👁'}
          </button>
        </div>

        {status === 'connected' ? (
          <button type="button" className="secondary" onClick={onDisconnect}>
            {t('topbar.disconnect')}
          </button>
        ) : (
          <button type="button" onClick={onConnect} disabled={status === 'connecting'}>
            {t('topbar.connect')}
          </button>
        )}

        <button
          type="button"
          className="secondary icon-only"
          disabled={status !== 'connected'}
          title={t('topbar.refresh')}
          onClick={onRefresh}
        >
          ↻
        </button>

        <button type="button" className="secondary small lang-btn" onClick={onToggleLang}>
          {lang.toUpperCase()}
        </button>

        <button type="button" className="secondary" onClick={onOpenSettings}>
          {t('topbar.settings')}
        </button>
      </div>
    </header>
  );
};
