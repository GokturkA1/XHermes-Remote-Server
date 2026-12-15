import type { DeviceSummary } from '../protocol';
import { makeNotification } from '../protocol';
import type { TransportSocket } from './ports';

export interface DeviceSession {
  socket: TransportSocket;
  summary: DeviceSummary;
}

export interface ClientSession {
  id: string;
  socket: TransportSocket;
  clientName: string;
  capabilities: string[];
  connectedAt: string;
}

export type ResolveDeviceResult =
  | { ok: true; deviceId: string; session: DeviceSession }
  | { ok: false; reason: 'no_devices' | 'multiple_devices' | 'not_found' | 'offline'; message: string };

export class SessionRegistry {
  private readonly devices = new Map<string, DeviceSession>();
  private readonly clients = new Map<string, ClientSession>();

  public registerDevice(deviceId: string, session: DeviceSession): DeviceSession | undefined {
    const previous = this.devices.get(deviceId);
    this.devices.set(deviceId, session);
    return previous;
  }

  public unregisterDeviceIfSame(deviceId: string, socket: TransportSocket): DeviceSession | undefined {
    const existing = this.devices.get(deviceId);
    if (existing && existing.socket === socket) {
      this.devices.delete(deviceId);
      return existing;
    }
    return undefined;
  }

  public getDevice(deviceId: string): DeviceSession | undefined {
    return this.devices.get(deviceId);
  }

  public touchDevice(deviceId: string): void {
    const existing = this.devices.get(deviceId);
    if (existing) {
      existing.summary.lastSeenAt = new Date().toISOString();
    }
  }

  public listDevices(): DeviceSummary[] {
    return Array.from(this.devices.values()).map((d) => ({ ...d.summary }));
  }

  public registerClient(session: ClientSession): void {
    this.clients.set(session.id, session);
  }

  public unregisterClientIfSame(clientId: string, socket: TransportSocket): ClientSession | undefined {
    const existing = this.clients.get(clientId);
    if (existing && existing.socket === socket) {
      this.clients.delete(clientId);
      return existing;
    }
    return undefined;
  }

  public getClient(clientId: string): ClientSession | undefined {
    return this.clients.get(clientId);
  }

  public get deviceCount(): number {
    return this.devices.size;
  }

  public get clientCount(): number {
    return this.clients.size;
  }

  public resolveTargetDevice(requestedDeviceId?: string): ResolveDeviceResult {
    const trimmed = typeof requestedDeviceId === 'string' ? requestedDeviceId.trim() : '';
    let targetId = trimmed;
    if (!targetId) {
      if (this.devices.size === 0) {
        return { ok: false, reason: 'no_devices', message: 'No Android devices connected' };
      }
      if (this.devices.size > 1) {
        return {
          ok: false,
          reason: 'multiple_devices',
          message: 'Multiple devices connected; specify deviceId',
        };
      }
      targetId = Array.from(this.devices.keys())[0];
    }

    const session = this.devices.get(targetId);
    if (!session) {
      return { ok: false, reason: 'not_found', message: `Target device is offline: ${targetId}` };
    }
    if (!session.socket.isOpen) {
      return { ok: false, reason: 'offline', message: `Target device is offline: ${targetId}` };
    }
    return { ok: true, deviceId: targetId, session };
  }

  public broadcastToClients(method: string, params: Record<string, unknown>): void {
    const payload = makeNotification(method, params);
    for (const client of this.clients.values()) {
      if (client.socket.isOpen) {
        client.socket.send(payload);
      }
    }
  }

  public terminateAll(): void {
    for (const d of this.devices.values()) {
      d.socket.terminate();
    }
    for (const c of this.clients.values()) {
      c.socket.terminate();
    }
    this.devices.clear();
    this.clients.clear();
  }
}
