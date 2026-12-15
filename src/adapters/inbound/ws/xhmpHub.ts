import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import { LogBuffer } from '../../../domain/logBuffer';
import type { HubLogger, TransportSocket } from '../../../domain/ports';
import { RpcRouter } from '../../../domain/rpcRouter';
import { SessionRegistry } from '../../../domain/sessionRegistry';
import { TokenService } from '../../../domain/tokenService';
import {
  DeviceSummary,
  JsonRpcId,
  JsonRpcRequestSchema,
  JsonRpcResponseSchema,
  SessionHelloParamsSchema,
  XHMP_PROTOCOL_VERSION,
  XHMP_SERVER_CAPABILITIES,
  XHMP_SERVER_VERSION,
  XhmpErrorCode,
  makeError,
  makeResult,
} from '../../../protocol';
import { WsSocketAdapter } from './wsSocketAdapter';

export interface HubManagerOptions {
  token: string;
  rpcTimeoutMs: number;
  handshakeTimeoutMs?: number;
  heartbeatIntervalMs?: number;
  logger?: HubLogger;
}

export class HubManager {
  public readonly tokens: TokenService;
  public readonly registry: SessionRegistry;
  public readonly router: RpcRouter;
  public readonly logBuffer: LogBuffer;

  private readonly handshakeTimeoutMs: number;
  private readonly heartbeatIntervalMs: number;
  private readonly logger: HubLogger;
  private readonly activeSockets = new Set<WebSocket>();
  private readonly activeTimers = new Set<NodeJS.Timeout>();

  constructor(options: HubManagerOptions) {
    this.tokens = new TokenService(options.token);
    this.registry = new SessionRegistry();
    this.router = new RpcRouter(this.registry, options.rpcTimeoutMs);
    this.logBuffer = new LogBuffer({ maxEntriesPerDevice: 300, maxDevices: 64 });
    this.handshakeTimeoutMs = options.handshakeTimeoutMs ?? 10_000;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 30_000;
    this.logger = options.logger ?? {
      info: (m) => console.log(`[XHMP-Hub] ${m}`),
      warn: (m) => console.warn(`[XHMP-Hub] ${m}`),
    };
  }

  public getToken(): string {
    return this.tokens.getToken();
  }

  public setToken(nextToken: string): void {
    this.tokens.setToken(nextToken);
    this.logger.info('Auth token updated dynamically.');
  }

  public verifyBearer(provided: string): boolean {
    return this.tokens.verify(provided);
  }

  public invokeDevice<T = unknown>(
    deviceId: string | undefined,
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<T> {
    return this.router.invokeDevice<T>(deviceId, method, params);
  }

  public listDevices(): DeviceSummary[] {
    return this.registry.listDevices();
  }

  public getCachedLogs(deviceId?: string, limit = 100): Record<string, unknown>[] {
    const resolved = this.registry.resolveTargetDevice(deviceId);
    const targetId = resolved.ok ? resolved.deviceId : (deviceId?.trim() || '');
    if (!targetId) return [];
    return this.logBuffer.getRecent(targetId, limit);
  }

  public getStats() {
    return {
      protocolVersion: XHMP_PROTOCOL_VERSION,
      serverVersion: XHMP_SERVER_VERSION,
      connectedDevices: this.registry.deviceCount,
      connectedClients: this.registry.clientCount,
    };
  }

  public shutdown(): void {
    for (const timer of this.activeTimers) {
      clearTimeout(timer);
      clearInterval(timer);
    }
    this.activeTimers.clear();
    this.router.dispose('Server shutting down');
    this.registry.terminateAll();
    for (const ws of this.activeSockets) {
      try {
        ws.terminate();
      } catch {
        // ignore
      }
    }
    this.activeSockets.clear();
    this.logBuffer.clear();
  }

  public handleConnection(ws: WebSocket, expectedRole?: 'device' | 'client', queryToken?: string): void {
    const socket: TransportSocket = new WsSocketAdapter(ws);
    this.activeSockets.add(ws);

    let authenticated = false;
    let role: 'device' | 'client' | null = null;
    let sessionId: string | null = null;
    let isAlive = true;

    const handshakeTimer = setTimeout(() => {
      if (!authenticated) {
        this.logger.warn('Closing unauthenticated WebSocket after handshake timeout');
        socket.close(4003, 'Handshake timeout');
      }
    }, this.handshakeTimeoutMs);
    handshakeTimer.unref?.();
    this.activeTimers.add(handshakeTimer);

    const heartbeatTimer = setInterval(() => {
      if (ws.readyState !== ws.OPEN) return;
      if (!isAlive) {
        this.logger.warn(`Terminating unresponsive peer (${role ?? 'unauth'}/${sessionId ?? 'none'})`);
        ws.terminate();
        return;
      }
      isAlive = false;
      try {
        ws.ping();
      } catch {
        // ignore
      }
    }, this.heartbeatIntervalMs);
    heartbeatTimer.unref?.();
    this.activeTimers.add(heartbeatTimer);

    ws.on('pong', () => {
      isAlive = true;
    });

    const cleanup = () => {
      clearTimeout(handshakeTimer);
      clearInterval(heartbeatTimer);
      this.activeTimers.delete(handshakeTimer);
      this.activeTimers.delete(heartbeatTimer);
      this.activeSockets.delete(ws);

      if (!authenticated || !role || !sessionId) return;

      if (role === 'device') {
        const removed = this.registry.unregisterDeviceIfSame(sessionId, socket);
        if (removed) {
          this.logger.info(`Device disconnected: ${removed.summary.deviceName} (${sessionId})`);
          this.router.failPendingForDevice(sessionId, 'Device disconnected');
          this.logBuffer.deleteDevice(sessionId);
          this.registry.broadcastToClients('devices.disconnected', { deviceId: sessionId });
        }
      } else if (role === 'client') {
        const removed = this.registry.unregisterClientIfSame(sessionId, socket);
        if (removed) {
          this.router.clearPendingForClient(sessionId);
          this.logger.info(`Client disconnected: ${removed.clientName} (${sessionId})`);
        }
      }
    };

    ws.on('close', cleanup);
    ws.on('error', (err) => {
      this.logger.warn(`WebSocket error (${role ?? 'unauth'}/${sessionId ?? 'none'}): ${err.message}`);
    });

    ws.on('message', (raw) => {
      isAlive = true;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString('utf8'));
      } catch {
        socket.send(makeError(null, XhmpErrorCode.PARSE_ERROR, 'Invalid JSON payload'));
        return;
      }

      const respCheck = JsonRpcResponseSchema.safeParse(parsed);
      if (respCheck.success && !('method' in (parsed as Record<string, unknown>))) {
        if (authenticated && role === 'device' && typeof respCheck.data.id === 'string') {
          this.router.handleDeviceResponse(respCheck.data.id, respCheck.data.result, respCheck.data.error);
        }
        return;
      }

      const reqCheck = JsonRpcRequestSchema.safeParse(parsed);
      if (!reqCheck.success) {
        socket.send(makeError(null, XhmpErrorCode.INVALID_REQUEST, 'Invalid JSON-RPC 2.0 message'));
        return;
      }

      const req = reqCheck.data;
      const reqId = req.id ?? null;

      if (req.method === 'session.hello') {
        const helloParse = SessionHelloParamsSchema.safeParse(req.params ?? {});
        if (!helloParse.success) {
          socket.send(
            makeError(reqId, XhmpErrorCode.INVALID_PARAMS, 'Invalid session.hello params', helloParse.error.flatten()),
          );
          return;
        }

        const params = helloParse.data;
        const providedToken = params.auth?.token ?? queryToken ?? '';
        if (!this.tokens.verify(providedToken)) {
          socket.send(makeError(reqId, XhmpErrorCode.UNAUTHORIZED, 'Invalid authentication token'));
          socket.close(4001, 'Unauthorized');
          return;
        }

        if (expectedRole && params.role !== expectedRole) {
          socket.send(
            makeError(reqId, XhmpErrorCode.INVALID_PARAMS, `Endpoint expects role '${expectedRole}'`),
          );
          socket.close(4002, 'Role mismatch');
          return;
        }

        clearTimeout(handshakeTimer);
        this.activeTimers.delete(handshakeTimer);
        authenticated = true;
        role = params.role;
        const now = new Date().toISOString();

        if (role === 'device') {
          const deviceId = params.deviceId || `device-${crypto.randomBytes(4).toString('hex')}`;
          sessionId = deviceId;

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

          const prev = this.registry.registerDevice(deviceId, { socket, summary });
          if (prev && prev.socket !== socket) {
            this.router.failPendingForDevice(deviceId, 'Device reconnected with a new session');
            prev.socket.close(4000, 'Replaced by newer connection');
          }

          this.logger.info(`Device connected: ${summary.deviceName} (${deviceId})`);
          socket.send(
            makeResult(reqId, {
              protocolVersion: XHMP_PROTOCOL_VERSION,
              serverVersion: XHMP_SERVER_VERSION,
              sessionId: deviceId,
              role: 'device',
              serverCapabilities: [...XHMP_SERVER_CAPABILITIES],
            }),
          );
          this.registry.broadcastToClients('devices.connected', { device: summary });
        } else {
          const clientId = `client-${crypto.randomBytes(4).toString('hex')}`;
          sessionId = clientId;
          const clientName = params.clientName || 'XHermes Client';

          this.registry.registerClient({
            id: clientId,
            socket,
            clientName,
            capabilities: params.capabilities,
            connectedAt: now,
          });
          this.logger.info(`Client connected: ${clientName} (${clientId})`);

          socket.send(
            makeResult(reqId, {
              protocolVersion: XHMP_PROTOCOL_VERSION,
              serverVersion: XHMP_SERVER_VERSION,
              sessionId: clientId,
              role: 'client',
              devices: this.registry.listDevices(),
              serverCapabilities: [...XHMP_SERVER_CAPABILITIES],
            }),
          );
        }
        return;
      }

      if (!authenticated || !role || !sessionId) {
        socket.send(
          makeError(reqId, XhmpErrorCode.NOT_AUTHENTICATED, 'Must complete session.hello first'),
        );
        return;
      }

      if (req.method === 'session.ping') {
        if (role === 'device') {
          this.registry.touchDevice(sessionId);
        }
        if (reqId !== null) {
          socket.send(makeResult(reqId, { pong: true, ts: Date.now() }));
        }
        return;
      }

      if (role === 'device') {
        this.registry.touchDevice(sessionId);
        const payload = {
          ...(req.params ?? {}),
          deviceId: sessionId,
        };
        if (req.method === 'logs.entry') {
          this.logBuffer.append(sessionId, payload);
        }
        this.registry.broadcastToClients(req.method, payload);
        return;
      }

      this.handleClientRequest(sessionId, socket, reqId, req.method, req.params ?? {});
    });
  }

  private handleClientRequest(
    clientId: string,
    socket: TransportSocket,
    reqId: JsonRpcId | null,
    method: string,
    params: Record<string, unknown>,
  ): void {
    if (method === 'devices.list') {
      socket.send(makeResult(reqId, { devices: this.registry.listDevices() }));
      return;
    }

    if (method === 'devices.info') {
      const deviceId = typeof params.deviceId === 'string' ? params.deviceId : '';
      const device = this.registry.getDevice(deviceId);
      if (!device) {
        socket.send(makeError(reqId, XhmpErrorCode.DEVICE_NOT_FOUND, `Device not found: ${deviceId}`));
        return;
      }
      socket.send(makeResult(reqId, { device: device.summary }));
      return;
    }

    this.router.forwardClientRequest(clientId, reqId, method, params);
  }
}
