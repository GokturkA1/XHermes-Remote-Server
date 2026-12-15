import type { WebSocket } from 'ws';
import type { TransportSocket } from '../../../domain/ports';

export class WsSocketAdapter implements TransportSocket {
  constructor(public readonly raw: WebSocket) {}

  public get isOpen(): boolean {
    return this.raw.readyState === this.raw.OPEN;
  }

  public send(payload: string): void {
    if (this.raw.readyState === this.raw.OPEN) {
      this.raw.send(payload);
    }
  }

  public close(code?: number, reason?: string): void {
    try {
      this.raw.close(code, reason);
    } catch {
      // Ignore already-closed sockets
    }
  }

  public terminate(): void {
    try {
      this.raw.terminate();
    } catch {
      // Ignore termination errors
    }
  }
}
