import assert from 'node:assert/strict';
import test from 'node:test';
import WebSocket from 'ws';
import { createXHermesServer } from '../src/index';

function waitOpen(ws: WebSocket): Promise<void> {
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

test('Hub handles session.ping, devices.info, log cache eviction on disconnect, and device reconnect failure', async () => {
  const token = 'edge-test-token-999';
  const server = await createXHermesServer({ port: 0, host: '127.0.0.1', token, rpcTimeoutMs: 5000 });
  const address = await server.app.listen({ port: 0, host: '127.0.0.1' });
  const wsBase = address.replace('http://', 'ws://');

  try {
    const dev1 = new WebSocket(`${wsBase}/ws/device`);
    await waitOpen(dev1);
    await sendRpc(dev1, 'h1', 'session.hello', {
      role: 'device',
      deviceId: 'dev-reconnect-1',
      deviceName: 'Pixel Edge',
      auth: { token },
    });

    // session.ping
    const pong = await sendRpc(dev1, 'p1', 'session.ping');
    assert.equal(pong.pong, true);
    assert.equal(typeof pong.ts, 'number');

    // Emit log entry from device
    dev1.send(JSON.stringify({ jsonrpc: '2.0', method: 'logs.entry', params: { message: 'hello-log' } }));
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(server.hub.getCachedLogs('dev-reconnect-1', 10).length, 1);

    // Connect client & query devices.info
    const cli = new WebSocket(`${wsBase}/ws/client`);
    await waitOpen(cli);
    await sendRpc(cli, 'ch1', 'session.hello', {
      role: 'client',
      clientName: 'EdgeClient',
      auth: { token },
    });
    const info = await sendRpc(cli, 'ci1', 'devices.info', { deviceId: 'dev-reconnect-1' });
    assert.equal(info.device.deviceName, 'Pixel Edge');

    // Start an in-flight RPC on dev1 (dev1 intentionally does not reply), then reconnect same deviceId
    const inflightCheck = assert.rejects(
      server.hub.invokeDevice('dev-reconnect-1', 'status.read'),
      /reconnected/i,
    );
    const dev2 = new WebSocket(`${wsBase}/ws/device`);
    await waitOpen(dev2);
    await sendRpc(dev2, 'h2', 'session.hello', {
      role: 'device',
      deviceId: 'dev-reconnect-1',
      deviceName: 'Pixel Edge Reconnected',
      auth: { token },
    });

    // In-flight RPC on replaced socket must fail immediately instead of hanging 5s
    await inflightCheck;

    // Close dev2 -> cached logs evicted
    dev2.close();
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(server.hub.getCachedLogs('dev-reconnect-1', 10).length, 0);

    cli.close();
  } finally {
    await server.closeAll();
  }
});
