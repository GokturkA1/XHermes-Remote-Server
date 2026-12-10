(() => {
  let ws = null;
  let reqSeq = 1;
  const pending = new Map();
  let devices = [];
  let selectedDeviceId = null;
  let scripts = [];
  let configs = [];
  let libs = [];
  let bundles = [];
  let selectedScript = null;
  let isDirty = false;

  const $ = (id) => document.getElementById(id);

  const statusBadge = $('statusBadge');
  const tlsBadge = $('tlsBadge');
  const mcpBadge = $('mcpBadge');
  const serverInfoSubtitle = $('serverInfoSubtitle');
  const tokenInput = $('tokenInput');
  const connectBtn = $('connectBtn');
  const refreshBtn = $('refreshBtn');
  const settingsBtn = $('settingsBtn');
  const settingsModal = $('settingsModal');
  const closeModalBtn = $('closeModalBtn');
  const fixedTokenInput = $('fixedTokenInput');
  const saveFixedTokenBtn = $('saveFixedTokenBtn');
  const mcpSnippetBox = $('mcpSnippetBox');
  const copyMcpBtn = $('copyMcpBtn');

  const deviceCountBadge = $('deviceCountBadge');
  const deviceList = $('deviceList');
  const scriptList = $('scriptList');
  const bundleList = $('bundleList');
  const bundleFileInput = $('bundleFileInput');
  const installBundleBtn = $('installBundleBtn');
  const configList = $('configList');
  const libList = $('libList');

  const newScriptNameInput = $('newScriptNameInput');
  const newScriptTypeSelect = $('newScriptTypeSelect');
  const createScriptBtn = $('createScriptBtn');

  const soNameInput = $('soNameInput');
  const soExportInput = $('soExportInput');
  const soFileInput = $('soFileInput');
  const soStageSelect = $('soStageSelect');
  const soAbiSelect = $('soAbiSelect');
  const uploadSoBtn = $('uploadSoBtn');

  const editorTitle = $('editorTitle');
  const editorTypePill = $('editorTypePill');
  const dirtyDot = $('dirtyDot');
  const saveScriptBtn = $('saveScriptBtn');
  const deleteScriptBtn = $('deleteScriptBtn');
  const gutter = $('gutter');
  const codeHighlight = $('codeHighlight');
  const codeInput = $('codeInput');
  const cursorStatus = $('cursorStatus');
  const fileSizeStatus = $('fileSizeStatus');
  const logBox = $('logBox');
  const clearLogBtn = $('clearLogBtn');

  tokenInput.value = localStorage.getItem('xhermes_token') || '';

  function log(msg) {
    const line = document.createElement('div');
    line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
    logBox.prepend(line);
  }
  clearLogBtn.onclick = () => (logBox.innerHTML = '');

  // ── JS Syntax Highlighter ────────────────────────────────────────────────
  const KEYWORDS = new Set([
    'async','await','break','case','catch','class','const','continue','debugger',
    'default','delete','do','else','export','extends','false','finally','for',
    'from','function','if','import','in','instanceof','let','new','null','of',
    'return','static','super','switch','this','throw','true','try','typeof',
    'undefined','var','void','while','with','yield'
  ]);
  const BUILTINS = new Set([
    'Array','Boolean','Date','Error','Function','HermesInternal','JSON','Java',
    'Map','Math','NativeModules','Number','Object','Promise','Proxy','Reflect',
    'RegExp','Set','String','Symbol','__XHermes','clearInterval','clearTimeout',
    'console','exports','fetch','global','globalThis','module','require',
    'setInterval','setTimeout','window'
  ]);

  function escHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlightJs(code) {
    if (code.length > 150000) return escHtml(code) + '\n';
    let out = '';
    const len = code.length;
    let i = 0;

    while (i < len) {
      const ch = code[i];
      const next = i + 1 < len ? code[i + 1] : '';

      if (ch === '/' && next === '/') {
        const start = i;
        i += 2;
        while (i < len && code[i] !== '\n') i++;
        out += `<span class="tok-comment">${escHtml(code.slice(start, i))}</span>`;
        continue;
      }
      if (ch === '/' && next === '*') {
        const start = i;
        i += 2;
        while (i < len && !(code[i] === '*' && code[i + 1] === '/')) i++;
        if (i < len) i += 2;
        out += `<span class="tok-comment">${escHtml(code.slice(start, i))}</span>`;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') {
        const q = ch;
        const start = i++;
        while (i < len) {
          if (code[i] === '\\') { i += 2; continue; }
          if (code[i] === q) { i++; break; }
          i++;
        }
        out += `<span class="tok-string">${escHtml(code.slice(start, i))}</span>`;
        continue;
      }
      if ((ch >= '0' && ch <= '9') || (ch === '.' && next >= '0' && next <= '9')) {
        const start = i;
        if (ch === '0' && (next === 'x' || next === 'X')) {
          i += 2;
          while (i < len && /[0-9a-fA-F_]/.test(code[i])) i++;
        } else {
          while (i < len && /[0-9._eE]/.test(code[i])) i++;
        }
        out += `<span class="tok-number">${escHtml(code.slice(start, i))}</span>`;
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        const start = i;
        const prevChar = start > 0 ? code[start - 1] : '';
        i++;
        while (i < len && /[A-Za-z0-9_$]/.test(code[i])) i++;
        const word = code.slice(start, i);
        let la = i;
        while (la < len && (code[la] === ' ' || code[la] === '\t')) la++;
        const isCall = code[la] === '(';

        if (KEYWORDS.has(word)) out += `<span class="tok-keyword">${escHtml(word)}</span>`;
        else if (BUILTINS.has(word)) out += `<span class="tok-builtin">${escHtml(word)}</span>`;
        else if (isCall) out += `<span class="tok-function">${escHtml(word)}</span>`;
        else if (prevChar === '.') out += `<span class="tok-property">${escHtml(word)}</span>`;
        else out += escHtml(word);
        continue;
      }
      if ('{}()[].,:;+-*/%=!<>&|^~?'.includes(ch)) {
        out += `<span class="tok-operator">${escHtml(ch)}</span>`;
        i++;
        continue;
      }
      out += escHtml(ch);
      i++;
    }
    return out + '\n';
  }

  function syncEditorVisuals() {
    const val = codeInput.value;
    codeHighlight.innerHTML = highlightJs(val);
    const lines = val.split('\n').length;
    let gutterHtml = '';
    for (let i = 1; i <= lines; i++) gutterHtml += i + '\n';
    gutter.textContent = gutterHtml;
    fileSizeStatus.textContent = `${lines} satır • ${(new Blob([val]).size / 1024).toFixed(1)} KB • JavaScript`;
    updateCursorStatus();
  }

  function updateCursorStatus() {
    const pos = codeInput.selectionStart || 0;
    const before = codeInput.value.slice(0, pos);
    const lines = before.split('\n');
    cursorStatus.textContent = `Satır ${lines.length}, Sütun ${lines[lines.length - 1].length + 1}`;
  }

  function setDirty(flag) {
    isDirty = flag;
    dirtyDot.classList.toggle('visible', flag);
  }

  codeInput.addEventListener('input', () => {
    setDirty(true);
    syncEditorVisuals();
  });
  codeInput.addEventListener('scroll', () => {
    codeHighlight.scrollTop = codeInput.scrollTop;
    codeHighlight.scrollLeft = codeInput.scrollLeft;
    gutter.scrollTop = codeInput.scrollTop;
  });
  codeInput.addEventListener('click', updateCursorStatus);
  codeInput.addEventListener('keyup', updateCursorStatus);
  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = codeInput.selectionStart;
      const en = codeInput.selectionEnd;
      codeInput.value = codeInput.value.slice(0, s) + '  ' + codeInput.value.slice(en);
      codeInput.selectionStart = codeInput.selectionEnd = s + 2;
      setDirty(true);
      syncEditorVisuals();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!saveScriptBtn.disabled) saveCurrentScript();
    }
  });

  document.querySelectorAll('.snippet-btn').forEach((btn) => {
    btn.onclick = () => {
      if (codeInput.disabled) return;
      const snippet = btn.dataset.snippet.replace(/\\n/g, '\n');
      const s = codeInput.selectionStart;
      const en = codeInput.selectionEnd;
      codeInput.value = codeInput.value.slice(0, s) + snippet + codeInput.value.slice(en);
      codeInput.selectionStart = codeInput.selectionEnd = s + snippet.length;
      codeInput.focus();
      setDirty(true);
      syncEditorVisuals();
    };
  });

  // ── Sidebar Tabs ─────────────────────────────────────────────────────────
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.dataset.tab;
      ['scripts', 'bundles', 'configs', 'libs'].forEach((t) => {
        $(`tab-${t}`).style.display = t === target ? 'flex' : 'none';
      });
    };
  });

  // ── Server Info & Settings Modal ─────────────────────────────────────────
  async function loadServerInfo() {
    try {
      const res = await fetch('/api/v1/info');
      const info = await res.json();
      serverInfoSubtitle.textContent = `v${info.serverVersion} • XHMP v${info.protocolVersion}`;
      tlsBadge.textContent = info.tlsEnabled ? 'HTTPS/WSS' : 'HTTP/WS';
      tlsBadge.className = 'pill ' + (info.tlsEnabled ? 'ok' : '');
      mcpBadge.textContent = info.mcpEnabled ? 'MCP: /mcp' : 'MCP: Off';
      mcpBadge.className = 'pill ' + (info.mcpEnabled ? 'info' : '');
    } catch {}
  }

  function updateMcpSnippet() {
    const tok = tokenInput.value.trim() || '<XHERMES_TOKEN>';
    const snippet = {
      mcpServers: {
        xhermes: {
          url: `${location.origin}/mcp`,
          headers: {
            Authorization: `Bearer ${tok}`,
          },
        },
      },
    };
    mcpSnippetBox.textContent = JSON.stringify(snippet, null, 2);
  }

  settingsBtn.onclick = () => {
    updateMcpSnippet();
    settingsModal.classList.add('open');
  };
  closeModalBtn.onclick = () => settingsModal.classList.remove('open');
  settingsModal.onclick = (e) => {
    if (e.target === settingsModal) settingsModal.classList.remove('open');
  };

  copyMcpBtn.onclick = async () => {
    await navigator.clipboard.writeText(mcpSnippetBox.textContent);
    log('MCP JSON panoya kopyalandı.');
  };

  saveFixedTokenBtn.onclick = async () => {
    const currentToken = tokenInput.value.trim();
    const newToken = fixedTokenInput.value.trim();
    if (!currentToken) return alert('Önce üst çubuğa mevcut tokenı girin.');
    if (newToken.length < 6) return alert('Yeni sabit token en az 6 karakter olmalıdır.');
    try {
      const res = await fetch('/api/v1/settings/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${currentToken}`,
        },
        body: JSON.stringify({ newToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Token güncellenemedi');
      tokenInput.value = newToken;
      localStorage.setItem('xhermes_token', newToken);
      fixedTokenInput.value = '';
      updateMcpSnippet();
      log('Sabit Auth Token kaydedildi (xhermes-server.config.json).');
      alert('Sabit token kaydedildi! Telefon ve VS Code ayarlarında da yeni tokenı kullanabilirsiniz.');
    } catch (e) {
      alert(`Hata: ${e.message}`);
    }
  };

  // ── XHMP v1 WebSocket Client ─────────────────────────────────────────────
  function sendRpc(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return reject(new Error('Bağlı değil'));
      const id = `web-${reqSeq++}`;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
    });
  }

  function renderDevices() {
    deviceCountBadge.textContent = String(devices.length);
    deviceList.innerHTML = '';
    if (!devices.length) {
      deviceList.innerHTML = '<small style="color:var(--dim)">Bağlı Android cihaz yok</small>';
      return;
    }
    devices.forEach((d) => {
      const el = document.createElement('div');
      el.className = 'item-card' + (d.deviceId === selectedDeviceId ? ' active' : '');
      el.innerHTML = `<div class="title">${escHtml(d.deviceName)}</div><div class="sub">${escHtml(d.deviceId)} • v${escHtml(d.appVersion)}</div>`;
      el.onclick = () => selectDevice(d.deviceId);
      deviceList.appendChild(el);
    });
  }

  function renderScripts() {
    scriptList.innerHTML = '';
    if (!scripts.length) {
      scriptList.innerHTML = '<small style="color:var(--dim)">Betik yok</small>';
      return;
    }
    scripts.forEach((sc) => {
      const el = document.createElement('div');
      el.className = 'item-card' + (selectedScript && sc.id === selectedScript.id ? ' active' : '');
      el.innerHTML = `<div class="title">${escHtml(sc.name)}</div><div class="sub">${sc.type.toUpperCase()} • ${escHtml(sc.id)}</div>`;
      el.onclick = () => openScript(sc);
      scriptList.appendChild(el);
    });
  }

  function renderConfigs() {
    configList.innerHTML = '';
    if (!configs.length) {
      configList.innerHTML = '<small style="color:var(--dim)">Hedef uygulama eklenmemiş</small>';
      return;
    }
    const toggleFields = [
      ['enabled', 'Aktif'],
      ['blockOriginalBundle', 'Block'],
      ['injectWebView', 'WebView'],
      ['hollowProcess', 'Hollow'],
      ['dynamicLibrariesEnabled', 'DynLib'],
    ];
    configs.forEach((cfg) => {
      const el = document.createElement('div');
      el.className = 'item-card';
      el.style.cursor = 'default';
      const actionsHtml = toggleFields
        .map(([f, label]) => `<span class="toggle-chip ${cfg[f] ? 'on' : ''}" data-field="${f}">${label}</span>`)
        .join('');
      el.innerHTML = `<div class="title">${escHtml(cfg.targetPackage)}</div><div class="actions">${actionsHtml}</div>`;
      el.querySelectorAll('.toggle-chip').forEach((chip) => {
        chip.onclick = async () => {
          const field = chip.dataset.field;
          try {
            await sendRpc('configs.toggle', {
              deviceId: selectedDeviceId,
              id: cfg.id,
              field,
              value: !cfg[field],
            });
            log(`Ayar güncellendi: ${cfg.targetPackage}.${field} = ${!cfg[field]}`);
            await selectDevice(selectedDeviceId);
          } catch (e) {
            log(`Hata: ${e.message}`);
          }
        };
      });
      configList.appendChild(el);
    });
  }

  function renderLibs() {
    libList.innerHTML = '';
    if (!libs.length) {
      libList.innerHTML = '<small style="color:var(--dim)">Kütüphane yok</small>';
      return;
    }
    libs.forEach((l) => {
      const el = document.createElement('div');
      el.className = 'item-card';
      el.style.cursor = 'default';
      el.innerHTML = `
        <div class="title">${escHtml(l.name)}</div>
        <div class="sub">${escHtml(l.loadStage)} • ABI: ${escHtml(l.abi)}${l.sizeBytes ? ' • ' + (l.sizeBytes / 1024).toFixed(1) + ' KB' : ''}</div>
        <div class="actions">
          <button class="secondary small" data-act="toggle">${l.enabled ? 'Aktif' : 'Pasif'}</button>
          <button class="danger small" data-act="delete">Sil</button>
        </div>
      `;
      el.querySelector('[data-act="toggle"]').onclick = async () => {
        await sendRpc('libs.upsert', { deviceId: selectedDeviceId, lib: { ...l, enabled: !l.enabled } });
        await selectDevice(selectedDeviceId);
      };
      el.querySelector('[data-act="delete"]').onclick = async () => {
        if (!confirm(`'${l.name}' silinsin mi?`)) return;
        await sendRpc('libs.delete', { deviceId: selectedDeviceId, id: l.id });
        log(`Kütüphane silindi: ${l.name}`);
        await selectDevice(selectedDeviceId);
      };
      libList.appendChild(el);
    });
  }

  function renderBundles() {
    bundleList.innerHTML = '';
    if (!bundles.length) {
      bundleList.innerHTML = '<small style="color:var(--dim)">Kurulu modül paketi yok</small>';
      return;
    }
    bundles.forEach((b) => {
      const el = document.createElement('div');
      el.className = 'item-card';
      el.style.cursor = 'default';
      const tags = [];
      if (b.preScript) tags.push('Pre');
      if (b.postScript) tags.push('Post');
      if (b.libraries && b.libraries.length) tags.push(`${b.libraries.length} .so`);
      if (b.settings?.hollowProcess) tags.push('Hollow');
      if (b.settings?.injectWebView) tags.push('WebView');
      el.innerHTML = `
        <div class="title">${escHtml(b.name)} <small style="color:var(--primary)">v${escHtml(b.version)}</small></div>
        <div class="sub">${escHtml(b.targetPackage)}${tags.length ? ' • ' + tags.join(', ') : ''}</div>
        <div class="actions">
          <button class="secondary small" data-act="toggle">${b.enabled ? 'Aktif' : 'Pasif'}</button>
          <button class="danger small" data-act="delete">Kaldır</button>
        </div>
      `;
      el.querySelector('[data-act="toggle"]').onclick = async () => {
        await sendRpc('bundles.toggle', { deviceId: selectedDeviceId, id: b.id, enabled: !b.enabled });
        log(`Modül durumu güncellendi: ${b.name} = ${!b.enabled}`);
        await selectDevice(selectedDeviceId);
      };
      el.querySelector('[data-act="delete"]').onclick = async () => {
        if (!confirm(`'${b.name}' modülü kaldırılsın mı?`)) return;
        await sendRpc('bundles.delete', { deviceId: selectedDeviceId, id: b.id });
        log(`Modül kaldırıldı: ${b.name}`);
        await selectDevice(selectedDeviceId);
      };
      bundleList.appendChild(el);
    });
  }

  function openScript(sc) {
    selectedScript = sc;
    editorTitle.textContent = sc.name;
    editorTypePill.style.display = 'inline-block';
    editorTypePill.textContent = sc.type.toUpperCase();
    editorTypePill.className = 'pill ' + (sc.type === 'pre' ? 'info' : 'ok');
    codeInput.value = sc.code || '';
    codeInput.disabled = false;
    saveScriptBtn.disabled = false;
    deleteScriptBtn.style.display = sc.id.startsWith('default-') ? 'none' : 'inline-block';
    setDirty(false);
    syncEditorVisuals();
    renderScripts();
  }

  async function selectDevice(deviceId) {
    selectedDeviceId = deviceId;
    createScriptBtn.disabled = false;
    uploadSoBtn.disabled = false;
    installBundleBtn.disabled = false;
    renderDevices();
    try {
      const [sRes, cRes, lRes, bRes] = await Promise.all([
        sendRpc('scripts.list', { deviceId }),
        sendRpc('configs.list', { deviceId }).catch(() => ({ configs: [] })),
        sendRpc('libs.list', { deviceId }).catch(() => ({ libs: [] })),
        sendRpc('bundles.list', { deviceId }).catch(() => ({ bundles: [] })),
      ]);
      scripts = sRes.scripts || [];
      configs = cRes.configs || [];
      libs = lRes.libs || [];
      bundles = bRes.bundles || [];
      renderScripts();
      renderBundles();
      renderConfigs();
      renderLibs();
      if (selectedScript) {
        const refreshed = scripts.find((x) => x.id === selectedScript.id);
        if (refreshed && !isDirty) openScript(refreshed);
      }
      log(`Senkronize edildi (${scripts.length} betik, ${bundles.length} modül, ${configs.length} uygulama, ${libs.length} .so)`);
    } catch (e) {
      log(`Hata: ${e.message}`);
    }
  }

  installBundleBtn.onclick = async () => {
    if (!selectedDeviceId || !bundleFileInput.files || !bundleFileInput.files[0]) {
      return alert('Önce bir .zip veya .xhermes paket dosyası seçin.');
    }
    const file = bundleFileInput.files[0];
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
      return alert('Geçersiz paket türü: Seçilen dosya geçerli bir ZIP (.zip / .xhermes) arşivi değil.');
    }
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const base64Data = btoa(binary);
    try {
      installBundleBtn.disabled = true;
      const res = await sendRpc('bundles.install', { deviceId: selectedDeviceId, base64Data });
      log(`Modül kuruldu: ${res.bundle?.name || file.name} (${res.bundle?.targetPackage || ''})`);
      bundleFileInput.value = '';
      await selectDevice(selectedDeviceId);
    } catch (e) {
      log(`Modül kurulum hatası: ${e.message}`);
      alert(`Paket Kurulum Hatası:\n${e.message}`);
    } finally {
      installBundleBtn.disabled = false;
    }
  };

  async function saveCurrentScript() {
    if (!selectedDeviceId || !selectedScript) return;
    try {
      const updated = { ...selectedScript, code: codeInput.value };
      await sendRpc('scripts.upsert', { deviceId: selectedDeviceId, script: updated });
      selectedScript = updated;
      setDirty(false);
      log(`Kaydedildi: ${updated.name}`);
    } catch (e) {
      log(`Kaydetme hatası: ${e.message}`);
    }
  }
  saveScriptBtn.onclick = saveCurrentScript;

  deleteScriptBtn.onclick = async () => {
    if (!selectedDeviceId || !selectedScript || selectedScript.id.startsWith('default-')) return;
    if (!confirm(`'${selectedScript.name}' kalıcı olarak silinsin mi?`)) return;
    await sendRpc('scripts.delete', { deviceId: selectedDeviceId, id: selectedScript.id });
    log(`Betik silindi: ${selectedScript.name}`);
    selectedScript = null;
    editorTitle.textContent = 'Betik Seçilmedi';
    editorTypePill.style.display = 'none';
    codeInput.value = '';
    codeInput.disabled = true;
    saveScriptBtn.disabled = true;
    deleteScriptBtn.style.display = 'none';
    syncEditorVisuals();
    await selectDevice(selectedDeviceId);
  };

  createScriptBtn.onclick = async () => {
    if (!selectedDeviceId) return;
    const name = newScriptNameInput.value.trim();
    if (!name) return alert('Script adı girin.');
    const type = newScriptTypeSelect.value;
    const newSc = {
      id: `script-web-${Math.random().toString(36).slice(2, 9)}`,
      name,
      type,
      code: `// ${name} (${type})\nconsole.log("[XHermes] ${name} loaded");\n`,
    };
    await sendRpc('scripts.upsert', { deviceId: selectedDeviceId, script: newSc });
    newScriptNameInput.value = '';
    log(`Yeni betik oluşturuldu: ${name}`);
    await selectDevice(selectedDeviceId);
    openScript(newSc);
  };

  uploadSoBtn.onclick = async () => {
    if (!selectedDeviceId || !soFileInput.files || !soFileInput.files[0]) return alert('Önce .so dosyası seçin.');
    const file = soFileInput.files[0];
    const buf = await file.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const base64Data = btoa(binary);
    const displayName = soNameInput.value.trim() || file.name;
    try {
      uploadSoBtn.disabled = true;
      await sendRpc('libs.upload', {
        deviceId: selectedDeviceId,
        lib: {
          id: 'lib-' + Math.random().toString(36).slice(2, 9),
          name: displayName,
          fileName: file.name,
          abi: soAbiSelect.value,
          loadStage: soStageSelect.value,
          enabled: true,
          hermesExportHint: soExportInput.value.trim() || undefined,
        },
        base64Data,
      });
      log(`.so yüklendi: ${displayName} (${(bytes.length / 1024).toFixed(1)} KB)`);
      soNameInput.value = '';
      soExportInput.value = '';
      soFileInput.value = '';
      await selectDevice(selectedDeviceId);
    } catch (e) {
      log(`.so yükleme hatası: ${e.message}`);
    } finally {
      uploadSoBtn.disabled = false;
    }
  };

  connectBtn.onclick = () => {
    const token = tokenInput.value.trim();
    if (!token) return alert('Auth Token girin.');
    localStorage.setItem('xhermes_token', token);
    if (ws) ws.close();

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws/client`);

    ws.onopen = async () => {
      try {
        const hello = await sendRpc('session.hello', {
          protocolVersion: '1.0',
          role: 'client',
          clientName: 'XHermes Web Studio',
          capabilities: ['scripts.crud', 'configs.crud', 'libs.crud', 'bundles.crud'],
          auth: { token },
        });
        statusBadge.textContent = 'Bağlı';
        statusBadge.className = 'pill ok';
        refreshBtn.disabled = false;
        devices = hello.devices || [];
        renderDevices();
        log(`Hub bağlantısı kuruldu (${devices.length} cihaz)`);
        if (devices.length === 1) selectDevice(devices[0].deviceId);
      } catch (e) {
        statusBadge.textContent = 'Yetkisiz';
        statusBadge.className = 'pill err';
        log(`Kimlik doğrulama hatası: ${e.message}`);
      }
    };

    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
        return;
      }
      if (msg.method === 'devices.connected') {
        devices = devices.filter((d) => d.deviceId !== msg.params.device.deviceId).concat(msg.params.device);
        renderDevices();
        log(`Cihaz bağlandı: ${msg.params.device.deviceName}`);
        if (!selectedDeviceId) selectDevice(msg.params.device.deviceId);
      } else if (msg.method === 'devices.disconnected') {
        devices = devices.filter((d) => d.deviceId !== msg.params.deviceId);
        renderDevices();
        log(`Cihaz ayrıldı: ${msg.params.deviceId}`);
      } else if (
        (msg.method === 'scripts.changed' ||
          msg.method === 'configs.changed' ||
          msg.method === 'libs.changed' ||
          msg.method === 'bundles.changed') &&
        msg.params.deviceId === selectedDeviceId
      ) {
        selectDevice(selectedDeviceId);
      }
    };

    ws.onclose = () => {
      statusBadge.textContent = 'Bağlı Değil';
      statusBadge.className = 'pill';
      refreshBtn.disabled = true;
    };
  };

  refreshBtn.onclick = async () => {
    const res = await sendRpc('devices.list');
    devices = res.devices || [];
    renderDevices();
    if (selectedDeviceId) await selectDevice(selectedDeviceId);
  };

  loadServerInfo();
  syncEditorVisuals();
})();
