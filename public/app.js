(() => {
  let ws = null;
  let isConnected = false;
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
  let logCount = 0;

  const $ = (id) => document.getElementById(id);

  // Header & Auth
  const statusBadge = $('statusBadge');
  const statusBadgeText = $('statusBadgeText');
  const tlsBadge = $('tlsBadge');
  const mcpBadge = $('mcpBadge');
  const serverInfoSubtitle = $('serverInfoSubtitle');
  const tokenInput = $('tokenInput');
  const toggleTokenVisBtn = $('toggleTokenVisBtn');
  const connectBtn = $('connectBtn');
  const refreshBtn = $('refreshBtn');
  const settingsBtn = $('settingsBtn');

  // Settings Modal
  const settingsModal = $('settingsModal');
  const closeModalBtn = $('closeModalBtn');
  const deviceWsUrlBox = $('deviceWsUrlBox');
  const copyDeviceUrlBtn = $('copyDeviceUrlBtn');
  const fixedTokenInput = $('fixedTokenInput');
  const saveFixedTokenBtn = $('saveFixedTokenBtn');
  const mcpSnippetBox = $('mcpSnippetBox');
  const mcpToolsCountBadge = $('mcpToolsCountBadge');
  const mcpToolsList = $('mcpToolsList');
  const copyMcpBtn = $('copyMcpBtn');

  // Sidebar & Counts
  const deviceCountBadge = $('deviceCountBadge');
  const deviceList = $('deviceList');
  const deviceTelemetry = $('deviceTelemetry');
  const tabCountScripts = $('tabCountScripts');
  const tabCountBundles = $('tabCountBundles');
  const tabCountConfigs = $('tabCountConfigs');
  const tabCountLibs = $('tabCountLibs');

  // Scripts Tab
  const newScriptNameInput = $('newScriptNameInput');
  const newScriptTypeSelect = $('newScriptTypeSelect');
  const createScriptBtn = $('createScriptBtn');
  const scriptSearchInput = $('scriptSearchInput');
  const scriptList = $('scriptList');

  // Bundles Tab
  const bundleDropzone = $('bundleDropzone');
  const bundleFileLabel = $('bundleFileLabel');
  const bundleFileInput = $('bundleFileInput');
  const installBundleBtn = $('installBundleBtn');
  const bundleList = $('bundleList');

  // Configs Tab
  const newPkgInput = $('newPkgInput');
  const addPkgBtn = $('addPkgBtn');
  const configSearchInput = $('configSearchInput');
  const configList = $('configList');

  // Libs Tab
  const soNameInput = $('soNameInput');
  const soExportInput = $('soExportInput');
  const soDropzone = $('soDropzone');
  const soFileLabel = $('soFileLabel');
  const soFileInput = $('soFileInput');
  const soStageSelect = $('soStageSelect');
  const soAbiSelect = $('soAbiSelect');
  const uploadSoBtn = $('uploadSoBtn');
  const libList = $('libList');

  // Editor & Console
  const editorTitle = $('editorTitle');
  const editorTypePill = $('editorTypePill');
  const dirtyDot = $('dirtyDot');
  const wrapToggleBtn = $('wrapToggleBtn');
  const copyCodeBtn = $('copyCodeBtn');
  const downloadCodeBtn = $('downloadCodeBtn');
  const deleteScriptBtn = $('deleteScriptBtn');
  const saveScriptBtn = $('saveScriptBtn');
  const codeShell = $('codeShell');
  const gutter = $('gutter');
  const codeHighlight = $('codeHighlight');
  const codeInput = $('codeInput');
  const cursorStatus = $('cursorStatus');
  const fileSizeStatus = $('fileSizeStatus');
  const consoleDrawer = $('consoleDrawer');
  const consoleHeader = $('consoleHeader');
  const consoleToggleIcon = $('consoleToggleIcon');
  const logCountPill = $('logCountPill');
  const logBox = $('logBox');
  const clearLogBtn = $('clearLogBtn');
  const toastContainer = $('toastContainer');

  let droppedBundleFile = null;
  let droppedSoFile = null;

  tokenInput.value = localStorage.getItem('xhermes_token') || '';

  // ── Utilities ────────────────────────────────────────────────────────────
  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatSize(bytes) {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const comma = res.indexOf(',');
        resolve(comma >= 0 ? res.slice(comma + 1) : res);
      };
      reader.onerror = () => reject(reader.error || new Error('Dosya okunamadı'));
      reader.readAsDataURL(file);
    });
  }

  async function readFileHeader(file, count = 4) {
    const slice = file.slice(0, count);
    const buf = await slice.arrayBuffer();
    return new Uint8Array(buf);
  }

  function toast(message, level = 'info', durationMs = 3400) {
    const el = document.createElement('div');
    el.className = `toast ${level}`;
    el.textContent = message;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s';
      setTimeout(() => el.remove(), 220);
    }, durationMs);
  }

  function log(msg, level = 'info') {
    logCount++;
    logCountPill.textContent = String(logCount);
    const line = document.createElement('div');
    line.className = `log-line ${level}`;
    line.innerHTML = `<span class="ts">[${new Date().toLocaleTimeString()}]</span><span class="msg">${escHtml(msg)}</span>`;
    logBox.prepend(line);
    if (logBox.children.length > 250) {
      logBox.removeChild(logBox.lastChild);
    }
  }

  function setStatus(text, kind = '') {
    statusBadgeText.textContent = text;
    statusBadge.className = 'pill' + (kind ? ` ${kind}` : '');
  }

  function updateTabCounts() {
    tabCountScripts.textContent = String(scripts.length);
    tabCountBundles.textContent = String(bundles.length);
    tabCountConfigs.textContent = String(configs.length);
    tabCountLibs.textContent = String(libs.length);
  }

  // ── Console Collapse / Clear ─────────────────────────────────────────────
  consoleHeader.onclick = (e) => {
    if (e.target === clearLogBtn) return;
    const collapsed = consoleDrawer.classList.toggle('collapsed');
    consoleToggleIcon.textContent = collapsed ? '▸' : '▾';
  };
  clearLogBtn.onclick = (e) => {
    e.stopPropagation();
    logBox.innerHTML = '';
    logCount = 0;
    logCountPill.textContent = '0';
  };

  // ── Token Visibility & Enter to Connect ──────────────────────────────────
  toggleTokenVisBtn.onclick = () => {
    const isPwd = tokenInput.type === 'password';
    tokenInput.type = isPwd ? 'text' : 'password';
    toggleTokenVisBtn.textContent = isPwd ? '🙈' : '👁';
  };
  tokenInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') connectOrDisconnect();
  });

  // ── Drag & Drop Helper ───────────────────────────────────────────────────
  function wireDropzone(zone, input, labelEl, onFile) {
    const setFile = (file) => {
      if (!file) return;
      labelEl.textContent = `${file.name} (${formatSize(file.size)})`;
      onFile(file);
    };
    input.addEventListener('change', () => setFile(input.files?.[0]));
    ['dragenter', 'dragover'].forEach((evt) => {
      zone.addEventListener(evt, (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      zone.addEventListener(evt, (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
      });
    });
    zone.addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) setFile(file);
    });
  }

  wireDropzone(bundleDropzone, bundleFileInput, bundleFileLabel, (f) => {
    droppedBundleFile = f;
  });
  wireDropzone(soDropzone, soFileInput, soFileLabel, (f) => {
    droppedSoFile = f;
  });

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
      if (ch >= '0' && ch <= '9') {
        const start = i++;
        while (i < len && /[0-9a-fA-FxXbBoO._]/.test(code[i])) i++;
        out += `<span class="tok-number">${escHtml(code.slice(start, i))}</span>`;
        continue;
      }
      if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_' || ch === '$') {
        const start = i++;
        while (i < len && /[a-zA-Z0-9_$]/.test(code[i])) i++;
        const word = code.slice(start, i);
        let j = i;
        while (j < len && code[j] === ' ') j++;
        if (KEYWORDS.has(word)) {
          out += `<span class="tok-keyword">${escHtml(word)}</span>`;
        } else if (BUILTINS.has(word)) {
          out += `<span class="tok-builtin">${escHtml(word)}</span>`;
        } else if (code[j] === '(') {
          out += `<span class="tok-function">${escHtml(word)}</span>`;
        } else if (start > 0 && code[start - 1] === '.') {
          out += `<span class="tok-property">${escHtml(word)}</span>`;
        } else {
          out += escHtml(word);
        }
        continue;
      }
      if ('=+-*/%<>!&|^~?:'.includes(ch)) {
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
    const lines = val ? val.split('\n').length : 1;
    let gutterHtml = '';
    for (let i = 1; i <= lines; i++) gutterHtml += i + '\n';
    gutter.textContent = gutterHtml;
    const kb = (new Blob([val]).size / 1024).toFixed(1);
    fileSizeStatus.textContent = `${lines} satır • ${kb} KB • JavaScript`;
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

  wrapToggleBtn.onclick = () => {
    const wrapped = codeShell.classList.toggle('wrap');
    wrapToggleBtn.textContent = wrapped ? 'Kaydır: Açık' : 'Kaydır: Kapalı';
  };

  copyCodeBtn.onclick = async () => {
    if (!selectedScript) return;
    await navigator.clipboard.writeText(codeInput.value);
    toast('Kod panoya kopyalandı', 'ok');
  };

  downloadCodeBtn.onclick = () => {
    if (!selectedScript) return;
    const blob = new Blob([codeInput.value], { type: 'application/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedScript.name.replace(/[^a-zA-Z0-9._-]/g, '_')}.js`;
    a.click();
    URL.revokeObjectURL(url);
  };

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
      const [infoRes, mcpRes] = await Promise.all([
        fetch('/api/v1/info').then((r) => r.json()),
        fetch('/mcp').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      serverInfoSubtitle.textContent = `v${infoRes.serverVersion} • XHMP v${infoRes.protocolVersion}`;
      tlsBadge.textContent = infoRes.tlsEnabled ? 'HTTPS/WSS' : 'HTTP/WS';
      tlsBadge.className = 'pill ' + (infoRes.tlsEnabled ? 'ok' : '');
      mcpBadge.textContent = infoRes.mcpEnabled ? `MCP (${mcpRes?.toolsCount ?? 15})` : 'MCP: Off';
      mcpBadge.className = 'pill ' + (infoRes.mcpEnabled ? 'info' : '');

      if (mcpRes?.tools && Array.isArray(mcpRes.tools)) {
        mcpToolsCountBadge.textContent = `${mcpRes.tools.length} araç`;
        mcpToolsList.innerHTML = mcpRes.tools
          .map((t) => `<span class="mcp-tool-chip" title="${escHtml(t.description)}">${escHtml(t.name)}</span>`)
          .join('');
      }
    } catch {}
  }

  function updateModalSnippets() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    deviceWsUrlBox.value = `${proto}//${location.host}`;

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
    updateModalSnippets();
    settingsModal.classList.add('open');
  };
  closeModalBtn.onclick = () => settingsModal.classList.remove('open');
  settingsModal.onclick = (e) => {
    if (e.target === settingsModal) settingsModal.classList.remove('open');
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && settingsModal.classList.contains('open')) {
      settingsModal.classList.remove('open');
    }
  });

  copyDeviceUrlBtn.onclick = async () => {
    await navigator.clipboard.writeText(deviceWsUrlBox.value);
    toast('Sunucu adresi panoya kopyalandı', 'ok');
  };

  copyMcpBtn.onclick = async () => {
    await navigator.clipboard.writeText(mcpSnippetBox.textContent);
    toast('MCP JSON panoya kopyalandı', 'ok');
    log('MCP JSON panoya kopyalandı.', 'ok');
  };

  saveFixedTokenBtn.onclick = async () => {
    const currentToken = tokenInput.value.trim();
    const newToken = fixedTokenInput.value.trim();
    if (!currentToken) return toast('Önce üst çubuğa mevcut tokenı girin.', 'warn');
    if (newToken.length < 6) return toast('Yeni sabit token en az 6 karakter olmalıdır.', 'warn');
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
      updateModalSnippets();
      log('Sabit Auth Token kalıcı olarak kaydedildi.', 'ok');
      toast('Sabit token kaydedildi!', 'ok');
    } catch (e) {
      toast(`Hata: ${e.message}`, 'err');
    }
  };

  // ── XHMP v1 WebSocket Client ─────────────────────────────────────────────
  function sendRpc(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return reject(new Error('Sunucuya bağlı değil'));
      const id = `web-${reqSeq++}`;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
    });
  }

  function renderDevices() {
    deviceCountBadge.textContent = String(devices.length);
    deviceList.innerHTML = '';
    if (!devices.length) {
      deviceList.innerHTML = `<div class="empty-state">${isConnected ? 'Bağlı Android cihaz bekleniyor…' : 'Önce sunucuya bağlanın'}</div>`;
      deviceTelemetry.classList.remove('visible');
      return;
    }
    devices.forEach((d) => {
      const el = document.createElement('div');
      el.className = 'item-card' + (d.deviceId === selectedDeviceId ? ' active' : '');
      el.innerHTML = `
        <div class="title">
          <span>${escHtml(d.deviceName)}</span>
          <span class="pill ok" style="padding:1px 7px;font-size:10px">v${escHtml(d.appVersion)}</span>
        </div>
        <div class="sub">${escHtml(d.deviceId)}</div>
      `;
      el.onclick = () => selectDevice(d.deviceId);
      deviceList.appendChild(el);
    });
  }

  function renderScripts() {
    updateTabCounts();
    scriptList.innerHTML = '';
    const q = (scriptSearchInput.value || '').trim().toLowerCase();
    const filtered = scripts.filter(
      (sc) => !q || sc.name.toLowerCase().includes(q) || sc.id.toLowerCase().includes(q),
    );
    if (!filtered.length) {
      scriptList.innerHTML = `<div class="empty-state">${scripts.length ? 'Aramayla eşleşen betik yok' : 'Betik yok'}</div>`;
      return;
    }
    filtered.forEach((sc) => {
      const el = document.createElement('div');
      el.className = 'item-card' + (selectedScript && sc.id === selectedScript.id ? ' active' : '');
      el.innerHTML = `
        <div class="title">
          <span>${escHtml(sc.name)}</span>
          <span class="mini-tag ${sc.type === 'pre' ? 'pre' : 'post'}">${sc.type.toUpperCase()}</span>
        </div>
        <div class="sub">${escHtml(sc.id)} • ${formatSize(new Blob([sc.code || '']).size)}</div>
      `;
      el.onclick = () => {
        if (isDirty && selectedScript && selectedScript.id !== sc.id) {
          if (!confirm(`'${selectedScript.name}' betiğinde kaydedilmemiş değişiklikler var. Yine de geçilsin mi?`)) {
            return;
          }
        }
        openScript(sc);
      };
      scriptList.appendChild(el);
    });
  }
  scriptSearchInput.addEventListener('input', renderScripts);

  function renderConfigs() {
    updateTabCounts();
    configList.innerHTML = '';
    const q = (configSearchInput.value || '').trim().toLowerCase();
    const filtered = configs.filter((c) => !q || c.targetPackage.toLowerCase().includes(q));
    if (!filtered.length) {
      configList.innerHTML = `<div class="empty-state">${configs.length ? 'Eşleşen uygulama yok' : 'Hedef uygulama eklenmemiş'}</div>`;
      return;
    }

    const toggleFields = [
      ['enabled', 'Aktif'],
      ['blockOriginalBundle', 'Block'],
      ['injectWebView', 'WebView'],
      ['hollowProcess', 'Hollow'],
      ['dynamicLibrariesEnabled', 'DynLib'],
    ];
    const preScripts = scripts.filter((s) => s.type === 'pre');
    const postScripts = scripts.filter((s) => s.type === 'post');

    filtered.forEach((cfg) => {
      const el = document.createElement('div');
      el.className = 'item-card';
      el.style.cursor = 'default';
      const actionsHtml = toggleFields
        .map(([f, label]) => `<span class="toggle-chip ${cfg[f] ? 'on' : ''}" data-field="${f}">${label}</span>`)
        .join('');

      const preOpts = [
        `<option value="">Pre: (Yok)</option>`,
        ...preScripts.map(
          (s) => `<option value="${escHtml(s.id)}" ${cfg.preScriptId === s.id ? 'selected' : ''}>Pre: ${escHtml(s.name)}</option>`,
        ),
      ].join('');
      const postOpts = [
        `<option value="">Post: (Yok)</option>`,
        ...postScripts.map(
          (s) => `<option value="${escHtml(s.id)}" ${cfg.postScriptId === s.id ? 'selected' : ''}>Post: ${escHtml(s.name)}</option>`,
        ),
      ].join('');

      el.innerHTML = `
        <div class="title">
          <span style="font-family:var(--mono);font-size:12px">${escHtml(cfg.targetPackage)}</span>
          <button class="danger small icon-only" data-act="del-cfg" title="Hedefi sil">✕</button>
        </div>
        <div class="actions">${actionsHtml}</div>
        <div class="script-assign">
          <select data-assign="preScriptId">${preOpts}</select>
          <select data-assign="postScriptId">${postOpts}</select>
        </div>
      `;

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
            log(`Ayar güncellendi: ${cfg.targetPackage}.${field} = ${!cfg[field]}`, 'ok');
            await selectDevice(selectedDeviceId, true);
          } catch (e) {
            log(`Hata: ${e.message}`, 'err');
            toast(e.message, 'err');
          }
        };
      });

      el.querySelectorAll('[data-assign]').forEach((sel) => {
        sel.onchange = async () => {
          const key = sel.dataset.assign;
          const val = sel.value || null;
          try {
            await sendRpc('configs.upsert', {
              deviceId: selectedDeviceId,
              config: { ...cfg, [key]: val },
            });
            log(`Betik atandı: ${cfg.targetPackage}.${key}`, 'ok');
            toast('Betik ataması güncellendi', 'ok');
            await selectDevice(selectedDeviceId, true);
          } catch (e) {
            toast(e.message, 'err');
          }
        };
      });

      el.querySelector('[data-act="del-cfg"]').onclick = async () => {
        if (!confirm(`'${cfg.targetPackage}' hedef yapılandırması silinsin mi?`)) return;
        try {
          await sendRpc('configs.delete', { deviceId: selectedDeviceId, id: cfg.id });
          log(`Hedef silindi: ${cfg.targetPackage}`, 'warn');
          toast(`Silindi: ${cfg.targetPackage}`, 'info');
          await selectDevice(selectedDeviceId, true);
        } catch (e) {
          toast(e.message, 'err');
        }
      };

      configList.appendChild(el);
    });
  }
  configSearchInput.addEventListener('input', renderConfigs);

  function renderLibs() {
    updateTabCounts();
    libList.innerHTML = '';
    if (!libs.length) {
      libList.innerHTML = '<div class="empty-state">Kütüphane yok</div>';
      return;
    }
    libs.forEach((l) => {
      const el = document.createElement('div');
      el.className = 'item-card';
      el.style.cursor = 'default';
      el.innerHTML = `
        <div class="title">
          <span>${escHtml(l.name)}</span>
          <span class="mini-tag so">${escHtml(l.abi)}</span>
        </div>
        <div class="sub">${escHtml(l.loadStage)}${l.sizeBytes ? ' • ' + formatSize(l.sizeBytes) : ''}${l.hermesExportHint ? ' • ' + escHtml(l.hermesExportHint) : ''}</div>
        <div class="actions">
          <button class="${l.enabled ? 'success' : 'secondary'} small" data-act="toggle">${l.enabled ? '● Aktif' : '○ Pasif'}</button>
          <button class="danger small" data-act="delete">Sil</button>
        </div>
      `;
      el.querySelector('[data-act="toggle"]').onclick = async () => {
        await sendRpc('libs.upsert', { deviceId: selectedDeviceId, lib: { ...l, enabled: !l.enabled } });
        await selectDevice(selectedDeviceId, true);
      };
      el.querySelector('[data-act="delete"]').onclick = async () => {
        if (!confirm(`'${l.name}' silinsin mi?`)) return;
        await sendRpc('libs.delete', { deviceId: selectedDeviceId, id: l.id });
        log(`Kütüphane silindi: ${l.name}`, 'warn');
        toast(`Silindi: ${l.name}`, 'info');
        await selectDevice(selectedDeviceId, true);
      };
      libList.appendChild(el);
    });
  }

  function renderBundles() {
    updateTabCounts();
    bundleList.innerHTML = '';
    if (!bundles.length) {
      bundleList.innerHTML = '<div class="empty-state">Kurulu modül paketi yok</div>';
      return;
    }
    bundles.forEach((b) => {
      const el = document.createElement('div');
      el.className = 'item-card';
      el.style.cursor = 'default';
      const tags = [];
      if (b.preScript) tags.push('<span class="mini-tag pre">Pre</span>');
      if (b.postScript) tags.push('<span class="mini-tag post">Post</span>');
      if (b.libraries && b.libraries.length) tags.push(`<span class="mini-tag so">${b.libraries.length} .so</span>`);
      if (b.settings?.blockOriginalBundle) tags.push('<span class="mini-tag warn">Block</span>');
      if (b.settings?.hollowProcess) tags.push('<span class="mini-tag warn">Hollow</span>');
      if (b.settings?.injectWebView) tags.push('<span class="mini-tag">WebView</span>');

      el.innerHTML = `
        <div class="title">
          <span>${escHtml(b.name)}</span>
          <span class="pill info" style="padding:1px 7px;font-size:10px">v${escHtml(b.version)}</span>
        </div>
        <div class="sub">${escHtml(b.targetPackage)}</div>
        ${tags.length ? `<div class="tag-row">${tags.join('')}</div>` : ''}
        <div class="actions">
          <button class="${b.enabled ? 'success' : 'secondary'} small" data-act="toggle">${b.enabled ? '● Aktif' : '○ Pasif'}</button>
          <button class="danger small" data-act="delete">Kaldır</button>
        </div>
      `;
      el.querySelector('[data-act="toggle"]').onclick = async () => {
        await sendRpc('bundles.toggle', { deviceId: selectedDeviceId, id: b.id, enabled: !b.enabled });
        log(`Modül durumu: ${b.name} = ${!b.enabled ? 'Aktif' : 'Pasif'}`, 'ok');
        await selectDevice(selectedDeviceId, true);
      };
      el.querySelector('[data-act="delete"]').onclick = async () => {
        if (!confirm(`'${b.name}' modülü kaldırılsın mı?`)) return;
        await sendRpc('bundles.delete', { deviceId: selectedDeviceId, id: b.id });
        log(`Modül kaldırıldı: ${b.name}`, 'warn');
        toast(`Modül kaldırıldı: ${b.name}`, 'info');
        await selectDevice(selectedDeviceId, true);
      };
      bundleList.appendChild(el);
    });
  }

  function openScript(sc) {
    selectedScript = sc;
    editorTitle.textContent = sc.name;
    editorTypePill.style.display = 'inline-flex';
    editorTypePill.textContent = sc.type.toUpperCase();
    editorTypePill.className = 'pill ' + (sc.type === 'pre' ? 'info' : 'ok');
    codeInput.value = sc.code || '';
    codeInput.disabled = false;
    saveScriptBtn.disabled = false;
    copyCodeBtn.disabled = false;
    downloadCodeBtn.disabled = false;
    deleteScriptBtn.style.display = sc.id.startsWith('default-') ? 'none' : 'inline-flex';
    setDirty(false);
    syncEditorVisuals();
    renderScripts();
  }

  async function selectDevice(deviceId, silent = false) {
    selectedDeviceId = deviceId;
    createScriptBtn.disabled = false;
    uploadSoBtn.disabled = false;
    installBundleBtn.disabled = false;
    addPkgBtn.disabled = false;
    renderDevices();

    try {
      const [sRes, cRes, lRes, bRes, stRes] = await Promise.all([
        sendRpc('scripts.list', { deviceId }),
        sendRpc('configs.list', { deviceId }).catch(() => ({ configs: [] })),
        sendRpc('libs.list', { deviceId }).catch(() => ({ libs: [], deviceAbi: '' })),
        sendRpc('bundles.list', { deviceId }).catch(() => ({ bundles: [] })),
        sendRpc('status.read', { deviceId }).catch(() => null),
      ]);
      scripts = sRes.scripts || [];
      configs = cRes.configs || [];
      libs = lRes.libs || [];
      bundles = bRes.bundles || [];

      // Device telemetry bar
      const abi = lRes.deviceAbi || 'arm64-v8a';
      const modActive = Boolean(stRes?.moduleActive);
      const fw = stRes?.frameworkInfo || '';
      deviceTelemetry.innerHTML = `
        <span class="pill ${modActive ? 'ok' : 'err'}" style="padding:2px 8px;font-size:10px">
          ${modActive ? '● Modül Aktif' : '○ Modül Pasif'}
        </span>
        <span class="pill" style="padding:2px 8px;font-size:10px">${escHtml(abi)}</span>
        ${fw ? `<span style="color:var(--muted);font-size:10.5px">${escHtml(fw)}</span>` : ''}
      `;
      deviceTelemetry.classList.add('visible');

      renderScripts();
      renderBundles();
      renderConfigs();
      renderLibs();

      if (selectedScript) {
        const refreshed = scripts.find((x) => x.id === selectedScript.id);
        if (refreshed && !isDirty) openScript(refreshed);
      }
      if (!silent) {
        log(`Senkronize edildi (${scripts.length} betik, ${bundles.length} modül, ${configs.length} uygulama, ${libs.length} .so)`, 'ok');
      }
    } catch (e) {
      log(`Senkronizasyon hatası: ${e.message}`, 'err');
      toast(e.message, 'err');
    }
  }

  // ── Actions ──────────────────────────────────────────────────────────────
  addPkgBtn.onclick = async () => {
    if (!selectedDeviceId) return;
    const pkg = newPkgInput.value.trim();
    if (!pkg || !pkg.includes('.')) return toast('Geçerli bir paket adı girin (örn: com.example.app)', 'warn');
    if (pkg.toLowerCase() === 'android') return toast("'android' sistem paketi eklenemez!", 'err');
    const newCfg = {
      id: `cfg-web-${Math.random().toString(36).slice(2, 9)}`,
      targetPackage: pkg,
      enabled: true,
      preScriptId: scripts.find((s) => s.type === 'pre')?.id || null,
      postScriptId: scripts.find((s) => s.type === 'post')?.id || null,
      preScriptEnabled: true,
      postScriptEnabled: true,
      blockOriginalBundle: false,
      injectWebView: false,
      enableWebViewDebugging: false,
      webViewUrl: '',
      hollowProcess: false,
    };
    try {
      await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: newCfg });
      newPkgInput.value = '';
      log(`Hedef uygulama eklendi: ${pkg}`, 'ok');
      toast(`Eklendi: ${pkg}`, 'ok');
      await selectDevice(selectedDeviceId, true);
    } catch (e) {
      toast(e.message, 'err');
    }
  };
  newPkgInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !addPkgBtn.disabled) addPkgBtn.click();
  });

  installBundleBtn.onclick = async () => {
    const file = droppedBundleFile || bundleFileInput.files?.[0];
    if (!selectedDeviceId || !file) {
      return toast('Önce bir .zip veya .xhermes paket dosyası seçin.', 'warn');
    }
    const hdr = await readFileHeader(file, 4);
    if (hdr.length < 4 || hdr[0] !== 0x50 || hdr[1] !== 0x4b) {
      return toast('Geçersiz paket: Dosya geçerli bir ZIP (.zip / .xhermes) arşivi değil.', 'err');
    }
    try {
      installBundleBtn.disabled = true;
      installBundleBtn.textContent = 'Kuruluyor…';
      const base64Data = await fileToBase64(file);
      const res = await sendRpc('bundles.install', { deviceId: selectedDeviceId, base64Data });
      log(`Modül kuruldu: ${res.bundle?.name || file.name} (${res.bundle?.targetPackage || ''})`, 'ok');
      toast(`Modül kuruldu: ${res.bundle?.name || file.name}`, 'ok');
      droppedBundleFile = null;
      bundleFileInput.value = '';
      bundleFileLabel.textContent = '.xhermes veya .zip paketi (manifest.json)';
      await selectDevice(selectedDeviceId, true);
    } catch (e) {
      log(`Modül kurulum hatası: ${e.message}`, 'err');
      toast(`Kurulum hatası: ${e.message}`, 'err', 5500);
    } finally {
      installBundleBtn.disabled = !selectedDeviceId;
      installBundleBtn.textContent = 'Cihaza Kur (.xhermes / .zip)';
    }
  };

  async function saveCurrentScript() {
    if (!selectedDeviceId || !selectedScript) return;
    try {
      saveScriptBtn.disabled = true;
      const updated = { ...selectedScript, code: codeInput.value };
      await sendRpc('scripts.upsert', { deviceId: selectedDeviceId, script: updated });
      selectedScript = updated;
      setDirty(false);
      log(`Kaydedildi: ${updated.name}`, 'ok');
      toast(`Kaydedildi: ${updated.name}`, 'ok');
    } catch (e) {
      log(`Kaydetme hatası: ${e.message}`, 'err');
      toast(e.message, 'err');
    } finally {
      saveScriptBtn.disabled = !selectedScript;
    }
  }
  saveScriptBtn.onclick = saveCurrentScript;

  deleteScriptBtn.onclick = async () => {
    if (!selectedDeviceId || !selectedScript || selectedScript.id.startsWith('default-')) return;
    if (!confirm(`'${selectedScript.name}' kalıcı olarak silinsin mi?`)) return;
    await sendRpc('scripts.delete', { deviceId: selectedDeviceId, id: selectedScript.id });
    log(`Betik silindi: ${selectedScript.name}`, 'warn');
    toast(`Betik silindi: ${selectedScript.name}`, 'info');
    selectedScript = null;
    editorTitle.textContent = 'Betik Seçilmedi';
    editorTypePill.style.display = 'none';
    codeInput.value = '';
    codeInput.disabled = true;
    saveScriptBtn.disabled = true;
    copyCodeBtn.disabled = true;
    downloadCodeBtn.disabled = true;
    deleteScriptBtn.style.display = 'none';
    setDirty(false);
    syncEditorVisuals();
    await selectDevice(selectedDeviceId, true);
  };

  createScriptBtn.onclick = async () => {
    if (!selectedDeviceId) return;
    const name = newScriptNameInput.value.trim();
    if (!name) return toast('Script adı girin.', 'warn');
    const type = newScriptTypeSelect.value;
    const newSc = {
      id: `script-web-${Math.random().toString(36).slice(2, 9)}`,
      name,
      type,
      code: `// ${name} (${type})\nconsole.log("[XHermes] ${name} loaded");\n`,
    };
    await sendRpc('scripts.upsert', { deviceId: selectedDeviceId, script: newSc });
    newScriptNameInput.value = '';
    log(`Yeni betik oluşturuldu: ${name}`, 'ok');
    toast(`Oluşturuldu: ${name}`, 'ok');
    await selectDevice(selectedDeviceId, true);
    openScript(newSc);
  };
  newScriptNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !createScriptBtn.disabled) createScriptBtn.click();
  });

  uploadSoBtn.onclick = async () => {
    const file = droppedSoFile || soFileInput.files?.[0];
    if (!selectedDeviceId || !file) return toast('Önce bir .so dosyası seçin.', 'warn');
    const hdr = await readFileHeader(file, 4);
    if (hdr.length < 4 || hdr[0] !== 0x7f || hdr[1] !== 0x45 || hdr[2] !== 0x4c || hdr[3] !== 0x46) {
      return toast('Geçersiz kütüphane: Seçilen dosya geçerli bir ELF (.so) dosyası değil.', 'err');
    }
    const displayName = soNameInput.value.trim() || file.name;
    try {
      uploadSoBtn.disabled = true;
      uploadSoBtn.textContent = 'Yükleniyor…';
      const base64Data = await fileToBase64(file);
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
      log(`.so yüklendi: ${displayName} (${formatSize(file.size)})`, 'ok');
      toast(`.so yüklendi: ${displayName}`, 'ok');
      soNameInput.value = '';
      soExportInput.value = '';
      droppedSoFile = null;
      soFileInput.value = '';
      soFileLabel.textContent = 'ELF shared library (.so)';
      await selectDevice(selectedDeviceId, true);
    } catch (e) {
      log(`.so yükleme hatası: ${e.message}`, 'err');
      toast(`Yükleme hatası: ${e.message}`, 'err');
    } finally {
      uploadSoBtn.disabled = !selectedDeviceId;
      uploadSoBtn.textContent = '.so Cihaza Yükle';
    }
  };

  // ── Connect / Disconnect ─────────────────────────────────────────────────
  function connectOrDisconnect() {
    if (isConnected && ws) {
      ws.close();
      return;
    }
    const token = tokenInput.value.trim();
    if (!token) return toast('Lütfen XHERMES_TOKEN girin.', 'warn');
    localStorage.setItem('xhermes_token', token);
    if (ws) ws.close();

    setStatus('Bağlanıyor…', 'warn');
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
        isConnected = true;
        setStatus('Bağlı', 'ok');
        connectBtn.textContent = 'Kes';
        connectBtn.className = 'danger';
        refreshBtn.disabled = false;
        devices = hello.devices || [];
        renderDevices();
        log(`Hub bağlantısı kuruldu (${devices.length} cihaz)`, 'ok');
        if (devices.length === 1) selectDevice(devices[0].deviceId);
      } catch (e) {
        isConnected = false;
        setStatus('Yetkisiz', 'err');
        log(`Kimlik doğrulama hatası: ${e.message}`, 'err');
        toast(`Kimlik doğrulama hatası: ${e.message}`, 'err');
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
        log(`Cihaz bağlandı: ${msg.params.device.deviceName}`, 'ok');
        toast(`Cihaz bağlandı: ${msg.params.device.deviceName}`, 'ok');
        if (!selectedDeviceId) selectDevice(msg.params.device.deviceId);
      } else if (msg.method === 'devices.disconnected') {
        devices = devices.filter((d) => d.deviceId !== msg.params.deviceId);
        if (selectedDeviceId === msg.params.deviceId) {
          selectedDeviceId = null;
          deviceTelemetry.classList.remove('visible');
        }
        renderDevices();
        log(`Cihaz ayrıldı: ${msg.params.deviceId}`, 'warn');
        toast(`Cihaz ayrıldı: ${msg.params.deviceId}`, 'warn');
      } else if (
        (msg.method === 'scripts.changed' ||
          msg.method === 'configs.changed' ||
          msg.method === 'libs.changed' ||
          msg.method === 'bundles.changed') &&
        msg.params.deviceId === selectedDeviceId
      ) {
        selectDevice(selectedDeviceId, true);
      }
    };

    ws.onclose = () => {
      isConnected = false;
      setStatus('Bağlı Değil', '');
      connectBtn.textContent = 'Bağlan';
      connectBtn.className = '';
      refreshBtn.disabled = true;
      createScriptBtn.disabled = true;
      uploadSoBtn.disabled = true;
      installBundleBtn.disabled = true;
      addPkgBtn.disabled = true;
      devices = [];
      selectedDeviceId = null;
      renderDevices();
    };
  }

  connectBtn.onclick = connectOrDisconnect;

  refreshBtn.onclick = async () => {
    try {
      const res = await sendRpc('devices.list');
      devices = res.devices || [];
      renderDevices();
      if (selectedDeviceId) await selectDevice(selectedDeviceId);
      else if (devices.length === 1) await selectDevice(devices[0].deviceId);
      toast('Veriler yenilendi', 'info', 1800);
    } catch (e) {
      toast(e.message, 'err');
    }
  };

  loadServerInfo();
  syncEditorVisuals();

  // Auto-connect if token was previously saved
  if (tokenInput.value.trim()) {
    connectOrDisconnect();
  }
})();
