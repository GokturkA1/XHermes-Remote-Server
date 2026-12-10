import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface PersistedServerSettings {
  token?: string;
  enableHttps?: boolean;
  tlsCertPath?: string;
  tlsKeyPath?: string;
  enableMcp?: boolean;
}

export interface ServerConfig {
  port: number;
  host: string;
  token: string;
  tokenSource: 'env' | 'config' | 'generated';
  rpcTimeoutMs: number;
  enableHttps: boolean;
  tlsCertPath: string;
  tlsKeyPath: string;
  tlsPassphrase?: string;
  enableMcp: boolean;
  configFilePath: string;
}

const DEFAULT_CONFIG_FILE = path.resolve(process.cwd(), 'xhermes-server.config.json');

export function readPersistedSettings(configFilePath = DEFAULT_CONFIG_FILE): PersistedServerSettings {
  try {
    if (!fs.existsSync(configFilePath)) return {};
    const raw = fs.readFileSync(configFilePath, 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

export function writePersistedSettings(
  patch: Partial<PersistedServerSettings>,
  configFilePath = DEFAULT_CONFIG_FILE,
): PersistedServerSettings {
  const current = readPersistedSettings(configFilePath);
  const next: PersistedServerSettings = { ...current, ...patch };
  fs.writeFileSync(configFilePath, JSON.stringify(next, null, 2) + '\n', 'utf8');
  return next;
}

export function loadConfig(configFilePath = DEFAULT_CONFIG_FILE): ServerConfig {
  const persisted = readPersistedSettings(configFilePath);

  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '0.0.0.0';
  const rpcTimeoutMs = Number(process.env.RPC_TIMEOUT_MS || 60000);

  const envToken = (process.env.XHERMES_TOKEN || '').trim();
  const persistedToken = (persisted.token || '').trim();

  let token: string;
  let tokenSource: 'env' | 'config' | 'generated';

  if (envToken.length > 0) {
    token = envToken;
    tokenSource = 'env';
  } else if (persistedToken.length > 0) {
    token = persistedToken;
    tokenSource = 'config';
  } else {
    token = crypto.randomBytes(16).toString('hex');
    tokenSource = 'generated';
    try {
      writePersistedSettings({ token }, configFilePath);
    } catch {
      // Ignore write failures in read-only environments
    }
  }

  const enableHttpsEnv = process.env.ENABLE_HTTPS;
  const enableHttps =
    enableHttpsEnv !== undefined
      ? enableHttpsEnv.toLowerCase() === 'true' || enableHttpsEnv === '1'
      : Boolean(persisted.enableHttps ?? false);

  const tlsCertPath = (process.env.TLS_CERT_PATH || persisted.tlsCertPath || '').trim();
  const tlsKeyPath = (process.env.TLS_KEY_PATH || persisted.tlsKeyPath || '').trim();
  const tlsPassphrase = process.env.TLS_PASSPHRASE || undefined;

  const enableMcpEnv = process.env.ENABLE_MCP;
  const enableMcp =
    enableMcpEnv !== undefined
      ? enableMcpEnv.toLowerCase() === 'true' || enableMcpEnv === '1'
      : Boolean(persisted.enableMcp ?? true);

  return {
    port: Number.isFinite(port) && port > 0 ? port : 8787,
    host,
    token,
    tokenSource,
    rpcTimeoutMs: Number.isFinite(rpcTimeoutMs) && rpcTimeoutMs > 0 ? rpcTimeoutMs : 60000,
    enableHttps,
    tlsCertPath,
    tlsKeyPath,
    tlsPassphrase,
    enableMcp,
    configFilePath,
  };
}
