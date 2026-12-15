export type JsonRpcId = string | number;

export interface JsonRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcRequest<P = Record<string, unknown>> {
  jsonrpc: '2.0';
  id?: JsonRpcId;
  method: string;
  params?: P;
}

export interface JsonRpcResponse<R = unknown> {
  jsonrpc: '2.0';
  id: JsonRpcId | null;
  result?: R;
  error?: JsonRpcErrorObject;
}

export type XhmpRole = 'device' | 'client';
export type ScriptType = 'pre' | 'post';
export type NativeAbi = 'any' | 'arm64-v8a' | 'armeabi-v7a' | 'x86_64' | 'x86';
export type LibraryLoadStage = 'early' | 'before_bundle' | 'after_bundle';
export type FridaGadgetMode = 'listen' | 'script' | 'connect';
export type DaemonMode = 'auto' | 'privileged' | 'foreground';

export interface DeviceSummary {
  deviceId: string;
  deviceName: string;
  appVersion: string;
  platform: string;
  protocolVersion: string;
  capabilities: string[];
  connectedAt: string;
  lastSeenAt: string;
}

export interface ScriptItem {
  id: string;
  name: string;
  type: ScriptType;
  code: string;
  updatedAt?: string;
}

export interface FridaGadgetConfig {
  enabled: boolean;
  libraryId?: string;
  mode?: FridaGadgetMode;
  host?: string;
  port?: number;
  onPortConflict?: 'fail' | 'pick-next';
  onLoad?: 'resume' | 'wait';
  scriptPath?: string;
  customConfigJson?: string;
}

export interface PackageConfig {
  id: string;
  packageName: string;
  enabled: boolean;
  preScriptId?: string;
  preScriptEnabled?: boolean;
  postScriptId?: string;
  postScriptEnabled?: boolean;
  blockOriginalBundle?: boolean;
  injectWebView?: boolean;
  enableWebViewDebugging?: boolean;
  webViewUrl?: string;
  hollowProcess?: boolean;
  dynamicLibrariesEnabled?: boolean;
  dynamicLibraryIds?: string[];
  fridaGadget?: FridaGadgetConfig;
  [key: string]: unknown;
}

export interface DynamicLibraryItem {
  id: string;
  name: string;
  fileName: string;
  abi: NativeAbi;
  loadStage: LibraryLoadStage;
  enabled: boolean;
  sizeBytes?: number;
  sha256?: string;
  hermesExportHint?: string;
  bundleId?: string;
}

export interface ElfSymbolItem {
  name: string;
  type: 'FUNC' | 'OBJECT' | 'NOTYPE' | string;
  bind?: string;
  address?: string;
  size?: number;
}

export interface BundleOptionDef {
  key: string;
  label: string;
  description?: string;
  type: 'boolean' | 'string' | 'number' | 'select';
  default?: boolean | string | number;
  choices?: string[];
}

export interface BundleEmbeddedLibrary {
  file: string;
  name?: string;
  abi?: NativeAbi;
  loadStage?: LibraryLoadStage;
  hermesExportHint?: string;
}

export interface InstalledBundle {
  id: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
  targetPackage: string;
  enabled: boolean;
  installedAt?: string;
  preScriptCode?: string;
  postScriptCode?: string;
  libraries?: BundleEmbeddedLibrary[];
  options?: BundleOptionDef[];
  optionValues?: Record<string, unknown>;
  settings?: Record<string, unknown>;
}

export interface InstalledAppInfo {
  packageName: string;
  appName: string;
  isReactNative?: boolean;
  isSystemApp?: boolean;
  versionName?: string;
}

export interface HookedPackageInfo {
  packageName: string;
  lastSeen?: number;
  timestamp?: number;
  processName?: string;
}

export interface LogEntry {
  deviceId?: string;
  timestamp?: string;
  level?: 'V' | 'D' | 'I' | 'W' | 'E' | 'F' | string;
  tag?: string;
  pid?: string | number;
  tid?: string | number;
  message: string;
  raw?: string;
}

export interface ModuleStatus {
  moduleActive: boolean;
  activationMethod?: string;
  frameworkInfo?: string;
  appVersion?: string;
  deviceAbi?: string;
  daemonStandby?: boolean;
  daemonMode?: DaemonMode;
  uptimeMs?: number;
  shizukuAvailable?: boolean;
  shizukuGranted?: boolean;
  shizukuMode?: string;
  [key: string]: unknown;
}

export interface FridaStatus {
  installed: boolean;
  version?: string | null;
  abi?: string;
  libraryId?: string | null;
  fileName?: string | null;
  sizeBytes?: number;
  configuredPackages?: Array<{
    packageName: string;
    enabled: boolean;
    mode?: FridaGadgetMode;
    host?: string;
    port?: number;
  }>;
}

export interface BackupPayload {
  version?: string | number;
  exportedAt?: string;
  configs: PackageConfig[];
  scripts: ScriptItem[];
  dynamicLibraries?: DynamicLibraryItem[];
  bundles?: InstalledBundle[];
  [key: string]: unknown;
}

export type PackageConfigToggleField =
  | 'enabled'
  | 'preScriptEnabled'
  | 'postScriptEnabled'
  | 'blockOriginalBundle'
  | 'injectWebView'
  | 'enableWebViewDebugging'
  | 'hollowProcess'
  | 'dynamicLibrariesEnabled';

/**
 * Canonical XHMP v1 RPC Method Contract Map.
 * Every RPC method supported by Hub / Android Device / Clients is typed here.
 */
export interface XhmpMethodMap {
  'session.hello': {
    params: {
      protocolVersion?: string;
      role: XhmpRole;
      deviceId?: string;
      deviceName?: string;
      clientName?: string;
      appVersion?: string;
      platform?: string;
      capabilities?: string[];
      auth?: { token: string };
    };
    result: {
      protocolVersion: string;
      serverVersion: string;
      sessionId: string;
      role: XhmpRole;
      devices?: DeviceSummary[];
      serverCapabilities: string[];
    };
  };
  'session.ping': {
    params: Record<string, never>;
    result: { pong: boolean; ts: number; daemonOwned?: boolean; uiAttached?: boolean };
  };
  'devices.list': {
    params: Record<string, never>;
    result: { devices: DeviceSummary[] };
  };
  'devices.info': {
    params: { deviceId: string };
    result: { device: DeviceSummary };
  };
  'status.read': {
    params: { deviceId?: string };
    result: ModuleStatus;
  };
  'scripts.list': {
    params: { deviceId?: string };
    result: { scripts: ScriptItem[] };
  };
  'scripts.get': {
    params: { deviceId?: string; id: string };
    result: { script: ScriptItem };
  };
  'scripts.upsert': {
    params: { deviceId?: string; script: ScriptItem };
    result: { ok: boolean; script: ScriptItem };
  };
  'scripts.delete': {
    params: { deviceId?: string; id: string };
    result: { ok: boolean };
  };
  'configs.list': {
    params: { deviceId?: string };
    result: { configs: PackageConfig[] };
  };
  'configs.get': {
    params: { deviceId?: string; id: string };
    result: { config: PackageConfig };
  };
  'configs.upsert': {
    params: { deviceId?: string; config: PackageConfig };
    result: { ok: boolean; config: PackageConfig };
  };
  'configs.delete': {
    params: { deviceId?: string; id: string };
    result: { ok: boolean };
  };
  'configs.toggle': {
    params: { deviceId?: string; id: string; field: PackageConfigToggleField; value: boolean };
    result: { ok: boolean; config?: PackageConfig };
  };
  'libs.list': {
    params: { deviceId?: string };
    result: { libs: DynamicLibraryItem[]; deviceAbi?: string };
  };
  'libs.symbols': {
    params: { deviceId?: string; fileName: string };
    result: { symbols: ElfSymbolItem[]; error?: string };
  };
  'libs.upload': {
    params: { deviceId?: string; lib: DynamicLibraryItem; base64Data: string };
    result: { ok: boolean; lib: DynamicLibraryItem };
  };
  'libs.upsert': {
    params: { deviceId?: string; lib: DynamicLibraryItem };
    result: { ok: boolean; lib: DynamicLibraryItem };
  };
  'libs.delete': {
    params: { deviceId?: string; id: string };
    result: { ok: boolean };
  };
  'bundles.list': {
    params: { deviceId?: string };
    result: { bundles: InstalledBundle[] };
  };
  'bundles.install': {
    params: { deviceId?: string; base64Data: string };
    result: { ok: boolean; bundle: InstalledBundle };
  };
  'bundles.toggle': {
    params: { deviceId?: string; id: string; enabled: boolean };
    result: { ok: boolean; bundle?: InstalledBundle };
  };
  'bundles.setOptions': {
    params: { deviceId?: string; id: string; optionValues: Record<string, unknown> };
    result: { ok: boolean; bundle?: InstalledBundle };
  };
  'bundles.delete': {
    params: { deviceId?: string; id: string };
    result: { ok: boolean };
  };
  'apps.list': {
    params: { deviceId?: string };
    result: { apps: InstalledAppInfo[] };
  };
  'apps.hooked': {
    params: { deviceId?: string };
    result: { hooked: Array<string | HookedPackageInfo> };
  };
  'apps.restart': {
    params: { deviceId?: string; packageName: string };
    result: { ok: boolean; message?: string };
  };
  'apps.forceStop': {
    params: { deviceId?: string; packageName: string };
    result: { ok: boolean; message?: string };
  };
  'frida.status': {
    params: { deviceId?: string };
    result: FridaStatus;
  };
  'frida.configure': {
    params: {
      deviceId?: string;
      packageName: string;
      config: FridaGadgetConfig;
    };
    result: { ok: boolean; config?: PackageConfig };
  };
  'logs.start': {
    params: { deviceId?: string; packageFilter?: string };
    result: { ok: boolean; streaming?: boolean };
  };
  'logs.stop': {
    params: { deviceId?: string };
    result: { ok: boolean; streaming?: boolean };
  };
  'logs.recent': {
    params: { deviceId?: string; limit?: number };
    result: { logs: LogEntry[]; source?: string };
  };
  'repl.eval': {
    params: { deviceId?: string; packageName: string; code: string; timeoutMs?: number };
    result: { ok?: boolean; value?: unknown; result?: unknown; error?: string | null; durationMs?: number };
  };
  'backup.export': {
    params: { deviceId?: string };
    result: { backup: BackupPayload };
  };
  'backup.import': {
    params: { deviceId?: string; backup: BackupPayload };
    result: { ok: boolean; importedConfigs?: number; importedScripts?: number };
  };
}

export type XhmpMethod = keyof XhmpMethodMap;
export type XhmpParams<M extends XhmpMethod> = XhmpMethodMap[M]['params'];
export type XhmpResult<M extends XhmpMethod> = XhmpMethodMap[M]['result'];

export interface XhmpEventMap {
  'devices.connected': { device: DeviceSummary };
  'devices.disconnected': { deviceId: string };
  'logs.entry': LogEntry;
  'scripts.changed': { deviceId: string; count?: number };
  'configs.changed': { deviceId: string; count?: number };
  'libs.changed': { deviceId: string; count?: number };
  'bundles.changed': { deviceId: string; count?: number };
  'apps.hookedChanged': { deviceId: string; hooked?: Array<string | HookedPackageInfo> };
}

export type XhmpEvent = keyof XhmpEventMap;
