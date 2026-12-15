import React, { useEffect, useState } from 'react';
import type {
  DynamicLibraryItem,
  FridaGadgetConfig,
  InstalledAppInfo,
  PackageConfig,
  ScriptItem,
} from '../../../src/protocol/types';

interface AppsManagerViewProps {
  t: (key: string) => string;
  config: PackageConfig;
  scripts: ScriptItem[];
  libs: DynamicLibraryItem[];
  installedApps: InstalledAppInfo[];
  hookedPackages: string[];
  onSaveConfig: (cfg: PackageConfig) => Promise<void>;
  onDeleteConfig: (id: string) => Promise<void>;
  onRestartApp: (packageName: string) => Promise<void>;
  onForceStopApp: (packageName: string) => Promise<void>;
  onAddPackage: (packageName: string) => Promise<void>;
}

const DEFAULT_FRIDA: FridaGadgetConfig = {
  enabled: false,
  mode: 'listen',
  host: '127.0.0.1',
  port: 27042,
  onLoad: 'resume',
};

export const AppsManagerView: React.FC<AppsManagerViewProps> = ({
  t,
  config,
  scripts,
  libs,
  installedApps,
  hookedPackages,
  onSaveConfig,
  onDeleteConfig,
  onRestartApp,
  onForceStopApp,
  onAddPackage,
}) => {
  const [draft, setDraft] = useState<PackageConfig>(config);
  const [appSearch, setAppSearch] = useState('');

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const preScripts = scripts.filter((s) => s.type === 'pre');
  const postScripts = scripts.filter((s) => s.type === 'post');
  const isHooked = hookedPackages.includes(draft.packageName);
  const frida: FridaGadgetConfig = { ...DEFAULT_FRIDA, ...(draft.fridaGadget ?? {}) };

  const filteredInstalled = installedApps
    .filter(
      (a) =>
        !appSearch ||
        a.packageName.toLowerCase().includes(appSearch.toLowerCase()) ||
        a.appName.toLowerCase().includes(appSearch.toLowerCase()),
    )
    .slice(0, 40);

  const toggleDynLib = (libId: string) => {
    const current = new Set(draft.dynamicLibraryIds ?? []);
    if (current.has(libId)) current.delete(libId);
    else current.add(libId);
    setDraft({ ...draft, dynamicLibraryIds: Array.from(current) });
  };

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="panel-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            {draft.packageName}{' '}
            {isHooked && <span className="pill ok">{t('apps.hooked')}</span>}
          </h2>
          <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>{t('apps.manageTitle')}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" onClick={() => onSaveConfig(draft)}>
            {t('apps.save')}
          </button>
          <button type="button" className="secondary" onClick={() => onRestartApp(draft.packageName)}>
            ↻ {t('apps.restart')}
          </button>
          <button type="button" className="secondary" onClick={() => onForceStopApp(draft.packageName)}>
            ⏹ {t('apps.forceStop')}
          </button>
          <button type="button" className="danger" onClick={() => onDeleteConfig(draft.id)}>
            {t('apps.delete')}
          </button>
        </div>
      </div>

      <div className="panel-card form-stack">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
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
            <label key={field} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={Boolean(draft[field])}
                onChange={(e) => setDraft({ ...draft, [field]: e.target.checked })}
              />
              <span style={{ fontSize: 13 }}>{label}</span>
            </label>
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
                setDraft({ ...draft, preScriptId: e.target.value || undefined, preScriptEnabled: Boolean(e.target.value) })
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
                setDraft({ ...draft, postScriptId: e.target.value || undefined, postScriptEnabled: Boolean(e.target.value) })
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

      <div className="panel-card form-stack">
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={frida.enabled}
            onChange={(e) => setDraft({ ...draft, fridaGadget: { ...frida, enabled: e.target.checked } })}
          />
          <strong style={{ fontSize: 14 }}>{t('apps.fridaEnabled')}</strong>
        </label>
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

      {installedApps.length > 0 && (
        <div className="panel-card form-stack">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>{t('apps.installedApps')}</h3>
            <input
              type="search"
              value={appSearch}
              onChange={(e) => setAppSearch(e.target.value)}
              placeholder={t('apps.search')}
              style={{ width: 220 }}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8, maxHeight: 220, overflow: 'auto' }}>
            {filteredInstalled.map((app) => (
              <div
                key={app.packageName}
                className="item-card"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="item-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {app.appName} {app.isReactNative ? '⚛' : ''}
                  </div>
                  <div className="item-sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {app.packageName}
                  </div>
                </div>
                <button type="button" className="small secondary" onClick={() => onAddPackage(app.packageName)}>
                  +
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
