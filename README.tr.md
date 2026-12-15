# XHermes Remote Server

[English](README.md) | [Türkçe](README.tr.md)

[XHermes](https://github.com/GokturkA1/XHermes) için WebSocket/JSON-RPC (**XHMP v1**) merkezi, **React + Vite Web Studio**, `.xhermes` paketleyici CLI ve **MCP (Model Context Protocol)** sunucusu.

## Özellikler

- **Hexagonal (Ports & Adapters) Mimari**: Saf domain servisleri (`SessionRegistry`, `RpcRouter`, `LogBuffer`, `TokenService`, `BundlePacker`) ile giriş/çıkış adaptörleri (Fastify HTTP, WebSocket XHMP Hub, MCP Streamable HTTP, CLI, JSON Config Store) tamamen ayrıştırılmıştır.
- **Kanonik XHMP v1 Protokol Tiplemesi**: `xhermes-remote-server/protocol` altından doğrudan TypeScript tipleri ve Zod şemaları dışa aktarılır.
- **React + TypeScript Web Studio**: Canlı betik editörü, `.xhermes` modül kurulum ve ayar arayüzü, `.so` ELF sembol inceleyici, hedef uygulama yöneticisi (WebView, Frida Gadget, uygulama bazlı `.so`, yeniden başlatma & zorla durdurma), renkli canlı logcat akışı, Hermes REPL, QR eşleştirme ve TR/EN dil desteği.
- **Dahili MCP Sunucusu (`/mcp`)**: Yapay zeka ajanları için Zod doğrulamalı 27 MCP aracı.
- **Sıfır Bağımlılıklı `.xhermes` Paketleyici**: `xhermes-server pack <klasör> [-o çıktı.xhermes]` ile manifest, ELF başlık ve symlink güvenlik doğrulaması.

## Hızlı Başlangıç

```bash
npm install -g xhermes-remote-server
xhermes-server -p 8787 -t benim-sabit-tokenim --save-token
```

## Geliştirme & Testler

```bash
npm run build         # Sunucu (tsc) + React Web Studio (vite) derlemesi
npm run typecheck:web # Web Studio tip kontrolü
npm test              # Birim ve entegrasyon testleri
```

## Lisans

GPL-3.0-or-later
