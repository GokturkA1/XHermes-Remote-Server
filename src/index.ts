import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { WebSocketServer } from 'ws';
import { loadConfig, ServerConfig, writePersistedSettings } from './config';
import { HubManager } from './hub/hubManager';
import { handleMcpJsonRpc, MCP_PROTOCOL_VERSION, MCP_TOOLS } from './mcp/mcpHandler';
import { XHMP_PROTOCOL_VERSION, XHMP_SERVER_VERSION } from './protocol/xhmp';

export async function createXHermesServer(overrideConfig?: Partial<ServerConfig>) {
  const baseConfig = loadConfig(overrideConfig?.configFilePath);
  const config: ServerConfig = { ...baseConfig, ...overrideConfig };

  // Optional HTTPS / WSS TLS support (disabled by default)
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

  const extractBearer = (authHeader?: string): string => {
    if (!authHeader) return '';
    return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
  };

  // Serve built-in Web Dashboard
  await app.register(fastifyStatic, {
    root: path.resolve(__dirname, '../public'),
    prefix: '/',
  });

  // REST Discovery & Health Endpoints
  app.get('/api/v1/health', async () => ({
    status: 'ok',
    ...hub.getStats(),
    tlsEnabled: config.enableHttps,
    mcpEnabled: config.enableMcp,
    tokenSource: config.tokenSource,
    uptimeSeconds: Math.floor(process.uptime()),
  }));

  app.get('/api/v1/info', async () => ({
    name: 'XHermes Remote Server',
    protocol: 'XHMP',
    protocolVersion: XHMP_PROTOCOL_VERSION,
    serverVersion: XHMP_SERVER_VERSION,
    tlsEnabled: config.enableHttps,
    mcpEnabled: config.enableMcp,
    mcpProtocolVersion: MCP_PROTOCOL_VERSION,
    mcpToolsCount: config.enableMcp ? MCP_TOOLS.length : 0,
    endpoints: {
      deviceWs: '/ws/device',
      clientWs: '/ws/client',
      universalWs: '/ws',
      health: '/api/v1/health',
      devices: '/api/v1/devices',
      tokenSettings: '/api/v1/settings/token',
      mcp: '/mcp',
    },
  }));

  app.get('/api/v1/devices', async (request, reply) => {
    const bearer = extractBearer(request.headers.authorization);
    if (!hub.verifyBearer(bearer)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    return { devices: hub.listDevices() };
  });

  // Fixed Auth Token update endpoint (persists to xhermes-server.config.json)
  app.post('/api/v1/settings/token', async (request, reply) => {
    const bearer = extractBearer(request.headers.authorization);
    if (!hub.verifyBearer(bearer)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    const body = (request.body && typeof request.body === 'object') ? (request.body as Record<string, unknown>) : {};
    const newToken = typeof body.newToken === 'string' ? body.newToken.trim() : '';
    if (newToken.length < 6) {
      return reply.code(400).send({ error: 'Token must be at least 6 characters long.' });
    }
    hub.setToken(newToken);
    config.token = newToken;
    config.tokenSource = 'config';
    try {
      writePersistedSettings({ token: newToken }, config.configFilePath);
    } catch (err: any) {
      return reply.code(500).send({ error: `Token updated in memory but could not persist: ${err?.message}` });
    }
    return { ok: true, persisted: true };
  });

  // Built-in MCP (Model Context Protocol) Streamable HTTP / JSON-RPC 2.0 endpoint
  if (config.enableMcp) {
    app.get('/mcp', async () => ({
      name: 'xhermes-remote-server',
      protocol: 'MCP',
      protocolVersion: MCP_PROTOCOL_VERSION,
      serverVersion: XHMP_SERVER_VERSION,
      transport: 'streamable-http-jsonrpc',
      auth: 'Authorization: Bearer <XHERMES_TOKEN>',
      toolsCount: MCP_TOOLS.length,
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    }));

    app.post('/mcp', async (request, reply) => {
      const bearer = extractBearer(request.headers.authorization);
      if (!hub.verifyBearer(bearer)) {
        return reply.code(401).send({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32001, message: 'Unauthorized: provide Authorization: Bearer <XHERMES_TOKEN>' },
        });
      }
      const response = await handleMcpJsonRpc(hub, request.body);
      if (response === null) {
        return reply.code(202).send();
      }
      return reply.code(200).send(response);
    });
  }

  const wss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false, // Prevents reverse-proxy (ngrok/Cloudflare) + OkHttp deflate 400 handshake issues
    maxPayload: 64 * 1024 * 1024, // 64 MB for .so & .xhermes binary uploads
  });

  app.server.on('upgrade', (request, socket, head) => {
    const scheme = config.enableHttps ? 'https' : 'http';
    const rawHost = String(request.headers.host || 'localhost').split(',')[0].trim();
    let pathname = '/';
    let queryToken: string | undefined;
    try {
      const url = new URL(request.url || '/', `${scheme}://${rawHost || 'localhost'}`);
      pathname = url.pathname.replace(/\/+$/, '') || '/';
      queryToken = url.searchParams.get('token') ?? undefined;
    } catch {
      const rawPath = String(request.url || '/').split('?')[0];
      pathname = rawPath.replace(/\/+$/, '') || '/';
    }

    let expectedRole: 'device' | 'client' | undefined;
    if (pathname === '/ws/device') {
      expectedRole = 'device';
    } else if (pathname === '/ws/client') {
      expectedRole = 'client';
    } else if (pathname !== '/ws') {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      hub.handleConnection(ws, expectedRole, queryToken);
    });
  });

  return { app, hub, config, wss };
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

if (require.main === module) {
  startXHermesServer().catch((err) => {
    console.error('Failed to start XHermes Remote Server:', err);
    process.exit(1);
  });
}
