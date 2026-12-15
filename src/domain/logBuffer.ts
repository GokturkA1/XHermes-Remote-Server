export interface LogBufferOptions {
  maxEntriesPerDevice?: number;
  maxDevices?: number;
}

export class LogBuffer {
  private readonly logs = new Map<string, Record<string, unknown>[]>();
  private readonly maxEntriesPerDevice: number;
  private readonly maxDevices: number;

  constructor(options: LogBufferOptions = {}) {
    this.maxEntriesPerDevice = Math.max(1, options.maxEntriesPerDevice ?? 300);
    this.maxDevices = Math.max(1, options.maxDevices ?? 64);
  }

  public append(deviceId: string, entry: Record<string, unknown>): void {
    let list = this.logs.get(deviceId);
    if (!list) {
      if (this.logs.size >= this.maxDevices) {
        const oldestKey = this.logs.keys().next().value;
        if (oldestKey !== undefined) {
          this.logs.delete(oldestKey);
        }
      }
      list = [];
      this.logs.set(deviceId, list);
    }
    list.push(entry);
    if (list.length > this.maxEntriesPerDevice) {
      list.splice(0, list.length - this.maxEntriesPerDevice);
    }
  }

  public getRecent(deviceId: string, limit = 100): Record<string, unknown>[] {
    const list = this.logs.get(deviceId);
    if (!list || list.length === 0) return [];
    const safeLimit = Math.max(1, Math.min(Math.floor(limit), this.maxEntriesPerDevice));
    return list.slice(-safeLimit);
  }

  public deleteDevice(deviceId: string): void {
    this.logs.delete(deviceId);
  }

  public clear(): void {
    this.logs.clear();
  }

  public size(): number {
    return this.logs.size;
  }
}
