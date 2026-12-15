import crypto from 'node:crypto';
import type { JsonRpcErrorObject, JsonRpcId } from '../protocol';
import { XhmpErrorCode, makeError, makeNotification, makeRequest, makeResult } from '../protocol';
import type { SessionRegistry } from './sessionRegistry';

interface PendingForward {
  clientId?: string;
  clientReqId?: JsonRpcId;
  deviceId: string;
  timer: NodeJS.Timeout;
  resolve?: (value: unknown) => void;
  reject?: (err: Error) => void;
}

export class RpcRouter {
  private readonly pendingForwards = new Map<string, PendingForward>();
  private readonly registry: SessionRegistry;
  private readonly rpcTimeoutMs: number;

  constructor(registry: SessionRegistry, rpcTimeoutMs: number) {
    this.registry = registry;
    this.rpcTimeoutMs = rpcTimeoutMs;
  }

  public get pendingCount(): number {
    return this.pendingForwards.size;
  }

  public invokeDevice<T = unknown>(
    deviceId: string | undefined,
    method: string,
    params: Record<string, unknown> = {},
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const resolved = this.registry.resolveTargetDevice(deviceId);
      if (!resolved.ok) {
        reject(new Error(resolved.message));
        return;
      }

      const forwardId = `int-${crypto.randomBytes(8).toString('hex')}`;
      const timer = setTimeout(() => {
        const pending = this.pendingForwards.get(forwardId);
        if (!pending) return;
        this.pendingForwards.delete(forwardId);
        pending.reject?.(
          new Error(`Device did not respond to '${method}' within ${this.rpcTimeoutMs}ms`),
        );
      }, this.rpcTimeoutMs);
      timer.unref?.();

      this.pendingForwards.set(forwardId, {
        deviceId: resolved.deviceId,
        timer,
        resolve: resolve as (v: unknown) => void,
        reject,
      });

      resolved.session.socket.send(makeRequest(forwardId, method, params));
    });
  }

  public forwardClientRequest(
    clientId: string,
    reqId: JsonRpcId | null,
    method: string,
    params: Record<string, unknown>,
  ): void {
    const client = this.registry.getClient(clientId);
    if (!client || !client.socket.isOpen) return;

    const requestedDeviceId = typeof params.deviceId === 'string' ? params.deviceId : undefined;
    const resolved = this.registry.resolveTargetDevice(requestedDeviceId);
    if (!resolved.ok) {
      const code =
        resolved.reason === 'offline' || resolved.reason === 'not_found'
          ? XhmpErrorCode.DEVICE_OFFLINE
          : XhmpErrorCode.DEVICE_NOT_FOUND;
      const msg =
        resolved.reason === 'multiple_devices'
          ? 'Multiple devices connected; specify params.deviceId'
          : resolved.message;
      client.socket.send(makeError(reqId, code, msg));
      return;
    }

    const forwardParams = { ...params };
    delete forwardParams.deviceId;

    if (reqId === null) {
      resolved.session.socket.send(makeNotification(method, forwardParams));
      return;
    }

    const forwardId = `fwd-${crypto.randomBytes(8).toString('hex')}`;
    const timer = setTimeout(() => {
      const pending = this.pendingForwards.get(forwardId);
      if (!pending) return;
      this.pendingForwards.delete(forwardId);
      if (pending.clientId && pending.clientReqId !== undefined) {
        const targetClient = this.registry.getClient(pending.clientId);
        if (targetClient && targetClient.socket.isOpen) {
          targetClient.socket.send(
            makeError(
              pending.clientReqId,
              XhmpErrorCode.RPC_TIMEOUT,
              `Device did not respond to '${method}' within ${this.rpcTimeoutMs}ms`,
            ),
          );
        }
      }
    }, this.rpcTimeoutMs);
    timer.unref?.();

    this.pendingForwards.set(forwardId, {
      clientId,
      clientReqId: reqId,
      deviceId: resolved.deviceId,
      timer,
    });

    resolved.session.socket.send(makeRequest(forwardId, method, forwardParams));
  }

  public handleDeviceResponse(
    forwardId: string,
    result: unknown,
    error?: JsonRpcErrorObject,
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
    const client = this.registry.getClient(pending.clientId);
    if (!client || !client.socket.isOpen) return;

    if (error) {
      client.socket.send(makeError(pending.clientReqId, error.code, error.message, error.data));
    } else {
      client.socket.send(makeResult(pending.clientReqId, result));
    }
  }

  public failPendingForDevice(deviceId: string, reason: string): void {
    for (const [forwardId, pending] of this.pendingForwards.entries()) {
      if (pending.deviceId !== deviceId) continue;
      clearTimeout(pending.timer);
      this.pendingForwards.delete(forwardId);
      if (pending.reject) {
        pending.reject(new Error(reason));
        continue;
      }
      if (!pending.clientId || pending.clientReqId === undefined) continue;
      const client = this.registry.getClient(pending.clientId);
      if (client && client.socket.isOpen) {
        client.socket.send(makeError(pending.clientReqId, XhmpErrorCode.DEVICE_OFFLINE, reason));
      }
    }
  }

  public clearPendingForClient(clientId: string): void {
    for (const [forwardId, pending] of this.pendingForwards.entries()) {
      if (pending.clientId !== clientId) continue;
      clearTimeout(pending.timer);
      this.pendingForwards.delete(forwardId);
    }
  }

  public dispose(reason = 'Server shutting down'): void {
    for (const [forwardId, pending] of this.pendingForwards.entries()) {
      clearTimeout(pending.timer);
      this.pendingForwards.delete(forwardId);
      pending.reject?.(new Error(reason));
    }
  }
}
