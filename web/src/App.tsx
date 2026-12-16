import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  DeviceSummary,
  DynamicLibraryItem,
  ElfSymbolItem,
  InstalledAppInfo,
  InstalledBundle,
  LibraryLoadStage,
  LogEntry,
  ModuleStatus,
  NativeAbi,
  PackageConfig,
  ScriptItem,
  ScriptType,
} from '../../src/protocol/types';
import { AppsManagerView } from './components/AppsManagerView';
import { BundleDetailView } from './components/BundleDetailView';
import { ConsoleItem, ConsolePanel, formatLogEntryText } from './components/ConsolePanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LibDetailView } from './components/LibDetailView';
import { ScriptEditor } from './components/ScriptEditor';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar, SidebarTab } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { detectInitialLang, Lang, translate } from './i18n';
import { ConnectionStatus, XhmpWsClient } from './services/xhmpWsClient';

type MainSelection =
  | { kind: 'welcome' }
  | { kind: 'script'; id: string }
  | { kind: 'bundle'; id: string }
  | { kind: 'config'; id: string | null }
  | { kind: 'lib'; lib: DynamicLibraryItem; readOnly?: boolean };

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function downloadJson(fileName: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>(detectInitialLang);
  const t = useCallback((key: string) => translate(lang, key), [lang]);

  const [serverInfo, setServerInfo] = useState<{
    tlsEnabled: boolean;
    mcpEnabled: boolean;
    mcpToolsCount: number;
    serverVersion: string;
    port: number;
    networkInterfaces: Array<{ name: string; address: string }>;
  }>({
    tlsEnabled: false,
    mcpEnabled: true,
    mcpToolsCount: 0,
    serverVersion: '',
    port: Number(window.location.port) || 8787,
    networkInterfaces: [],
  });
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem('xhermes_token') || '';
    } catch {
      return '';
    }
  });
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SidebarTab>('scripts');
  const [selection, setSelection] = useState<MainSelection>({ kind: 'welcome' });
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [deviceStatus, setDeviceStatus] = useState<ModuleStatus | null>(null);
  const [scripts, setScripts] = useState<ScriptItem[]>([]);
  const [bundles, setBundles] = useState<InstalledBundle[]>([]);
  const [configs, setConfigs] = useState<PackageConfig[]>([]);
  const [libs, setLibs] = useState<DynamicLibraryItem[]>([]);
  const [deviceAbi, setDeviceAbi] = useState('');
  const [installedApps, setInstalledApps] = useState<InstalledAppInfo[]>([]);
  const [hookedPackages, setHookedPackages] = useState<string[]>([]);

  const [streaming, setStreaming] = useState(false);
  const [consoleEntries, setConsoleEntries] = useState<ConsoleItem[]>([]);
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const logIdRef = useRef(0);
  const refreshSeqRef = useRef(0);
  const selectedDeviceRef = useRef<string | null>(null);
  const bundleInstallInFlightRef = useRef(false);
  const libUploadInFlightRef = useRef(false);
  selectedDeviceRef.current = selectedDeviceId;

  const pushConsole = useCallback(
    (text: string, kind: ConsoleItem['kind'] = 'sys', level?: string, tag?: string, deviceId?: string) => {
      const ts = new Date().toLocaleTimeString();
      setConsoleEntries((prev) => {
        const next = [...prev, { id: ++logIdRef.current, kind, level, tag, deviceId, text, ts }];
        return next.length > 800 ? next.slice(next.length - 800) : next;
      });
    },
    [],
  );

  const showToast = useCallback((text: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ text, kind });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3200);
  }, []);

  const clientRef = useRef<XhmpWsClient | null>(null);
  if (!clientRef.current) {
    clientRef.current = new XhmpWsClient({
      onStatusChange: (next, detail) => {
        setStatus(next);
        if (next === 'disconnected') setStreaming(false);
        if (detail) pushConsole(detail, 'sys', next === 'error' ? 'err' : 'info');
      },
      onDevicesChange: (list) => {
        setDevices(list);
        setSelectedDeviceId((cur) => {
          if (cur && list.some((d) => d.deviceId === cur)) return cur;
          return list[0]?.deviceId ?? null;
        });
      },
      onEvent: (event, payload) => {
        if (event === 'logs.entry') {
          const entry = payload as LogEntry;
          pushConsole(formatLogEntryText(entry), 'log', entry.level, entry.tag, entry.deviceId);
        } else if (
          event === 'scripts.changed' ||
          event === 'configs.changed' ||
          event === 'libs.changed' ||
          event === 'bundles.changed'
        ) {
          if (selectedDeviceRef.current) {
            void loadDeviceData(selectedDeviceRef.current);
          }
        }
      },
      onSystemLog: (text, level) => pushConsole(text, 'sys', level),
    });
  }

  const loadDeviceData = useCallback(async (deviceId: string) => {
    const client = clientRef.current;
    if (!client || !client.isConnected) return;
    const seq = ++refreshSeqRef.current;
    try {
      const [st, sc, cf, lb, bn, hk] = await Promise.all([
        client.request('status.read', { deviceId }).catch(() => null),
        client.request('scripts.list', { deviceId }).catch(() => ({ scripts: [] })),
        client.request('configs.list', { deviceId }).catch(() => ({ configs: [] })),
        client.request('libs.list', { deviceId }).catch(() => ({ libs: [], deviceAbi: '' })),
        client.request('bundles.list', { deviceId }).catch(() => ({ bundles: [] })),
        client.request('apps.hooked', { deviceId }).catch(() => ({ hooked: [] })),
      ]);
      if (seq !== refreshSeqRef.current) return;
      setDeviceStatus(st);
      const nextScripts = sc.scripts ?? [];
      const nextConfigs = cf.configs ?? [];
      const nextLibs = lb.libs ?? [];
      const nextBundles = bn.bundles ?? [];
      setScripts(nextScripts);
      setConfigs(nextConfigs);
      setLibs(nextLibs);
      setDeviceAbi(lb.deviceAbi ?? '');
      setBundles(nextBundles);
      setSelection((cur) => {
        if (cur.kind === 'lib' && !cur.readOnly) {
          const updatedLib = nextLibs.find((l) => l.id === cur.lib.id);
          return updatedLib ? { kind: 'lib', lib: updatedLib } : { kind: 'welcome' };
        }
        if (cur.kind === 'bundle' && !nextBundles.some((b) => b.id === cur.id)) {
          return { kind: 'welcome' };
        }
        if (cur.kind === 'script' && !nextScripts.some((s) => s.id === cur.id)) {
          return { kind: 'welcome' };
        }
        if (cur.kind === 'config' && cur.id && !nextConfigs.some((c) => c.id === cur.id)) {
          return { kind: 'config', id: null };
        }
        return cur;
      });
      setHookedPackages(
        ((hk as any).hooked ?? (hk as any).packages ?? [])
          .map((item: any) => (typeof item === 'string' ? item : item?.packageName))
          .filter(Boolean),
      );
      client
        .request('apps.list', { deviceId })
        .then((res) => {
          if (seq === refreshSeqRef.current) setInstalledApps(res.apps ?? []);
        })
        .catch(() => {});
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  }, [showToast]);

  const refreshServerInfo = useCallback(() => {
    fetch('/api/v1/info')
      .then((r) => r.json())
      .then((info) =>
        setServerInfo({
          tlsEnabled: Boolean(info.tlsEnabled),
          mcpEnabled: Boolean(info.mcpEnabled),
          mcpToolsCount: Number(info.mcpToolsCount || 0),
          serverVersion: String(info.serverVersion || ''),
          port: Number(info.port) || Number(window.location.port) || 8787,
          networkInterfaces: Array.isArray(info.networkInterfaces) ? info.networkInterfaces : [],
        }),
      )
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshServerInfo();
  }, [refreshServerInfo]);

  useEffect(() => {
    if (status === 'connected' && selectedDeviceId) {
      void loadDeviceData(selectedDeviceId);
    } else if (!selectedDeviceId) {
      setDeviceStatus(null);
      setScripts([]);
      setBundles([]);
      setConfigs([]);
      setLibs([]);
      setInstalledApps([]);
      setHookedPackages([]);
    }
  }, [status, selectedDeviceId, loadDeviceData]);

  const handleConnect = async () => {
    try {
      try {
        localStorage.setItem('xhermes_token', token.trim());
      } catch {
        // ignore
      }
      await clientRef.current!.connect(token.trim());
      pushConsole(t('scripts.connectedMsg'), 'sys', 'ok');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : String(err), 'err');
    }
  };

  const handleDisconnect = () => {
    clientRef.current!.disconnect();
    setSelection({ kind: 'welcome' });
  };

  const replPackages = useMemo(() => {
    const set = new Set<string>();
    hookedPackages.forEach((p) => { if (p && p.trim()) set.add(p.trim()); });
    configs.forEach((c) => {
      const p = String((c as any).targetPackage || c.packageName || '').trim();
      if (p) set.add(p);
    });
    bundles.filter((b) => b.enabled).forEach((b) => {
      if (b.targetPackage && b.targetPackage.trim()) set.add(b.targetPackage.trim());
    });
    return Array.from(set);
  }, [hookedPackages, configs, bundles]);

  const loadSymbols = useCallback(async (fileName: string): Promise<ElfSymbolItem[]> => {
    if (!selectedDeviceId) return [];
    const res: any = await clientRef.current!.request('libs.symbols', { deviceId: selectedDeviceId, fileName });
    if (res?.error) throw new Error(res.error);
    if (Array.isArray(res?.symbols)) return res.symbols;
    // Android returns { functions: string[], objects: string[], other: string[], total: number }
    const out: ElfSymbolItem[] = [];
    const src = res?.symbols && typeof res.symbols === 'object' ? res.symbols : res;
    if (Array.isArray(src?.functions)) {
      for (const fn of src.functions) out.push({ name: String(fn), type: 'FUNC' });
    }
    if (Array.isArray(src?.objects)) {
      for (const obj of src.objects) out.push({ name: String(obj), type: 'OBJECT' });
    }
    if (Array.isArray(src?.other)) {
      for (const oth of src.other) out.push({ name: String(oth), type: 'OTHER' });
    }
    return out;
  }, [selectedDeviceId]);

  const handleTabChange = useCallback(
    (tab: SidebarTab) => {
      setActiveTab(tab);
      if (status !== 'connected' || !selectedDeviceId) {
        setSelection({ kind: 'welcome' });
        return;
      }
      if (tab === 'configs') {
        setSelection({ kind: 'config', id: null });
      } else if (tab === 'bundles') {
        if (bundles[0]) setSelection({ kind: 'bundle', id: bundles[0].id });
        else setSelection({ kind: 'welcome' });
      } else if (tab === 'libs') {
        if (libs[0]) setSelection({ kind: 'lib', lib: libs[0] });
        else setSelection({ kind: 'welcome' });
      } else if (tab === 'scripts') {
        setSelection((cur) => (cur.kind === 'script' ? cur : { kind: 'welcome' }));
      }
    },
    [status, selectedDeviceId, configs, bundles, libs],
  );

  const selectedScript = selection.kind === 'script' ? scripts.find((s) => s.id === selection.id) : undefined;
  const selectedBundle = selection.kind === 'bundle' ? bundles.find((b) => b.id === selection.id) : undefined;
  const isAppsView = selection.kind === 'config';
  const selectedConfig = isAppsView && selection.id ? (configs.find((c) => c.id === selection.id) ?? null) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <Topbar
        t={t}
        lang={lang}
        onToggleLang={() => {
          const next: Lang = lang === 'tr' ? 'en' : 'tr';
          setLang(next);
          try {
            localStorage.setItem('xhermes_lang', next);
          } catch {
            // ignore
          }
        }}
        tlsEnabled={serverInfo.tlsEnabled}
        mcpEnabled={serverInfo.mcpEnabled}
        mcpToolsCount={serverInfo.mcpToolsCount}
        serverVersion={serverInfo.serverVersion}
        status={status}
        token={token}
        onTokenChange={setToken}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
        onRefresh={() => {
          if (selectedDeviceId) void loadDeviceData(selectedDeviceId);
        }}
        onOpenSettings={() => {
          refreshServerInfo();
          setSettingsOpen(true);
        }}
      />

      <div className="workspace">
        <Sidebar
          t={t}
          connected={status === 'connected'}
          devices={devices}
          selectedDeviceId={selectedDeviceId}
          onSelectDevice={setSelectedDeviceId}
          deviceStatus={deviceStatus}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          scripts={scripts}
          bundles={bundles}
          configs={configs}
          libs={libs}
          deviceAbi={deviceAbi}
          selectedId={
            selection.kind === 'script' || selection.kind === 'bundle' || selection.kind === 'config'
              ? selection.id
              : selection.kind === 'lib'
                ? selection.lib.id
                : null
          }
          onSelectScript={(sc) => setSelection({ kind: 'script', id: sc.id })}
          onCreateScript={async (name, type: ScriptType) => {
            if (!selectedDeviceId) return;
            try {
              const id = `script-${crypto.randomUUID().slice(0, 8)}`;
              const res = await clientRef.current!.request('scripts.upsert', {
                deviceId: selectedDeviceId,
                script: { id, name, type, code: `// ${name}\nconsole.log('[XHermes] ${name} loaded');\n` },
              });
              await loadDeviceData(selectedDeviceId);
              setSelection({ kind: 'script', id: res.script?.id ?? id });
              showToast(t('scripts.saved'));
            } catch (err: unknown) {
              showToast(err instanceof Error ? err.message : String(err), 'err');
            }
          }}
          onSelectBundle={(b) => setSelection({ kind: 'bundle', id: b.id })}
          onInstallBundle={async (file) => {
            if (!selectedDeviceId || bundleInstallInFlightRef.current) return;
            bundleInstallInFlightRef.current = true;
            try {
              const base64Data = await fileToBase64(file);
              await clientRef.current!.request('bundles.install', { deviceId: selectedDeviceId, base64Data });
              await loadDeviceData(selectedDeviceId);
              showToast(t('bundles.installed'));
            } catch (err: unknown) {
              showToast(err instanceof Error ? err.message : String(err), 'err');
            } finally {
              bundleInstallInFlightRef.current = false;
            }
          }}
          onSelectConfig={(c) => setSelection({ kind: 'config', id: c.id })}
          onToggleConfigEnabled={async (cfg, enabled) => {
            if (!selectedDeviceId) return;
            try {
              await clientRef.current!.request('configs.toggle', {
                deviceId: selectedDeviceId,
                id: cfg.id,
                field: 'enabled',
                value: enabled,
              });
              await loadDeviceData(selectedDeviceId);
            } catch (err: unknown) {
              showToast(err instanceof Error ? err.message : String(err), 'err');
            }
          }}
          onRestartPackage={async (packageName) => {
            if (!selectedDeviceId) return;
            try {
              await clientRef.current!.request('apps.restart', { deviceId: selectedDeviceId, packageName });
              showToast(`Restarted ${packageName}`);
            } catch (err: unknown) {
              showToast(err instanceof Error ? err.message : String(err), 'err');
            }
          }}
          onAddPackage={async (packageName) => {
            if (!selectedDeviceId) return;
            try {
              const existing = configs.find((c) => ((c as any).targetPackage || c.packageName) === packageName);
              if (existing) {
                setSelection({ kind: 'config', id: existing.id });
                return;
              }
              const id = `cfg-${crypto.randomUUID().slice(0, 8)}`;
              await clientRef.current!.request('configs.upsert', {
                deviceId: selectedDeviceId,
                config: { id, targetPackage: packageName, packageName, enabled: true } as any,
              });
              await loadDeviceData(selectedDeviceId);
              setSelection({ kind: 'config', id });
            } catch (err: unknown) {
              showToast(err instanceof Error ? err.message : String(err), 'err');
            }
          }}
          onSelectLib={(lib) => setSelection({ kind: 'lib', lib })}
          onUploadLib={async (file, meta: { name: string; abi: NativeAbi; loadStage: LibraryLoadStage; exportHint: string }) => {
            if (!selectedDeviceId || libUploadInFlightRef.current) return;
            libUploadInFlightRef.current = true;
            try {
              const base64Data = await fileToBase64(file);
              const existingLib = libs.find(
                (l) => String(l.fileName || '').toLowerCase() === file.name.toLowerCase(),
              );
              const id = existingLib?.id ?? `lib-${crypto.randomUUID().slice(0, 8)}`;
              await clientRef.current!.request('libs.upload', {
                deviceId: selectedDeviceId,
                lib: {
                  id,
                  name: meta.name,
                  fileName: file.name,
                  abi: meta.abi,
                  loadStage: meta.loadStage,
                  enabled: true,
                  hermesExportHint: meta.exportHint || undefined,
                },
                base64Data,
              });
              await loadDeviceData(selectedDeviceId);
              showToast(`${meta.name} uploaded`);
            } catch (err: unknown) {
              showToast(err instanceof Error ? err.message : String(err), 'err');
            } finally {
              libUploadInFlightRef.current = false;
            }
          }}
        />

        <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
          <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
            <ErrorBoundary>
            {selectedScript ? (
              <ScriptEditor
                t={t}
                script={selectedScript}
                configs={configs}
                onSave={async (updated) => {
                  if (!selectedDeviceId) return false;
                  try {
                    await clientRef.current!.request('scripts.upsert', {
                      deviceId: selectedDeviceId,
                      script: updated,
                    });
                    await loadDeviceData(selectedDeviceId);
                    showToast(t('scripts.saved'));
                    return true;
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                    return false;
                  }
                }}
                onSaveAndRestart={async (updated, pkgName) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('scripts.upsert', {
                      deviceId: selectedDeviceId,
                      script: updated,
                    });
                    await clientRef.current!.request('apps.restart', {
                      deviceId: selectedDeviceId,
                      packageName: pkgName,
                    });
                    await loadDeviceData(selectedDeviceId);
                    showToast(`${t('scripts.saved')} (${pkgName})`);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onDelete={async (id) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('scripts.delete', { deviceId: selectedDeviceId, id });
                    setSelection({ kind: 'welcome' });
                    await loadDeviceData(selectedDeviceId);
                    showToast(t('scripts.deleted'));
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
              />
            ) : selectedBundle ? (
              <BundleDetailView
                t={t}
                bundle={selectedBundle}
                deviceAbi={deviceAbi}
                hookedPackages={hookedPackages}
                onToggle={async (id, enabled) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('bundles.toggle', { deviceId: selectedDeviceId, id, enabled });
                    await loadDeviceData(selectedDeviceId);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onSaveOptions={async (id, optionValues) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('bundles.setOptions', {
                      deviceId: selectedDeviceId,
                      id,
                      optionValues,
                    });
                    await loadDeviceData(selectedDeviceId);
                    showToast('Options saved');
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onRestartTarget={async (packageName) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('apps.restart', { deviceId: selectedDeviceId, packageName });
                    showToast(`Restarted ${packageName}`);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onForceStopTarget={async (packageName) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('apps.forceStop', { deviceId: selectedDeviceId, packageName });
                    showToast(`Force-stopped ${packageName}`);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onDelete={async (id) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('bundles.delete', { deviceId: selectedDeviceId, id });
                    setSelection({ kind: 'welcome' });
                    await loadDeviceData(selectedDeviceId);
                    showToast(t('bundles.uninstalled'));
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onInspectEmbeddedLib={(fileName, displayName) =>
                  setSelection({
                    kind: 'lib',
                    readOnly: true,
                    lib: {
                      id: `embedded-${fileName}`,
                      name: displayName,
                      fileName,
                      abi: 'any',
                      loadStage: 'before_bundle',
                      enabled: true,
                    },
                  })
                }
              />
            ) : isAppsView ? (
              <AppsManagerView
                t={t}
                config={selectedConfig}
                configs={configs}
                scripts={scripts}
                libs={libs}
                installedApps={installedApps}
                hookedPackages={hookedPackages}
                onSelectConfig={(cfg) => setSelection({ kind: 'config', id: cfg ? cfg.id : null })}
                onToggleConfigEnabled={async (cfg, enabled) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('configs.toggle', {
                      deviceId: selectedDeviceId,
                      id: cfg.id,
                      field: 'enabled',
                      value: enabled,
                    });
                    await loadDeviceData(selectedDeviceId);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onRefreshApps={async () => {
                  if (!selectedDeviceId) return;
                  const res = await clientRef.current!.request('apps.list', { deviceId: selectedDeviceId });
                  setInstalledApps(res.apps ?? []);
                }}
                onSaveConfig={async (cfg) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('configs.upsert', { deviceId: selectedDeviceId, config: cfg });
                    await loadDeviceData(selectedDeviceId);
                    showToast('Configuration saved');
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onDeleteConfig={async (id) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('configs.delete', { deviceId: selectedDeviceId, id });
                    setSelection({ kind: 'welcome' });
                    await loadDeviceData(selectedDeviceId);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onRestartApp={async (packageName) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('apps.restart', { deviceId: selectedDeviceId, packageName });
                    showToast(`Restarted ${packageName}`);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onForceStopApp={async (packageName) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('apps.forceStop', { deviceId: selectedDeviceId, packageName });
                    showToast(`Force-stopped ${packageName}`);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
                onAddPackage={async (packageName) => {
                  if (!selectedDeviceId) return;
                  try {
                    const existing = configs.find(
                      (c) => String((c as any).targetPackage || c.packageName || '').trim() === packageName.trim(),
                    );
                    if (existing) {
                      setSelection({ kind: 'config', id: existing.id });
                      return;
                    }
                    const id = `cfg-${crypto.randomUUID().slice(0, 8)}`;
                    await clientRef.current!.request('configs.upsert', {
                      deviceId: selectedDeviceId,
                      config: { id, targetPackage: packageName, packageName, enabled: true } as any,
                    });
                    await loadDeviceData(selectedDeviceId);
                    setSelection({ kind: 'config', id });
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
              />
            ) : selection.kind === 'lib' ? (
              <LibDetailView
                key={selection.lib.id}
                t={t}
                lib={selection.lib}
                readOnly={selection.readOnly}
                loadSymbols={loadSymbols}
                onDelete={async (id) => {
                  if (!selectedDeviceId) return;
                  try {
                    await clientRef.current!.request('libs.delete', { deviceId: selectedDeviceId, id });
                    setSelection({ kind: 'welcome' });
                    await loadDeviceData(selectedDeviceId);
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : String(err), 'err');
                  }
                }}
              />
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 32, textAlign: 'center' }}>
                <img src="/favicon.svg" alt="XHermes" style={{ width: 68, height: 68, borderRadius: 18, marginBottom: 14, boxShadow: '0 8px 28px rgba(0,0,0,0.45)' }} />
                <h2 style={{ margin: '0 0 8px', fontSize: 21 }}>{t('welcome.title')}</h2>
                <p style={{ margin: 0, color: 'var(--muted)', maxWidth: 460, fontSize: 13 }}>{t('welcome.desc')}</p>
                {status === 'connected' && selectedDeviceId && (
                  <div className="welcome-grid">
                    <button type="button" className="stat-card" onClick={() => handleTabChange('scripts')}>
                      <span className="stat-num">{scripts.length}</span>
                      <span className="stat-label">{t('sidebar.tab.scripts')}</span>
                    </button>
                    <button type="button" className="stat-card" onClick={() => handleTabChange('bundles')}>
                      <span className="stat-num">{bundles.length}</span>
                      <span className="stat-label">{t('sidebar.tab.bundles')}</span>
                    </button>
                    <button type="button" className="stat-card" onClick={() => handleTabChange('configs')}>
                      <span className="stat-num">{configs.length}</span>
                      <span className="stat-label">{t('sidebar.tab.apps')}</span>
                    </button>
                    <button type="button" className="stat-card" onClick={() => handleTabChange('libs')}>
                      <span className="stat-num">{libs.length}</span>
                      <span className="stat-label">{t('sidebar.tab.libs')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
            </ErrorBoundary>
          </div>

          <ConsolePanel
            t={t}
            connected={status === 'connected'}
            hasDevice={status === 'connected' && Boolean(selectedDeviceId)}
            devices={devices}
            selectedDeviceId={selectedDeviceId}
            streaming={streaming}
            entries={consoleEntries}
            replPackages={replPackages}
            onStartLogs={async (packageFilter) => {
              if (!selectedDeviceId) return;
              try {
                await clientRef.current!.request('logs.start', { deviceId: selectedDeviceId, packageFilter });
                setStreaming(true);
                pushConsole('Live log stream started', 'sys', 'ok');
              } catch (err: unknown) {
                showToast(err instanceof Error ? err.message : String(err), 'err');
              }
            }}
            onStopLogs={async () => {
              if (!selectedDeviceId) return;
              try {
                await clientRef.current!.request('logs.stop', { deviceId: selectedDeviceId });
                setStreaming(false);
                pushConsole('Live log stream stopped', 'sys', 'warn');
              } catch (err: unknown) {
                showToast(err instanceof Error ? err.message : String(err), 'err');
              }
            }}
            onClear={() => setConsoleEntries([])}
            onEvalRepl={async (packageName, code) => {
              if (!selectedDeviceId) return;
              pushConsole(`[REPL > ${packageName}] ${code}`, 'repl-in', undefined, undefined, selectedDeviceId);
              try {
                const res = await clientRef.current!.request('repl.eval', {
                  deviceId: selectedDeviceId,
                  packageName,
                  code,
                });
                const rawVal = res.value !== undefined ? res.value : res.result;
                const formatted =
                  res.error
                    ? `Error: ${res.error}`
                    : typeof rawVal === 'string'
                      ? rawVal
                      : JSON.stringify(rawVal, null, 2);
                pushConsole(
                  `[REPL <= ${packageName}${res.durationMs ? ` (${res.durationMs}ms)` : ''}] ${formatted}`,
                  'repl-out',
                  res.error ? 'err' : 'ok',
                  undefined,
                  selectedDeviceId,
                );
              } catch (err: unknown) {
                pushConsole(
                  `[REPL ERR] ${err instanceof Error ? err.message : String(err)}`,
                  'sys',
                  'err',
                  undefined,
                  selectedDeviceId,
                );
              }
            }}
          />
        </main>
      </div>

      {settingsOpen && (
        <SettingsModal
          t={t}
          token={token}
          hasDevice={status === 'connected' && Boolean(selectedDeviceId)}
          serverPort={serverInfo.port}
          tlsEnabled={serverInfo.tlsEnabled}
          networkInterfaces={serverInfo.networkInterfaces}
          onClose={() => setSettingsOpen(false)}
          onRotateToken={async (newToken) => {
            const resp = await fetch('/api/v1/settings/token', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ newToken }),
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Token update failed');
            setToken(newToken);
            try {
              localStorage.setItem('xhermes_token', newToken);
            } catch {
              // ignore
            }
            showToast('Auth token updated');
          }}
          onExportBackup={async () => {
            if (!selectedDeviceId) return;
            const res = await clientRef.current!.request('backup.export', { deviceId: selectedDeviceId });
            downloadJson(`xhermes-backup-${selectedDeviceId}.json`, res.backup ?? res);
          }}
          onImportBackup={async (file) => {
            if (!selectedDeviceId) return;
            const parsed = JSON.parse(await file.text());
            await clientRef.current!.request('backup.import', {
              deviceId: selectedDeviceId,
              backup: parsed,
            });
            await loadDeviceData(selectedDeviceId);
            showToast('Backup restored');
          }}
        />
      )}

      {toast && (
        <div
          className={`pill ${toast.kind === 'err' ? 'err' : 'ok'}`}
          style={{
            position: 'fixed',
            top: 68,
            right: 18,
            zIndex: 200,
            padding: '8px 14px',
            fontSize: 13,
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          }}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};
