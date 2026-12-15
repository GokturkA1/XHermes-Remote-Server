import type http from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer } from 'ws';
import type { HubManager } from './xhmpHub';

export function attachWebSocketUpgrade(
  httpServer: http.Server,
  hub: HubManager,
  enableHttps: boolean,
): WebSocketServer {
  const wss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false, // Prevents reverse-proxy (ngrok/Cloudflare) + OkHttp deflate 400 handshake issues
    maxPayload: 64 * 1024 * 1024, // 64 MB for .so & .xhermes binary uploads
  });

  httpServer.on('upgrade', (request: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    const scheme = enableHttps ? 'https' : 'http';
    const rawHost = String(request.headers.host || 'localhost').split(',')[0].trim();
    let pathname = '/';
    let queryToken: string | undefined;

    try {
      const url = new URL(request.url || '/', `${scheme}://${rawHost || 'localhost'}`);
      pathname = url.pathname.replace(/\/+$/, '') || '/';
      queryToken = url.searchParams.get('token') ?? undefined;
    } catch {
      const rawPath = String(request.url || '/').split('?')[0];
      pathname = rawPath.replace(/\/+$/, '') || '/';
    }

    let expectedRole: 'device' | 'client' | undefined;
    if (pathname === '/ws/device') {
      expectedRole = 'device';
    } else if (pathname === '/ws/client') {
      expectedRole = 'client';
    } else if (pathname !== '/ws') {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      hub.handleConnection(ws, expectedRole, queryToken);
    });
  });

  return wss;
}
