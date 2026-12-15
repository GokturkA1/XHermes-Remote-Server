import type { FastifyInstance } from 'fastify';
import type { ConfigStore } from '../../../domain/ports';
import { XHMP_PROTOCOL_VERSION, XHMP_SERVER_VERSION } from '../../../protocol';
import type { ServerConfig } from '../../outbound/fileConfigStore';
import { handleMcpJsonRpc, MCP_PROTOCOL_VERSION, MCP_TOOLS } from '../mcp/mcpHandler';
import type { HubManager } from '../ws/xhmpHub';

function extractBearer(authHeader?: string): string {
  if (!authHeader) return '';
  return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader.trim();
}

export function registerHttpRoutes(
  app: FastifyInstance,
  hub: HubManager,
  config: ServerConfig,
  configStore: ConfigStore,
): void {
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

  app.post('/api/v1/settings/token', async (request, reply) => {
    const bearer = extractBearer(request.headers.authorization);
    if (!hub.verifyBearer(bearer)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    const body =
      request.body && typeof request.body === 'object' && !Array.isArray(request.body)
        ? (request.body as Record<string, unknown>)
        : {};
    const newToken = typeof body.newToken === 'string' ? body.newToken.trim() : '';
    if (newToken.length < 6) {
      return reply.code(400).send({ error: 'Token must be at least 6 characters long.' });
    }
    hub.setToken(newToken);
    config.token = newToken;
    config.tokenSource = 'config';
    try {
      configStore.write({ token: newToken });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return reply.code(500).send({ error: `Token updated in memory but could not persist: ${msg}` });
    }
    return { ok: true, persisted: true };
  });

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
}
