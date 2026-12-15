import type {
  DeviceSummary,
  XhmpEvent,
  XhmpEventMap,
  XhmpMethod,
  XhmpParams,
  XhmpResult,
} from '../../../src/protocol/types';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

interface PendingRpc {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface XhmpWsCallbacks {
  onStatusChange?: (status: ConnectionStatus, detail?: string) => void;
  onDevicesChange?: (devices: DeviceSummary[]) => void;
  onEvent?: <E extends XhmpEvent>(event: E, payload: XhmpEventMap[E]) => void;
  onSystemLog?: (text: string, level?: 'info' | 'ok' | 'warn' | 'err') => void;
}

export class XhmpWsClient {
  private ws: WebSocket | null = null;
  private reqCounter = 0;
  private readonly pending = new Map<string, PendingRpc>();
  private readonly rpcTimeoutMs: number;
  private readonly callbacks: XhmpWsCallbacks;
  private devices: DeviceSummary[] = [];

  constructor(callbacks: XhmpWsCallbacks, rpcTimeoutMs = 30_000) {
    this.callbacks = callbacks;
    this.rpcTimeoutMs = rpcTimeoutMs;
  }

  public get isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public connect(token: string, wsUrl?: string): Promise<DeviceSummary[]> {
    this.disconnect();
    const trimmed = token.trim();
    if (!trimmed) {
      return Promise.reject(new Error('Auth token is required'));
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const targetUrl = wsUrl || `${proto}//${window.location.host}/ws/client`;
    this.callbacks.onStatusChange?.('connecting');

    return new Promise<DeviceSummary[]>((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(targetUrl);
      this.ws = ws;

      const failOnce = (err: Error) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      };

      ws.onopen = async () => {
        if (this.ws !== ws) return;
        try {
          const hello = await this.request('session.hello', {
            protocolVersion: '1.0',
            role: 'client',
            clientName: 'XHermes Web Studio',
            capabilities: [
              'scripts.crud',
              'configs.crud',
              'libs.crud',
              'libs.symbols',
              'bundles.crud',
              'apps.list',
              'apps.restart',
              'apps.forceStop',
              'logs.subscribe',
              'repl.eval',
              'frida.control',
              'backup.export',
              'backup.import',
              'status.read',
            ],
            auth: { token: trimmed },
          });
          if (this.ws !== ws) return;
          this.devices = Array.isArray(hello.devices) ? hello.devices : [];
          this.callbacks.onStatusChange?.('connected');
          this.callbacks.onDevicesChange?.([...this.devices]);
          if (!settled) {
            settled = true;
            resolve([...this.devices]);
          }
        } catch (err: unknown) {
          const error = err instanceof Error ? err : new Error(String(err));
          this.callbacks.onStatusChange?.('error', error.message);
          ws.close();
          failOnce(error);
        }
      };

      ws.onmessage = (ev) => {
        if (this.ws !== ws) return;
        let msg: Record<string, unknown>;
        try {
          const parsed = JSON.parse(String(ev.data));
          if (!parsed || typeof parsed !== 'object') return;
          msg = parsed as Record<string, unknown>;
        } catch {
          this.callbacks.onSystemLog?.('Received malformed JSON frame from server', 'warn');
          return;
        }

        if (msg.id !== undefined && msg.id !== null) {
          const key = String(msg.id);
          const entry = this.pending.get(key);
          if (entry) {
            clearTimeout(entry.timer);
            this.pending.delete(key);
            const errObj = msg.error as { code?: number; message?: string } | undefined;
            if (errObj) {
              entry.reject(new Error(errObj.message || `RPC error (${errObj.code ?? -1})`));
            } else {
              entry.resolve(msg.result);
            }
          }
          return;
        }

        if (typeof msg.method === 'string') {
          const method = msg.method as XhmpEvent;
          const params = (msg.params && typeof msg.params === 'object' ? msg.params : {}) as Record<string, unknown>;

          if (method === 'devices.connected' && params.device) {
            const dev = params.device as DeviceSummary;
            this.devices = [...this.devices.filter((d) => d.deviceId !== dev.deviceId), dev];
            this.callbacks.onDevicesChange?.([...this.devices]);
          } else if (method === 'devices.disconnected' && typeof params.deviceId === 'string') {
            this.devices = this.devices.filter((d) => d.deviceId !== params.deviceId);
            this.callbacks.onDevicesChange?.([...this.devices]);
          }
          this.callbacks.onEvent?.(method, params as XhmpEventMap[typeof method]);
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.callbacks.onStatusChange?.('error', 'WebSocket connection error');
        failOnce(new Error('WebSocket connection error'));
      };

      ws.onclose = (ev) => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.rejectAllPending(`Connection closed (${ev.code})`);
        this.devices = [];
        this.callbacks.onDevicesChange?.([]);
        this.callbacks.onStatusChange?.('disconnected');
        failOnce(new Error(ev.reason || `Connection closed (${ev.code})`));
      };
    });
  }

  public disconnect(): void {
    const ws = this.ws;
    this.ws = null;
    this.rejectAllPending('Disconnected by user');
    if (ws) {
      try {
        ws.close(1000, 'Client disconnect');
      } catch {
        // ignore
      }
    }
    this.devices = [];
    this.callbacks.onDevicesChange?.([]);
    this.callbacks.onStatusChange?.('disconnected');
  }

  public request<M extends XhmpMethod>(
    method: M,
    params?: XhmpParams<M>,
    timeoutMs = this.rpcTimeoutMs,
  ): Promise<XhmpResult<M>> {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('Not connected to XHermes Remote Server'));
    }
    const id = `web-${++this.reqCounter}`;
    return new Promise<XhmpResult<M>>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`RPC '${method}' timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
        timer,
      });

      try {
        ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params: params ?? {} }));
      } catch (err: unknown) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private rejectAllPending(reason: string): void {
    for (const [id, entry] of this.pending.entries()) {
      clearTimeout(entry.timer);
      this.pending.delete(id);
      entry.reject(new Error(reason));
    }
  }
}
