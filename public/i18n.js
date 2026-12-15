(() => {
  const STORAGE_KEY = 'xhermes_lang';

  const STRINGS = {
    tr: {
      // Topbar
      'brand.subtitle': 'Uzak Yönetim Stüdyosu',
      'topbar.tokenPlaceholder': 'Auth Token yapıştırın...',
      'topbar.toggleToken': 'Tokenı göster/gizle',
      'topbar.connect': 'Bağlan',
      'topbar.disconnect': 'Bağlantıyı Kes',
      'topbar.settings': 'Ayarlar & MCP',
      'topbar.connected': 'Bağlı',
      'topbar.disconnected': 'Bağlı değil',
      'topbar.connecting': 'Bağlanıyor…',
      'topbar.langTitle': 'Dili değiştir (TR / EN)',

      // Sidebar
      'sidebar.devices': 'Bağlı Cihazlar',
      'sidebar.connectFirst': 'Önce sunucuya bağlanın',
      'sidebar.waitingDevices': 'Bağlı Android cihaz bekleniyor…',
      'sidebar.tab.scripts': 'Betikler',
      'sidebar.tab.bundles': 'Modüller',
      'sidebar.tab.apps': 'Uygulamalar',
      'sidebar.tab.libs': '.so Libs',

      // Scripts tab
      'scripts.searchPlaceholder': 'Betik ara...',
      'scripts.newNamePlaceholder': 'Yeni betik adı...',
      'scripts.preOption': 'Pre (Erken)',
      'scripts.postOption': 'Post (Sonra)',
      'scripts.create': 'Oluştur',
      'scripts.empty': 'Betik yok',
      'scripts.noMatch': 'Aramayla eşleşen betik yok',

      // Bundles tab
      'bundles.dropTitle': '.xhermes paketini sürükleyip bırakın',
      'bundles.dropSub': 'veya dosya seçmek için tıklayın',
      'bundles.install': 'Modülü Cihaza Kur',
      'bundles.empty': 'Kurulu modül paketi yok',

      // Apps / Configs tab
      'apps.searchPlaceholder': 'Paket adı ara...',
      'apps.addPlaceholder': 'com.ornek.uygulama',
      'apps.add': 'Ekle',
      'apps.empty': 'Hedef uygulama eklenmemiş',
      'apps.noMatch': 'Eşleşen uygulama yok',
      'apps.registered': 'Kayıtlı',
      'apps.lspActive': 'LSP ✓',
      'apps.active': 'Aktif',

      // Libs tab
      'libs.dropTitle': '.so kütüphanesini sürükleyip bırakın',
      'libs.dropSub': 'veya dosya seçmek için tıklayın',
      'libs.displayNamePlaceholder': 'Görünen ad (örn: libvivox.so)',
      'libs.upload': 'Kütüphaneyi Cihaza Yükle',
      'libs.empty': 'Kütüphane yok',

      // Welcome View
      'welcome.title': 'XHermes Uzak Stüdyo',
      'welcome.body': 'Sol panelden bir betik seçerek kod editörünü açın, bir modül paketine basarak detaylarını inceleyin, bir .so kütüphanesine tıklayarak ELF sembollerini görün veya Uygulamalar sekmesinden cihazdaki uygulamaları yönetin.',
      'welcome.noDevice': 'Bağlı bir Android cihaz seçtiğinizde betikler, modüller, kütüphaneler ve uygulamalar burada görüntülenecektir.',

      // Editor
      'editor.selectScript': 'Bir betik seçin',
      'editor.unsaved': '● Kaydedilmedi',
      'editor.wrap': 'Kaydır',
      'editor.wrapTitle': 'Satır kaydırma (Word Wrap)',
      'editor.copy': 'Kopyala',
      'editor.download': 'İndir',
      'editor.delete': 'Sil',
      'editor.save': 'Kaydet (Ctrl+S)',
      'editor.saveRestart': 'Kaydet & Yeniden Başlat',
      'editor.saveRestartTitle': 'Betiği cihaza kaydeder ve hedef uygulamayı yeniden başlatır',
      'editor.snippets': 'Snippets:',
      'editor.placeholder': 'Sol panelden bir cihaz ve betik seçin...',
      'editor.statusLine': 'Satır {line}, Sütun {col}',
      'editor.statusStats': '{lines} satır • {size}',
      'editor.ready': 'Hazır',
      'editor.savedAt': 'Son kayıt: {time}',
      'editor.dirtyConfirm': "'{name}' betiğinde kaydedilmemiş değişiklikler var. Yine de geçilsin mi?",
      'editor.deleteConfirm': "'{name}' betiği kalıcı olarak silinsin mi?",

      // Console & REPL
      'console.title': 'KONSOL & OLAY AKIŞI',
      'console.deviceAll': 'Tüm Cihazlar',
      'console.deviceTitle': 'Log akışı ve filtreleme cihazı',
      'console.catAll': 'Tümü',
      'console.catTitle': 'Log kategorisi filtresi',
      'console.startLogs': '▶ Cihaz Logları',
      'console.stopLogs': '⏹ Logları Durdur',
      'console.logsTitle': 'Cihazdan canlı logcat akışını başlat/durdur',
      'console.clear': 'Temizle',
      'console.resizeTitle': 'Konsol yüksekliğini değiştirmek için sürükleyin',
      'console.replPkgTitle': 'REPL hedef uygulaması',
      'console.replNoPkg': '(Hedef uygulama yok)',
      'console.replPlaceholder': 'Canlı JS REPL ifadesi (örn: globalThis.__XHermes.version) — Enter ile çalıştır...',
      'console.replRun': '▶ Çalıştır',
      'console.replRunning': '…',
      'console.empty': 'Henüz konsol çıktısı yok.',

      // Settings Modal
      'modal.title': 'Sunucu Ayarları & MCP Entegrasyonu',
      'modal.close': 'Kapat',
      'modal.androidSection': 'Android Uygulaması Bağlantısı & QR Eşleştirme',
      'modal.copy': 'Kopyala',
      'modal.copyUri': 'xhermes:// URI Kopyala',
      'modal.qrHintWithToken': 'QR kodu sunucu adresini ve aktif Auth Token bilgisini içerir.',
      'modal.qrHintNoToken': 'İpucu: Üstteki Token alanına erişim tokenını girerseniz QR koda otomatik eklenir.',
      'modal.qrError': 'QR üretilemedi',
      'modal.qrSub': 'XHermes Android uygulamasında Uzak Yönetim -> QR Tara ile telefon kamerasından okutarak anında bağlanın.',
      'modal.fixedTokenSection': 'Sabit Auth Token (Kalıcı)',
      'modal.fixedTokenPlaceholder': 'Yeni sabit token (en az 6 karakter)',
      'modal.save': 'Kaydet',
      'modal.fixedTokenDesc': 'Kaydedildiğinde sunucu yeniden başlatılsa bile bu token geçerli kalır.',
      'modal.backupSection': 'Cihaz Yapılandırma Yedeği (JSON)',
      'modal.backupExport': '⬇ Yedeği İndir (.json)',
      'modal.backupImport': '⬆ Yedekten Geri Yükle',
      'modal.backupDesc': 'Seçili Android cihazdaki tüm hedef uygulama ayarlarını ve betikleri tek JSON dosyasına dışa aktarır veya geri yükler.',
      'modal.mcpSection': 'Yapay Zeka (MCP) Bağlantısı',
      'modal.copyJson': 'JSON Kopyala',
      'modal.mcpToolsCount': '{count} araç',
      'modal.mcpOff': 'Kapalı',

      // Common actions & labels
      'common.active': '● Aktif',
      'common.passive': '○ Pasif',
      'common.on': '● Açık',
      'common.off': '○ Kapalı',
      'common.onShort': 'Açık',
      'common.offShort': 'Kapalı',
      'common.delete': 'Sil',
      'common.remove': 'Kaldır',
      'common.inspect': 'Detay ›',
      'common.symbols': 'Semboller ›',
      'common.restart': '↻ Yeniden Başlat',
      'common.loading': 'Yükleniyor…',
      'common.error': 'Hata',
      'common.none': '(Seçilmedi)',
      'common.unspecified': 'Belirtilmedi',

      // Bundle Detail
      'bundle.idTarget': 'ID: {id} • Hedef: {pkg}',
      'bundle.removeBtn': 'Modülü Kaldır',
      'bundle.optionsTitle': 'Modül Ayarları ({count})',
      'bundle.saveOptions': 'Ayarları Kaydet',
      'bundle.description': 'Açıklama',
      'bundle.infoTitle': 'Modül Bilgileri',
      'bundle.targetPackage': 'Hedef Paket',
      'bundle.author': 'Yazar',
      'bundle.manifestVersion': 'Manifest Sürümü',
      'bundle.installedAt': 'Kurulum Tarihi',
      'bundle.scopeSettings': 'Kapsam Ayarları',
      'bundle.embeddedLibs': 'Gömülü Dinamik Kütüphaneler ({count})',
      'bundle.noEmbeddedLibs': 'Bu modülde gömülü .so kütüphanesi yok.',
      'bundle.optBlockOriginal': 'Orijinal Bundle Engelle',
      'bundle.optInjectWebView': 'WebView Enjekte Et',
      'bundle.optWebViewDebug': 'WebView Debugging',
      'bundle.optHollowProcess': 'Hollow Process',
      'bundle.removeConfirm': "'{name}' modülü kaldırılsın mı?",

      // Library Detail
      'lib.stageSub': '{file} • Aşama: {stage}',
      'lib.infoTitle': 'Kütüphane Bilgileri',
      'lib.displayName': 'Görünen Ad',
      'lib.fileName': 'Dosya Adı',
      'lib.loadStage': 'Yükleme Aşaması',
      'lib.targetAbi': 'Hedef ABI',
      'lib.size': 'Boyut',
      'lib.hermesExport': 'Hermes Export',
      'lib.elfSymbols': 'Dışa Aktarılan ELF Sembolleri (.dynsym)',
      'lib.symSearchPlaceholder': 'Sembol ara (örn: sum, JNI_OnLoad, vivox)...',
      'lib.symLoading': 'Cihazdan ELF sembol tablosu okunuyor…',
      'lib.symCount': '{fns} fonksiyon • {objs} nesne • Toplam {total}',
      'lib.symEmpty': 'Eşleşen sembol bulunamadı.',
      'lib.symBindTitle': 'FFI bind() kopyalamak için tıkla',
      'lib.symCopyTitle': 'Sembol adını kopyalamak için tıkla',
      'lib.symCopyLabel': 'kopyala',
      'lib.deleteConfirm': "'{name}' silinsin mi?",

      // Apps Manager
      'apps.loading': 'Cihazdaki yüklü uygulamalar alınıyor…',
      'apps.title': 'Cihazdaki Uygulamalar',
      'apps.subtitle': '{total} yüklü uygulama • {rn} React Native • {configured} kayıtlı hedef',
      'apps.refresh': '↻ Listeyi Yenile',
      'apps.installedTitle': 'Yüklü Uygulamalar ({count})',
      'apps.rnOnly': '✓ Sadece React Native',
      'apps.allApps': 'Tüm Uygulamalar',
      'apps.filterPlaceholder': 'Uygulama adı veya paket adı ara...',
      'apps.noAppsMatch': 'Eşleşen uygulama bulunamadı.',
      'apps.cfgTitle': 'Hedef Yapılandırması:',
      'apps.inScope': 'LSP ✓ Kapsamda',
      'apps.outOfScope': 'Kapsam Dışı',
      'apps.swEnabled': 'Enjeksiyonu Etkinleştir',
      'apps.swEnabledDesc': 'Bu uygulama için tüm kancalamaları açar/kapatır.',
      'apps.swBlock': "Orijinal Bundle'ı Engelle",
      'apps.swBlockDesc': 'Uygulamanın kendi JS paketinin yüklenmesini iptal eder.',
      'apps.swWebView': 'WebView Enjekte Et',
      'apps.swWebViewDesc': 'React Native yerine tam ekran WebView yükler.',
      'apps.swWebViewDebug': 'WebView Debugging',
      'apps.swWebViewDebugDesc': 'Chrome DevTools ile uzaktan WebView hata ayıklamasını açar.',
      'apps.swHollow': 'Hollow Process (İçi Boş Süreç)',
      'apps.swHollowDesc': 'Application.onCreate ve ContentProvider adımlarını baypas eder.',
      'apps.swDynLib': 'Dynamic Library Injection (.so)',
      'apps.swDynLibDesc': 'Seçili .so kütüphanelerini hedef sürece yükler ve __XHermes köprüsünü açar.',
      'apps.saveUrl': 'URL Kaydet',
      'apps.preScript': 'Öncül Script (Pre)',
      'apps.postScript': 'Ardıl Script (Post)',
      'apps.injectedLibs': 'Enjekte Edilecek .so Kütüphaneleri',
      'apps.noLibsYet': 'Henüz .so kütüphanesi eklenmedi.',
      'apps.fridaTitle': 'Frida Gadget Hazır Modu',
      'apps.fridaDesc': 'Otomatik libfrida-gadget.config.so üretir ve hedef sürece enjekte eder.',
      'apps.fridaLib': 'Gadget .so Kütüphanesi',
      'apps.fridaAuto': '(Otomatik / Seçilmedi)',
      'apps.fridaModeStage': 'Mod & Aşama',
      'apps.fridaSaveScript': 'Frida Script Kaydet',
      'apps.restartTitle': 'Uygulamayı yeniden başlat',
      'apps.configureBtn': 'Ayar',
      'apps.addBtn': '+ Ekle',
      'apps.removeConfirm': "'{pkg}' kaldırılsın mı?",

      // Telemetry
      'telemetry.lsposedOk': 'LSPosed ✓',
      'telemetry.lsposedNo': 'LSPosed Yok',
      'telemetry.stats': '{scripts} betik • {configs} uyg • {bundles} modül • {libs} .so',

      // Toasts & Logs
      'msg.enterToken': 'Lütfen erişim tokenını girin.',
      'msg.connectedAuth': 'Sunucuya bağlandı ve doğrulandı.',
      'msg.connectedToast': 'Sunucuya bağlandı',
      'msg.disconnected': 'Sunucu bağlantısı kapandı.',
      'msg.disconnectedToast': 'Bağlantı kesildi',
      'msg.wsError': 'WebSocket bağlantı hatası.',
      'msg.authError': 'Kimlik doğrulama hatası: {err}',
      'msg.notConnected': 'Sunucuya bağlı değil',
      'msg.selectDeviceFirst': 'Önce bağlı bir Android cihaz seçin.',
      'msg.deviceConnected': 'Cihaz bağlandı: {name}',
      'msg.deviceConnectedToast': 'Yeni cihaz: {name}',
      'msg.deviceDisconnected': 'Cihaz ayrıldı: {name}',
      'msg.deviceDisconnectedToast': 'Cihaz ayrıldı: {name}',
      'msg.deviceSelected': 'Cihaz seçildi: {name}',
      'msg.deviceReadErr': 'Cihaz verisi okunamadı: {err}',
      'msg.logsStarted': 'Canlı cihaz logcat akışı başlatıldı ({device}).',
      'msg.logsStopped': 'Cihaz logcat akışı durduruldu ({device}).',
      'msg.logsErr': 'Cihaz log akışı başlatılamadı: {err}',
      'msg.replSelectPkg': 'Lütfen REPL için bir hedef uygulama seçin.',
      'msg.replErr': 'REPL hatası: {err}',
      'msg.restartSent': 'Uygulama yeniden başlatıldı: {pkg} ({method})',
      'msg.restartErr': 'Yeniden başlatılamadı: {err}',
      'msg.saved': 'Kaydedildi: {name}',
      'msg.saveErr': 'Kaydetme hatası: {err}',
      'msg.scriptCreated': 'Betik oluşturuldu: {name}',
      'msg.scriptDeleted': 'Betik silindi: {name}',
      'msg.scriptCopied': 'Betik panoya kopyalandı',
      'msg.scriptDownloaded': 'İndirildi: {name}',
      'msg.bundleInstalled': 'Modül kuruldu: {name} v{version}',
      'msg.bundleRemoved': 'Modül kaldırıldı: {name}',
      'msg.bundleToggled': 'Modül durumu: {name} = {state}',
      'msg.bundleOptsSaved': 'Modül ayarları kaydedildi',
      'msg.bundleOptsErr': 'Ayarlar kaydedilemedi: {err}',
      'msg.libUploaded': 'Kütüphane yüklendi: {name}',
      'msg.libDeleted': 'Kütüphane silindi: {name}',
      'msg.selectSoFile': 'Önce bir .so dosyası seçin veya sürükleyin.',
      'msg.selectBundleFile': 'Önce bir .xhermes dosyası seçin veya sürükleyin.',
      'msg.onlySo': 'Lütfen .so uzantılı bir kütüphane seçin.',
      'msg.onlyBundle': 'Lütfen .xhermes uzantılı bir paket seçin.',
      'msg.copied': 'Kopyalandı: {text}',
      'msg.copiedUrl': 'Sunucu adresi panoya kopyalandı',
      'msg.copiedPair': 'Eşleştirme linki (xhermes://pair) panoya kopyalandı',
      'msg.copiedMcp': 'MCP JSON panoya kopyalandı',
      'msg.backupExported': 'Yedek dosyası indirildi!',
      'msg.backupImported': 'Yedek yüklendi ({configs} uyg., {scripts} script)',
      'msg.backupErr': 'Yedek yükleme hatası: {err}',
      'msg.tokenNeedCurrent': 'Önce üst çubuğa mevcut tokenı girin.',
      'msg.tokenMinLen': 'Yeni sabit token en az 6 karakter olmalıdır.',
      'msg.tokenSaved': 'Sabit token kaydedildi!',
      'msg.cfgAdded': 'Eklendi: {pkg}',
      'msg.cfgRemoved': 'Kaldırıldı: {pkg}',
      'msg.cfgUpdated': 'Ayar güncellendi: {pkg}.{field} = {val}',
      'msg.appsRefreshed': 'Uygulama listesi yenilendi',
      'msg.fridaUpdated': 'Frida Gadget ayarı güncellendi',
      'msg.webViewUrlSaved': 'WebView URL kaydedildi',
      'msg.preUpdated': 'Pre-Script güncellendi',
      'msg.postUpdated': 'Post-Script güncellendi',
      'msg.preCopied': 'Pre-Script kopyalandı',
      'msg.postCopied': 'Post-Script kopyalandı',
    },
    en: {
      // Topbar
      'brand.subtitle': 'Remote Management Studio',
      'topbar.tokenPlaceholder': 'Paste Auth Token...',
      'topbar.toggleToken': 'Show/hide token',
      'topbar.connect': 'Connect',
      'topbar.disconnect': 'Disconnect',
      'topbar.settings': 'Settings & MCP',
      'topbar.connected': 'Connected',
      'topbar.disconnected': 'Disconnected',
      'topbar.connecting': 'Connecting…',
      'topbar.langTitle': 'Switch language (TR / EN)',

      // Sidebar
      'sidebar.devices': 'Connected Devices',
      'sidebar.connectFirst': 'Connect to server first',
      'sidebar.waitingDevices': 'Waiting for an Android device…',
      'sidebar.tab.scripts': 'Scripts',
      'sidebar.tab.bundles': 'Modules',
      'sidebar.tab.apps': 'Apps',
      'sidebar.tab.libs': '.so Libs',

      // Scripts tab
      'scripts.searchPlaceholder': 'Search scripts...',
      'scripts.newNamePlaceholder': 'New script name...',
      'scripts.preOption': 'Pre (Early)',
      'scripts.postOption': 'Post (After)',
      'scripts.create': 'Create',
      'scripts.empty': 'No scripts',
      'scripts.noMatch': 'No matching scripts',

      // Bundles tab
      'bundles.dropTitle': 'Drag & drop a .xhermes bundle',
      'bundles.dropSub': 'or click to select a file',
      'bundles.install': 'Install Module to Device',
      'bundles.empty': 'No installed module bundles',

      // Apps / Configs tab
      'apps.searchPlaceholder': 'Search package name...',
      'apps.addPlaceholder': 'com.example.app',
      'apps.add': 'Add',
      'apps.empty': 'No target apps configured',
      'apps.noMatch': 'No matching apps',
      'apps.registered': 'Saved',
      'apps.lspActive': 'LSP ✓',
      'apps.active': 'Active',

      // Libs tab
      'libs.dropTitle': 'Drag & drop a .so library',
      'libs.dropSub': 'or click to select a file',
      'libs.displayNamePlaceholder': 'Display name (e.g., libvivox.so)',
      'libs.upload': 'Upload Library to Device',
      'libs.empty': 'No libraries',

      // Welcome View
      'welcome.title': 'XHermes Remote Studio',
      'welcome.body': 'Select a script from the left panel to open the code editor, click a module bundle to inspect its details, click a .so library to inspect exported ELF symbols, or open the Apps tab to manage device applications.',
      'welcome.noDevice': 'Once you select a connected Android device, its scripts, modules, libraries, and apps will appear here.',

      // Editor
      'editor.selectScript': 'Select a script',
      'editor.unsaved': '● Unsaved',
      'editor.wrap': 'Wrap',
      'editor.wrapTitle': 'Toggle Word Wrap',
      'editor.copy': 'Copy',
      'editor.download': 'Download',
      'editor.delete': 'Delete',
      'editor.save': 'Save (Ctrl+S)',
      'editor.saveRestart': 'Save & Restart',
      'editor.saveRestartTitle': 'Save script to device and restart the target app',
      'editor.snippets': 'Snippets:',
      'editor.placeholder': 'Select a device and script from the left panel...',
      'editor.statusLine': 'Ln {line}, Col {col}',
      'editor.statusStats': '{lines} lines • {size}',
      'editor.ready': 'Ready',
      'editor.savedAt': 'Last saved: {time}',
      'editor.dirtyConfirm': "Script '{name}' has unsaved changes. Switch anyway?",
      'editor.deleteConfirm': "Permanently delete script '{name}'?",

      // Console & REPL
      'console.title': 'CONSOLE & EVENT STREAM',
      'console.deviceAll': 'All Devices',
      'console.deviceTitle': 'Device for log streaming and filtering',
      'console.catAll': 'All',
      'console.catTitle': 'Log category filter',
      'console.startLogs': '▶ Device Logs',
      'console.stopLogs': '⏹ Stop Logs',
      'console.logsTitle': 'Start/stop live logcat stream from device',
      'console.clear': 'Clear',
      'console.resizeTitle': 'Drag to resize console height',
      'console.replPkgTitle': 'REPL target application',
      'console.replNoPkg': '(No target apps)',
      'console.replPlaceholder': 'Live JS REPL expression (e.g. globalThis.__XHermes.version) — Press Enter to run...',
      'console.replRun': '▶ Run',
      'console.replRunning': '…',
      'console.empty': 'No console output yet.',

      // Settings Modal
      'modal.title': 'Server Settings & MCP Integration',
      'modal.close': 'Close',
      'modal.androidSection': 'Android App Connection & QR Pairing',
      'modal.copy': 'Copy',
      'modal.copyUri': 'Copy xhermes:// URI',
      'modal.qrHintWithToken': 'QR code includes the server URL and active Auth Token.',
      'modal.qrHintNoToken': 'Tip: Enter your access token in the top bar to include it in the QR code automatically.',
      'modal.qrError': 'Failed to generate QR',
      'modal.qrSub': 'In the XHermes Android app, go to Remote Management -> Scan QR to pair instantly.',
      'modal.fixedTokenSection': 'Fixed Auth Token (Persistent)',
      'modal.fixedTokenPlaceholder': 'New fixed token (min 6 characters)',
      'modal.save': 'Save',
      'modal.fixedTokenDesc': 'Once saved, this token persists across server restarts.',
      'modal.backupSection': 'Device Configuration Backup (JSON)',
      'modal.backupExport': '⬇ Export Backup (.json)',
      'modal.backupImport': '⬆ Restore Backup',
      'modal.backupDesc': 'Exports or restores all target app configurations and scripts on the selected Android device as a single JSON file.',
      'modal.mcpSection': 'AI Assistant (MCP) Connection',
      'modal.copyJson': 'Copy JSON',
      'modal.mcpToolsCount': '{count} tools',
      'modal.mcpOff': 'Off',

      // Common actions & labels
      'common.active': '● Active',
      'common.passive': '○ Inactive',
      'common.on': '● On',
      'common.off': '○ Off',
      'common.onShort': 'On',
      'common.offShort': 'Off',
      'common.delete': 'Delete',
      'common.remove': 'Remove',
      'common.inspect': 'Details ›',
      'common.symbols': 'Symbols ›',
      'common.restart': '↻ Restart',
      'common.loading': 'Loading…',
      'common.error': 'Error',
      'common.none': '(None)',
      'common.unspecified': 'Unspecified',

      // Bundle Detail
      'bundle.idTarget': 'ID: {id} • Target: {pkg}',
      'bundle.removeBtn': 'Uninstall Module',
      'bundle.optionsTitle': 'Module Options ({count})',
      'bundle.saveOptions': 'Save Options',
      'bundle.description': 'Description',
      'bundle.infoTitle': 'Module Information',
      'bundle.targetPackage': 'Target Package',
      'bundle.author': 'Author',
      'bundle.manifestVersion': 'Manifest Version',
      'bundle.installedAt': 'Installed At',
      'bundle.scopeSettings': 'Scope Settings',
      'bundle.embeddedLibs': 'Embedded Dynamic Libraries ({count})',
      'bundle.noEmbeddedLibs': 'No embedded .so libraries in this module.',
      'bundle.optBlockOriginal': 'Block Original Bundle',
      'bundle.optInjectWebView': 'Inject WebView',
      'bundle.optWebViewDebug': 'WebView Debugging',
      'bundle.optHollowProcess': 'Hollow Process',
      'bundle.removeConfirm': "Uninstall module '{name}'?",

      // Library Detail
      'lib.stageSub': '{file} • Stage: {stage}',
      'lib.infoTitle': 'Library Information',
      'lib.displayName': 'Display Name',
      'lib.fileName': 'File Name',
      'lib.loadStage': 'Load Stage',
      'lib.targetAbi': 'Target ABI',
      'lib.size': 'Size',
      'lib.hermesExport': 'Hermes Export',
      'lib.elfSymbols': 'Exported ELF Symbols (.dynsym)',
      'lib.symSearchPlaceholder': 'Search symbols (e.g., sum, JNI_OnLoad, vivox)...',
      'lib.symLoading': 'Reading ELF symbol table from device…',
      'lib.symCount': '{fns} functions • {objs} objects • Total {total}',
      'lib.symEmpty': 'No matching symbols found.',
      'lib.symBindTitle': 'Click to copy FFI bind() snippet',
      'lib.symCopyTitle': 'Click to copy symbol name',
      'lib.symCopyLabel': 'copy',
      'lib.deleteConfirm': "Delete library '{name}'?",

      // Apps Manager
      'apps.loading': 'Fetching installed apps from device…',
      'apps.title': 'Device Applications',
      'apps.subtitle': '{total} installed apps • {rn} React Native • {configured} configured targets',
      'apps.refresh': '↻ Refresh List',
      'apps.installedTitle': 'Installed Apps ({count})',
      'apps.rnOnly': '✓ React Native Only',
      'apps.allApps': 'All Apps',
      'apps.filterPlaceholder': 'Search app name or package...',
      'apps.noAppsMatch': 'No matching apps found.',
      'apps.cfgTitle': 'Target Configuration:',
      'apps.inScope': 'LSP ✓ In Scope',
      'apps.outOfScope': 'Out of Scope',
      'apps.swEnabled': 'Enable Injection',
      'apps.swEnabledDesc': 'Master toggle for all hooks on this application.',
      'apps.swBlock': 'Block Original Bundle',
      'apps.swBlockDesc': 'Cancels loading the application’s original JS bundle.',
      'apps.swWebView': 'Inject WebView',
      'apps.swWebViewDesc': 'Replaces the React Native view with a fullscreen WebView.',
      'apps.swWebViewDebug': 'WebView Debugging',
      'apps.swWebViewDebugDesc': 'Enables remote WebView debugging via Chrome DevTools.',
      'apps.swHollow': 'Hollow Process',
      'apps.swHollowDesc': 'Bypasses Application.onCreate and ContentProvider initialization.',
      'apps.swDynLib': 'Dynamic Library Injection (.so)',
      'apps.swDynLibDesc': 'Loads selected .so libraries into the target process and enables the __XHermes bridge.',
      'apps.saveUrl': 'Save URL',
      'apps.preScript': 'Pre-Script',
      'apps.postScript': 'Post-Script',
      'apps.injectedLibs': 'Injected .so Libraries',
      'apps.noLibsYet': 'No .so libraries uploaded yet.',
      'apps.fridaTitle': 'Frida Gadget Preset',
      'apps.fridaDesc': 'Automatically generates libfrida-gadget.config.so and injects into the target process.',
      'apps.fridaLib': 'Gadget .so Library',
      'apps.fridaAuto': '(Auto / None)',
      'apps.fridaModeStage': 'Mode & Stage',
      'apps.fridaSaveScript': 'Save Frida Script',
      'apps.restartTitle': 'Restart application',
      'apps.configureBtn': 'Config',
      'apps.addBtn': '+ Add',
      'apps.removeConfirm': "Remove target '{pkg}'?",

      // Telemetry
      'telemetry.lsposedOk': 'LSPosed ✓',
      'telemetry.lsposedNo': 'No LSPosed',
      'telemetry.stats': '{scripts} scripts • {configs} apps • {bundles} modules • {libs} .so',

      // Toasts & Logs
      'msg.enterToken': 'Please enter the access token.',
      'msg.connectedAuth': 'Connected and authenticated with server.',
      'msg.connectedToast': 'Connected to server',
      'msg.disconnected': 'Server connection closed.',
      'msg.disconnectedToast': 'Disconnected',
      'msg.wsError': 'WebSocket connection error.',
      'msg.authError': 'Authentication error: {err}',
      'msg.notConnected': 'Not connected to server',
      'msg.selectDeviceFirst': 'Select a connected Android device first.',
      'msg.deviceConnected': 'Device connected: {name}',
      'msg.deviceConnectedToast': 'Device connected: {name}',
      'msg.deviceDisconnected': 'Device disconnected: {name}',
      'msg.deviceDisconnectedToast': 'Device disconnected: {name}',
      'msg.deviceSelected': 'Device selected: {name}',
      'msg.deviceReadErr': 'Failed to read device state: {err}',
      'msg.logsStarted': 'Live device logcat stream started ({device}).',
      'msg.logsStopped': 'Device logcat stream stopped ({device}).',
      'msg.logsErr': 'Failed to start device log stream: {err}',
      'msg.replSelectPkg': 'Please select a target app for REPL.',
      'msg.replErr': 'REPL error: {err}',
      'msg.restartSent': 'App restarted: {pkg} ({method})',
      'msg.restartErr': 'Failed to restart: {err}',
      'msg.saved': 'Saved: {name}',
      'msg.saveErr': 'Save error: {err}',
      'msg.scriptCreated': 'Script created: {name}',
      'msg.scriptDeleted': 'Script deleted: {name}',
      'msg.scriptCopied': 'Script copied to clipboard',
      'msg.scriptDownloaded': 'Downloaded: {name}',
      'msg.bundleInstalled': 'Module installed: {name} v{version}',
      'msg.bundleRemoved': 'Module uninstalled: {name}',
      'msg.bundleToggled': 'Module status: {name} = {state}',
      'msg.bundleOptsSaved': 'Module options saved',
      'msg.bundleOptsErr': 'Failed to save options: {err}',
      'msg.libUploaded': 'Library uploaded: {name}',
      'msg.libDeleted': 'Library deleted: {name}',
      'msg.selectSoFile': 'Select or drop a .so file first.',
      'msg.selectBundleFile': 'Select or drop a .xhermes file first.',
      'msg.onlySo': 'Please select a .so library file.',
      'msg.onlyBundle': 'Please select a .xhermes bundle file.',
      'msg.copied': 'Copied: {text}',
      'msg.copiedUrl': 'Server URL copied to clipboard',
      'msg.copiedPair': 'Pairing link (xhermes://pair) copied to clipboard',
      'msg.copiedMcp': 'MCP JSON copied to clipboard',
      'msg.backupExported': 'Backup file downloaded!',
      'msg.backupImported': 'Backup restored ({configs} apps, {scripts} scripts)',
      'msg.backupErr': 'Backup restore error: {err}',
      'msg.tokenNeedCurrent': 'Enter the current token in the top bar first.',
      'msg.tokenMinLen': 'New fixed token must be at least 6 characters.',
      'msg.tokenSaved': 'Fixed token saved!',
      'msg.cfgAdded': 'Added: {pkg}',
      'msg.cfgRemoved': 'Removed: {pkg}',
      'msg.cfgUpdated': 'Updated setting: {pkg}.{field} = {val}',
      'msg.appsRefreshed': 'Application list refreshed',
      'msg.fridaUpdated': 'Frida Gadget settings updated',
      'msg.webViewUrlSaved': 'WebView URL saved',
      'msg.preUpdated': 'Pre-Script updated',
      'msg.postUpdated': 'Post-Script updated',
      'msg.preCopied': 'Pre-Script copied',
      'msg.postCopied': 'Post-Script copied',
    },
  };

  function detectLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'tr' || saved === 'en') return saved;
    } catch {}
    const nav = (navigator.language || 'en').toLowerCase();
    return nav.startsWith('tr') ? 'tr' : 'en';
  }

  let currentLang = detectLang();
  const listeners = new Set();

  function t(key, vars) {
    const dict = STRINGS[currentLang] || STRINGS.en;
    let text = dict[key] ?? STRINGS.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v ?? ''));
      }
    }
    return text;
  }

  function applyDom(root = document) {
    document.documentElement.lang = currentLang;
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });
    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key));
    });
  }

  function setLang(lang) {
    if (lang !== 'tr' && lang !== 'en') return;
    currentLang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {}
    applyDom();
    listeners.forEach((fn) => {
      try { fn(lang); } catch {}
    });
  }

  window.XHermesI18n = {
    t,
    getLang: () => currentLang,
    setLang,
    toggleLang: () => setLang(currentLang === 'tr' ? 'en' : 'tr'),
    applyDom,
    onChange: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
})();
