import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createXHermesServer } from '../src/index';

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
}

function sendRpc(ws: WebSocket, id: string, method: string, params: Record<string, unknown> = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    const onMsg = (raw: WebSocket.RawData) => {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.id === id) {
        ws.off('message', onMsg);
        if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      }
    };
    ws.on('message', onMsg);
    ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
  });
}

test('XHMP v1 hub routes RPC between client and device and broadcasts events', async () => {
  const token = 'test-secret-token-123';
  const { app, wss } = await createXHermesServer({ port: 0, host: '127.0.0.1', token });
  const address = await app.listen({ port: 0, host: '127.0.0.1' });
  const wsBase = address.replace('http://', 'ws://');

  const deviceScripts = [
    { id: 'pre-1', name: 'Logger', type: 'pre', code: 'console.log("hi");' },
  ];
  const deviceLibs: any[] = [];

  // Connect mock Android device
  const deviceWs = new WebSocket(`${wsBase}/ws/device`);
  await waitForOpen(deviceWs);

  const deviceHello = await sendRpc(deviceWs, 'd1', 'session.hello', {
    protocolVersion: '1.0',
    role: 'device',
    deviceId: 'pixel-test-1',
    deviceName: 'Pixel Test',
    appVersion: '0.6.0',
    capabilities: ['scripts.crud', 'configs.crud'],
    auth: { token },
  });
  assert.equal(deviceHello.sessionId, 'pixel-test-1');

  // Device RPC responder
  deviceWs.on('message', (raw) => {
    const msg = JSON.parse(raw.toString('utf8'));
    if (msg.method === 'scripts.list') {
      deviceWs.send(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { scripts: deviceScripts } }));
    } else if (msg.method === 'scripts.upsert') {
      const sc = msg.params.script;
      const idx = deviceScripts.findIndex((x) => x.id === sc.id);
      if (idx >= 0) deviceScripts[idx] = sc;
      else deviceScripts.push(sc);
      deviceWs.send(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { ok: true, script: sc } }));
    } else if (msg.method === 'libs.upload') {
      const lib = { ...msg.params.lib, sizeBytes: Buffer.from(msg.params.base64Data, 'base64').length };
      deviceLibs.push(lib);
      deviceWs.send(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { ok: true, lib } }));
    } else if (msg.method === 'libs.list') {
      deviceWs.send(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { libs: deviceLibs, deviceAbi: 'arm64-v8a' } }));
    }
  });

  // Connect mock VSCode client
  const clientWs = new WebSocket(`${wsBase}/ws/client`);
  await waitForOpen(clientWs);

  const clientHello = await sendRpc(clientWs, 'c1', 'session.hello', {
    protocolVersion: '1.0',
    role: 'client',
    clientName: 'VSCode Test',
    capabilities: ['scripts.crud'],
    auth: { token },
  });
  assert.equal(clientHello.devices.length, 1);
  assert.equal(clientHello.devices[0].deviceId, 'pixel-test-1');

  // List scripts via hub forwarding
  const listRes = await sendRpc(clientWs, 'c2', 'scripts.list', { deviceId: 'pixel-test-1' });
  assert.equal(listRes.scripts.length, 1);
  assert.equal(listRes.scripts[0].name, 'Logger');

  // Upsert script via hub forwarding
  const upsertRes = await sendRpc(clientWs, 'c3', 'scripts.upsert', {
    deviceId: 'pixel-test-1',
    script: { id: 'pre-1', name: 'Logger', type: 'pre', code: 'console.log("updated");' },
  });
  assert.equal(upsertRes.ok, true);
  assert.equal(deviceScripts[0].code, 'console.log("updated");');

  // Upload and list dynamic library (.so) via hub forwarding
  const uploadRes = await sendRpc(clientWs, 'c4', 'libs.upload', {
    deviceId: 'pixel-test-1',
    lib: { id: 'lib-1', name: 'libhook.so', fileName: 'libhook.so', abi: 'arm64-v8a', loadStage: 'before_bundle', enabled: true },
    base64Data: Buffer.from('ELF_MOCK_BINARY').toString('base64'),
  });
  assert.equal(uploadRes.ok, true);
  assert.equal(uploadRes.lib.sizeBytes, 15);

  const libsListRes = await sendRpc(clientWs, 'c5', 'libs.list', { deviceId: 'pixel-test-1' });
  assert.equal(libsListRes.libs.length, 1);
  assert.equal(libsListRes.libs[0].name, 'libhook.so');

  // Verify MCP endpoint (initialize, tools/list, tools/call)
  const mcpUnauth = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
  });
  assert.equal(mcpUnauth.status, 401);

  const mcpInit = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
  }).then((r) => r.json() as Promise<any>);
  assert.equal(mcpInit.result.serverInfo.name, 'xhermes-remote-server');

  const mcpTools = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
  }).then((r) => r.json() as Promise<any>);
  assert.ok(mcpTools.result.tools.some((t: any) => t.name === 'xhermes_upsert_script'));

  const mcpCall = await fetch(`${address}/mcp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'xhermes_list_scripts', arguments: { deviceId: 'pixel-test-1' } },
    }),
  }).then((r) => r.json() as Promise<any>);
  assert.equal(mcpCall.result.isError, false);
  const parsedScripts = JSON.parse(mcpCall.result.content[0].text);
  assert.equal(parsedScripts.scripts.length, 1);

  // Unauthorized client should be rejected
  const badWs = new WebSocket(`${wsBase}/ws/client`);
  await waitForOpen(badWs);
  await assert.rejects(
    () =>
      sendRpc(badWs, 'bad1', 'session.hello', {
        role: 'client',
        auth: { token: 'wrong-token' },
      }),
    /-32001/,
  );

  clientWs.close();
  deviceWs.close();
  badWs.close();
  wss.close();
  await app.close();
});
