import { startXHermesServer } from './app/createServer';

export { createXHermesServer, startXHermesServer } from './app/createServer';
export * from './protocol';
export * from './domain/ports';
export * from './domain/tokenService';
export * from './domain/logBuffer';
export * from './domain/sessionRegistry';
export * from './domain/rpcRouter';
export * from './domain/bundlePacker';
export { HubManager } from './adapters/inbound/ws/xhmpHub';
export { handleMcpJsonRpc, MCP_PROTOCOL_VERSION, MCP_TOOLS } from './adapters/inbound/mcp/mcpHandler';
export {
  FileConfigStore,
  loadConfig,
  readPersistedSettings,
  resolveDefaultConfigPath,
  writePersistedSettings,
} from './adapters/outbound/fileConfigStore';
export type { ServerConfig } from './adapters/outbound/fileConfigStore';

if (require.main === module) {
  startXHermesServer().catch((err) => {
    console.error('Failed to start XHermes Remote Server:', err);
    process.exit(1);
  });
}
