import React, { useEffect, useState } from 'react';
import type { BundleOptionDef, InstalledBundle } from '../../../src/protocol/types';
import { ToggleSwitch } from './ToggleSwitch';

interface BundleDetailViewProps {
  t: (key: string) => string;
  bundle: InstalledBundle;
  onToggle: (id: string, enabled: boolean) => Promise<void>;
  onSaveOptions: (id: string, values: Record<string, unknown>) => Promise<void>;
  onRestartTarget: (packageName: string) => Promise<void>;
  onForceStopTarget: (packageName: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onInspectEmbeddedLib: (fileName: string, displayName: string) => void;
}

function formatInstalledAt(raw: unknown): string {
  if (!raw) return '—';
  const num = typeof raw === 'number' ? raw : Date.parse(String(raw));
  if (!Number.isFinite(num) || num <= 0) return String(raw);
  return new Date(num).toLocaleString();
}

export const BundleDetailView: React.FC<BundleDetailViewProps> = ({
  t,
  bundle,
  onToggle,
  onSaveOptions,
  onRestartTarget,
  onForceStopTarget,
  onDelete,
  onInspectEmbeddedLib,
}) => {
  const [optionValues, setOptionValues] = useState<Record<string, unknown>>(bundle.optionValues ?? {});
  const [showPre, setShowPre] = useState(false);
  const [showPost, setShowPost] = useState(false);

  useEffect(() => {
    setOptionValues(bundle.optionValues ?? {});
    setShowPre(false);
    setShowPost(false);
  }, [bundle.id, bundle.optionValues]);

  const options: BundleOptionDef[] = Array.isArray((bundle as any).optionsSchema)
    ? (bundle as any).optionsSchema
    : Array.isArray(bundle.options)
      ? bundle.options
      : [];

  const libraries: Array<Record<string, any>> = Array.isArray(bundle.libraries) ? bundle.libraries : [];
  const preCode = String((bundle as any).preScript ?? bundle.preScriptCode ?? '');
  const postCode = String((bundle as any).postScript ?? bundle.postScriptCode ?? '');
  const settings = (bundle.settings && typeof bundle.settings === 'object' ? bundle.settings : {}) as Record<string, any>;

  const activeFlags: string[] = [];
  if (settings.blockOriginalBundle) activeFlags.push(t('apps.blockOriginal'));
  if (settings.hollowProcess) activeFlags.push(t('apps.hollow'));
  if (settings.injectWebView) activeFlags.push(t('apps.webview'));
  if (settings.enableWebViewDebugging) activeFlags.push(t('apps.webviewDebug'));

  const resetDefaults = () => {
    const next: Record<string, unknown> = {};
    for (const opt of options) {
      if (opt.default !== undefined) next[opt.key] = opt.default;
    }
    setOptionValues(next);
  };

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header & Actions */}
      <div className="panel-card form-stack" style={{ gap: 14, padding: 16 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 19 }}>{bundle.name}</h2>
              <span className="pill info">v{bundle.version}</span>
              <span className={`pill ${bundle.enabled ? 'ok' : ''}`}>
                {bundle.enabled ? t('bundles.toggleOn') : t('bundles.toggleOff')}
              </span>
            </div>
            {bundle.description && (
              <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
                {bundle.description}
              </p>
            )}
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <ToggleSwitch
              checked={bundle.enabled}
              onChange={(next) => void onToggle(bundle.id, next)}
              label={bundle.enabled ? t('bundles.toggleOn') : t('bundles.toggleOff')}
            />
            <button type="button" className="secondary small" onClick={() => onRestartTarget(bundle.targetPackage)}>
              ↻ {t('apps.restart')}
            </button>
            <button type="button" className="secondary small" onClick={() => onForceStopTarget(bundle.targetPackage)}>
              ⏹ {t('apps.forceStop')}
            </button>
            <button type="button" className="danger small" onClick={() => onDelete(bundle.id)}>
              {t('bundles.uninstall')}
            </button>
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="meta-grid">
          <div className="meta-box">
            <div className="meta-k">ID</div>
            <div className="meta-v">{bundle.id}</div>
          </div>
          <div className="meta-box">
            <div className="meta-k">{t('bundles.target')}</div>
            <div className="meta-v">{bundle.targetPackage}</div>
          </div>
          <div className="meta-box">
            <div className="meta-k">{t('bundles.author')}</div>
            <div className="meta-v">{bundle.author || '—'}</div>
          </div>
          <div className="meta-box">
            <div className="meta-k">{t('bundles.installedAt')}</div>
            <div className="meta-v">{formatInstalledAt(bundle.installedAt)}</div>
          </div>
        </div>

        {activeFlags.length > 0 && (
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--muted)', marginRight: 4 }}>{t('bundles.flags')}:</span>
            {activeFlags.map((flag) => (
              <span key={flag} className="pill warn">
                {flag}
              </span>
            ))}
            {settings.webViewUrl && <span className="pill">{String(settings.webViewUrl)}</span>}
          </div>
        )}
      </div>

      {/* Bundle Options */}
      {options.length > 0 && (
        <div className="panel-card form-stack" style={{ padding: 16, gap: 12 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>
              {t('bundles.options')} ({options.length})
            </h3>
            <div className="row" style={{ gap: 8 }}>
              <button type="button" className="secondary small" onClick={resetDefaults}>
                {t('bundles.resetDefaults')}
              </button>
              <button type="button" className="small" onClick={() => onSaveOptions(bundle.id, optionValues)}>
                {t('bundles.saveOptions')}
              </button>
            </div>
          </div>

          <div className="form-stack" style={{ gap: 8 }}>
            {options.map((opt) => {
              const val = optionValues[opt.key] ?? opt.default ?? '';
              if (opt.type === 'boolean') {
                return (
                  <div key={opt.key} className="switch-card">
                    <ToggleSwitch
                      checked={Boolean(val)}
                      onChange={(next) => setOptionValues((prev) => ({ ...prev, [opt.key]: next }))}
                      label={opt.label}
                      description={opt.description}
                    />
                  </div>
                );
              }
              return (
                <div key={opt.key} className="switch-card row" style={{ justifyContent: 'space-between', gap: 12 }}>
                  <div>
                    <div className="xh-switch-label">{opt.label}</div>
                    {opt.description && <div className="xh-switch-desc">{opt.description}</div>}
                  </div>
                  {opt.type === 'select' && Array.isArray(opt.choices) ? (
                    <select
                      value={String(val)}
                      onChange={(e) => setOptionValues((prev) => ({ ...prev, [opt.key]: e.target.value }))}
                      style={{ minWidth: 180 }}
                    >
                      {opt.choices.map((ch) => (
                        <option key={ch} value={ch}>
                          {ch}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={opt.type === 'number' ? 'number' : 'text'}
                      value={String(val)}
                      onChange={(e) =>
                        setOptionValues((prev) => ({
                          ...prev,
                          [opt.key]: opt.type === 'number' ? Number(e.target.value) : e.target.value,
                        }))
                      }
                      style={{ width: 220 }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Embedded Scripts Preview */}
      {(preCode.trim().length > 0 || postCode.trim().length > 0) && (
        <div className="panel-card form-stack" style={{ padding: 16, gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 14 }}>{t('bundles.scripts')}</h3>

          {preCode.trim().length > 0 && (
            <div className="switch-card">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className="pill info">{t('bundles.preScript')}</span>
                  <span className="pill">
                    {preCode.split('\n').length} {t('scripts.lines')} • {(preCode.length / 1024).toFixed(1)} KB
                  </span>
                </div>
                <button type="button" className="secondary small" onClick={() => setShowPre((v) => !v)}>
                  {showPre ? t('bundles.hideCode') : t('bundles.showCode')}
                </button>
              </div>
              {showPre && <pre className="code-preview">{preCode}</pre>}
            </div>
          )}

          {postCode.trim().length > 0 && (
            <div className="switch-card">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="row" style={{ gap: 8 }}>
                  <span className="pill ok">{t('bundles.postScript')}</span>
                  <span className="pill">
                    {postCode.split('\n').length} {t('scripts.lines')} • {(postCode.length / 1024).toFixed(1)} KB
                  </span>
                </div>
                <button type="button" className="secondary small" onClick={() => setShowPost((v) => !v)}>
                  {showPost ? t('bundles.hideCode') : t('bundles.showCode')}
                </button>
              </div>
              {showPost && <pre className="code-preview">{postCode}</pre>}
            </div>
          )}
        </div>
      )}

      {/* Embedded Native .so Libraries */}
      {libraries.length > 0 && (
        <div className="panel-card form-stack" style={{ padding: 16, gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 14 }}>
            {t('bundles.libs')} ({libraries.length})
          </h3>
          {libraries.map((lib, idx) => {
            const rawFile = String(lib.fileName || lib.file || lib.name || '');
            const storedFile = rawFile.includes('/') ? rawFile : `bundles/${bundle.id}/${rawFile}`;
            const displayName = String(lib.name || rawFile.split('/').pop() || `lib-${idx}.so`);
            return (
              <div key={lib.id || `${storedFile}-${idx}`} className="installed-app-row">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700 }}>{displayName}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--mono)', marginTop: 2 }}>
                    {storedFile} • {lib.abi || 'any'} • {lib.loadStage || 'before_bundle'}
                    {lib.sizeBytes ? ` • ${(Number(lib.sizeBytes) / 1024).toFixed(1)} KB` : ''}
                    {lib.sha256 ? ` • sha256:${String(lib.sha256).slice(0, 10)}…` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  className="secondary small"
                  disabled={!rawFile}
                  onClick={() => onInspectEmbeddedLib(storedFile, displayName)}
                >
                  ƒ Symbols
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
