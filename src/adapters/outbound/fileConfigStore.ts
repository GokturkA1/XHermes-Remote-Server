import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { ConfigStore, PersistedServerSettings } from '../../domain/ports';

export type { PersistedServerSettings };

export interface ServerConfig {
  port: number;
  host: string;
  token: string;
  tokenSource: 'cli' | 'env' | 'config' | 'generated';
  rpcTimeoutMs: number;
  enableHttps: boolean;
  tlsCertPath: string;
  tlsKeyPath: string;
  tlsPassphrase?: string;
  enableMcp: boolean;
  configFilePath: string;
}

export function resolveDefaultConfigPath(): string {
  const envPath = (process.env.XHERMES_CONFIG_PATH || '').trim();
  if (envPath) {
    return path.resolve(envPath);
  }
  const cwdConfig = path.resolve(process.cwd(), 'xhermes-server.config.json');
  if (fs.existsSync(cwdConfig)) {
    return cwdConfig;
  }
  return path.join(os.homedir(), '.xhermes', 'server.config.json');
}

export class FileConfigStore implements ConfigStore {
  constructor(private readonly filePath: string = resolveDefaultConfigPath()) {}

  public read(): PersistedServerSettings {
    try {
      if (!fs.existsSync(this.filePath)) return {};
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  public write(patch: Partial<PersistedServerSettings>): PersistedServerSettings {
    const current = this.read();
    const next: PersistedServerSettings = { ...current, ...patch };
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(next, null, 2) + '\n', 'utf8');
    return next;
  }
}

export function readPersistedSettings(configFilePath = resolveDefaultConfigPath()): PersistedServerSettings {
  return new FileConfigStore(configFilePath).read();
}

export function writePersistedSettings(
  patch: Partial<PersistedServerSettings>,
  configFilePath = resolveDefaultConfigPath(),
): PersistedServerSettings {
  return new FileConfigStore(configFilePath).write(patch);
}

export function loadConfig(configFilePath = resolveDefaultConfigPath()): ServerConfig {
  const store = new FileConfigStore(configFilePath);
  const persisted = store.read();

  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '0.0.0.0';
  const rpcTimeoutMs = Number(process.env.RPC_TIMEOUT_MS || 60000);

  const envToken = (process.env.XHERMES_TOKEN || '').trim();
  const persistedToken = (persisted.token || '').trim();

  let token: string;
  let tokenSource: 'cli' | 'env' | 'config' | 'generated';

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
      store.write({ token });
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
