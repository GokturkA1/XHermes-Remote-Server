# XHermes Remote Server

[English](README.md) | [Türkçe](README.tr.md)

WebSocket/JSON-RPC (**XHMP v1**) hub, **React + Vite Web Studio**, `.xhermes` bundle packager CLI, and **MCP (Model Context Protocol)** server for [XHermes](https://github.com/GokturkA1/XHermes).

## Features

- **Hexagonal (Ports & Adapters) Backend**: Clean separation between pure domain services (`SessionRegistry`, `RpcRouter`, `LogBuffer`, `TokenService`, `BundlePacker`) and inbound/outbound adapters (Fastify HTTP, WebSocket XHMP Hub, MCP Streamable HTTP, CLI, JSON Config Store).
- **Canonical XHMP v1 Protocol Package**: Exported directly via `xhermes-remote-server/protocol` (TypeScript types + Zod schemas).
- **React + TypeScript Web Studio**: Real-time script editor, `.xhermes` bundle installer & options editor, `.so` ELF symbol inspector, target app manager (WebView, Frida Gadget, per-app `.so`, restart & force-stop), live colored logcat stream, Hermes REPL, QR pairing, and TR/EN localization.
- **Built-in MCP Server (`/mcp`)**: 27 Zod-validated tools for AI agents (Claude, Cursor, VS Code, Antigravity) covering scripts, bundles, libraries, ELF symbols, apps, Frida Gadget, logs, backups, and live Hermes REPL.
- **Zero-Dependency `.xhermes` Packager**: `xhermes-server pack <folder> [-o output.xhermes]` validates `manifest.json`, ELF magic headers, and symlink/path safety before creating the archive.

## Quick Start

```bash
npm install -g xhermes-remote-server
xhermes-server
```

Or run with `npx`:

```bash
npx xhermes-remote-server -p 8787 -t my-fixed-token --save-token
```

### Pack a `.xhermes` Bundle

```bash
xhermes-server pack ./my-module -o ./my-module.xhermes
```

## CLI Options

| Flag | Description |
|---|---|
| `-p, --port <number>` | HTTP/WS port (default: `8787` or `PORT`) |
| `-H, --host <address>` | Bind host (default: `0.0.0.0` or `HOST`) |
| `-t, --token <token>` | Auth token (min 6 chars, or `XHERMES_TOKEN`) |
| `--save-token` | Persist `--token` to config file |
| `-c, --config <path>` | Persistent JSON config path |
| `--https --cert <p> --key <p>` | Enable HTTPS/WSS TLS |
| `--no-mcp` / `--mcp` | Disable or enable `/mcp` endpoint |
| `--rpc-timeout <ms>` | Device RPC timeout (default: `60000`) |

## REST & WebSocket Endpoints

- `GET /` — React Web Studio
- `GET /api/v1/health` — Public health & connection counters
- `GET /api/v1/info` — Protocol metadata, endpoints & MCP tool count
- `GET /api/v1/devices` — Connected Android devices (`Authorization: Bearer <token>`)
- `POST /api/v1/settings/token` — Rotate & persist auth token (`Authorization: Bearer <token>`)
- `GET /mcp` / `POST /mcp` — MCP Streamable HTTP discovery & JSON-RPC 2.0
- `WS /ws/device`, `WS /ws/client`, `WS /ws` — XHMP v1 WebSocket endpoints

## MCP Client Configuration

```json
{
  "mcpServers": {
    "xhermes": {
      "url": "http://127.0.0.1:8787/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_XHERMES_TOKEN>"
      }
    }
  }
}
```

## Programmatic Node API

```ts
import { startXHermesServer } from 'xhermes-remote-server';
import type { XhmpMethodMap, DeviceSummary } from 'xhermes-remote-server/protocol';

const server = await startXHermesServer({ port: 8787, token: 'my-secret-token' });
```

## Development & Tests

```bash
npm run build         # Compile server (tsc) + React Web Studio (vite)
npm run typecheck:web # Typecheck Web Studio
npm test              # Run unit & integration test suites
```

## Security & Reverse Proxy Notes

- Always place the server behind TLS (`--https` or a TLS-terminating reverse proxy like Caddy/Nginx/Cloudflare Tunnel/ngrok) when exposed outside localhost.
- Token verification uses constant-time SHA-256 `crypto.timingSafeEqual`.
- Unauthenticated WebSocket connections are closed automatically after 10 seconds.

## License

GPL-3.0-or-later
