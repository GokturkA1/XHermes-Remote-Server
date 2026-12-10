# XHermes-Remote-Server

**XHermes** Android uygulaması ile **XHermes-VSCode** (ve gelecekteki Web/CLI istemcileri) arasında köprü kuran, **XHMP v1 (JSON-RPC 2.0 over WebSocket + REST)** tabanlı uzak yönetim sunucusu.

## Özellikler (Planlanan)
- **Relay / Hub Mimarisi:** Android cihazlar (NAT/Wi-Fi arkasında olsa dahi) ve masaüstü istemciler (VSCode, Web UI, CLI) arasında güvenli çift yönlü iletişim
- **XHMP v1 Protokolü:** Sürüm ve yetenek müzakeresi (`hello` / `capabilities`), isim uzaylı RPC metotları (`scripts.*`, `configs.*`, `devices.*`, `logs.*`, `runtime.*`) ve gerçek zamanlı olay yayını
- **Kimlik Doğrulama & Eşleştirme:** Token / Pairing kodu tabanlı oturum güvenliği
- **Genişletilebilirlik:** İleride eklenecek canlı Logcat akışı, `hermesc` derleme, canlı Metro/HMR ve Frida Gadget yönetimi için hazır protokol eklenti noktaları
