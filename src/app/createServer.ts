import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { registerHttpRoutes } from '../adapters/inbound/http/routes';
import { attachWebSocketUpgrade } from '../adapters/inbound/ws/upgradeRouter';
import { HubManager } from '../adapters/inbound/ws/xhmpHub';
import { FileConfigStore, loadConfig, ServerConfig } from '../adapters/outbound/fileConfigStore';
import { XHMP_PROTOCOL_VERSION, XHMP_SERVER_VERSION } from '../protocol';

function resolveStaticRoot(): string {
  // Prefer Vite-built React Web Studio in dist/public, fallback to legacy public/
  const candidates = [
    path.resolve(__dirname, '../public'),
    path.resolve(__dirname, '../../dist/public'),
    path.resolve(__dirname, '../../public'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return candidates[candidates.length - 1];
}

export async function createXHermesServer(overrideConfig?: Partial<ServerConfig>) {
  const baseConfig = loadConfig(overrideConfig?.configFilePath);
  const config: ServerConfig = { ...baseConfig, ...overrideConfig };
  const configStore = new FileConfigStore(config.configFilePath);

  let httpsOptions: { cert: Buffer; key: Buffer; passphrase?: string } | undefined;
  if (config.enableHttps) {
    if (!config.tlsCertPath || !config.tlsKeyPath) {
      throw new Error('ENABLE_HTTPS=true requires TLS_CERT_PATH and TLS_KEY_PATH to be configured.');
    }
    httpsOptions = {
      cert: fs.readFileSync(config.tlsCertPath),
      key: fs.readFileSync(config.tlsKeyPath),
      ...(config.tlsPassphrase ? { passphrase: config.tlsPassphrase } : {}),
    };
  }

  const app = Fastify({
    logger: false,
    trustProxy: true,
    ...(httpsOptions ? { https: httpsOptions } : {}),
  });

  const hub = new HubManager({
    token: config.token,
    rpcTimeoutMs: config.rpcTimeoutMs,
  });

  const staticRoot = resolveStaticRoot();
  if (fs.existsSync(staticRoot)) {
    await app.register(fastifyStatic, {
      root: staticRoot,
      prefix: '/',
    });
  }

  registerHttpRoutes(app, hub, config, configStore);
  const wss = attachWebSocketUpgrade(app.server, hub, config.enableHttps);

  const closeAll = async () => {
    hub.shutdown();
    wss.close();
    await app.close();
  };

  return { app, hub, config, wss, closeAll };
}

export async function startXHermesServer(overrideConfig?: Partial<ServerConfig>) {
  const server = await createXHermesServer(overrideConfig);
  const { app, config } = server;
  await app.listen({ port: config.port, host: config.host });

  const httpScheme = config.enableHttps ? 'https' : 'http';
  const wsScheme = config.enableHttps ? 'wss' : 'ws';

  console.log('======================================================');
  console.log(`  XHermes Remote Server v${XHMP_SERVER_VERSION} (XHMP v${XHMP_PROTOCOL_VERSION})`);
  console.log(`  Web UI & REST : ${httpScheme}://${config.host}:${config.port}`);
  console.log(`  Device WS     : ${wsScheme}://<YOUR-IP>:${config.port}/ws/device`);
  console.log(`  Client WS     : ${wsScheme}://<YOUR-IP>:${config.port}/ws/client`);
  console.log(`  MCP Endpoint  : ${config.enableMcp ? `${httpScheme}://${config.host}:${config.port}/mcp` : 'Disabled'}`);
  console.log(`  TLS (HTTPS/WSS): ${config.enableHttps ? 'Enabled' : 'Disabled (default)'}`);
  console.log(`  Auth Token    : ${config.token} (source: ${config.tokenSource})`);
  console.log(`  Config File   : ${config.configFilePath}`);
  console.log('======================================================');

  return server;
}
