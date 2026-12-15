export interface McpToolDefinition {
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
    description: 'Get XHermes module activation status, APK version, daemon status, and framework info from a connected device.',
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
    description: 'Toggle a boolean option on a target application configuration.',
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
    name: 'xhermes_force_stop_app',
    description: 'Force-stop a target Android application package without relaunching it.',
    inputSchema: {
      type: 'object',
      required: ['packageName'],
      properties: {
        deviceId: { type: 'string' },
        packageName: { type: 'string', description: 'Android package name to force-stop' },
      },
    },
  },
  {
    name: 'xhermes_get_frida_status',
    description: 'Get Frida Gadget installation status and configured target packages on the connected device.',
    inputSchema: {
      type: 'object',
      properties: {
        deviceId: { type: 'string' },
      },
    },
  },
  {
    name: 'xhermes_configure_frida',
    description: 'Configure Frida Gadget settings for a specific target Android package.',
    inputSchema: {
      type: 'object',
      required: ['packageName', 'config'],
      properties: {
        deviceId: { type: 'string' },
        packageName: { type: 'string' },
        config: {
          type: 'object',
          required: ['enabled'],
          properties: {
            enabled: { type: 'boolean' },
            libraryId: { type: 'string' },
            mode: { type: 'string', enum: ['listen', 'script', 'connect'] },
            host: { type: 'string' },
            port: { type: 'number' },
            onLoad: { type: 'string', enum: ['resume', 'wait'] },
          },
        },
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
