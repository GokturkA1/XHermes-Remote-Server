import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { normalizeRelPath, validateBundleDir } from '../src/domain/bundlePacker';
import { LogBuffer } from '../src/domain/logBuffer';
import type { TransportSocket } from '../src/domain/ports';
import { RpcRouter } from '../src/domain/rpcRouter';
import { SessionRegistry } from '../src/domain/sessionRegistry';
import { TokenService } from '../src/domain/tokenService';

class MockSocket implements TransportSocket {
  public isOpen = true;
  public sent: string[] = [];
  public closedWith: { code?: number; reason?: string } | null = null;
  public terminated = false;

  send(payload: string): void {
    this.sent.push(payload);
  }
  close(code?: number, reason?: string): void {
    this.isOpen = false;
    this.closedWith = { code, reason };
  }
  terminate(): void {
    this.isOpen = false;
    this.terminated = true;
  }
}

test('TokenService handles UTF-8 multi-byte tokens safely without RangeError', () => {
  const svc = new TokenService('secret-123456');
  assert.equal(svc.verify('secret-123456'), true);
  assert.equal(svc.verify('secret-123457'), false);
  // Same UTF-16 length (13) but different UTF-8 byte length (Turkish chars / emoji)
  assert.equal(svc.verify('şğüöçıİ123456'), false);
  assert.equal(svc.verify('🔑🔑🔑🔑🔑🔑a'), false);
  assert.equal(svc.verify(''), false);

  assert.throws(() => svc.setToken('short', 6), /at least 6/);
  svc.setToken('yeni-şifreli-token-🔥', 6);
  assert.equal(svc.verify('yeni-şifreli-token-🔥'), true);
  assert.equal(svc.verify('secret-123456'), false);
});

test('LogBuffer caps entries per device and evicts oldest devices', () => {
  const buf = new LogBuffer({ maxEntriesPerDevice: 5, maxDevices: 2 });
  for (let i = 0; i < 8; i++) {
    buf.append('dev-1', { idx: i });
  }
  const recent = buf.getRecent('dev-1', 10);
  assert.equal(recent.length, 5);
  assert.equal(recent[0].idx, 3);
  assert.equal(recent[4].idx, 7);

  buf.append('dev-2', { idx: 1 });
  buf.append('dev-3', { idx: 2 }); // evicts dev-1
  assert.equal(buf.size(), 2);
  assert.deepEqual(buf.getRecent('dev-1', 10), []);
  assert.equal(buf.getRecent('dev-3', 10).length, 1);

  buf.deleteDevice('dev-2');
  assert.equal(buf.size(), 1);
});

test('RpcRouter handles forwarding, timeout, client disconnect cleanup, and device disconnect', async () => {
  const registry = new SessionRegistry();
  const router = new RpcRouter(registry, 80);

  const devSocket = new MockSocket();
  registry.registerDevice('dev-a', {
    socket: devSocket,
    summary: {
      deviceId: 'dev-a',
      deviceName: 'Dev A',
      appVersion: '2.6.1',
      platform: 'android',
      protocolVersion: '1.0',
      capabilities: [],
      connectedAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString(),
    },
  });

  const clientSocket = new MockSocket();
  registry.registerClient({
    id: 'cli-1',
    socket: clientSocket,
    clientName: 'Test Client',
    capabilities: [],
    connectedAt: new Date().toISOString(),
  });

  // Forward client request & resolve
  router.forwardClientRequest('cli-1', 'req-1', 'scripts.list', { deviceId: 'dev-a' });
  assert.equal(router.pendingCount, 1);
  const sentToDev = JSON.parse(devSocket.sent[0]);
  assert.equal(sentToDev.method, 'scripts.list');
  router.handleDeviceResponse(sentToDev.id, { scripts: [] });
  assert.equal(router.pendingCount, 0);
  const clientReply = JSON.parse(clientSocket.sent[0]);
  assert.equal(clientReply.id, 'req-1');
  assert.deepEqual(clientReply.result, { scripts: [] });

  // Client disconnect cleans up pending forwards immediately (no leak)
  router.forwardClientRequest('cli-1', 'req-2', 'apps.list', { deviceId: 'dev-a' });
  assert.equal(router.pendingCount, 1);
  router.clearPendingForClient('cli-1');
  assert.equal(router.pendingCount, 0);

  // Timeout rejection on invokeDevice
  await assert.rejects(() => router.invokeDevice('dev-a', 'slow.op'), /did not respond/);
  assert.equal(router.pendingCount, 0);

  // Device disconnect fails pending immediately
  const pendingPromise = router.invokeDevice('dev-a', 'pending.op');
  router.failPendingForDevice('dev-a', 'Device disconnected');
  await assert.rejects(() => pendingPromise, /Device disconnected/);
  assert.equal(router.pendingCount, 0);
});

test('bundlePacker allows double-dot filenames like a..b.js while rejecting traversal and non-object manifests', () => {
  assert.equal(normalizeRelPath('scripts/a..b.js'), 'scripts/a..b.js');
  assert.throws(() => normalizeRelPath('../secret.js'), /Unsafe relative path/);
  assert.throws(() => normalizeRelPath('scripts/../../secret.js'), /Unsafe relative path/);
  assert.throws(() => normalizeRelPath('/etc/passwd'), /Unsafe relative path/);
  assert.throws(() => normalizeRelPath('C:\\Windows\\win.ini'), /Unsafe relative path/);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xhermes-packer-sec-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'manifest.json'), 'null');
    assert.throws(() => validateBundleDir(tmpDir), /root must be a JSON object/i);

    fs.writeFileSync(path.join(tmpDir, 'manifest.json'), '[]');
    assert.throws(() => validateBundleDir(tmpDir), /root must be a JSON object/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
