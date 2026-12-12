import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { parseCliArgs, getCliHelpText } from '../src/cli';
import { loadConfig, readPersistedSettings, writePersistedSettings } from '../src/config';
import { createXHermesServer } from '../src/index';
import { MCP_TOOLS } from '../src/mcp/mcpHandler';

test('CLI argument parser handles valid flags and rejects invalid inputs', () => {
  const parsed = parseCliArgs([
    '-p', '9090',
    '-H', '127.0.0.1',
    '-t', 'my-super-secret-token',
    '--save-token',
    '--no-mcp',
    '--rpc-timeout', '45000',
  ]);
  assert.equal(parsed.overrides.port, 9090);
  assert.equal(parsed.overrides.host, '127.0.0.1');
  assert.equal(parsed.overrides.token, 'my-super-secret-token');
  assert.equal(parsed.overrides.tokenSource, 'cli');
  assert.equal(parsed.saveToken, true);
  assert.equal(parsed.overrides.enableMcp, false);
  assert.equal(parsed.overrides.rpcTimeoutMs, 45000);

  assert.equal(parseCliArgs(['--help']).help, true);
  assert.equal(parseCliArgs(['-v']).version, true);
  assert.ok(getCliHelpText().includes('xhermes-server'));

  assert.throws(() => parseCliArgs(['-p', '99999']), /Invalid port/);
  assert.throws(() => parseCliArgs(['-t', '123']), /at least 6 characters/);
  assert.throws(() => parseCliArgs(['--unknown-flag']), /Unknown option/);
});

test('Config persistence creates parent directories and respects token priority', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xhermes-cfg-'));
  const cfgPath = path.join(tmpDir, 'nested', 'server.config.json');
  const prevEnvToken = process.env.XHERMES_TOKEN;
  delete process.env.XHERMES_TOKEN;

  try {
    // First load generates & persists a random token
    const first = loadConfig(cfgPath);
    assert.equal(first.tokenSource, 'generated');
    assert.ok(first.token.length >= 16);
    assert.equal(fs.existsSync(cfgPath), true);

    // Second load reads persisted token
    const second = loadConfig(cfgPath);
    assert.equal(second.tokenSource, 'config');
    assert.equal(second.token, first.token);

    // Updating persisted settings works
    writePersistedSettings({ token: 'fixed-token-999' }, cfgPath);
    assert.equal(readPersistedSettings(cfgPath).token, 'fixed-token-999');

    // Env variable takes precedence over config file
    process.env.XHERMES_TOKEN = 'env-override-token';
    const third = loadConfig(cfgPath);
    assert.equal(third.tokenSource, 'env');
    assert.equal(third.token, 'env-override-token');
  } finally {
    if (prevEnvToken === undefined) delete process.env.XHERMES_TOKEN;
    else process.env.XHERMES_TOKEN = prevEnvToken;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('REST API endpoints, token rotation, and reverse-proxy WS upgrade work cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xhermes-rest-'));
  const cfgPath = path.join(tmpDir, 'server.config.json');
  const initialToken = 'initial-token-1234';

  const { app, wss } = await createXHermesServer({
    port: 0,
    host: '127.0.0.1',
    token: initialToken,
    configFilePath: cfgPath,
  });

  try {
    const address = await app.listen({ port: 0, host: '127.0.0.1' });
    const wsBase = address.replace('http://', 'ws://');

    // Health & Info endpoints
    const health = (await fetch(`${address}/api/v1/health`).then((r) => r.json())) as any;
    assert.equal(health.status, 'ok');
    assert.equal(health.connectedDevices, 0);

    const info = (await fetch(`${address}/api/v1/info`).then((r) => r.json())) as any;
    assert.equal(info.protocol, 'XHMP');
    assert.equal(info.endpoints.mcp, '/mcp');
    assert.equal(info.mcpToolsCount, MCP_TOOLS.length);

    const mcpInfo = (await fetch(`${address}/mcp`).then((r) => r.json())) as any;
    assert.equal(mcpInfo.toolsCount, MCP_TOOLS.length);
    assert.equal(mcpInfo.tools.length, MCP_TOOLS.length);

    // Protected /api/v1/devices
    const unauthDevices = await fetch(`${address}/api/v1/devices`);
    assert.equal(unauthDevices.status, 401);

    const authDevices = (await fetch(`${address}/api/v1/devices`, {
      headers: { Authorization: `Bearer ${initialToken}` },
    }).then((r) => r.json())) as any;
    assert.deepEqual(authDevices.devices, []);

    // Token rotation endpoint
    const badRot = await fetch(`${address}/api/v1/settings/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${initialToken}` },
      body: JSON.stringify({ newToken: 'abc' }),
    });
    assert.equal(badRot.status, 400);

    const newToken = 'rotated-fixed-token-5678';
    const okRot = (await fetch(`${address}/api/v1/settings/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${initialToken}` },
      body: JSON.stringify({ newToken }),
    }).then((r) => r.json())) as any;
    assert.equal(okRot.ok, true);
    assert.equal(readPersistedSettings(cfgPath).token, newToken);

    // Reverse-proxy / ngrok style WS upgrade with trailing slash and custom header
    const deviceWs = new WebSocket(`${wsBase}/ws/device/`, {
      perMessageDeflate: false,
      headers: { 'ngrok-skip-browser-warning': 'true' },
    });
    await new Promise<void>((resolve, reject) => {
      deviceWs.once('open', () => resolve());
      deviceWs.once('error', reject);
    });

    const helloRes = await new Promise<any>((resolve, reject) => {
      deviceWs.once('message', (raw) => resolve(JSON.parse(raw.toString('utf8'))));
      deviceWs.once('error', reject);
      deviceWs.send(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 'h1',
          method: 'session.hello',
          params: {
            protocolVersion: '1.0',
            role: 'device',
            deviceId: 'ngrok-device-1',
            deviceName: 'Ngrok Test Device',
            capabilities: ['bundles.crud'],
            auth: { token: newToken },
          },
        }),
      );
    });
    assert.equal(helloRes.result.sessionId, 'ngrok-device-1');
    assert.ok(helloRes.result.serverCapabilities.includes('bundles.sync'));

    // Mock bundles.list response from device and query via MCP
    deviceWs.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8'));
      if (msg.method === 'bundles.list') {
        deviceWs.send(
          JSON.stringify({
            jsonrpc: '2.0',
            id: msg.id,
            result: {
              bundles: [{ id: 'mod-1', name: 'Demo Module', version: '1.0.0', targetPackage: 'com.demo.app', enabled: true }],
            },
          }),
        );
      }
    });

    const mcpBundles = (await fetch(`${address}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${newToken}` },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 10,
        method: 'tools/call',
        params: { name: 'xhermes_list_bundles', arguments: { deviceId: 'ngrok-device-1' } },
      }),
    }).then((r) => r.json())) as any;
    assert.equal(mcpBundles.result.isError, false);
    const parsedBundles = JSON.parse(mcpBundles.result.content[0].text);
    assert.equal(parsedBundles.bundles[0].id, 'mod-1');

    deviceWs.close();
  } finally {
    wss.close();
    await app.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
