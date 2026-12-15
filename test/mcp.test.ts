import assert from 'node:assert/strict';
import test from 'node:test';
import { handleMcpJsonRpc, MCP_TOOLS } from '../src/adapters/inbound/mcp/mcpHandler';
import { HubManager } from '../src/adapters/inbound/ws/xhmpHub';

function createStubHub() {
  const calls: Array<{ deviceId?: string; method: string; params: Record<string, unknown> }> = [];
  const hub = new HubManager({ token: 'mcp-test-token-1234', rpcTimeoutMs: 5000 });
  hub.invokeDevice = (async (deviceId: string | undefined, method: string, params: Record<string, unknown> = {}) => {
    calls.push({ deviceId, method, params });
    return { ok: true, method, params };
  }) as HubManager['invokeDevice'];
  return { hub, calls };
}

test('MCP handler validates JSON-RPC framing, notifications, initialize, ping, and tools/list', async () => {
  const { hub } = createStubHub();

  const invalid = await handleMcpJsonRpc(hub, null);
  assert.equal((invalid?.error as any)?.code, -32600);

  const notif = await handleMcpJsonRpc(hub, { jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notif, null);

  const ping = await handleMcpJsonRpc(hub, { jsonrpc: '2.0', id: 1, method: 'ping' });
  assert.deepEqual(ping?.result, {});

  const unknown = await handleMcpJsonRpc(hub, { jsonrpc: '2.0', id: 2, method: 'unknown/method' });
  assert.equal((unknown?.error as any)?.code, -32601);

  const list = (await handleMcpJsonRpc(hub, { jsonrpc: '2.0', id: 3, method: 'tools/list' })) as any;
  assert.equal(list.result.tools.length, MCP_TOOLS.length);
  assert.ok(MCP_TOOLS.some((t) => t.name === 'xhermes_force_stop_app'));
  assert.ok(MCP_TOOLS.some((t) => t.name === 'xhermes_get_frida_status'));
  assert.ok(MCP_TOOLS.some((t) => t.name === 'xhermes_configure_frida'));
});

test('MCP tools reject missing/invalid arguments via Zod instead of forwarding "undefined"', async () => {
  const { hub, calls } = createStubHub();

  const missingId = (await handleMcpJsonRpc(hub, {
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: { name: 'xhermes_get_script', arguments: {} },
  })) as any;
  assert.equal(missingId.result.isError, true);
  assert.match(missingId.result.content[0].text, /Invalid arguments/);
  assert.equal(calls.length, 0);

  const badPort = (await handleMcpJsonRpc(hub, {
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: {
      name: 'xhermes_configure_frida',
      arguments: { packageName: 'com.demo.app', config: { enabled: true, port: 99999 } },
    },
  })) as any;
  assert.equal(badPort.result.isError, true);
  assert.equal(calls.length, 0);
});

test('MCP tools forward valid invocations including forceStop and Frida tools', async () => {
  const { hub, calls } = createStubHub();

  const forceStop = (await handleMcpJsonRpc(hub, {
    jsonrpc: '2.0',
    id: 20,
    method: 'tools/call',
    params: { name: 'xhermes_force_stop_app', arguments: { packageName: 'com.example.app' } },
  })) as any;
  assert.equal(forceStop.result.isError, false);
  assert.equal(calls[0].method, 'apps.forceStop');
  assert.equal(calls[0].params.packageName, 'com.example.app');

  const fridaStatus = (await handleMcpJsonRpc(hub, {
    jsonrpc: '2.0',
    id: 21,
    method: 'tools/call',
    params: { name: 'xhermes_get_frida_status', arguments: {} },
  })) as any;
  assert.equal(fridaStatus.result.isError, false);
  assert.equal(calls[1].method, 'frida.status');

  const fridaCfg = (await handleMcpJsonRpc(hub, {
    jsonrpc: '2.0',
    id: 22,
    method: 'tools/call',
    params: {
      name: 'xhermes_configure_frida',
      arguments: {
        packageName: 'com.example.app',
        config: { enabled: true, mode: 'listen', host: '127.0.0.1', port: 27042, onLoad: 'resume' },
      },
    },
  })) as any;
  assert.equal(fridaCfg.result.isError, false);
  assert.equal(calls[2].method, 'frida.configure');
});
