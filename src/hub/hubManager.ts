import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  DeviceSummary,
  JsonRpcId,
  JsonRpcRequestSchema,
  JsonRpcResponseSchema,
  SessionHelloParamsSchema,
  XHMP_PROTOCOL_VERSION,
  XHMP_SERVER_VERSION,
  XhmpErrorCode,
  makeError,
  makeNotification,
  makeRequest,
  makeResult,
} from '../protocol/xhmp';

interface DeviceSession {
  ws: WebSocket;
  summary: DeviceSummary;
}

interface ClientSession {
  id: string;
  ws: WebSocket;
  clientName: string;
  capabilities: string[];
  connectedAt: string;
}

interface PendingForward {
  clientId?: string;
  clientReqId?: JsonRpcId;
  deviceId: string;
  timer: NodeJS.Timeout;
  resolve?: (value: unknown) => void;
  reject?: (err: Error) => void;
}

export class HubManager {
  private readonly devices = new Map<string, DeviceSession>();
  private readonly clients = new Map<string, ClientSession>();
  private readonly pendingForwards = new Map<string, PendingForward>();
  private readonly deviceLogs = new Map<string, Record<string, unknown>[]>();
  private static readonly MAX_CACHED_LOGS = 300;
  private token: string;
  private readonly rpcTimeoutMs: number;
  private readonly logger: { info: (msg: string) => void; warn: (msg: string) => void };

  constructor(options: {
    token: string;
    rpcTimeoutMs: number;
    logger?: { info: (msg: string) => void; warn: (msg: string) => void };
  }) {
    this.token = options.token;
    this.rpcTimeoutMs = options.rpcTimeoutMs;
    this.logger = options.logger ?? {
      info: (m) => console.log(`[XHMP-Hub] ${m}`),
      warn: (m) => console.warn(`[XHMP-Hub] ${m}`),
    };
  }

  public getToken(): string {
    return this.token;
  }

  public setToken(nextToken: string): void {
    const trimmed = nextToken.trim();
    if (!trimmed) throw new Error('Token cannot be empty');
    this.token = trimmed;
    this.logger.info('Auth token updated dynamically.');
  }

  public verifyBearer(provided: string): boolean {
    return this.verifyToken(provided);
  }

  public invokeDevice<T = any>(
    deviceId: string | undefined,
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const targetDeviceId =
        deviceId && deviceId.trim().length > 0
          ? deviceId.trim()
          : this.devices.size === 1
            ? Array.from(this.devices.keys())[0]
            : '';

      if (!targetDeviceId) {
        reject(
          new Error(
            this.devices.size === 0
              ? 'No Android devices connected'
              : 'Multiple devices connected; specify deviceId',
          ),
        );
        return;
      }

      const device = this.devices.get(targetDeviceId);
      if (!device || device.ws.readyState !== device.ws.OPEN) {
        reject(new Error(`Target device is offline: ${targetDeviceId}`));
        return;
      }

      const forwardId = `int-${crypto.randomBytes(8).toString('hex')}`;
      const timer = setTimeout(() => {
        const pending = this.pendingForwards.get(forwardId);
        if (!pending) return;
        this.pendingForwards.delete(forwardId);
        pending.reject?.(new Error(`Device did not respond to '${method}' within ${this.rpcTimeoutMs}ms`));
      }, this.rpcTimeoutMs);

      this.pendingForwards.set(forwardId, {
        deviceId: targetDeviceId,
        timer,
        resolve: resolve as (v: unknown) => void,
        reject,
      });

      this.safeSend(device.ws, makeRequest(forwardId, method, params));
    });
  }

  public listDevices(): DeviceSummary[] {
    return Array.from(this.devices.values()).map((d) => ({ ...d.summary }));
  }

  public getCachedLogs(deviceId?: string, limit = 100): Record<string, unknown>[] {
    const targetId =
      deviceId && deviceId.trim().length > 0
        ? deviceId.trim()
        : this.devices.size === 1
          ? Array.from(this.devices.keys())[0]
          : '';
    if (!targetId) return [];
    const list = this.deviceLogs.get(targetId) ?? [];
    const safeLimit = Math.max(1, Math.min(limit, HubManager.MAX_CACHED_LOGS));
    return list.slice(-safeLimit);
  }

  public getStats() {
    return {
      protocolVersion: XHMP_PROTOCOL_VERSION,
      serverVersion: XHMP_SERVER_VERSION,
      connectedDevices: this.devices.size,
      connectedClients: this.clients.size,
    };
  }

  public handleConnection(ws: WebSocket, expectedRole?: 'device' | 'client', queryToken?: string): void {
    let authenticated = false;
    let role: 'device' | 'client' | null = null;
    let sessionId: string | null = null;

    const cleanup = () => {
      if (!authenticated || !role || !sessionId) return;

      if (role === 'device') {
        const existing = this.devices.get(sessionId);
        if (existing && existing.ws === ws) {
          this.devices.delete(sessionId);
          this.logger.info(`Device disconnected: ${existing.summary.deviceName} (${sessionId})`);
          this.failPendingForDevice(sessionId, 'Device disconnected');
          this.broadcastToClients('devices.disconnected', { deviceId: sessionId });
        }
      } else if (role === 'client') {
        const existing = this.clients.get(sessionId);
        if (existing && existing.ws === ws) {
          this.clients.delete(sessionId);
          this.logger.info(`Client disconnected: ${existing.clientName} (${sessionId})`);
        }
      }
    };

    ws.on('close', cleanup);
    ws.on('error', (err) => {
      this.logger.warn(`WebSocket error (${role ?? 'unauth'}/${sessionId ?? 'none'}): ${err.message}`);
    });

    ws.on('message', (raw) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString('utf8'));
      } catch {
        this.safeSend(ws, makeError(null, XhmpErrorCode.PARSE_ERROR, 'Invalid JSON payload'));
        return;
      }

      // Check if this is a JSON-RPC response from a device (correlated to a forwarded request)
      const respCheck = JsonRpcResponseSchema.safeParse(parsed);
      if (respCheck.success && !('method' in (parsed as Record<string, unknown>))) {
        if (authenticated && role === 'device' && typeof respCheck.data.id === 'string') {
          this.handleDeviceResponse(respCheck.data.id, respCheck.data.result, respCheck.data.error);
        }
        return;
      }

      const reqCheck = JsonRpcRequestSchema.safeParse(parsed);
      if (!reqCheck.success) {
        this.safeSend(
          ws,
          makeError(null, XhmpErrorCode.INVALID_REQUEST, 'Invalid JSON-RPC 2.0 message'),
        );
        return;
      }

      const req = reqCheck.data;
      const reqId = req.id ?? null;

      // Handle session.hello handshake first
      if (req.method === 'session.hello') {
        const helloParse = SessionHelloParamsSchema.safeParse(req.params ?? {});
        if (!helloParse.success) {
          this.safeSend(
            ws,
            makeError(reqId, XhmpErrorCode.INVALID_PARAMS, 'Invalid session.hello params', helloParse.error.flatten()),
          );
          return;
        }

        const params = helloParse.data;
        const providedToken = params.auth?.token ?? queryToken ?? '';
        if (!this.verifyToken(providedToken)) {
          this.safeSend(ws, makeError(reqId, XhmpErrorCode.UNAUTHORIZED, 'Invalid authentication token'));
          ws.close(4001, 'Unauthorized');
          return;
        }

        if (expectedRole && params.role !== expectedRole) {
          this.safeSend(
            ws,
            makeError(reqId, XhmpErrorCode.INVALID_PARAMS, `Endpoint expects role '${expectedRole}'`),
          );
          ws.close(4002, 'Role mismatch');
          return;
        }

        authenticated = true;
        role = params.role;
        const now = new Date().toISOString();

        if (role === 'device') {
          const deviceId = params.deviceId || `device-${crypto.randomBytes(4).toString('hex')}`;
          sessionId = deviceId;

          const prev = this.devices.get(deviceId);
          if (prev && prev.ws !== ws) {
            prev.ws.close(4000, 'Replaced by newer connection');
          }

          const summary: DeviceSummary = {
            deviceId,
            deviceName: params.deviceName || deviceId,
            appVersion: params.appVersion || 'unknown',
            platform: params.platform || 'android',
            protocolVersion: params.protocolVersion || XHMP_PROTOCOL_VERSION,
            capabilities: params.capabilities,
            connectedAt: now,
            lastSeenAt: now,
          };

          this.devices.set(deviceId, { ws, summary });
          this.logger.info(`Device connected: ${summary.deviceName} (${deviceId})`);

          this.safeSend(
            ws,
            makeResult(reqId, {
              protocolVersion: XHMP_PROTOCOL_VERSION,
              serverVersion: XHMP_SERVER_VERSION,
              sessionId: deviceId,
              role: 'device',
              serverCapabilities: [
                'hub.relay',
                'devices.discovery',
                'scripts.sync',
                'configs.sync',
                'libs.sync',
                'bundles.sync',
                'events.broadcast',
              ],
            }),
          );
          this.broadcastToClients('devices.connected', { device: summary });
        } else {
          const clientId = `client-${crypto.randomBytes(4).toString('hex')}`;
          sessionId = clientId;
          const clientName = params.clientName || 'XHermes Client';

          this.clients.set(clientId, {
            id: clientId,
            ws,
            clientName,
            capabilities: params.capabilities,
            connectedAt: now,
          });
          this.logger.info(`Client connected: ${clientName} (${clientId})`);

          this.safeSend(
            ws,
            makeResult(reqId, {
              protocolVersion: XHMP_PROTOCOL_VERSION,
              serverVersion: XHMP_SERVER_VERSION,
              sessionId: clientId,
              role: 'client',
              devices: this.listDevices(),
              serverCapabilities: [
                'hub.relay',
                'devices.discovery',
                'scripts.sync',
                'configs.sync',
                'libs.sync',
                'bundles.sync',
                'events.broadcast',
              ],
            }),
          );
        }
        return;
      }

      if (!authenticated || !role || !sessionId) {
        this.safeSend(
          ws,
          makeError(reqId, XhmpErrorCode.NOT_AUTHENTICATED, 'Must complete session.hello first'),
        );
        return;
      }

      // Heartbeat ping
      if (req.method === 'session.ping') {
        if (role === 'device') {
          const dev = this.devices.get(sessionId);
          if (dev) dev.summary.lastSeenAt = new Date().toISOString();
        }
        if (reqId !== null) {
          this.safeSend(ws, makeResult(reqId, { pong: true, ts: Date.now() }));
        }
        return;
      }

      if (role === 'device') {
        // Device notifications (e.g. scripts.changed, configs.changed, apps.hookedChanged, logs.entry)
        const dev = this.devices.get(sessionId);
        if (dev) dev.summary.lastSeenAt = new Date().toISOString();

        const payload = {
          ...(req.params ?? {}),
          deviceId: sessionId,
        };

        if (req.method === 'logs.entry') {
          let buf = this.deviceLogs.get(sessionId);
          if (!buf) {
            buf = [];
            this.deviceLogs.set(sessionId, buf);
          }
          buf.push(payload);
          if (buf.length > HubManager.MAX_CACHED_LOGS) {
            buf.splice(0, buf.length - HubManager.MAX_CACHED_LOGS);
          }
        }

        this.broadcastToClients(req.method, payload);
        return;
      }

      // Client requests
      this.handleClientRequest(sessionId, ws, reqId, req.method, req.params ?? {});
    });
  }

  private handleClientRequest(
    clientId: string,
    ws: WebSocket,
    reqId: JsonRpcId | null,
    method: string,
    params: Record<string, unknown>,
  ): void {
    if (method === 'devices.list') {
      this.safeSend(ws, makeResult(reqId, { devices: this.listDevices() }));
      return;
    }

    if (method === 'devices.info') {
      const deviceId = typeof params.deviceId === 'string' ? params.deviceId : '';
      const device = this.devices.get(deviceId);
      if (!device) {
        this.safeSend(ws, makeError(reqId, XhmpErrorCode.DEVICE_NOT_FOUND, `Device not found: ${deviceId}`));
        return;
      }
      this.safeSend(ws, makeResult(reqId, { device: device.summary }));
      return;
    }

    // Forward all other namespaced RPC calls (scripts.*, configs.*, apps.*, logs.*, runtime.*, frida.*, etc.) to target device
    const targetDeviceId =
      typeof params.deviceId === 'string' && params.deviceId.trim().length > 0
        ? params.deviceId.trim()
        : this.devices.size === 1
          ? Array.from(this.devices.keys())[0]
          : '';

    if (!targetDeviceId) {
      this.safeSend(
        ws,
        makeError(
          reqId,
          XhmpErrorCode.DEVICE_NOT_FOUND,
          this.devices.size === 0
            ? 'No Android devices connected'
            : 'Multiple devices connected; specify params.deviceId',
        ),
      );
      return;
    }

    const device = this.devices.get(targetDeviceId);
    if (!device || device.ws.readyState !== device.ws.OPEN) {
      this.safeSend(
        ws,
        makeError(reqId, XhmpErrorCode.DEVICE_OFFLINE, `Target device is offline: ${targetDeviceId}`),
      );
      return;
    }

    const forwardParams = { ...params };
    delete forwardParams.deviceId;

    if (reqId === null) {
      // Fire-and-forget notification to device
      this.safeSend(device.ws, makeNotification(method, forwardParams));
      return;
    }

    const forwardId = `fwd-${crypto.randomBytes(8).toString('hex')}`;
    const timer = setTimeout(() => {
      const pending = this.pendingForwards.get(forwardId);
      if (!pending) return;
      this.pendingForwards.delete(forwardId);
      if (pending.clientId && pending.clientReqId !== undefined) {
        const client = this.clients.get(pending.clientId);
        if (client) {
          this.safeSend(
            client.ws,
            makeError(
              pending.clientReqId,
              XhmpErrorCode.RPC_TIMEOUT,
              `Device did not respond to '${method}' within ${this.rpcTimeoutMs}ms`,
            ),
          );
        }
      }
    }, this.rpcTimeoutMs);

    this.pendingForwards.set(forwardId, {
      clientId,
      clientReqId: reqId,
      deviceId: targetDeviceId,
      timer,
    });

    this.safeSend(device.ws, makeRequest(forwardId, method, forwardParams));
  }

  private handleDeviceResponse(
    forwardId: string,
    result: unknown,
    error?: { code: number; message: string; data?: unknown },
  ): void {
    const pending = this.pendingForwards.get(forwardId);
    if (!pending) return;

    clearTimeout(pending.timer);
    this.pendingForwards.delete(forwardId);

    if (pending.resolve && pending.reject) {
      if (error) {
        pending.reject(new Error(`${error.message} (${error.code})`));
      } else {
        pending.resolve(result);
      }
      return;
    }

    if (!pending.clientId || pending.clientReqId === undefined) return;
    const client = this.clients.get(pending.clientId);
    if (!client) return;

    if (error) {
      this.safeSend(client.ws, makeError(pending.clientReqId, error.code, error.message, error.data));
    } else {
      this.safeSend(client.ws, makeResult(pending.clientReqId, result));
    }
  }

  private failPendingForDevice(deviceId: string, reason: string): void {
    for (const [forwardId, pending] of this.pendingForwards.entries()) {
      if (pending.deviceId !== deviceId) continue;
      clearTimeout(pending.timer);
      this.pendingForwards.delete(forwardId);
      if (pending.reject) {
        pending.reject(new Error(reason));
        continue;
      }
      if (!pending.clientId || pending.clientReqId === undefined) continue;
      const client = this.clients.get(pending.clientId);
      if (client) {
        this.safeSend(client.ws, makeError(pending.clientReqId, XhmpErrorCode.DEVICE_OFFLINE, reason));
      }
    }
  }

  private broadcastToClients(method: string, params: Record<string, unknown>): void {
    const payload = makeNotification(method, params);
    for (const client of this.clients.values()) {
      this.safeSend(client.ws, payload);
    }
  }

  private verifyToken(provided: string): boolean {
    if (!provided || provided.length !== this.token.length) return false;
    return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(this.token));
  }

  private safeSend(ws: WebSocket, payload: string): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(payload);
    }
  }
}
