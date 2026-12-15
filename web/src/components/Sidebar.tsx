import React, { useState } from 'react';
import type {
  DeviceSummary,
  DynamicLibraryItem,
  InstalledBundle,
  LibraryLoadStage,
  ModuleStatus,
  NativeAbi,
  PackageConfig,
  ScriptItem,
  ScriptType,
} from '../../../src/protocol/types';

export type SidebarTab = 'scripts' | 'bundles' | 'configs' | 'libs';

interface SidebarProps {
  t: (key: string) => string;
  connected: boolean;
  devices: DeviceSummary[];
  selectedDeviceId: string | null;
  onSelectDevice: (deviceId: string) => void;
  deviceStatus: ModuleStatus | null;
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  scripts: ScriptItem[];
  bundles: InstalledBundle[];
  configs: PackageConfig[];
  libs: DynamicLibraryItem[];
  deviceAbi: string;
  selectedId: string | null;
  onSelectScript: (script: ScriptItem) => void;
  onCreateScript: (name: string, type: ScriptType) => Promise<void>;
  onSelectBundle: (bundle: InstalledBundle) => void;
  onInstallBundle: (file: File) => Promise<void>;
  onSelectConfig: (cfg: PackageConfig) => void;
  onToggleConfigEnabled: (cfg: PackageConfig, enabled: boolean) => Promise<void>;
  onRestartPackage: (pkgName: string) => Promise<void>;
  onAddPackage: (pkgName: string) => Promise<void>;
  onSelectLib: (lib: DynamicLibraryItem) => void;
  onUploadLib: (file: File, meta: { name: string; abi: NativeAbi; loadStage: LibraryLoadStage; exportHint: string }) => Promise<void>;
}

export const Sidebar: React.FC<SidebarProps> = ({
  t,
  connected,
  devices,
  selectedDeviceId,
  onSelectDevice,
  deviceStatus,
  activeTab,
  onTabChange,
  scripts,
  bundles,
  configs,
  libs,
  deviceAbi,
  selectedId,
  onSelectScript,
  onCreateScript,
  onSelectBundle,
  onInstallBundle,
  onSelectConfig,
  onToggleConfigEnabled,
  onRestartPackage,
  onAddPackage,
  onSelectLib,
  onUploadLib,
}) => {
  const [scriptSearch, setScriptSearch] = useState('');
  const [newScriptName, setNewScriptName] = useState('');
  const [newScriptType, setNewScriptType] = useState<ScriptType>('pre');

  const [bundleFile, setBundleFile] = useState<File | null>(null);
  const [configSearch, setConfigSearch] = useState('');
  const [newPkg, setNewPkg] = useState('');

  const [soFile, setSoFile] = useState<File | null>(null);
  const [soName, setSoName] = useState('');
  const [soExport, setSoExport] = useState('');
  const [soAbi, setSoAbi] = useState<NativeAbi>('arm64-v8a');
  const [soStage, setSoStage] = useState<LibraryLoadStage>('before_bundle');

  const hasDevice = connected && Boolean(selectedDeviceId);

  const getCfgPkg = (c: PackageConfig) => String((c as any).targetPackage || c.packageName || c.id || '');
  const filteredScripts = scripts.filter(
    (s) => !scriptSearch || s.name.toLowerCase().includes(scriptSearch.toLowerCase()),
  );
  const filteredConfigs = configs.filter(
    (c) => !configSearch || getCfgPkg(c).toLowerCase().includes(configSearch.toLowerCase()),
  );

  return (
    <aside className="sidebar">
      <div className="sidebar-section">
        <div className="section-title">
          <span>{t('sidebar.devices')}</span>
          <span className="pill" style={{ padding: '1px 7px', fontSize: 10 }}>
            {devices.length}
          </span>
        </div>

        <div className="form-stack">
          {!connected ? (
            <div className="empty-state">{t('sidebar.connectFirst')}</div>
          ) : devices.length === 0 ? (
            <div className="empty-state">{t('sidebar.noDevices')}</div>
          ) : (
            devices.map((dev) => (
              <button
                key={dev.deviceId}
                type="button"
                className={`item-card ${selectedDeviceId === dev.deviceId ? 'active' : ''}`}
                onClick={() => onSelectDevice(dev.deviceId)}
                style={{ textAlign: 'left', width: '100%' }}
              >
                <div className="item-title">{dev.deviceName}</div>
                <div className="item-sub">
                  {dev.deviceId} • v{dev.appVersion}
                </div>
              </button>
            ))
          )}
        </div>

        {deviceStatus && (
          <div className="device-telemetry" style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <span className={`pill ${deviceStatus.moduleActive ? 'ok' : 'warn'}`}>
              {deviceStatus.moduleActive ? 'LSPosed Active' : 'Module Inactive'}
            </span>
            {deviceStatus.daemonStandby && <span className="pill info">AIDL Daemon</span>}
            {deviceAbi && <span className="pill">{deviceAbi}</span>}
          </div>
        )}
      </div>

      <div className="tabs">
        {(['scripts', 'bundles', 'configs', 'libs'] as SidebarTab[]).map((tab) => {
          const count =
            tab === 'scripts'
              ? scripts.length
              : tab === 'bundles'
                ? bundles.length
                : tab === 'configs'
                  ? configs.length
                  : libs.length;
          const labelKey =
            tab === 'configs' ? 'sidebar.tab.apps' : `sidebar.tab.${tab}`;
          return (
            <button
              key={tab}
              type="button"
              className={`tab-btn ${activeTab === tab ? 'active' : ''}`}
              onClick={() => onTabChange(tab)}
            >
              <span>{t(labelKey)}</span>
              <span className="tab-count">{count}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'scripts' && (
        <div className="sidebar-scroll">
          <input
            type="search"
            value={scriptSearch}
            onChange={(e) => setScriptSearch(e.target.value)}
            placeholder={t('scripts.search')}
          />
          <div className="panel-card form-stack">
            <input
              value={newScriptName}
              onChange={(e) => setNewScriptName(e.target.value)}
              placeholder={t('scripts.newName')}
            />
            <div className="row">
              <select
                value={newScriptType}
                onChange={(e) => setNewScriptType(e.target.value as ScriptType)}
                style={{ flex: 1 }}
              >
                <option value="pre">{t('scripts.pre')}</option>
                <option value="post">{t('scripts.post')}</option>
              </select>
              <button
                type="button"
                className="small"
                disabled={!hasDevice || !newScriptName.trim()}
                onClick={async () => {
                  await onCreateScript(newScriptName.trim(), newScriptType);
                  setNewScriptName('');
                }}
              >
                {t('scripts.create')}
              </button>
            </div>
          </div>

          <div className="form-stack">
            {filteredScripts.length === 0 ? (
              <div className="empty-state">{t('scripts.empty')}</div>
            ) : (
              filteredScripts.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  className={`item-card ${selectedId === sc.id ? 'active' : ''}`}
                  onClick={() => onSelectScript(sc)}
                  style={{ textAlign: 'left', width: '100%' }}
                >
                  <div className="item-title">{sc.name}</div>
                  <div className="item-sub">
                    <span className={`pill ${sc.type === 'pre' ? 'info' : 'ok'}`}>{sc.type.toUpperCase()}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'bundles' && (
        <div className="sidebar-scroll">
          <div className="panel-card form-stack">
            <label
              className="dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) setBundleFile(f);
              }}
            >
              <div className="dz-title">{t('bundles.dropTitle')}</div>
              <div className="dz-sub">{bundleFile ? bundleFile.name : t('bundles.dropSub')}</div>
              <input
                type="file"
                accept=".xhermes,.zip"
                onChange={(e) => setBundleFile(e.target.files?.[0] ?? null)}
              />
            </label>
            <button
              type="button"
              className="small"
              disabled={!hasDevice || !bundleFile}
              onClick={async () => {
                if (!bundleFile) return;
                await onInstallBundle(bundleFile);
                setBundleFile(null);
              }}
            >
              {t('bundles.install')}
            </button>
          </div>

          <div className="form-stack">
            {bundles.length === 0 ? (
              <div className="empty-state">{t('bundles.empty')}</div>
            ) : (
              bundles.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`item-card ${selectedId === b.id ? 'active' : ''}`}
                  onClick={() => onSelectBundle(b)}
                  style={{ textAlign: 'left', width: '100%' }}
                >
                  <div className="item-title">
                    {b.name} <span style={{ opacity: 0.65 }}>v{b.version}</span>
                  </div>
                  <div className="item-sub">
                    {b.targetPackage} •{' '}
                    <span className={`pill ${b.enabled ? 'ok' : ''}`}>
                      {b.enabled ? t('bundles.toggleOn') : t('bundles.toggleOff')}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === 'configs' && (
        <div className="sidebar-scroll">
          <input
            type="search"
            value={configSearch}
            onChange={(e) => setConfigSearch(e.target.value)}
            placeholder={t('apps.search')}
          />
          <div className="panel-card row">
            <input
              value={newPkg}
              onChange={(e) => setNewPkg(e.target.value)}
              placeholder={t('apps.addPlaceholder')}
              style={{ flex: 1, minWidth: 0 }}
            />
            <button
              type="button"
              className="small"
              disabled={!hasDevice || !newPkg.trim()}
              onClick={async () => {
                await onAddPackage(newPkg.trim());
                setNewPkg('');
              }}
            >
              {t('apps.add')}
            </button>
          </div>
          <div className="form-stack">
            {filteredConfigs.length === 0 ? (
              <div className="empty-state">{t('apps.empty')}</div>
            ) : (
              filteredConfigs.map((cfg) => {
                const pkg = getCfgPkg(cfg);
                return (
                  <div
                    key={cfg.id}
                    className={`item-card ${selectedId === cfg.id ? 'active' : ''}`}
                    onClick={() => onSelectConfig(cfg)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') onSelectConfig(cfg);
                    }}
                  >
                    <div className="item-title">
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pkg}</span>
                      <span className={`pill ${cfg.enabled ? 'ok' : ''}`} style={{ flexShrink: 0 }}>
                        {cfg.enabled ? t('bundles.toggleOn') : t('bundles.toggleOff')}
                      </span>
                    </div>
                    <div
                      className="row"
                      style={{ marginTop: 6, justifyContent: 'space-between', gap: 6 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className={`small ${cfg.enabled ? 'secondary' : 'success'}`}
                        onClick={() => void onToggleConfigEnabled(cfg, !cfg.enabled)}
                      >
                        {cfg.enabled ? t('bundles.toggleOff') : t('bundles.toggleOn')}
                      </button>
                      <button
                        type="button"
                        className="small secondary"
                        disabled={!pkg}
                        title={t('apps.restart')}
                        onClick={() => void onRestartPackage(pkg)}
                      >
                        ↻ {t('apps.restart')}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTab === 'libs' && (
        <div className="sidebar-scroll">
          <div className="panel-card form-stack">
            <label
              className="dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) {
                  setSoFile(f);
                  if (!soName) setSoName(f.name);
                }
              }}
            >
              <div className="dz-title">{t('libs.dropTitle')}</div>
              <div className="dz-sub">{soFile ? soFile.name : t('libs.dropSub')}</div>
              <input
                type="file"
                accept=".so"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setSoFile(f);
                  if (f && !soName) setSoName(f.name);
                }}
              />
            </label>
            <input
              value={soName}
              onChange={(e) => setSoName(e.target.value)}
              placeholder={t('libs.displayName')}
            />
            <input
              value={soExport}
              onChange={(e) => setSoExport(e.target.value)}
              placeholder={t('libs.exportHint')}
            />
            <div className="row">
              <select value={soAbi} onChange={(e) => setSoAbi(e.target.value as NativeAbi)} style={{ flex: 1 }}>
                <option value="arm64-v8a">arm64-v8a</option>
                <option value="armeabi-v7a">armeabi-v7a</option>
                <option value="x86_64">x86_64</option>
                <option value="x86">x86</option>
                <option value="any">any</option>
              </select>
              <select
                value={soStage}
                onChange={(e) => setSoStage(e.target.value as LibraryLoadStage)}
                style={{ flex: 1 }}
              >
                <option value="before_bundle">before_bundle</option>
                <option value="early">early</option>
                <option value="after_bundle">after_bundle</option>
              </select>
            </div>
            <button
              type="button"
              className="small"
              disabled={!hasDevice || !soFile}
              onClick={async () => {
                if (!soFile) return;
                await onUploadLib(soFile, {
                  name: soName.trim() || soFile.name,
                  abi: soAbi,
                  loadStage: soStage,
                  exportHint: soExport.trim(),
                });
                setSoFile(null);
                setSoName('');
                setSoExport('');
              }}
            >
              {t('libs.upload')}
            </button>
          </div>

          <div className="form-stack">
            {libs.length === 0 ? (
              <div className="empty-state">{t('libs.empty')}</div>
            ) : (
              libs.map((lib) => (
                <button
                  key={lib.id}
                  type="button"
                  className={`item-card ${selectedId === lib.id ? 'active' : ''}`}
                  onClick={() => onSelectLib(lib)}
                  style={{ textAlign: 'left', width: '100%' }}
                >
                  <div className="item-title">{lib.name}</div>
                  <div className="item-sub">
                    {lib.abi} • {lib.loadStage}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
