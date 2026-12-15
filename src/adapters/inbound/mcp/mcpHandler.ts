import crypto from 'node:crypto';
import { z } from 'zod';
import { XHMP_SERVER_VERSION } from '../../../protocol';
import type { HubManager } from '../ws/xhmpHub';
import { MCP_PROTOCOL_VERSION, MCP_TOOLS } from './toolDefinitions';

export { MCP_PROTOCOL_VERSION, MCP_TOOLS };

const OptionalDeviceId = z.object({
  deviceId: z.string().min(1).optional(),
});

const ToggleFieldEnum = z.enum([
  'enabled',
  'preScriptEnabled',
  'postScriptEnabled',
  'blockOriginalBundle',
  'injectWebView',
  'enableWebViewDebugging',
  'hollowProcess',
  'dynamicLibrariesEnabled',
]);

const ToolArgSchemas = {
  xhermes_list_devices: z.object({}),
  xhermes_get_status: OptionalDeviceId,
  xhermes_list_scripts: OptionalDeviceId,
  xhermes_get_script: OptionalDeviceId.extend({ id: z.string().min(1) }),
  xhermes_upsert_script: OptionalDeviceId.extend({
    id: z.string().min(1).optional(),
    name: z.string().min(1),
    type: z.enum(['pre', 'post']),
    code: z.string(),
  }),
  xhermes_delete_script: OptionalDeviceId.extend({ id: z.string().min(1) }),
  xhermes_list_configs: OptionalDeviceId,
  xhermes_toggle_config: OptionalDeviceId.extend({
    id: z.string().min(1),
    field: ToggleFieldEnum,
    value: z.boolean(),
  }),
  xhermes_list_libraries: OptionalDeviceId,
  xhermes_list_library_symbols: OptionalDeviceId.extend({ fileName: z.string().min(1) }),
  xhermes_upload_library: OptionalDeviceId.extend({
    name: z.string().min(1).optional(),
    fileName: z.string().min(1),
    abi: z.enum(['any', 'arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86']).default('any'),
    loadStage: z.enum(['early', 'before_bundle', 'after_bundle']).default('before_bundle'),
    hermesExportHint: z.string().optional(),
    base64Data: z.string().min(1),
  }),
  xhermes_list_apps: OptionalDeviceId,
  xhermes_list_bundles: OptionalDeviceId,
  xhermes_install_bundle: OptionalDeviceId.extend({ base64Data: z.string().min(1) }),
  xhermes_toggle_bundle: OptionalDeviceId.extend({ id: z.string().min(1), enabled: z.boolean() }),
  xhermes_set_bundle_options: OptionalDeviceId.extend({
    id: z.string().min(1),
    optionValues: z.record(z.unknown()),
  }),
  xhermes_delete_bundle: OptionalDeviceId.extend({ id: z.string().min(1) }),
  xhermes_restart_app: OptionalDeviceId.extend({ packageName: z.string().min(1) }),
  xhermes_force_stop_app: OptionalDeviceId.extend({ packageName: z.string().min(1) }),
  xhermes_get_frida_status: OptionalDeviceId,
  xhermes_configure_frida: OptionalDeviceId.extend({
    packageName: z.string().min(1),
    config: z.object({
      enabled: z.boolean(),
      libraryId: z.string().optional(),
      mode: z.enum(['listen', 'script', 'connect']).optional(),
      host: z.string().optional(),
      port: z.number().int().min(1).max(65535).optional(),
      onLoad: z.enum(['resume', 'wait']).optional(),
    }),
  }),
  xhermes_start_log_stream: OptionalDeviceId.extend({
    packageFilter: z.string().optional(),
  }),
  xhermes_stop_log_stream: OptionalDeviceId,
  xhermes_get_logs: OptionalDeviceId.extend({
    limit: z.number().int().min(1).max(300).default(100),
  }),
  xhermes_export_backup: OptionalDeviceId,
  xhermes_import_backup: OptionalDeviceId.extend({
    backup: z.record(z.unknown()),
  }),
  xhermes_eval: OptionalDeviceId.extend({
    packageName: z.string().min(1),
    code: z.string().min(1),
    timeoutMs: z.number().int().min(500).max(120_000).default(10_000),
  }),
} as const;

function parseArgs<K extends keyof typeof ToolArgSchemas>(
  toolName: K,
  rawArgs: Record<string, unknown>,
): z.infer<(typeof ToolArgSchemas)[K]> {
  const result = ToolArgSchemas[toolName].safeParse(rawArgs);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new Error(`Invalid arguments for '${toolName}': ${details}`);
  }
  return result.data as z.infer<(typeof ToolArgSchemas)[K]>;
}

export async function handleMcpJsonRpc(
  hub: HubManager,
  body: unknown,
): Promise<Record<string, unknown> | null> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 MCP request' },
    };
  }
  const req = body as Record<string, unknown>;
  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
    return {
      jsonrpc: '2.0',
      id: req.id ?? null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 MCP request' },
    };
  }

  const id = req.id ?? null;
  const method = req.method;
  const params =
    req.params && typeof req.params === 'object' && !Array.isArray(req.params)
      ? (req.params as Record<string, unknown>)
      : {};

  if (method.startsWith('notifications/')) {
    return null;
  }

  try {
    switch (method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
            },
            serverInfo: {
              name: 'xhermes-remote-server',
              version: XHMP_SERVER_VERSION,
            },
          },
        };

      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };

      case 'tools/list':
        return {
          jsonrpc: '2.0',
          id,
          result: { tools: MCP_TOOLS },
        };

      case 'tools/call': {
        const toolName = typeof params.name === 'string' ? params.name : '';
        const args =
          params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
            ? (params.arguments as Record<string, unknown>)
            : {};
        const toolResult = await executeMcpTool(hub, toolName, args);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(toolResult, null, 2),
              },
            ],
            isError: false,
          },
        };
      }

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unsupported MCP method: ${method}` },
        };
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (method === 'tools/call') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Error: ${message}` }],
          isError: true,
        },
      };
    }
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: message || 'Internal MCP error' },
    };
  }
}

async function executeMcpTool(
  hub: HubManager,
  toolName: string,
  rawArgs: Record<string, unknown>,
): Promise<unknown> {
  switch (toolName) {
    case 'xhermes_list_devices': {
      parseArgs('xhermes_list_devices', rawArgs);
      return { devices: hub.listDevices() };
    }
    case 'xhermes_get_status': {
      const a = parseArgs('xhermes_get_status', rawArgs);
      return hub.invokeDevice(a.deviceId, 'status.read');
    }
    case 'xhermes_list_scripts': {
      const a = parseArgs('xhermes_list_scripts', rawArgs);
      return hub.invokeDevice(a.deviceId, 'scripts.list');
    }
    case 'xhermes_get_script': {
      const a = parseArgs('xhermes_get_script', rawArgs);
      return hub.invokeDevice(a.deviceId, 'scripts.get', { id: a.id });
    }
    case 'xhermes_upsert_script': {
      const a = parseArgs('xhermes_upsert_script', rawArgs);
      const id = a.id ?? `script-mcp-${crypto.randomUUID().slice(0, 8)}`;
      return hub.invokeDevice(a.deviceId, 'scripts.upsert', {
        script: { id, name: a.name, type: a.type, code: a.code },
      });
    }
    case 'xhermes_delete_script': {
      const a = parseArgs('xhermes_delete_script', rawArgs);
      return hub.invokeDevice(a.deviceId, 'scripts.delete', { id: a.id });
    }
    case 'xhermes_list_configs': {
      const a = parseArgs('xhermes_list_configs', rawArgs);
      return hub.invokeDevice(a.deviceId, 'configs.list');
    }
    case 'xhermes_toggle_config': {
      const a = parseArgs('xhermes_toggle_config', rawArgs);
      return hub.invokeDevice(a.deviceId, 'configs.toggle', {
        id: a.id,
        field: a.field,
        value: a.value,
      });
    }
    case 'xhermes_list_libraries': {
      const a = parseArgs('xhermes_list_libraries', rawArgs);
      return hub.invokeDevice(a.deviceId, 'libs.list');
    }
    case 'xhermes_list_library_symbols': {
      const a = parseArgs('xhermes_list_library_symbols', rawArgs);
      return hub.invokeDevice(a.deviceId, 'libs.symbols', { fileName: a.fileName });
    }
    case 'xhermes_upload_library': {
      const a = parseArgs('xhermes_upload_library', rawArgs);
      const id = `lib-mcp-${crypto.randomUUID().slice(0, 8)}`;
      return hub.invokeDevice(a.deviceId, 'libs.upload', {
        lib: {
          id,
          name: a.name ?? a.fileName,
          fileName: a.fileName,
          abi: a.abi,
          loadStage: a.loadStage,
          enabled: true,
          hermesExportHint: a.hermesExportHint,
        },
        base64Data: a.base64Data,
      });
    }
    case 'xhermes_list_apps': {
      const a = parseArgs('xhermes_list_apps', rawArgs);
      return hub.invokeDevice(a.deviceId, 'apps.list');
    }
    case 'xhermes_list_bundles': {
      const a = parseArgs('xhermes_list_bundles', rawArgs);
      return hub.invokeDevice(a.deviceId, 'bundles.list');
    }
    case 'xhermes_install_bundle': {
      const a = parseArgs('xhermes_install_bundle', rawArgs);
      return hub.invokeDevice(a.deviceId, 'bundles.install', { base64Data: a.base64Data });
    }
    case 'xhermes_toggle_bundle': {
      const a = parseArgs('xhermes_toggle_bundle', rawArgs);
      return hub.invokeDevice(a.deviceId, 'bundles.toggle', { id: a.id, enabled: a.enabled });
    }
    case 'xhermes_set_bundle_options': {
      const a = parseArgs('xhermes_set_bundle_options', rawArgs);
      return hub.invokeDevice(a.deviceId, 'bundles.setOptions', {
        id: a.id,
        optionValues: a.optionValues,
      });
    }
    case 'xhermes_delete_bundle': {
      const a = parseArgs('xhermes_delete_bundle', rawArgs);
      return hub.invokeDevice(a.deviceId, 'bundles.delete', { id: a.id });
    }
    case 'xhermes_restart_app': {
      const a = parseArgs('xhermes_restart_app', rawArgs);
      return hub.invokeDevice(a.deviceId, 'apps.restart', { packageName: a.packageName });
    }
    case 'xhermes_force_stop_app': {
      const a = parseArgs('xhermes_force_stop_app', rawArgs);
      return hub.invokeDevice(a.deviceId, 'apps.forceStop', { packageName: a.packageName });
    }
    case 'xhermes_get_frida_status': {
      const a = parseArgs('xhermes_get_frida_status', rawArgs);
      return hub.invokeDevice(a.deviceId, 'frida.status');
    }
    case 'xhermes_configure_frida': {
      const a = parseArgs('xhermes_configure_frida', rawArgs);
      return hub.invokeDevice(a.deviceId, 'frida.configure', {
        packageName: a.packageName,
        config: a.config,
      });
    }
    case 'xhermes_start_log_stream': {
      const a = parseArgs('xhermes_start_log_stream', rawArgs);
      return hub.invokeDevice(a.deviceId, 'logs.start', {
        packageFilter: a.packageFilter,
      });
    }
    case 'xhermes_stop_log_stream': {
      const a = parseArgs('xhermes_stop_log_stream', rawArgs);
      return hub.invokeDevice(a.deviceId, 'logs.stop');
    }
    case 'xhermes_get_logs': {
      const a = parseArgs('xhermes_get_logs', rawArgs);
      const cached = hub.getCachedLogs(a.deviceId, a.limit);
      if (cached.length > 0) return { source: 'hub_cache', logs: cached };
      return hub.invokeDevice(a.deviceId, 'logs.recent', { limit: a.limit });
    }
    case 'xhermes_export_backup': {
      const a = parseArgs('xhermes_export_backup', rawArgs);
      return hub.invokeDevice(a.deviceId, 'backup.export');
    }
    case 'xhermes_import_backup': {
      const a = parseArgs('xhermes_import_backup', rawArgs);
      return hub.invokeDevice(a.deviceId, 'backup.import', { backup: a.backup });
    }
    case 'xhermes_eval': {
      const a = parseArgs('xhermes_eval', rawArgs);
      return hub.invokeDevice(a.deviceId, 'repl.eval', {
        packageName: a.packageName,
        code: a.code,
        timeoutMs: a.timeoutMs,
      });
    }
    default:
      throw new Error(`Unknown MCP tool: ${toolName}`);
  }
}
