# XHermes-Remote-Server (v1.4.1)

**XHermes** Android uygulaması ile **XHermes-VSCode** uzantısı, tarayıcı tabanlı **Web Studio** ve **MCP (Model Context Protocol)** AI istemcileri arasında köprü kuran, **XHMP v1 (JSON-RPC 2.0 over WebSocket + REST + MCP)** tabanlı uzak yönetim sunucusu.

---

## 📌 Özellikler

- **Relay / Hub Mimarisi**:
  - Android cihaz sunucuya dışa doğru WebSocket bağlantısı açar (`/ws/device`); telefonda port açmaya gerek kalmadan yerel ağda veya uzak sunucuda çalışır.
  - Masaüstü istemciler (VS Code, Web Studio) `/ws/client` üzerinden bağlanarak cihazlara RPC çağrıları yönlendirir ve canlı olay bildirimleri alır.
- **Gelişmiş Web Studio & Renkli JS Kod Editörü**:
  - Sözdizimi renklendirmeli, satır numaralı, `Tab` girintili, `Ctrl+S` kısayollu ve hızlı FFI şablon düğmeli çevrimdışı JavaScript editörü.
  - Betik oluşturma/düzenleme/silme, hedef uygulama ayarlarını canlı açıp kapatma, `.so` kütüphanesi yükleme/yönetme, **Modüller (Bundle Paketleri)** sekmesinden `.zip`/`.xhermes` paket yükleme/aktif-pasif/silme ve canlı olay günlüğü.
- **Sabit Auth Token Yönetimi**:
  - `XHERMES_TOKEN` ortam değişkeniyle veya Web Studio içindeki **Ayarlar & MCP** penceresinden (`POST /api/v1/settings/token`) `xhermes-server.config.json` dosyasına kalıcı sabit token tanımlanabilir.
- **Opsiyonel HTTPS & WSS (TLS) Desteği (Varsayılan Kapalı)**:
  - `ENABLE_HTTPS=true`, `TLS_CERT_PATH` ve `TLS_KEY_PATH` ayarlandığında sunucu otomatik olarak **HTTPS** ve **WSS** modunda başlar.
- **Yerleşik MCP (Model Context Protocol) Sunucusu (`/mcp`)**:
  - `ENABLE_MCP=true` (varsayılan açık) ile `POST /mcp` (Streamable HTTP JSON-RPC 2.0, Bearer token korumalı) üzerinden AI istemcilerine 15 hazır araç sunar (`xhermes_list_devices`, `xhermes_list_scripts`, `xhermes_get_script`, `xhermes_upsert_script`, `xhermes_delete_script`, `xhermes_list_configs`, `xhermes_toggle_config`, `xhermes_list_libraries`, `xhermes_upload_library`, `xhermes_list_bundles`, `xhermes_install_bundle`, `xhermes_toggle_bundle`, `xhermes_delete_bundle`, `xhermes_list_apps`, `xhermes_get_status`).
- **XHMP v1 Protokolü & 64 MB Payload**:
  - İsim uzaylı RPC yönlendirme (`devices.*`, `scripts.*`, `configs.*`, `libs.*`, `bundles.*`, `apps.*`, `status.read`) ve büyük `.so` / `.zip` paketleri için 64 MB WebSocket limiti.

---

## 🚀 Kurulum ve Çalıştırma

### Gereksinimler
- Node.js `v20+` (önerilen: `v22+`)

### Global CLI Paketi ile (Önerilen)
```bash
npm install -g xhermes-remote-server

# Sunucuyu başlat
xhermes-server
# veya
xhermes-remote-server --port 8787 --token my-secret-token --save-token
```

Kurulum yapmadan doğrudan `npx` ile de çalıştırabilirsiniz:
```bash
npx xhermes-remote-server
```

### CLI Parametreleri
| Parametre | Açıklama |
| :--- | :--- |
| `-p, --port <port>` | HTTP/WS portu (varsayılan: `8787`) |
| `-H, --host <host>` | Dinlenecek ağ arayüzü (varsayılan: `0.0.0.0`) |
| `-t, --token <token>` | Cihaz, Web Studio, VS Code ve MCP erişim token'ı |
| `--save-token` | `--token` ile verilen sabit token'ı ayar dosyasına kalıcı yazar |
| `-c, --config <path>` | Kalıcı ayar JSON dosyası yolu (varsayılan: `~/.xhermes/server.config.json`) |
| `--https --cert <p> --key <p>` | Opsiyonel HTTPS / WSS TLS modunu etkinleştirir |
| `--no-mcp` | Yerleşik `/mcp` ucunu kapatır |
| `--rpc-timeout <ms>` | Cihaz RPC zaman aşımı (varsayılan: `60000`) |
| `-v, --version` / `-h, --help` | Sürüm / yardım çıktısı |

### Kaynak Koddan Çalıştırma
```bash
npm install
npm run dev
```

Üretim derlemesi için:
```bash
npm run build
npm start
```

Sunucu ilk açılışta `XHERMES_TOKEN` ortam değişkeni verilmemişse otomatik olarak güvenli bir rastgele token üretir ve konsola yazar.

### Ortam Değişkenleri (`.env.example`)
| Değişken | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `PORT` | `8787` | HTTP & WebSocket portu |
| `HOST` | `0.0.0.0` | Dinlenecek ağ arayüzü |
| `XHERMES_TOKEN` | *(otomatik)* | Cihaz ve istemci kimlik doğrulama token'ı |
| `RPC_TIMEOUT_MS` | `60000` | Cihaz RPC yönlendirme zaman aşımı (ms) |

> **USB ile Kolay Bağlantı İpucu:** Yerel ağda güvenlik duvarı engeli yaşıyorsanız telefon USB ile bağlıyken `adb reverse tcp:8787 tcp:8787` çalıştırıp XHermes uygulamasında sunucu adresi olarak `ws://127.0.0.1:8787` kullanabilirsiniz.

---

## 🧪 Testler

```bash
npm test
```

## 🔗 İlgili Depolar
- [XHermes (Android Xposed Modülü)](https://github.com/GokturkA1/XHermes)
- [XHermes-VSCode (VS Code Uzantısı)](https://github.com/GokturkA1/XHermes-VSCode)
