import fs from 'node:fs';
import path from 'node:path';

function readPackageVersion(): string {
  const candidates = [
    path.resolve(__dirname, '../../package.json'),
    path.resolve(__dirname, '../../../package.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { version?: unknown };
        if (typeof parsed.version === 'string' && parsed.version.trim().length > 0) {
          return parsed.version.trim();
        }
      }
    } catch {
      // Try next candidate
    }
  }
  return '0.0.0';
}

export const XHMP_PROTOCOL_VERSION = '1.0' as const;
export const XHMP_SERVER_VERSION: string = readPackageVersion();

export const XHMP_SERVER_CAPABILITIES = [
  'hub.relay',
  'devices.discovery',
  'scripts.sync',
  'configs.sync',
  'libs.sync',
  'bundles.sync',
  'frida.control',
  'events.broadcast',
] as const;

export const XHMP_CAPABILITIES = [
  'scripts.crud',
  'configs.crud',
  'libs.crud',
  'libs.symbols',
  'bundles.crud',
  'apps.list',
  'apps.restart',
  'apps.forceStop',
  'logs.subscribe',
  'repl.eval',
  'frida.control',
  'backup.export',
  'backup.import',
  'status.read',
  'daemon.privileged',
] as const;

export type XhmpServerCapability = (typeof XHMP_SERVER_CAPABILITIES)[number];
export type XhmpCapability = (typeof XHMP_CAPABILITIES)[number] | (string & {});

export const XhmpErrorCode = {
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603,
  UNAUTHORIZED: -32001,
  NOT_AUTHENTICATED: -32002,
  DEVICE_NOT_FOUND: -32010,
  DEVICE_OFFLINE: -32011,
  RPC_TIMEOUT: -32012,
  UNSUPPORTED_CAPABILITY: -32020,
} as const;

export type XhmpErrorCodeValue = (typeof XhmpErrorCode)[keyof typeof XhmpErrorCode];
