import { HubManager } from '../hub/hubManager';
import { XHMP_SERVER_VERSION } from '../protocol/xhmp';

interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_PROTOCOL_VERSION = '2024-11-05';

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'xhermes_list_devices',
    description: 'List all Android devices currently connected to XHermes-Remote-Server.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'xhermes_get_status',
    description: 'Get XHermes module activation status, APK version, and framework info from a connected device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string', description: 'Optional deviceId if multiple devices are connected.' },
      },
    },
  },
  {
    name: 'xhermes_list_scripts',
    description: 'List all Pre and Post JavaScript scripts stored on a connected XHermes device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_get_script',
    description: 'Fetch the full source code of a specific script by ID from a connected device.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        deviceId: { type: 'string' },
        id: { type: 'string', description: 'Script ID' },
      },
    },
  },
  {
    name: 'xhermes_upsert_script',
    description: 'Create or update a Pre/Post JavaScript script on the connected XHermes device.',
    inputSchema: {
      type: 'object',
      required: ['name', 'type', 'code'],
      properties: {
        deviceId: { type: 'string' },
        id: { type: 'string', description: 'Optional script ID (auto-generated if omitted).' },
        name: { type: 'string' },
        type: { type: 'string', enum: ['pre', 'post'] },
        code: { type: 'string', description: 'JavaScript source code' },
      },
    },
  },
  {
    name: 'xhermes_delete_script',
    description: 'Delete a custom script from the connected XHermes device.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        deviceId: { type: 'string' },
        id: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_list_configs',
    description: 'List all target application hook configurations on the connected device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_toggle_config',
    description: 'Toggle a boolean option on a target application configuration (enabled, blockOriginalBundle, injectWebView, hollowProcess, dynamicLibrariesEnabled).',
    inputSchema: {
      type: 'object',
      required: ['id', 'field', 'value'],
      properties: {
        deviceId: { type: 'string' },
        id: { type: 'string', description: 'PackageConfig ID' },
        field: {
          type: 'string',
          enum: [
            'enabled',
            'preScriptEnabled',
            'postScriptEnabled',
            'blockOriginalBundle',
            'injectWebView',
            'enableWebViewDebugging',
            'hollowProcess',
            'dynamicLibrariesEnabled',
          ],
        },
        value: { type: 'boolean' },
      },
    },
  },
  {
    name: 'xhermes_list_libraries',
    description: 'List all Dynamic Libraries (.so) stored on the connected XHermes device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_list_library_symbols',
    description: 'List ELF exported symbols (.dynsym functions & objects) of a stored .so library on the connected device.',
    inputSchema: {
      type: 'object',
      required: ['fileName'],
      properties: {
        deviceId: { type: 'string' },
        fileName: { type: 'string', description: 'Stored library filename (e.g. libsum.so)' },
      },
    },
  },
  {
    name: 'xhermes_upload_library',
    description: 'Upload a base64-encoded .so dynamic library to the connected XHermes device.',
    inputSchema: {
      type: 'object',
      required: ['fileName', 'base64Data'],
      properties: {
        deviceId: { type: 'string' },
        name: { type: 'string', description: 'Optional display name' },
        fileName: { type: 'string', description: 'Library filename (e.g. libsum.so)' },
        abi: { type: 'string', enum: ['any', 'arm64-v8a', 'armeabi-v7a', 'x86_64', 'x86'] },
        loadStage: { type: 'string', enum: ['early', 'before_bundle', 'after_bundle'] },
        hermesExportHint: { type: 'string' },
        base64Data: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_list_apps',
    description: 'List installed apps (including React Native detection flags) on the connected device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_list_bundles',
    description: 'List all installed XHermes bundle modules (.zip/.xhermes) on the connected device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_install_bundle',
    description: 'Install or update an XHermes bundle (.zip/.xhermes) from base64-encoded ZIP bytes onto the connected device.',
    inputSchema: {
      type: 'object',
      required: ['base64Data'],
      properties: {
        deviceId: { type: 'string' },
        base64Data: { type: 'string', description: 'Base64-encoded .zip or .xhermes bundle archive' },
      },
    },
  },
  {
    name: 'xhermes_toggle_bundle',
    description: 'Enable or disable an installed XHermes bundle module on the connected device.',
    inputSchema: {
      type: 'object',
      required: ['id', 'enabled'],
      properties: {
        deviceId: { type: 'string' },
        id: { type: 'string', description: 'Bundle ID from manifest.json' },
        enabled: { type: 'boolean' },
      },
    },
  },
  {
    name: 'xhermes_set_bundle_options',
    description: 'Update user-configurable options (manifest.options) for an installed XHermes bundle module.',
    inputSchema: {
      type: 'object',
      required: ['id', 'optionValues'],
      properties: {
        deviceId: { type: 'string' },
        id: { type: 'string', description: 'Bundle ID from manifest.json' },
        optionValues: { type: 'object', description: 'Key-value map of option values' },
      },
    },
  },
  {
    name: 'xhermes_delete_bundle',
    description: 'Uninstall an XHermes bundle module and remove its extracted libraries from the connected device.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        deviceId: { type: 'string' },
        id: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_restart_app',
    description: 'Force-stop and relaunch a target Android application package on the connected device.',
    inputSchema: {
      type: 'object',
      required: ['packageName'],
      properties: {
        deviceId: { type: 'string' },
        packageName: { type: 'string', description: 'Android package name to restart' },
      },
    },
  },
  {
    name: 'xhermes_start_log_stream',
    description: 'Start live XHermes/FFI/ReactNativeJS logcat streaming on the connected Android device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
        packageFilter: { type: 'string', description: 'Optional keyword/package filter' },
      },
    },
  },
  {
    name: 'xhermes_stop_log_stream',
    description: 'Stop live logcat streaming on the connected Android device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_get_logs',
    description: 'Retrieve recent XHermes/FFI/ReactNativeJS live log entries from the hub cache or device buffer.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
        limit: { type: 'number', description: 'Max number of recent log entries (default 100)' },
      },
    },
  },
  {
    name: 'xhermes_export_backup',
    description: 'Export all target app configs, custom scripts, and library metadata as a JSON backup from the device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_import_backup',
    description: 'Restore target app configs and custom scripts from a JSON backup object onto the device.',
    inputSchema: {
      type: 'object',
      required: ['backup'],
      properties: {
        deviceId: { type: 'string' },
        backup: { type: 'object', description: 'Backup JSON object containing configs and scripts arrays' },
      },
    },
  },
  {
    name: 'xhermes_eval',
    description: 'Evaluate a JavaScript expression live inside a running hooked target app Hermes runtime (Live REPL).',
    inputSchema: {
      type: 'object',
      required: ['packageName', 'code'],
      properties: {
        deviceId: { type: 'string' },
        packageName: { type: 'string', description: 'Running hooked target Android package name' },
        code: { type: 'string', description: 'JavaScript expression or code to evaluate in Hermes' },
        timeoutMs: { type: 'number', description: 'Optional timeout in milliseconds (default 10000)' },
      },
    },
  },
];

export async function handleMcpJsonRpc(hub: HubManager, body: any): Promise<Record<string, unknown> | null> {
  if (!body || typeof body !== 'object' || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return {
      jsonrpc: '2.0',
      id: body?.id ?? null,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 MCP request' },
    };
  }

  const id = body.id ?? null;
  const method = body.method as string;
  const params = (body.params && typeof body.params === 'object') ? body.params : {};

  // Notifications without id do not require a JSON-RPC response body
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
        const toolName = String(params.name || '');
        const args = (params.arguments && typeof params.arguments === 'object') ? params.arguments : {};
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
  } catch (err: any) {
    if (method === 'tools/call') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Error: ${err?.message || String(err)}` }],
          isError: true,
        },
      };
    }
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err?.message || 'Internal MCP error' },
    };
  }
}

async function executeMcpTool(hub: HubManager, toolName: string, args: Record<string, any>): Promise<unknown> {
  const deviceId = typeof args.deviceId === 'string' ? args.deviceId : undefined;

  switch (toolName) {
    case 'xhermes_list_devices':
      return { devices: hub.listDevices() };
    case 'xhermes_get_status':
      return hub.invokeDevice(deviceId, 'status.read');
    case 'xhermes_list_scripts':
      return hub.invokeDevice(deviceId, 'scripts.list');
    case 'xhermes_get_script':
      return hub.invokeDevice(deviceId, 'scripts.get', { id: String(args.id) });
    case 'xhermes_upsert_script': {
      const id =
        typeof args.id === 'string' && args.id.trim().length > 0
          ? args.id.trim()
          : `script-mcp-${Math.random().toString(36).substring(2, 9)}`;
      return hub.invokeDevice(deviceId, 'scripts.upsert', {
        script: {
          id,
          name: String(args.name),
          type: args.type === 'post' ? 'post' : 'pre',
          code: String(args.code ?? ''),
        },
      });
    }
    case 'xhermes_delete_script':
      return hub.invokeDevice(deviceId, 'scripts.delete', { id: String(args.id) });
    case 'xhermes_list_configs':
      return hub.invokeDevice(deviceId, 'configs.list');
    case 'xhermes_toggle_config':
      return hub.invokeDevice(deviceId, 'configs.toggle', {
        id: String(args.id),
        field: String(args.field),
        value: Boolean(args.value),
      });
    case 'xhermes_list_libraries':
      return hub.invokeDevice(deviceId, 'libs.list');
    case 'xhermes_list_library_symbols':
      return hub.invokeDevice(deviceId, 'libs.symbols', { fileName: String(args.fileName) });
    case 'xhermes_upload_library': {
      const fileName = String(args.fileName);
      const id = `lib-mcp-${Math.random().toString(36).substring(2, 9)}`;
      return hub.invokeDevice(deviceId, 'libs.upload', {
        lib: {
          id,
          name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : fileName,
          fileName,
          abi: args.abi || 'any',
          loadStage: args.loadStage || 'before_bundle',
          enabled: true,
          hermesExportHint: args.hermesExportHint || undefined,
        },
        base64Data: String(args.base64Data),
      });
    }
    case 'xhermes_list_apps':
      return hub.invokeDevice(deviceId, 'apps.list');
    case 'xhermes_list_bundles':
      return hub.invokeDevice(deviceId, 'bundles.list');
    case 'xhermes_install_bundle':
      return hub.invokeDevice(deviceId, 'bundles.install', { base64Data: String(args.base64Data) });
    case 'xhermes_toggle_bundle':
      return hub.invokeDevice(deviceId, 'bundles.toggle', { id: String(args.id), enabled: Boolean(args.enabled) });
    case 'xhermes_set_bundle_options':
      return hub.invokeDevice(deviceId, 'bundles.setOptions', {
        id: String(args.id),
        optionValues: args.optionValues && typeof args.optionValues === 'object' ? args.optionValues : {},
      });
    case 'xhermes_delete_bundle':
      return hub.invokeDevice(deviceId, 'bundles.delete', { id: String(args.id) });
    case 'xhermes_restart_app':
      return hub.invokeDevice(deviceId, 'apps.restart', { packageName: String(args.packageName) });
    case 'xhermes_start_log_stream':
      return hub.invokeDevice(deviceId, 'logs.start', {
        packageFilter: typeof args.packageFilter === 'string' ? args.packageFilter : undefined,
      });
    case 'xhermes_stop_log_stream':
      return hub.invokeDevice(deviceId, 'logs.stop');
    case 'xhermes_get_logs': {
      const limit = typeof args.limit === 'number' ? args.limit : 100;
      const cached = hub.getCachedLogs(deviceId, limit);
      if (cached.length > 0) return { source: 'hub_cache', logs: cached };
      return hub.invokeDevice(deviceId, 'logs.recent', { limit });
    }
    case 'xhermes_export_backup':
      return hub.invokeDevice(deviceId, 'backup.export');
    case 'xhermes_import_backup':
      return hub.invokeDevice(deviceId, 'backup.import', { backup: args.backup });
    case 'xhermes_eval':
      return hub.invokeDevice(deviceId, 'repl.eval', {
        packageName: String(args.packageName),
        code: String(args.code),
        timeoutMs: typeof args.timeoutMs === 'number' ? args.timeoutMs : 10000,
      });
    default:
      throw new Error(`Unknown MCP tool: ${toolName}`);
  }
}
