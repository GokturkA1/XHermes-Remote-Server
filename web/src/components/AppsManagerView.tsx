import React, { useEffect, useState } from 'react';
import type {
  DynamicLibraryItem,
  FridaGadgetConfig,
  InstalledAppInfo,
  PackageConfig,
  ScriptItem,
} from '../../../src/protocol/types';
import { ToggleSwitch } from './ToggleSwitch';

interface AppsManagerViewProps {
  t: (key: string) => string;
  config: PackageConfig | null;
  configs: PackageConfig[];
  scripts: ScriptItem[];
  libs: DynamicLibraryItem[];
  installedApps: InstalledAppInfo[];
  hookedPackages: string[];
  onSelectConfig: (cfg: PackageConfig | null) => void;
  onToggleConfigEnabled: (cfg: PackageConfig, enabled: boolean) => Promise<void>;
  onSaveConfig: (cfg: PackageConfig) => Promise<void>;
  onDeleteConfig: (id: string) => Promise<void>;
  onRestartApp: (packageName: string) => Promise<void>;
  onForceStopApp: (packageName: string) => Promise<void>;
  onAddPackage: (packageName: string) => Promise<void>;
  onRefreshApps?: () => Promise<void>;
}

const DEFAULT_FRIDA: FridaGadgetConfig = {
  enabled: false,
  mode: 'listen',
  host: '127.0.0.1',
  port: 27042,
  onLoad: 'resume',
};

const getCfgPkg = (c: PackageConfig): string =>
  String((c as any).targetPackage || c.packageName || '').trim();

const getAppTitle = (a: InstalledAppInfo): string =>
  String((a as any).label || a.appName || (a as any).name || a.packageName || '').trim();

export const AppsManagerView: React.FC<AppsManagerViewProps> = ({
  t,
  config,
  configs,
  scripts,
  libs,
  installedApps,
  hookedPackages,
  onSelectConfig,
  onToggleConfigEnabled,
  onSaveConfig,
  onDeleteConfig,
  onRestartApp,
  onForceStopApp,
  onAddPackage,
  onRefreshApps,
}) => {
  const [draft, setDraft] = useState<PackageConfig | null>(config);
  const [appSearch, setAppSearch] = useState('');
  const [onlyReactNative, setOnlyReactNative] = useState(true);
  const [showSystemApps, setShowSystemApps] = useState(false);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const pkgName = draft ? getCfgPkg(draft) : '';
  const preScripts = scripts.filter((s) => s.type === 'pre');
  const postScripts = scripts.filter((s) => s.type === 'post');
  const isHooked = Boolean(pkgName && hookedPackages.includes(pkgName));
  const frida: FridaGadgetConfig = { ...DEFAULT_FRIDA, ...(draft?.fridaGadget ?? {}) };

  const filteredInstalled = installedApps
    .filter((a) => {
      if (onlyReactNative && !a.isReactNative) return false;
      if (!showSystemApps && a.isSystemApp) return false;
      if (!appSearch) return true;
      const q = appSearch.toLowerCase();
      return (
        String(a.packageName || '').toLowerCase().includes(q) ||
        getAppTitle(a).toLowerCase().includes(q)
      );
    })
    .slice(0, 80);

  const rnCount = installedApps.filter((a) => a.isReactNative).length;

  const toggleDynLib = (libId: string) => {
    if (!draft) return;
    const current = new Set(draft.dynamicLibraryIds ?? []);
    if (current.has(libId)) current.delete(libId);
    else current.add(libId);
    setDraft({ ...draft, dynamicLibraryIds: Array.from(current) });
  };

  const configByPkg = new Map<string, PackageConfig>();
  for (const c of configs) {
    const p = getCfgPkg(c);
    if (p) configByPkg.set(p, c);
  }

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {draft ? (
        <>
          <div className="panel-card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => onSelectConfig(null)}
                >
                  ← {t('apps.backToList')}
                </button>
                <h2 style={{ margin: 0, fontSize: 18 }}>{pkgName || draft.id}</h2>
                {isHooked && <span className="pill ok">{t('apps.hooked')}</span>}
                <span className={`pill ${draft.enabled ? 'info' : ''}`}>
                  {draft.enabled ? t('bundles.toggleOn') : t('bundles.toggleOff')}
                </span>
              </div>
              <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>{t('apps.manageTitle')}</div>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => onSaveConfig({ ...draft, packageName: pkgName, targetPackage: pkgName } as PackageConfig)}
              >
                {t('apps.save')}
              </button>
              <button type="button" className="secondary" disabled={!pkgName} onClick={() => onRestartApp(pkgName)}>
                ↻ {t('apps.restart')}
              </button>
              <button type="button" className="secondary" disabled={!pkgName} onClick={() => onForceStopApp(pkgName)}>
                ⏹ {t('apps.forceStop')}
              </button>
              <button type="button" className="danger" onClick={() => onDeleteConfig(draft.id)}>
                {t('apps.delete')}
              </button>
            </div>
          </div>

          <div className="panel-card form-stack" style={{ padding: 16, gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
              {(
                [
                  ['enabled', t('apps.enabled')],
                  ['blockOriginalBundle', t('apps.blockOriginal')],
                  ['hollowProcess', t('apps.hollow')],
                  ['dynamicLibrariesEnabled', t('apps.dynLibs')],
                  ['injectWebView', t('apps.webview')],
                  ['enableWebViewDebugging', t('apps.webviewDebug')],
                ] as const
              ).map(([field, label]) => (
                <div key={field} className="switch-card">
                  <ToggleSwitch
                    checked={Boolean(draft[field])}
                    onChange={(next) => setDraft({ ...draft, [field]: next })}
                    label={label}
                  />
                </div>
              ))}
            </div>

            <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                  {t('apps.preScript')}
                </label>
                <select
                  value={draft.preScriptId ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preScriptId: e.target.value || undefined,
                      preScriptEnabled: Boolean(e.target.value),
                    })
                  }
                  style={{ width: '100%' }}
                >
                  <option value="">{t('common.none')}</option>
                  {preScripts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                  {t('apps.postScript')}
                </label>
                <select
                  value={draft.postScriptId ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      postScriptId: e.target.value || undefined,
                      postScriptEnabled: Boolean(e.target.value),
                    })
                  }
                  style={{ width: '100%' }}
                >
                  <option value="">{t('common.none')}</option>
                  {postScripts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {draft.injectWebView && (
              <div>
                <label style={{ fontSize: 12, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
                  {t('apps.webviewUrl')}
                </label>
                <input
                  value={draft.webViewUrl ?? ''}
                  onChange={(e) => setDraft({ ...draft, webViewUrl: e.target.value })}
                  placeholder="https://..."
                  style={{ width: '100%' }}
                />
              </div>
            )}

            {draft.dynamicLibrariesEnabled && libs.length > 0 && (
              <div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>{t('apps.dynLibs')}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {libs.map((lib) => {
                    const selected = (draft.dynamicLibraryIds ?? []).includes(lib.id);
                    return (
                      <button
                        key={lib.id}
                        type="button"
                        className={`small ${selected ? '' : 'secondary'}`}
                        onClick={() => toggleDynLib(lib.id)}
                      >
                        {selected ? '✓ ' : ''}
                        {lib.name} ({lib.abi})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="panel-card form-stack" style={{ padding: 16, gap: 10 }}>
            <ToggleSwitch
              checked={frida.enabled}
              onChange={(next) => setDraft({ ...draft, fridaGadget: { ...frida, enabled: next } })}
              label={t('apps.fridaEnabled')}
            />
            {frida.enabled && (
              <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
                <select
                  value={frida.mode ?? 'listen'}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      fridaGadget: { ...frida, mode: e.target.value as FridaGadgetConfig['mode'] },
                    })
                  }
                >
                  <option value="listen">listen</option>
                  <option value="script">script</option>
                  <option value="connect">connect</option>
                </select>
                <input
                  value={frida.host ?? '127.0.0.1'}
                  onChange={(e) => setDraft({ ...draft, fridaGadget: { ...frida, host: e.target.value } })}
                  placeholder={t('apps.fridaHost')}
                  style={{ width: 150 }}
                />
                <input
                  type="number"
                  value={frida.port ?? 27042}
                  onChange={(e) => setDraft({ ...draft, fridaGadget: { ...frida, port: Number(e.target.value) } })}
                  placeholder={t('apps.fridaPort')}
                  style={{ width: 100 }}
                />
              </div>
            )}
          </div>
        </>
      ) : (
        /* When no scope app is selected, show ONLY the full Installed Device Apps list */
        <div className="panel-card form-stack" style={{ padding: 16, gap: 12, flex: 1, minHeight: 0 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div className="row" style={{ gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>
                {t('apps.installedApps')} ({filteredInstalled.length})
              </h2>
              <span className="pill info">⚛ RN: {rnCount}</span>
            </div>

            <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
              <ToggleSwitch
                checked={onlyReactNative}
                onChange={setOnlyReactNative}
                label={t('apps.onlyRn')}
              />
              <ToggleSwitch
                checked={showSystemApps}
                onChange={setShowSystemApps}
                label={t('apps.showSystem')}
              />
              <input
                type="search"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder={t('apps.search')}
                style={{ width: 200 }}
              />
              {onRefreshApps && (
                <button type="button" className="secondary small" onClick={() => void onRefreshApps()}>
                  ↻ {t('apps.refreshList')}
                </button>
              )}
            </div>
          </div>

          {filteredInstalled.length === 0 ? (
            <div className="empty-state">{t('apps.empty')}</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 10, overflow: 'auto', paddingRight: 4, flex: 1 }}>
              {filteredInstalled.map((app) => {
                const scoped = configByPkg.get(app.packageName);
                const appHooked = hookedPackages.includes(app.packageName);
                return (
                  <div key={app.packageName} className="installed-app-row">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="row" style={{ gap: 6 }}>
                        <span style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {getAppTitle(app)} {app.isReactNative ? '⚛' : ''}
                        </span>
                        {appHooked && <span className="pill ok" style={{ fontSize: 10 }}>{t('apps.hooked')}</span>}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                        {app.packageName}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 6, flexShrink: 0 }}>
                      {scoped ? (
                        <>
                          <ToggleSwitch
                            checked={scoped.enabled}
                            onChange={(next) => void onToggleConfigEnabled(scoped, next)}
                          />
                          <button
                            type="button"
                            className="small secondary"
                            title={t('apps.restart')}
                            onClick={() => void onRestartApp(app.packageName)}
                          >
                            ↻
                          </button>
                          <button
                            type="button"
                            className="small secondary"
                            onClick={() => onSelectConfig(scoped)}
                          >
                            {t('apps.configure')}
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="small secondary"
                            title={t('apps.restart')}
                            onClick={() => void onRestartApp(app.packageName)}
                          >
                            ↻
                          </button>
                          <button
                            type="button"
                            className="small"
                            onClick={() => void onAddPackage(app.packageName)}
                          >
                            + {t('apps.add')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
