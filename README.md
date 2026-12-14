# XHermes-Remote-Server (v1.9.1)

**XHermes** Android uygulaması ile **XHermes-VSCode** uzantısı, tarayıcı tabanlı **Web Studio** ve **MCP (Model Context Protocol)** AI istemcileri arasında köprü kuran, **XHMP v1 (JSON-RPC 2.0 over WebSocket + REST + MCP)** tabanlı uzak yönetim sunucusu.

---

## 📌 Özellikler

- **Relay / Hub Mimarisi**:
  - Android cihaz sunucuya dışa doğru WebSocket bağlantısı açar (`/ws/device`); telefonda port açmaya gerek kalmadan yerel ağda veya uzak sunucuda çalışır.
  - Masaüstü istemciler (VS Code, Web Studio) `/ws/client` üzerinden bağlanarak cihazlara RPC çağrıları yönlendirir ve canlı olay bildirimleri alır.
- **Gelişmiş Web Studio, Bağlamsal Detay Ekranları & Renkli JS Kod Editörü**:
  - Sözdizimi renklendirmeli, hizalı satır numaralı, `Tab` girintili, `Ctrl+S`, **Kaydet & ↻ (Hedefi Yeniden Başlat)** ve hızlı FFI şablon düğmeli çevrimdışı JavaScript editörü (yalnızca bir betik seçildiğinde açılır).
  - **Modül Detay Ekranı**: Bir `.xhermes`/`.zip` modülüne tıklandığında metadata, hedef ayarları, modül seçenekleri (`manifest.json` `options` formu), gömülü `.so` listesi, Pre/Post betik önizlemeleri ve **↻ Hedef Uygulamayı Yeniden Başlat** kontrolünü gösterir.
  - **`.so` Kütüphane & ELF Sembol Ekranı**: Bir `.so` kütüphanesine tıklandığında cihazdan çekilen `.dynsym` dışa aktarılan sembolleri aratır ve tek tıkla `globalThis.__XHermes.bind(...)` kopyalar.
  - **Cihaz Uygulamaları Ekranı (`Uyg.`)**: Telefondaki yüklü uygulamaları (RN filtresi, arama, tek tıkla ekle/aç/kapat, **Frida Gadget Hazır Modu** yapılandırması ve **↻ Yeniden Başlat**) listeler ve tüm hedef ayarlarını yönetir.
  - **QR Kod ile Hızlı Eşleştirme (`xhermes://pair`)**: Ayarlar modalında sunucu adresi (yerel IP veya ngrok) + aktif Auth Token bilgisini içeren çevrimdışı SVG QR kodu üretir; XHermes Android uygulamasından tek dokunuşla taranarak bağlanılabilir.
  - **Canlı Cihaz Logları, Hermes REPL & Yedekleme**: Alt konsol çekmecesinden cihaz logcat akışını başlatıp durdurabilir (`XHermes / JS / FFI / Hata` filtreli + `.log` dışa aktarma), **Canlı Hermes REPL** girdi çubuğundan çalışan hedef uygulamada anlık JS çalıştırabilir ve Ayarlar penceresinden tek tıkla **Yedek İndir / Yedek Yükle (`.json`)** yapabilirsiniz.
- **Sabit Auth Token Yönetimi**:
  - `XHERMES_TOKEN` ortam değişkeniyle veya Web Studio içindeki **Ayarlar & MCP** penceresinden (`POST /api/v1/settings/token`) kalıcı sabit token tanımlanabilir.
- **Opsiyonel HTTPS & WSS (TLS) Desteği (Varsayılan Kapalı)**:
  - `ENABLE_HTTPS=true`, `TLS_CERT_PATH` ve `TLS_KEY_PATH` ayarlandığında sunucu otomatik olarak **HTTPS** ve **WSS** modunda başlar.
- **Yerleşik MCP (Model Context Protocol) Sunucusu (`/mcp`)**:
  - `ENABLE_MCP=true` (varsayılan açık) ile `POST /mcp` (Streamable HTTP JSON-RPC 2.0, Bearer token korumalı) üzerinden AI istemcilerine **24 hazır araç** sunar (`xhermes_list_devices`, `xhermes_get_status`, `xhermes_list_scripts`, `xhermes_get_script`, `xhermes_upsert_script`, `xhermes_delete_script`, `xhermes_list_configs`, `xhermes_toggle_config`, `xhermes_list_libraries`, `xhermes_list_library_symbols`, `xhermes_upload_library`, `xhermes_list_bundles`, `xhermes_install_bundle`, `xhermes_toggle_bundle`, `xhermes_set_bundle_options`, `xhermes_delete_bundle`, `xhermes_list_apps`, `xhermes_restart_app`, `xhermes_start_log_stream`, `xhermes_stop_log_stream`, `xhermes_get_logs`, `xhermes_export_backup`, `xhermes_import_backup`, `xhermes_eval`).
- **XHMP v1 Protokolü & 64 MB Payload**:
  - İsim uzaylı RPC yönlendirme (`devices.*`, `scripts.*`, `configs.*`, `libs.*`, `bundles.*`, `apps.*`, `logs.*`, `backup.*`, `status.read`), cihaz başına 300 satırlık canlı log önbelleği ve büyük `.so` / `.zip` paketleri için 64 MB WebSocket limiti.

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

# Bir modül klasörünü .xhermes paketi olarak paketle
xhermes-server pack ./my-module -o ./my-module.xhermes
```

Kurulum yapmadan doğrudan `npx` ile de çalıştırabilirsiniz:
```bash
npx xhermes-remote-server
```

### CLI Komutları ve Parametreleri
| Komut / Parametre | Açıklama |
| :--- | :--- |
| `pack <klasör> [-o <dosya>]` | `manifest.json` doğrulaması yaparak klasörü `.xhermes` paketine dönüştürür |
| `-p, --port <port>` | HTTP/WS portu (varsayılan: `8787`) |
| `-H, --host <host>` | Dinlenecek ağ arayüzü (varsayılan: `0.0.0.0`) |
| `-t, --token <token>` | Cihaz, Web Studio, VS Code ve MCP erişim token'ı |
| `--save-token` | `--token` ile verilen sabit token'ı ayar dosyasına kalıcı yazar |
| `-c, --config <path>` | Kalıcı ayar JSON dosyası yolu (varsayılan: `~/.xhermes/server.config.json`) |
| `--https --cert <p> --key <p>` | Opsiyonel HTTPS / WSS TLS modunu etkinleştirir |
| `--passphrase <str>` | Opsiyonel TLS özel anahtar parolası |
| `--mcp` / `--no-mcp` | Yerleşik `/mcp` ucunu açıkça açar veya kapatır |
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

Sunucu ilk açılışta `XHERMES_TOKEN` ortam değişkeni veya kayıtlı bir ayar bulunmazsa otomatik olarak güvenli bir rastgele token üretir, konsola yazar ve sonraki açılışlarda sabit kalması için `~/.xhermes/server.config.json` dosyasına kaydeder.

### Ortam Değişkenleri (`.env.example`)
| Değişken | Varsayılan | Açıklama |
| :--- | :--- | :--- |
| `PORT` | `8787` | HTTP & WebSocket portu |
| `HOST` | `0.0.0.0` | Dinlenecek ağ arayüzü |
| `XHERMES_TOKEN` | *(otomatik / kayıtlı)* | Cihaz, istemci ve MCP kimlik doğrulama token'ı |
| `XHERMES_CONFIG_PATH` | `~/.xhermes/server.config.json` | Kalıcı sunucu yapılandırma dosyası yolu |
| `RPC_TIMEOUT_MS` | `60000` | Cihaz RPC yönlendirme zaman aşımı (ms) |
| `ENABLE_HTTPS` | `false` | HTTPS / WSS TLS modunu etkinleştirir (`true` / `1`) |
| `TLS_CERT_PATH` | *(boş)* | TLS sertifika dosyası yolu (`ENABLE_HTTPS=true` iken gerekli) |
| `TLS_KEY_PATH` | *(boş)* | TLS özel anahtar dosyası yolu (`ENABLE_HTTPS=true` iken gerekli) |
| `TLS_PASSPHRASE` | *(boş)* | Opsiyonel TLS özel anahtar parolası |
| `ENABLE_MCP` | `true` | Yerleşik `/mcp` ucunu etkinleştirir (`false` ile kapatılabilir) |

> **USB ile Kolay Bağlantı İpucu:** Yerel ağda güvenlik duvarı engeli yaşıyorsanız telefon USB ile bağlıyken `adb reverse tcp:8787 tcp:8787` çalıştırıp XHermes uygulamasında sunucu adresi olarak `ws://127.0.0.1:8787` kullanabilirsiniz.

---

## 🧪 Testler

```bash
npm test
```

## 🔗 İlgili Depolar
- [XHermes (Android Xposed Modülü)](https://github.com/GokturkA1/XHermes)
- [XHermes-VSCode (VS Code Uzantısı)](https://github.com/GokturkA1/XHermes-VSCode)
