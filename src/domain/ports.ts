export interface TransportSocket {
  readonly isOpen: boolean;
  send(payload: string): void;
  close(code?: number, reason?: string): void;
  terminate(): void;
}

export interface HubLogger {
  info(msg: string): void;
  warn(msg: string): void;
}

export interface PersistedServerSettings {
  token?: string;
  enableHttps?: boolean;
  tlsCertPath?: string;
  tlsKeyPath?: string;
  enableMcp?: boolean;
}

export interface ConfigStore {
  read(): PersistedServerSettings;
  write(patch: Partial<PersistedServerSettings>): PersistedServerSettings;
}
