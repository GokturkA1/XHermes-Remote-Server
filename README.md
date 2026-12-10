# XHermes-Remote-Server (v1.1.0)

**XHermes** Android uygulaması ile **XHermes-VSCode** uzantısı ve tarayıcı tabanlı Web Dashboard arasında köprü kuran, **XHMP v1 (JSON-RPC 2.0 over WebSocket + REST)** tabanlı uzak yönetim sunucusu.

---

## 📌 Özellikler

- **Relay / Hub Mimarisi**:
  - Android cihaz sunucuya dışa doğru WebSocket bağlantısı açar (`/ws/device`); böylece telefonda port açmaya gerek kalmadan yerel ağda veya uzak sunucuda çalışır.
  - Masaüstü istemciler (VS Code, Web Dashboard) `/ws/client` üzerinden bağlanarak cihazlara RPC çağrıları yönlendirir ve canlı olay bildirimleri alır.
- **XHMP v1 Protokolü (JSON-RPC 2.0 / WebSocket)**:
  - Token tabanlı kimlik doğrulama ve yetenek müzakeresi (`session.hello`, `session.ping`).
  - İsim uzaylı RPC yönlendirme: `devices.*`, `scripts.*`, `configs.*`, `libs.*`, `apps.*`, `status.read` (gelecekteki `logs.*`, `runtime.*`, `compiler.*`, `frida.*` alanlarına açık).
  - Büyük `.so` ikili dosyalarının aktarımı için **64 MB WebSocket payload** limiti ve 60s varsayılan RPC zaman aşımı.
- **Yerleşik Web Dashboard**:
  - Sunucu kök adresinde (`http://localhost:8787`) açılan MD3 Dark arayüz üzerinden bağlı cihazları görme, Pre/Post JS betiklerini düzenleyip telefona kaydetme ve isteğe bağlı özel ad vererek `.so` kütüphanesi yükleme.
- **REST API Uç Noktaları**:
  - `GET /api/v1/health` — Sunucu sağlığı ve bağlı cihaz/istemci sayısı.
  - `GET /api/v1/info` — Protokol sürümü ve WebSocket/REST uç noktaları.
  - `GET /api/v1/devices` — Bearer token korumalı bağlı cihaz listesi.

---

## 🚀 Kurulum ve Çalıştırma

### Gereksinimler
- Node.js `v22+`

### Başlatma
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
