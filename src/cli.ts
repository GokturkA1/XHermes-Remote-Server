#!/usr/bin/env node
import path from 'node:path';
import { packBundleDir } from './bundle/bundlePacker';
import { ServerConfig, writePersistedSettings } from './config';
import { startXHermesServer } from './index';
import { XHMP_PROTOCOL_VERSION, XHMP_SERVER_VERSION } from './protocol/xhmp';

export interface ParsedCliOptions {
  help: boolean;
  version: boolean;
  saveToken: boolean;
  packDir?: string;
  packOut?: string;
  overrides: Partial<ServerConfig>;
}

export function getCliHelpText(): string {
  return [
    `XHermes Remote Server v${XHMP_SERVER_VERSION} (XHMP v${XHMP_PROTOCOL_VERSION})`,
    '',
    'Usage:',
    '  xhermes-remote-server [options]',
    '  xhermes-server [options]',
    '  xhermes-server pack <folder> [-o output.xhermes]',
    '',
    'Commands:',
    '  pack <folder> [-o <file>]  Validate manifest.json and pack folder into .xhermes bundle',
    '',
    'Options:',
    '  -p, --port <number>        HTTP/WS port (default: 8787 or PORT env)',
    '  -H, --host <address>       Bind host (default: 0.0.0.0 or HOST env)',
    '  -t, --token <token>        Auth token for devices, clients & MCP',
    '      --save-token           Persist the --token value to config file',
    '  -c, --config <path>        Path to persistent server config JSON',
    '      --https                Enable HTTPS/WSS (requires --cert and --key)',
    '      --cert <path>          TLS certificate file path',
    '      --key <path>           TLS private key file path',
    '      --passphrase <str>     Optional TLS private key passphrase',
    '      --no-mcp               Disable the built-in /mcp endpoint',
    '      --mcp                  Explicitly enable the /mcp endpoint',
    '      --rpc-timeout <ms>     Device RPC timeout in ms (default: 60000)',
    '  -v, --version              Print version and exit',
    '  -h, --help                 Print this help message and exit',
    '',
    'Examples:',
    '  xhermes-server',
    '  xhermes-server -p 9000 -t my-fixed-token --save-token',
    '  xhermes-server --https --cert ./cert.pem --key ./key.pem',
  ].join('\n');
}

export function parseCliArgs(argv: string[]): ParsedCliOptions {
  const result: ParsedCliOptions = {
    help: false,
    version: false,
    saveToken: false,
    overrides: {},
  };

  const requireValue = (flag: string, idx: number): string => {
    const val = argv[idx + 1];
    if (val === undefined || val.startsWith('-')) {
      throw new Error(`Missing value for option '${flag}'`);
    }
    return val;
  };

  if (argv[0] === 'pack') {
    const dir = argv[1];
    if (!dir || dir.startsWith('-')) {
      throw new Error("Usage: xhermes-server pack <folder> [-o output.xhermes]");
    }
    result.packDir = dir;
    for (let i = 2; i < argv.length; i++) {
      if (argv[i] === '-o' || argv[i] === '--out' || argv[i] === '--output') {
        result.packOut = requireValue(argv[i], i++);
      } else {
        throw new Error(`Unknown pack option: '${argv[i]}'`);
      }
    }
    return result;
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case '-h':
      case '--help':
        result.help = true;
        break;
      case '-v':
      case '--version':
        result.version = true;
        break;
      case '-p':
      case '--port': {
        const raw = requireValue(arg, i++);
        const port = Number(raw);
        if (!Number.isInteger(port) || port < 0 || port > 65535) {
          throw new Error(`Invalid port: '${raw}' (expected 0-65535)`);
        }
        result.overrides.port = port;
        break;
      }
      case '-H':
      case '--host': {
        result.overrides.host = requireValue(arg, i++);
        break;
      }
      case '-t':
      case '--token': {
        const tok = requireValue(arg, i++).trim();
        if (tok.length < 6) {
          throw new Error('Auth token must be at least 6 characters long.');
        }
        result.overrides.token = tok;
        result.overrides.tokenSource = 'cli';
        break;
      }
      case '--save-token':
        result.saveToken = true;
        break;
      case '-c':
      case '--config': {
        result.overrides.configFilePath = path.resolve(requireValue(arg, i++));
        break;
      }
      case '--https':
        result.overrides.enableHttps = true;
        break;
      case '--cert':
        result.overrides.tlsCertPath = path.resolve(requireValue(arg, i++));
        break;
      case '--key':
        result.overrides.tlsKeyPath = path.resolve(requireValue(arg, i++));
        break;
      case '--passphrase':
        result.overrides.tlsPassphrase = requireValue(arg, i++);
        break;
      case '--no-mcp':
        result.overrides.enableMcp = false;
        break;
      case '--mcp':
        result.overrides.enableMcp = true;
        break;
      case '--rpc-timeout': {
        const raw = requireValue(arg, i++);
        const ms = Number(raw);
        if (!Number.isFinite(ms) || ms < 1000) {
          throw new Error(`Invalid --rpc-timeout: '${raw}' (expected >= 1000 ms)`);
        }
        result.overrides.rpcTimeoutMs = Math.floor(ms);
        break;
      }
      default:
        throw new Error(`Unknown option: '${arg}'. Run with --help for usage.`);
    }
  }

  return result;
}

export async function runCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const parsed = parseCliArgs(argv);

  if (parsed.help) {
    console.log(getCliHelpText());
    return;
  }

  if (parsed.version) {
    console.log(XHMP_SERVER_VERSION);
    return;
  }

  if (parsed.packDir) {
    const packed = packBundleDir(parsed.packDir, parsed.packOut);
    console.log(
      `[XHermes Pack] Packed '${packed.manifest.name}' v${packed.manifest.version} (${packed.fileCount} files, ${(packed.sizeBytes / 1024).toFixed(1)} KB) -> ${packed.outputPath}`,
    );
    return;
  }

  const server = await startXHermesServer(parsed.overrides);

  if (parsed.saveToken && parsed.overrides.token) {
    writePersistedSettings({ token: parsed.overrides.token }, server.config.configFilePath);
    console.log(`  [Saved] Fixed Auth Token persisted to ${server.config.configFilePath}`);
  }

  const shutdown = async (signal: string) => {
    console.log(`\n[XHMP] Received ${signal}, shutting down gracefully...`);
    try {
      server.wss.close();
      await server.app.close();
    } finally {
      process.exit(0);
    }
  };

  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
