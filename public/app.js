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
  let installedApps = [];
  let hookedPackages = [];
  let selectedScript = null;
  let selectedBundleId = null;
  let selectedLibId = null;
  let selectedConfigId = null;
  let activeMainView = 'welcome';
  let appsRnOnly = true;
  let appsSearchQuery = '';
  let isDirty = false;
  let logCount = 0;
  let deviceLogStreaming = false;
  let logEntries = [];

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
  const copyPairUriBtn = $('copyPairUriBtn');
  const pairQrContainer = $('pairQrContainer');
  const pairQrHint = $('pairQrHint');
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
  const saveRestartBtn = $('saveRestartBtn');
  const saveScriptBtn = $('saveScriptBtn');
  const exportBackupBtn = $('exportBackupBtn');
  const importBackupBtn = $('importBackupBtn');
  const importBackupInput = $('importBackupInput');
  const logCatFilter = $('logCatFilter');
  const toggleDeviceLogsBtn = $('toggleDeviceLogsBtn');
  const exportLogsBtn = $('exportLogsBtn');
  const codeShell = $('codeShell');
  const gutter = $('gutter');
  const codeHighlight = $('codeHighlight');
  const codeInput = $('codeInput');
  const cursorStatus = $('cursorStatus');
  const fileSizeStatus = $('fileSizeStatus');
  const consoleDrawer = $('consoleDrawer');
  const consoleResizeHandle = $('consoleResizeHandle');
  const consoleHeader = $('consoleHeader');
  const consoleToggleIcon = $('consoleToggleIcon');
  const logCountPill = $('logCountPill');
  const logBox = $('logBox');
  const clearLogBtn = $('clearLogBtn');
  const replPkgSelect = $('replPkgSelect');
  const replCodeInput = $('replCodeInput');
  const replRunBtn = $('replRunBtn');
  const toastContainer = $('toastContainer');
  const bundleDetailContainer = $('bundleDetailContainer');
  const libDetailContainer = $('libDetailContainer');
  const appsManagerContainer = $('appsManagerContainer');

  function switchMainView(name) {
    activeMainView = name;
    ['welcome', 'editor', 'bundle', 'lib', 'apps'].forEach((v) => {
      const el = $(`view-${v}`);
      if (el) el.classList.toggle('active', v === name);
    });
  }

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

  // ── Console Resize / Collapse / Clear / Device Log Stream / Export ───────
  const DEFAULT_CONSOLE_HEIGHT = 190;
  function applyConsoleHeight(px, persist = false) {
    const maxH = Math.max(220, Math.round(window.innerHeight * 0.78));
    const clamped = Math.max(110, Math.min(maxH, Math.round(px)));
    consoleDrawer.style.height = `${clamped}px`;
    if (persist) {
      try { localStorage.setItem('xhermes_console_height', String(clamped)); } catch {}
    }
  }
  try {
    const savedH = Number(localStorage.getItem('xhermes_console_height'));
    if (Number.isFinite(savedH) && savedH >= 110) applyConsoleHeight(savedH, false);
  } catch {}

  if (consoleResizeHandle) {
    let dragging = false;
    let startY = 0;
    let startH = DEFAULT_CONSOLE_HEIGHT;

    consoleResizeHandle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (consoleDrawer.classList.contains('collapsed')) {
        consoleDrawer.classList.remove('collapsed');
        consoleToggleIcon.textContent = '▾';
      }
      dragging = true;
      startY = e.clientY;
      startH = consoleDrawer.getBoundingClientRect().height || DEFAULT_CONSOLE_HEIGHT;
      consoleDrawer.classList.add('resizing');
      consoleResizeHandle.setPointerCapture?.(e.pointerId);
    });

    consoleResizeHandle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const delta = startY - e.clientY;
      applyConsoleHeight(startH + delta, false);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      consoleDrawer.classList.remove('resizing');
      consoleResizeHandle.releasePointerCapture?.(e.pointerId);
      const finalH = consoleDrawer.getBoundingClientRect().height;
      if (finalH >= 110) applyConsoleHeight(finalH, true);
    };
    consoleResizeHandle.addEventListener('pointerup', endDrag);
    consoleResizeHandle.addEventListener('pointercancel', endDrag);

    consoleResizeHandle.addEventListener('dblclick', () => {
      consoleDrawer.classList.remove('collapsed');
      consoleToggleIcon.textContent = '▾';
      applyConsoleHeight(DEFAULT_CONSOLE_HEIGHT, true);
    });
  }

  consoleHeader.onclick = (e) => {
    if (e.target.closest('button, select')) return;
    const collapsed = consoleDrawer.classList.toggle('collapsed');
    consoleToggleIcon.textContent = collapsed ? '▸' : '▾';
  };
  clearLogBtn.onclick = (e) => {
    e.stopPropagation();
    logBox.innerHTML = '';
    logEntries = [];
    logCount = 0;
    logCountPill.textContent = '0';
  };

  function refreshReplPackageOptions() {
    if (!replPkgSelect) return;
    const prev = replPkgSelect.value;
    const pkgs = Array.from(
      new Set([
        ...configs.filter((c) => c.enabled).map((c) => c.targetPackage),
        ...configs.map((c) => c.targetPackage),
      ].filter(Boolean)),
    );
    replPkgSelect.innerHTML = pkgs.length
      ? pkgs.map((p) => `<option value="${escHtml(p)}" ${p === prev ? 'selected' : ''}>${escHtml(p)}</option>`).join('')
      : '<option value="">Hedef paket…</option>';
  }

  async function runHermesRepl() {
    if (!selectedDeviceId) return toast('Önce bağlı bir Android cihaz seçin.', 'warn');
    const pkg = (replPkgSelect?.value || '').trim();
    const code = (replCodeInput?.value || '').trim();
    if (!pkg) return toast('REPL için önce bir hedef uygulama seçin.', 'warn');
    if (!code) return;
    consoleDrawer.classList.remove('collapsed');
    log(`[REPL > ${pkg}] ${code}`, 'info', 'js');
    if (replRunBtn) replRunBtn.disabled = true;
    try {
      const res = await sendRpc('repl.eval', { deviceId: selectedDeviceId, packageName: pkg, code, timeoutMs: 12000 });
      if (res && res.ok) {
        log(`[REPL <= ${pkg} (${res.durationMs ?? 0}ms)] ${res.value}`, 'ok', 'js');
      } else {
        log(`[REPL ERR ${pkg}] ${res?.error || 'Evaluation failed'}`, 'err', 'error');
      }
      if (replCodeInput) replCodeInput.value = '';
    } catch (err) {
      log(`[REPL ERR ${pkg}] ${err.message}`, 'err', 'error');
    } finally {
      if (replRunBtn) replRunBtn.disabled = false;
    }
  }

  if (replRunBtn) replRunBtn.onclick = () => runHermesRepl();
  if (replCodeInput) {
    replCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runHermesRepl();
      }
    });
  }

  function appendDeviceLogEntry(entry) {
    const item = {
      timestamp: entry.timestamp || new Date().toLocaleTimeString(),
      level: entry.level || 'info',
      tag: entry.tag || 'XHermes',
      category: entry.category || 'xhermes',
      message: entry.message || '',
    };
    logEntries.push(item);
    if (logEntries.length > 500) logEntries.shift();
    if (!matchesLogFilter(item)) return;
    renderSingleLogLine(item);
  }

  function matchesLogFilter(item) {
    const f = logCatFilter ? logCatFilter.value : 'all';
    if (f === 'all') return true;
    if (f === 'error') return item.level === 'error' || item.level === 'warn';
    return item.category === f;
  }

  function renderSingleLogLine(item) {
    logCount++;
    logCountPill.textContent = String(logCount);
    const line = document.createElement('div');
    const cls = item.level === 'error' ? 'err' : item.level === 'warn' ? 'warn' : item.category === 'ffi' ? 'ok' : '';
    line.className = 'log-line ' + cls;
    line.textContent = `[${item.timestamp}] [${item.tag}/${String(item.category).toUpperCase()}] ${item.message}`;
    logBox.appendChild(line);
    logBox.scrollTop = logBox.scrollHeight;
  }

  function rerenderFilteredLogs() {
    logBox.innerHTML = '';
    logCount = 0;
    logEntries.filter(matchesLogFilter).forEach(renderSingleLogLine);
    logCountPill.textContent = String(logCount);
  }

  if (logCatFilter) {
    logCatFilter.onchange = (e) => {
      e.stopPropagation();
      rerenderFilteredLogs();
    };
  }

  if (toggleDeviceLogsBtn) {
    toggleDeviceLogsBtn.onclick = async (e) => {
      e.stopPropagation();
      if (!selectedDeviceId) return toast('Önce bir Android cihaz seçin.', 'warn');
      try {
        if (deviceLogStreaming) {
          await sendRpc('logs.stop', { deviceId: selectedDeviceId });
          deviceLogStreaming = false;
          toggleDeviceLogsBtn.textContent = '▶ Cihaz Logları';
          toggleDeviceLogsBtn.className = 'secondary small';
          log('Cihaz logcat akışı durduruldu.', 'info');
        } else {
          await sendRpc('logs.start', { deviceId: selectedDeviceId });
          deviceLogStreaming = true;
          toggleDeviceLogsBtn.textContent = '⏹ Logları Durdur';
          toggleDeviceLogsBtn.className = 'success small';
          consoleDrawer.classList.remove('collapsed');
          consoleToggleIcon.textContent = '▾';
          log('Canlı cihaz logcat akışı başlatıldı (XHermes / FFI / ReactNativeJS).', 'ok');
        }
      } catch (err) {
        const msg = err.message.includes('Method not found')
          ? 'Canlı log akışı için cihazda XHermes Android v1.4.0+ kurulu olmalıdır.'
          : err.message;
        toast(msg, 'err', 4500);
      }
    };
  }

  if (exportLogsBtn) {
    exportLogsBtn.onclick = (e) => {
      e.stopPropagation();
      const lines = logEntries.length
        ? logEntries.map((l) => `[${l.timestamp}] [${String(l.level).toUpperCase()}] [${l.tag}] ${l.message}`).join('\n')
        : logBox.innerText;
      if (!lines.trim()) return toast('Dışa aktarılacak log yok.', 'warn');
      const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `xhermes-logs-${Date.now()}.log`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast('Loglar indirildi', 'ok');
    };
  }

  async function restartTargetPackage(pkg) {
    if (!selectedDeviceId || !pkg) return;
    try {
      const res = await sendRpc('apps.restart', { deviceId: selectedDeviceId, packageName: pkg });
      log(`Uygulama yeniden başlatıldı: ${pkg}${res?.usedRoot ? ' (root)' : ''}`, 'ok');
      toast(`Yeniden başlatıldı: ${pkg}`, 'ok');
    } catch (err) {
      const msg = err.message.includes('Method not found')
        ? 'Uzaktan yeniden başlatma için cihazda XHermes Android v1.4.0+ kurulu olmalıdır.'
        : err.message;
      log(`Yeniden başlatma hatası (${pkg}): ${msg}`, 'err');
      toast(msg, 'err', 4500);
    }
  }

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
      if (target === 'configs' && selectedDeviceId) {
        openAppsManager(selectedConfigId);
      }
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
      const toolsCount =
        mcpRes?.toolsCount ??
        infoRes.mcpToolsCount ??
        (Array.isArray(mcpRes?.tools) ? mcpRes.tools.length : 0);
      mcpBadge.textContent = infoRes.mcpEnabled ? `MCP (${toolsCount})` : 'MCP: Off';
      mcpBadge.className = 'pill ' + (infoRes.mcpEnabled ? 'info' : '');
      mcpToolsCountBadge.textContent = infoRes.mcpEnabled ? `${toolsCount} araç` : 'Kapalı';

      if (mcpRes?.tools && Array.isArray(mcpRes.tools)) {
        mcpToolsList.innerHTML = mcpRes.tools
          .map((t) => `<span class="mcp-tool-chip" title="${escHtml(t.description)}">${escHtml(t.name)}</span>`)
          .join('');
      }
    } catch {}
  }

  function buildPairUri() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${location.host}`;
    const tok = tokenInput.value.trim();
    const params = new URLSearchParams({ url: wsUrl });
    if (tok) params.set('token', tok);
    return { wsUrl, tok, uri: `xhermes://pair?${params.toString()}` };
  }

  function updateModalSnippets() {
    const { wsUrl, tok, uri } = buildPairUri();
    deviceWsUrlBox.value = wsUrl;

    if (pairQrContainer && window.XHermesQR) {
      try {
        pairQrContainer.innerHTML = window.XHermesQR.renderQrSvg(uri, { quietZone: 2 });
        if (pairQrHint) {
          pairQrHint.textContent = tok
            ? 'QR kodu sunucu adresini ve aktif Auth Token bilgisini içerir.'
            : 'İpucu: Üstteki Token alanına erişim tokenını girerseniz QR koda otomatik eklenir.';
        }
      } catch (err) {
        pairQrContainer.innerHTML = `<span style="color:#b00020;font-size:11px;padding:6px;text-align:center">QR üretilemedi</span>`;
      }
    }

    const snippet = {
      mcpServers: {
        xhermes: {
          url: `${location.origin}/mcp`,
          headers: {
            Authorization: `Bearer ${tok || '<XHERMES_TOKEN>'}`,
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

  if (copyPairUriBtn) {
    copyPairUriBtn.onclick = async () => {
      const { uri } = buildPairUri();
      await navigator.clipboard.writeText(uri);
      toast('Eşleştirme linki (xhermes://pair) panoya kopyalandı', 'ok');
    };
  }

  copyMcpBtn.onclick = async () => {
    await navigator.clipboard.writeText(mcpSnippetBox.textContent);
    toast('MCP JSON panoya kopyalandı', 'ok');
    log('MCP JSON panoya kopyalandı.', 'ok');
  };

  if (exportBackupBtn) {
    exportBackupBtn.onclick = async () => {
      if (!selectedDeviceId) return toast('Önce bağlı bir Android cihaz seçin.', 'warn');
      try {
        const res = await sendRpc('backup.export', { deviceId: selectedDeviceId });
        const blob = new Blob([JSON.stringify(res.backup || res, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `xhermes-backup-${selectedDeviceId}-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
        log('Cihaz yedeği indirildi (.json).', 'ok');
        toast('Yedek dosyası indirildi!', 'ok');
      } catch (err) {
        const msg = err.message.includes('Method not found')
          ? 'Yedekleme için cihazda XHermes Android v1.4.0+ kurulu olmalıdır.'
          : err.message;
        toast(msg, 'err', 4500);
      }
    };
  }

  if (importBackupBtn && importBackupInput) {
    importBackupBtn.onclick = () => {
      if (!selectedDeviceId) return toast('Önce bağlı bir Android cihaz seçin.', 'warn');
      importBackupInput.click();
    };
    importBackupInput.onchange = async () => {
      const file = importBackupInput.files?.[0];
      importBackupInput.value = '';
      if (!file || !selectedDeviceId) return;
      try {
        const text = await file.text();
        const backup = JSON.parse(text);
        const res = await sendRpc('backup.import', { deviceId: selectedDeviceId, backup });
        log(`Yedek geri yüklendi (${res.configsCount} uyg., ${res.scriptsCount} script).`, 'ok');
        toast(`Yedek yüklendi (${res.configsCount} uyg., ${res.scriptsCount} script)`, 'ok');
        await selectDevice(selectedDeviceId, true);
      } catch (err) {
        toast(`Yedek yükleme hatası: ${err.message}`, 'err', 4500);
      }
    };
  }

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
    refreshReplPackageOptions();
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
      el.className = 'item-card' + (selectedConfigId === cfg.id && activeMainView === 'apps' ? ' active' : '');
      const isHooked = hookedPackages.includes(cfg.targetPackage);
      const actionsHtml = toggleFields
        .map(([f, label]) => `<span class="toggle-chip ${cfg[f] ? 'on' : ''}" data-field="${f}">${label}</span>`)
        .join('');

      el.innerHTML = `
        <div class="title">
          <span style="font-family:var(--mono);font-size:12px">${escHtml(cfg.targetPackage)}</span>
          <span class="mini-tag ${isHooked ? 'post' : ''}">${isHooked ? 'LSP ✓' : 'Kayıtlı'}</span>
        </div>
        <div class="actions">${actionsHtml}</div>
      `;

      el.onclick = (e) => {
        if (e.target.closest('.toggle-chip')) return;
        openAppsManager(cfg.id);
      };

      el.querySelectorAll('.toggle-chip').forEach((chip) => {
        chip.onclick = async (e) => {
          e.stopPropagation();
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
          } catch (err) {
            log(`Hata: ${err.message}`, 'err');
            toast(err.message, 'err');
          }
        };
      });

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
      el.className = 'item-card' + (selectedLibId === l.id && activeMainView === 'lib' ? ' active' : '');
      el.innerHTML = `
        <div class="title">
          <span>${escHtml(l.name)}</span>
          <span class="mini-tag so">${escHtml(l.abi)}</span>
        </div>
        <div class="sub">${escHtml(l.loadStage)}${l.sizeBytes ? ' • ' + formatSize(l.sizeBytes) : ''}</div>
        <div class="actions">
          <button class="${l.enabled ? 'success' : 'secondary'} small" data-act="toggle">${l.enabled ? '● Aktif' : '○ Pasif'}</button>
          <button class="secondary small" data-act="inspect">Semboller ›</button>
          <button class="danger small" data-act="delete">Sil</button>
        </div>
      `;
      el.onclick = (e) => {
        if (e.target.closest('button')) return;
        openLibDetail(l);
      };
      el.querySelector('[data-act="inspect"]').onclick = (e) => {
        e.stopPropagation();
        openLibDetail(l);
      };
      el.querySelector('[data-act="toggle"]').onclick = async (e) => {
        e.stopPropagation();
        await sendRpc('libs.upsert', { deviceId: selectedDeviceId, lib: { ...l, enabled: !l.enabled } });
        await selectDevice(selectedDeviceId, true);
      };
      el.querySelector('[data-act="delete"]').onclick = async (e) => {
        e.stopPropagation();
        if (!confirm(`'${l.name}' silinsin mi?`)) return;
        await sendRpc('libs.delete', { deviceId: selectedDeviceId, id: l.id });
        if (selectedLibId === l.id) {
          selectedLibId = null;
          switchMainView('welcome');
        }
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
      el.className = 'item-card' + (selectedBundleId === b.id && activeMainView === 'bundle' ? ' active' : '');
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
          <button class="secondary small" data-act="inspect">Detay ›</button>
          <button class="danger small" data-act="delete">Kaldır</button>
        </div>
      `;
      el.onclick = (e) => {
        if (e.target.closest('button')) return;
        openBundleDetail(b);
      };
      el.querySelector('[data-act="inspect"]').onclick = (e) => {
        e.stopPropagation();
        openBundleDetail(b);
      };
      el.querySelector('[data-act="toggle"]').onclick = async (e) => {
        e.stopPropagation();
        await sendRpc('bundles.toggle', { deviceId: selectedDeviceId, id: b.id, enabled: !b.enabled });
        log(`Modül durumu: ${b.name} = ${!b.enabled ? 'Aktif' : 'Pasif'}`, 'ok');
        await selectDevice(selectedDeviceId, true);
      };
      el.querySelector('[data-act="delete"]').onclick = async (e) => {
        e.stopPropagation();
        if (!confirm(`'${b.name}' modülü kaldırılsın mı?`)) return;
        await sendRpc('bundles.delete', { deviceId: selectedDeviceId, id: b.id });
        if (selectedBundleId === b.id) {
          selectedBundleId = null;
          switchMainView('welcome');
        }
        log(`Modül kaldırıldı: ${b.name}`, 'warn');
        toast(`Modül kaldırıldı: ${b.name}`, 'info');
        await selectDevice(selectedDeviceId, true);
      };
      bundleList.appendChild(el);
    });
  }

  // ── Contextual Detail Views (Module, Library + Symbols, Installed Apps) ──
  function openBundleDetail(b) {
    selectedBundleId = b.id;
    switchMainView('bundle');
    renderBundles();

    const installedDate = b.installedAt ? new Date(b.installedAt).toLocaleString() : '—';
    const settingsList = [
      ['Orijinal Bundle Engelle', Boolean(b.settings?.blockOriginalBundle)],
      ['WebView Enjekte Et', Boolean(b.settings?.injectWebView)],
      ['WebView Debugging', Boolean(b.settings?.enableWebViewDebugging)],
      ['Hollow Process', Boolean(b.settings?.hollowProcess)],
    ];

    const libsHtml = (b.libraries && b.libraries.length)
      ? b.libraries.map((bl, idx) => `
          <div class="kv-box">
            <div class="row" style="justify-content:space-between;align-items:center;gap:8px">
              <div style="min-width:0;flex:1">
                <div class="k">${escHtml(bl.loadStage)} • ABI: ${escHtml(bl.abi)}</div>
                <div class="v">${escHtml(bl.name)} ${bl.sizeBytes ? `(${formatSize(bl.sizeBytes)})` : ''}</div>
              </div>
              <button class="secondary small" data-bd-lib-idx="${idx}" type="button">ƒ Semboller</button>
            </div>
            ${bl.sha256 ? `<div style="font-size:10px;color:var(--dim);margin-top:4px;font-family:var(--mono);word-break:break-all">SHA256: ${escHtml(bl.sha256)}</div>` : ''}
          </div>
        `).join('')
      : '<div class="empty-state">Bu modülde gömülü .so kütüphanesi yok.</div>';

    const optsSchema = Array.isArray(b.optionsSchema) ? b.optionsSchema : [];
    const optsValues = b.optionValues || {};
    const optionsCardHtml = optsSchema.length
      ? `
        <div class="detail-card">
          <h3>
            <span>Modül Ayarları (${optsSchema.length})</span>
            <button id="bdSaveOptsBtn" class="small">Ayarları Kaydet</button>
          </h3>
          <div class="form-stack">
            ${optsSchema.map((opt) => {
              const val = opt.key in optsValues ? optsValues[opt.key] : opt.default;
              if (opt.type === 'boolean') {
                return `
                  <div class="setting-switch-row">
                    <div>
                      <div class="st-title">${escHtml(opt.label)}</div>
                      ${opt.description ? `<div class="st-desc">${escHtml(opt.description)}</div>` : ''}
                    </div>
                    <input type="checkbox" data-opt-key="${escHtml(opt.key)}" data-opt-type="boolean" ${val ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--primary)" />
                  </div>`;
              }
              if (opt.type === 'select') {
                return `
                  <div class="kv-box">
                    <div class="k">${escHtml(opt.label)}${opt.description ? ` — ${escHtml(opt.description)}` : ''}</div>
                    <select data-opt-key="${escHtml(opt.key)}" data-opt-type="select" style="width:100%;margin-top:6px">
                      ${(opt.choices || []).map((c) => `<option value="${escHtml(c)}" ${String(val ?? '') === c ? 'selected' : ''}>${escHtml(c)}</option>`).join('')}
                    </select>
                  </div>`;
              }
              return `
                <div class="kv-box">
                  <div class="k">${escHtml(opt.label)}${opt.description ? ` — ${escHtml(opt.description)}` : ''}</div>
                  <input data-opt-key="${escHtml(opt.key)}" data-opt-type="${escHtml(opt.type)}" type="${opt.type === 'number' ? 'number' : 'text'}" value="${escHtml(val ?? '')}" style="width:100%;margin-top:6px" />
                </div>`;
            }).join('')}
          </div>
        </div>
      `
      : '';

    bundleDetailContainer.innerHTML = `
      <div class="detail-header">
        <div>
          <h2>${escHtml(b.name)} <span class="pill info" style="vertical-align:middle">v${escHtml(b.version)}</span></h2>
          <div class="sub">ID: ${escHtml(b.id)} • Hedef: ${escHtml(b.targetPackage)}</div>
        </div>
        <div class="row">
          <button id="bdRestartBtn" class="secondary small">↻ Yeniden Başlat</button>
          <button id="bdToggleBtn" class="${b.enabled ? 'success' : 'secondary'}">${b.enabled ? '● Aktif' : '○ Pasif'}</button>
          <button id="bdDeleteBtn" class="danger">Modülü Kaldır</button>
        </div>
      </div>

      ${optionsCardHtml}

      ${b.description ? `<div class="detail-card"><h3>Açıklama</h3><p style="margin:0;font-size:13px;line-height:1.6;color:var(--text)">${escHtml(b.description)}</p></div>` : ''}

      <div class="detail-card">
        <h3>Modül Bilgileri</h3>
        <div class="kv-grid">
          <div class="kv-box"><div class="k">Hedef Paket</div><div class="v">${escHtml(b.targetPackage)}</div></div>
          <div class="kv-box"><div class="k">Yazar</div><div class="v">${escHtml(b.author || 'Belirtilmedi')}</div></div>
          <div class="kv-box"><div class="k">Manifest Sürümü</div><div class="v">v${escHtml(b.manifestVersion || 1)}</div></div>
          <div class="kv-box"><div class="k">Kurulum Tarihi</div><div class="v">${escHtml(installedDate)}</div></div>
        </div>
      </div>

      <div class="detail-card">
        <h3>Kapsam Ayarları</h3>
        <div class="row" style="flex-wrap:wrap;gap:8px">
          ${settingsList.map(([lbl, on]) => `<span class="pill ${on ? 'ok' : ''}">${on ? '✓' : '✕'} ${lbl}</span>`).join('')}
          ${b.settings?.webViewUrl ? `<span class="pill info">URL: ${escHtml(b.settings.webViewUrl)}</span>` : ''}
        </div>
      </div>

      <div class="detail-card">
        <h3>Gömülü Dinamik Kütüphaneler (${(b.libraries || []).length})</h3>
        <div class="kv-grid">${libsHtml}</div>
      </div>

      ${b.preScript ? `
        <div class="detail-card">
          <h3><span>Pre-Script (${escHtml(b.preScriptFile || 'pre.js')})</span><button class="secondary small" id="bdCopyPre">Kopyala</button></h3>
          <pre class="code-preview">${highlightJs(b.preScript)}</pre>
        </div>
      ` : ''}

      ${b.postScript ? `
        <div class="detail-card">
          <h3><span>Post-Script (${escHtml(b.postScriptFile || 'post.js')})</span><button class="secondary small" id="bdCopyPost">Kopyala</button></h3>
          <pre class="code-preview">${highlightJs(b.postScript)}</pre>
        </div>
      ` : ''}
    `;

    const bdRestart = $('bdRestartBtn');
    if (bdRestart) bdRestart.onclick = () => restartTargetPackage(b.targetPackage);

    bundleDetailContainer.querySelectorAll('[data-bd-lib-idx]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.bdLibIdx);
        const bl = (b.libraries || [])[idx];
        if (bl) openLibDetail(bl);
      };
    });

    const bdSaveOpts = $('bdSaveOptsBtn');
    if (bdSaveOpts) {
      bdSaveOpts.onclick = async () => {
        const nextValues = {};
        bundleDetailContainer.querySelectorAll('[data-opt-key]').forEach((el) => {
          const key = el.dataset.optKey;
          const type = el.dataset.optType;
          if (type === 'boolean') nextValues[key] = Boolean(el.checked);
          else if (type === 'number') nextValues[key] = Number(el.value) || 0;
          else nextValues[key] = el.value;
        });
        try {
          await sendRpc('bundles.setOptions', { deviceId: selectedDeviceId, id: b.id, optionValues: nextValues });
          toast('Modül ayarları kaydedildi', 'ok');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          toast(`Ayarlar kaydedilemedi: ${err.message}`, 'err', 4500);
        }
      };
    }

    $('bdToggleBtn').onclick = async () => {
      await sendRpc('bundles.toggle', { deviceId: selectedDeviceId, id: b.id, enabled: !b.enabled });
      toast(`Modül ${!b.enabled ? 'etkinleştirildi' : 'devre dışı bırakıldı'}`, 'ok');
      await selectDevice(selectedDeviceId, true);
    };
    $('bdDeleteBtn').onclick = async () => {
      if (!confirm(`'${b.name}' modülü kaldırılsın mı?`)) return;
      await sendRpc('bundles.delete', { deviceId: selectedDeviceId, id: b.id });
      selectedBundleId = null;
      switchMainView('welcome');
      toast(`Modül kaldırıldı: ${b.name}`, 'info');
      await selectDevice(selectedDeviceId, true);
    };
    const cpPre = $('bdCopyPre');
    if (cpPre) cpPre.onclick = async () => { await navigator.clipboard.writeText(b.preScript); toast('Pre-Script kopyalandı', 'ok'); };
    const cpPost = $('bdCopyPost');
    if (cpPost) cpPost.onclick = async () => { await navigator.clipboard.writeText(b.postScript); toast('Post-Script kopyalandı', 'ok'); };
  }

  async function openLibDetail(lib) {
    selectedLibId = lib.id;
    switchMainView('lib');
    renderLibs();

    libDetailContainer.innerHTML = `
      <div class="detail-header">
        <div>
          <h2>${escHtml(lib.name)} <span class="pill info" style="vertical-align:middle">${escHtml(lib.abi)}</span></h2>
          <div class="sub">${escHtml(lib.fileName)} • Aşama: ${escHtml(lib.loadStage)}</div>
        </div>
        <div class="row">
          <button id="ldToggleBtn" class="${lib.enabled ? 'success' : 'secondary'}">${lib.enabled ? '● Aktif' : '○ Pasif'}</button>
          <button id="ldDeleteBtn" class="danger">Sil</button>
        </div>
      </div>

      <div class="detail-card">
        <h3>Kütüphane Bilgileri</h3>
        <div class="kv-grid">
          <div class="kv-box"><div class="k">Görünen Ad</div><div class="v">${escHtml(lib.name)}</div></div>
          <div class="kv-box"><div class="k">Dosya Adı</div><div class="v">${escHtml(lib.fileName)}</div></div>
          <div class="kv-box"><div class="k">Yükleme Aşaması</div><div class="v">${escHtml(lib.loadStage)}</div></div>
          <div class="kv-box"><div class="k">Hedef ABI</div><div class="v">${escHtml(lib.abi)}</div></div>
          <div class="kv-box"><div class="k">Boyut</div><div class="v">${lib.sizeBytes ? formatSize(lib.sizeBytes) : '—'}</div></div>
          <div class="kv-box"><div class="k">Hermes Export</div><div class="v">${escHtml(lib.hermesExportHint || '—')}</div></div>
        </div>
        ${lib.sha256 ? `<div class="kv-box"><div class="k">SHA-256</div><div class="v">${escHtml(lib.sha256)}</div></div>` : ''}
      </div>

      <div class="detail-card">
        <h3>
          <span>Dışa Aktarılan ELF Sembolleri (.dynsym)</span>
          <span id="ldSymCount" class="pill">Yükleniyor…</span>
        </h3>
        <input id="ldSymSearch" type="search" placeholder="Sembol ara (örn: sum, JNI_OnLoad, vivox)..." />
        <div id="ldSymBody"><div class="empty-state">Cihazdan ELF sembol tablosu okunuyor…</div></div>
      </div>
    `;

    $('ldToggleBtn').onclick = async () => {
      await sendRpc('libs.upsert', { deviceId: selectedDeviceId, lib: { ...lib, enabled: !lib.enabled } });
      await selectDevice(selectedDeviceId, true);
    };
    $('ldDeleteBtn').onclick = async () => {
      if (!confirm(`'${lib.name}' silinsin mi?`)) return;
      await sendRpc('libs.delete', { deviceId: selectedDeviceId, id: lib.id });
      selectedLibId = null;
      switchMainView('welcome');
      toast(`Silindi: ${lib.name}`, 'info');
      await selectDevice(selectedDeviceId, true);
    };

    try {
      const res = await sendRpc('libs.symbols', { deviceId: selectedDeviceId, fileName: lib.fileName, id: lib.id });
      const sym = res.symbols || { functions: [], objects: [], other: [], total: 0 };
      const allObjs = [...(sym.objects || []), ...(sym.other || [])];
      $('ldSymCount').textContent = `${(sym.functions || []).length} fonksiyon • ${allObjs.length} nesne • Toplam ${sym.total || 0}`;

      const renderSyms = () => {
        const q = ($('ldSymSearch')?.value || '').trim().toLowerCase();
        const fns = (sym.functions || []).filter((n) => !q || n.toLowerCase().includes(q));
        const objs = allObjs.filter((n) => !q || n.toLowerCase().includes(q));
        if (!fns.length && !objs.length) {
          $('ldSymBody').innerHTML = '<div class="empty-state">Eşleşen sembol bulunamadı.</div>';
          return;
        }
        const itemsHtml = [
          ...fns.slice(0, 400).map((s) => `<div class="symbol-item" data-sym="${escHtml(s)}" title="FFI bind() kopyalamak için tıkla"><span class="sym-name">fn ${escHtml(s)}</span><span class="sym-copy">bind()</span></div>`),
          ...objs.slice(0, 150).map((s) => `<div class="symbol-item obj" data-sym="${escHtml(s)}" title="Sembol adını kopyalamak için tıkla"><span class="sym-name">obj ${escHtml(s)}</span><span class="sym-copy">kopyala</span></div>`),
        ].join('');
        $('ldSymBody').innerHTML = `<div class="symbol-list">${itemsHtml}</div>`;
        $('ldSymBody').querySelectorAll('.symbol-item').forEach((item) => {
          item.onclick = async () => {
            const symName = item.dataset.sym;
            const snippet = item.classList.contains('obj')
              ? symName
              : `const ${symName.replace(/[^a-zA-Z0-9_$]/g, '_')} = globalThis.__XHermes.bind("${lib.name}", "${symName}", "i32", []);`;
            await navigator.clipboard.writeText(snippet);
            toast(`Kopyalandı: ${symName}`, 'ok');
          };
        });
      };
      $('ldSymSearch').addEventListener('input', renderSyms);
      renderSyms();
    } catch (e) {
      $('ldSymCount').textContent = 'Hata';
      $('ldSymCount').className = 'pill err';
      const hint = String(e.message || '').includes('Method not found')
        ? 'Bu özellik için cihazda XHermes Android v1.3.6+ kurulu olmalıdır.'
        : e.message;
      $('ldSymBody').innerHTML = `<div class="empty-state" style="color:var(--error)">${escHtml(hint)}</div>`;
    }
  }

  async function openAppsManager(focusConfigId = null) {
    if (focusConfigId !== undefined && focusConfigId !== null) {
      selectedConfigId = focusConfigId;
    }
    switchMainView('apps');
    renderConfigs();

    if (selectedDeviceId && installedApps.length === 0) {
      appsManagerContainer.innerHTML = '<div class="empty-state">Cihazdaki yüklü uygulamalar alınıyor…</div>';
      try {
        const [appsRes, hookedRes] = await Promise.all([
          sendRpc('apps.list', { deviceId: selectedDeviceId }).catch(() => ({ apps: [] })),
          sendRpc('apps.hooked', { deviceId: selectedDeviceId }).catch(() => ({ packages: [] })),
        ]);
        installedApps = appsRes.apps || [];
        hookedPackages = hookedRes.packages || [];
      } catch {}
    }

    renderAppsManagerBody();
  }

  function renderAppsManagerBody() {
    const activeCfg = configs.find((c) => c.id === selectedConfigId) || null;
    const preScripts = scripts.filter((s) => s.type === 'pre');
    const postScripts = scripts.filter((s) => s.type === 'post');

    let cfgDetailHtml = '';
    if (activeCfg) {
      const isHooked = hookedPackages.includes(activeCfg.targetPackage);
      const switches = [
        ['enabled', 'Enjeksiyonu Etkinleştir', 'Bu uygulama için tüm kancalamaları açar/kapatır.'],
        ['blockOriginalBundle', "Orijinal Bundle'ı Engelle", 'Uygulamanın kendi JS paketinin yüklenmesini iptal eder.'],
        ['injectWebView', 'WebView Enjekte Et', 'React Native yerine tam ekran WebView yükler.'],
        ['enableWebViewDebugging', 'WebView Debugging', 'Chrome DevTools ile uzaktan WebView hata ayıklamasını açar.'],
        ['hollowProcess', 'Hollow Process (İçi Boş Süreç)', 'Application.onCreate ve ContentProvider adımlarını baypas eder.'],
        ['dynamicLibrariesEnabled', 'Dynamic Library Injection (.so)', 'Seçili .so kütüphanelerini hedef sürece yükler ve __XHermes köprüsünü açar.'],
      ];
      cfgDetailHtml = `
        <div class="detail-card">
          <h3>
            <span>Hedef Yapılandırması: <code style="color:var(--text)">${escHtml(activeCfg.targetPackage)}</code></span>
            <div class="row">
              <span class="pill ${isHooked ? 'ok' : 'err'}">${isHooked ? 'LSP ✓ Kapsamda' : 'Kapsam Dışı'}</span>
              <button id="amRestartCfgBtn" class="secondary small">↻ Yeniden Başlat</button>
              <button id="amDeleteCfgBtn" class="danger small">Kaldır</button>
            </div>
          </h3>
          <div class="form-stack">
            ${switches.map(([field, title, desc]) => `
              <div class="setting-switch-row">
                <div>
                  <div class="st-title">${title}</div>
                  <div class="st-desc">${desc}</div>
                </div>
                <button class="${activeCfg[field] ? 'success' : 'secondary'} small" data-cfg-toggle="${field}">
                  ${activeCfg[field] ? '● Açık' : '○ Kapalı'}
                </button>
              </div>
            `).join('')}
          </div>
          ${activeCfg.injectWebView ? `
            <div class="row" style="margin-top:4px">
              <input id="amWebViewUrlInput" type="url" value="${escHtml(activeCfg.webViewUrl || '')}" placeholder="https://example.com" style="flex:1" />
              <button id="amSaveWebViewUrlBtn" class="small">URL Kaydet</button>
            </div>
          ` : ''}
          <div class="kv-grid">
            <div class="kv-box">
              <div class="k">Öncül Script (Pre)</div>
              <select id="amPreSelect" style="width:100%;margin-top:6px">
                <option value="">(Seçilmedi)</option>
                ${preScripts.map((s) => `<option value="${escHtml(s.id)}" ${activeCfg.preScriptId === s.id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="kv-box">
              <div class="k">Ardıl Script (Post)</div>
              <select id="amPostSelect" style="width:100%;margin-top:6px">
                <option value="">(Seçilmedi)</option>
                ${postScripts.map((s) => `<option value="${escHtml(s.id)}" ${activeCfg.postScriptId === s.id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          ${activeCfg.dynamicLibrariesEnabled ? `
            <div>
              <div class="section-title" style="margin-bottom:6px">Enjekte Edilecek .so Kütüphaneleri</div>
              <div class="row" style="flex-wrap:wrap;gap:6px">
                ${libs.length ? libs.map((l) => {
                  const sel = (activeCfg.dynamicLibraryIds || []).includes(l.id);
                  return `<span class="toggle-chip ${sel ? 'on' : ''}" data-cfg-lib="${escHtml(l.id)}">${sel ? '✓ ' : ''}${escHtml(l.name)} (${escHtml(l.loadStage)})</span>`;
                }).join('') : '<small style="color:var(--dim)">Henüz .so kütüphanesi eklenmedi.</small>'}
              </div>
            </div>
          ` : ''}
          ${(() => {
            const autoFg = libs.find((l) => (l.name || '').toLowerCase().includes('frida') || (l.fileName || '').toLowerCase().includes('frida') || (l.name || '').toLowerCase().includes('gadget'));
            const fg = Object.assign({
              enabled: false,
              libraryId: autoFg?.id || null,
              mode: 'listen',
              address: '127.0.0.1',
              port: 27042,
              scriptCode: "console.log('[XHermes] Frida Gadget script active');",
              loadStage: 'early',
            }, activeCfg.fridaGadget || {});
            return `
              <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
                <div class="row" style="justify-content:space-between;margin-bottom:8px">
                  <div>
                    <strong style="font-size:13px">Frida Gadget Hazır Modu</strong>
                    <div style="font-size:11px;color:var(--muted)">Otomatik libfrida-gadget.config.so üretir ve hedef sürece enjekte eder.</div>
                  </div>
                  <button id="amFgToggleBtn" class="${fg.enabled ? 'success' : 'secondary'} small" type="button">${fg.enabled ? 'Açık' : 'Kapalı'}</button>
                </div>
                ${fg.enabled ? `
                  <div class="grid-2" style="gap:8px;margin-bottom:8px">
                    <div>
                      <div class="section-title" style="margin-bottom:4px">Gadget .so Kütüphanesi</div>
                      <select id="amFgLibSelect" style="width:100%">
                        <option value="">(Otomatik / Seçilmedi)</option>
                        ${libs.map((l) => `<option value="${escHtml(l.id)}" ${fg.libraryId === l.id ? 'selected' : ''}>${escHtml(l.name)} (${escHtml(l.abi)})</option>`).join('')}
                      </select>
                    </div>
                    <div>
                      <div class="section-title" style="margin-bottom:4px">Mod &amp; Aşama</div>
                      <div class="row" style="gap:6px">
                        <select id="amFgModeSelect" style="flex:1">
                          <option value="listen" ${fg.mode === 'listen' ? 'selected' : ''}>Listen (Resume)</option>
                          <option value="wait" ${fg.mode === 'wait' ? 'selected' : ''}>Wait-on-Load</option>
                          <option value="script" ${fg.mode === 'script' ? 'selected' : ''}>Script</option>
                        </select>
                        <select id="amFgStageSelect" style="flex:1">
                          <option value="early" ${fg.loadStage === 'early' ? 'selected' : ''}>early</option>
                          <option value="before_bundle" ${fg.loadStage === 'before_bundle' ? 'selected' : ''}>before_bundle</option>
                          <option value="after_bundle" ${fg.loadStage === 'after_bundle' ? 'selected' : ''}>after_bundle</option>
                        </select>
                      </div>
                    </div>
                  </div>
                  ${fg.mode !== 'script' ? `
                    <div class="row" style="gap:8px;margin-bottom:8px">
                      <input id="amFgAddrInput" type="text" value="${escHtml(fg.address)}" placeholder="127.0.0.1" style="flex:2" />
                      <input id="amFgPortInput" type="number" value="${Number(fg.port) || 27042}" placeholder="27042" style="flex:1" />
                      <button id="amFgSaveBtn" class="small" type="button">Kaydet</button>
                    </div>
                  ` : `
                    <div style="margin-bottom:8px">
                      <textarea id="amFgScriptInput" rows="3" style="width:100%;font-family:var(--mono);font-size:12px">${escHtml(fg.scriptCode)}</textarea>
                      <div class="row" style="justify-content:flex-end;margin-top:6px">
                        <button id="amFgSaveBtn" class="small" type="button">Frida Script Kaydet</button>
                      </div>
                    </div>
                  `}
                ` : ''}
              </div>
            `;
          })()}
        </div>
      `;
    }

    const q = appsSearchQuery.trim().toLowerCase();
    const filteredApps = installedApps.filter((a) => {
      if (appsRnOnly && !a.isReactNative) return false;
      if (!q) return true;
      return (a.label || '').toLowerCase().includes(q) || (a.packageName || '').toLowerCase().includes(q);
    });

    appsManagerContainer.innerHTML = `
      <div class="detail-header">
        <div>
          <h2>Cihazdaki Uygulamalar</h2>
          <div class="sub">${installedApps.length} yüklü uygulama • ${installedApps.filter((a) => a.isReactNative).length} React Native • ${configs.length} kayıtlı hedef</div>
        </div>
        <button id="amRefreshAppsBtn" class="secondary small">↻ Listeyi Yenile</button>
      </div>

      ${cfgDetailHtml}

      <div class="detail-card">
        <h3>
          <span>Yüklü Uygulamalar (${filteredApps.length})</span>
          <button id="amRnFilterBtn" class="${appsRnOnly ? 'success' : 'secondary'} small">
            ${appsRnOnly ? '✓ Sadece React Native' : 'Tüm Uygulamalar'}
          </button>
        </h3>
        <input id="amAppsSearch" type="search" value="${escHtml(appsSearchQuery)}" placeholder="Uygulama adı veya paket adı ara..." />
        <div class="apps-grid">
          ${filteredApps.length ? filteredApps.slice(0, 120).map((app) => {
            const existing = configs.find((c) => c.targetPackage.toLowerCase() === app.packageName.toLowerCase());
            return `
              <div class="app-tile ${existing ? 'configured' : ''}">
                <div class="app-info">
                  <div class="app-label">${escHtml(app.label)} ${app.isReactNative ? '<span class="mini-tag pre" style="margin-left:4px">RN</span>' : ''}</div>
                  <div class="app-pkg">${escHtml(app.packageName)}</div>
                </div>
                ${existing
                  ? `<div class="row">
                       <button class="${existing.enabled ? 'success' : 'secondary'} small" data-app-toggle="${escHtml(existing.id)}">${existing.enabled ? 'Açık' : 'Kapalı'}</button>
                       <button class="secondary small" data-app-restart="${escHtml(app.packageName)}" title="Uygulamayı yeniden başlat">↻</button>
                       <button class="secondary small" data-app-open="${escHtml(existing.id)}">Ayar</button>
                     </div>`
                  : `<button class="small" data-app-add="${escHtml(app.packageName)}">+ Ekle</button>`
                }
              </div>
            `;
          }).join('') : '<div class="empty-state">Eşleşen uygulama bulunamadı.</div>'}
        </div>
      </div>
    `;

    // Wire events
    $('amRefreshAppsBtn').onclick = async () => {
      installedApps = [];
      await openAppsManager(selectedConfigId);
      toast('Uygulama listesi yenilendi', 'ok', 1800);
    };
    $('amRnFilterBtn').onclick = () => {
      appsRnOnly = !appsRnOnly;
      renderAppsManagerBody();
    };
    const searchEl = $('amAppsSearch');
    searchEl.addEventListener('input', (e) => {
      appsSearchQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderAppsManagerBody();
      const ref = $('amAppsSearch');
      if (ref) { ref.focus(); ref.setSelectionRange(pos, pos); }
    });

    appsManagerContainer.querySelectorAll('[data-app-add]').forEach((btn) => {
      btn.onclick = async () => {
        const pkg = btn.dataset.appAdd;
        const newCfg = {
          id: `cfg-web-${Math.random().toString(36).slice(2, 9)}`,
          targetPackage: pkg,
          enabled: true,
          preScriptId: preScripts[0]?.id || null,
          postScriptId: postScripts[0]?.id || null,
          preScriptEnabled: true,
          postScriptEnabled: true,
          blockOriginalBundle: false,
          injectWebView: false,
          enableWebViewDebugging: false,
          webViewUrl: '',
          hollowProcess: false,
        };
        await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: newCfg });
        selectedConfigId = newCfg.id;
        toast(`Eklendi: ${pkg}`, 'ok');
        await selectDevice(selectedDeviceId, true);
      };
    });

    appsManagerContainer.querySelectorAll('[data-app-toggle]').forEach((btn) => {
      btn.onclick = async () => {
        const cfg = configs.find((c) => c.id === btn.dataset.appToggle);
        if (!cfg) return;
        await sendRpc('configs.toggle', { deviceId: selectedDeviceId, id: cfg.id, field: 'enabled', value: !cfg.enabled });
        await selectDevice(selectedDeviceId, true);
      };
    });

    appsManagerContainer.querySelectorAll('[data-app-restart]').forEach((btn) => {
      btn.onclick = () => restartTargetPackage(btn.dataset.appRestart);
    });

    appsManagerContainer.querySelectorAll('[data-app-open]').forEach((btn) => {
      btn.onclick = () => {
        selectedConfigId = btn.dataset.appOpen;
        renderConfigs();
        renderAppsManagerBody();
        appsManagerContainer.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });

    if (activeCfg) {
      const restartBtn = $('amRestartCfgBtn');
      if (restartBtn) restartBtn.onclick = () => restartTargetPackage(activeCfg.targetPackage);
      $('amDeleteCfgBtn').onclick = async () => {
        if (!confirm(`'${activeCfg.targetPackage}' kaldırılsın mı?`)) return;
        await sendRpc('configs.delete', { deviceId: selectedDeviceId, id: activeCfg.id });
        selectedConfigId = null;
        toast(`Kaldırıldı: ${activeCfg.targetPackage}`, 'info');
        await selectDevice(selectedDeviceId, true);
      };
      appsManagerContainer.querySelectorAll('[data-cfg-toggle]').forEach((btn) => {
        btn.onclick = async () => {
          const field = btn.dataset.cfgToggle;
          await sendRpc('configs.toggle', { deviceId: selectedDeviceId, id: activeCfg.id, field, value: !activeCfg[field] });
          await selectDevice(selectedDeviceId, true);
        };
      });
      const saveUrlBtn = $('amSaveWebViewUrlBtn');
      if (saveUrlBtn) {
        saveUrlBtn.onclick = async () => {
          const url = $('amWebViewUrlInput').value.trim();
          await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: { ...activeCfg, webViewUrl: url } });
          toast('WebView URL kaydedildi', 'ok');
          await selectDevice(selectedDeviceId, true);
        };
      }
      $('amPreSelect').onchange = async (e) => {
        await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: { ...activeCfg, preScriptId: e.target.value || null } });
        toast('Pre-Script güncellendi', 'ok');
        await selectDevice(selectedDeviceId, true);
      };
      $('amPostSelect').onchange = async (e) => {
        await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: { ...activeCfg, postScriptId: e.target.value || null } });
        toast('Post-Script güncellendi', 'ok');
        await selectDevice(selectedDeviceId, true);
      };
      appsManagerContainer.querySelectorAll('[data-cfg-lib]').forEach((chip) => {
        chip.onclick = async () => {
          const libId = chip.dataset.cfgLib;
          const cur = activeCfg.dynamicLibraryIds || [];
          const next = cur.includes(libId) ? cur.filter((x) => x !== libId) : [...cur, libId];
          await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: { ...activeCfg, dynamicLibraryIds: next } });
          await selectDevice(selectedDeviceId, true);
        };
      });

      const saveFridaGadget = async (patch) => {
        const autoFg = libs.find((l) => (l.name || '').toLowerCase().includes('frida') || (l.fileName || '').toLowerCase().includes('frida') || (l.name || '').toLowerCase().includes('gadget'));
        const curFg = Object.assign({
          enabled: false,
          libraryId: autoFg?.id || null,
          mode: 'listen',
          address: '127.0.0.1',
          port: 27042,
          scriptCode: "console.log('[XHermes] Frida Gadget script active');",
          loadStage: 'early',
        }, activeCfg.fridaGadget || {});
        await sendRpc('configs.upsert', {
          deviceId: selectedDeviceId,
          config: { ...activeCfg, fridaGadget: { ...curFg, ...patch } },
        });
        toast('Frida Gadget ayarı güncellendi', 'ok');
        await selectDevice(selectedDeviceId, true);
      };
      const fgToggle = $('amFgToggleBtn');
      if (fgToggle) {
        fgToggle.onclick = () => saveFridaGadget({ enabled: !activeCfg.fridaGadget?.enabled });
      }
      const fgLibSel = $('amFgLibSelect');
      if (fgLibSel) {
        fgLibSel.onchange = (e) => saveFridaGadget({ libraryId: e.target.value || null });
      }
      const fgModeSel = $('amFgModeSelect');
      if (fgModeSel) {
        fgModeSel.onchange = (e) => saveFridaGadget({ mode: e.target.value });
      }
      const fgStageSel = $('amFgStageSelect');
      if (fgStageSel) {
        fgStageSel.onchange = (e) => saveFridaGadget({ loadStage: e.target.value });
      }
      const fgSaveBtn = $('amFgSaveBtn');
      if (fgSaveBtn) {
        fgSaveBtn.onclick = () => {
          const addrEl = $('amFgAddrInput');
          const portEl = $('amFgPortInput');
          const scriptEl = $('amFgScriptInput');
          if (scriptEl) {
            saveFridaGadget({ scriptCode: scriptEl.value });
          } else {
            const p = parseInt(portEl?.value || '27042', 10);
            saveFridaGadget({
              address: (addrEl?.value || '127.0.0.1').trim() || '127.0.0.1',
              port: Number.isFinite(p) && p > 0 && p <= 65535 ? p : 27042,
            });
          }
        };
      }
    }
  }

  function openScript(sc) {
    selectedScript = sc;
    switchMainView('editor');
    editorTitle.textContent = sc.name;
    editorTypePill.style.display = 'inline-flex';
    editorTypePill.textContent = sc.type.toUpperCase();
    editorTypePill.className = 'pill ' + (sc.type === 'pre' ? 'info' : 'ok');
    codeInput.value = sc.code || '';
    codeInput.disabled = false;
    saveScriptBtn.disabled = false;
    if (saveRestartBtn) saveRestartBtn.disabled = false;
    copyCodeBtn.disabled = false;
    downloadCodeBtn.disabled = false;
    deleteScriptBtn.style.display = sc.id.startsWith('default-') ? 'none' : 'inline-flex';
    setDirty(false);
    syncEditorVisuals();
    renderScripts();
  }

  async function selectDevice(deviceId, silent = false) {
    const deviceChanged = selectedDeviceId !== deviceId;
    selectedDeviceId = deviceId;
    if (deviceChanged) {
      installedApps = [];
      hookedPackages = [];
    }
    createScriptBtn.disabled = false;
    uploadSoBtn.disabled = false;
    installBundleBtn.disabled = false;
    addPkgBtn.disabled = false;
    if (toggleDeviceLogsBtn) toggleDeviceLogsBtn.disabled = false;
    renderDevices();

    try {
      const [sRes, cRes, lRes, bRes, stRes, hRes] = await Promise.all([
        sendRpc('scripts.list', { deviceId }),
        sendRpc('configs.list', { deviceId }).catch(() => ({ configs: [] })),
        sendRpc('libs.list', { deviceId }).catch(() => ({ libs: [], deviceAbi: '' })),
        sendRpc('bundles.list', { deviceId }).catch(() => ({ bundles: [] })),
        sendRpc('status.read', { deviceId }).catch(() => null),
        sendRpc('apps.hooked', { deviceId }).catch(() => ({ packages: [] })),
      ]);
      scripts = sRes.scripts || [];
      configs = cRes.configs || [];
      libs = lRes.libs || [];
      bundles = bRes.bundles || [];
      hookedPackages = hRes.packages || [];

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

      if (activeMainView === 'editor' && selectedScript) {
        const refreshed = scripts.find((x) => x.id === selectedScript.id);
        if (refreshed && !isDirty) openScript(refreshed);
      } else if (activeMainView === 'bundle' && selectedBundleId) {
        const refreshed = bundles.find((x) => x.id === selectedBundleId);
        if (refreshed) openBundleDetail(refreshed);
      } else if (activeMainView === 'lib' && selectedLibId) {
        const refreshed = libs.find((x) => x.id === selectedLibId);
        if (refreshed) openLibDetail(refreshed);
      } else if (activeMainView === 'apps') {
        renderAppsManagerBody();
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

  if (saveRestartBtn) {
    saveRestartBtn.onclick = async () => {
      await saveCurrentScript();
      if (!selectedScript) return;
      const targetCfg =
        configs.find(
          (c) =>
            c.enabled &&
            (c.preScriptId === selectedScript.id || c.postScriptId === selectedScript.id),
        ) || configs.find((c) => c.enabled);
      if (!targetCfg) {
        return toast('Kaydedildi, ancak yeniden başlatılacak aktif hedef uygulama yok.', 'warn');
      }
      await restartTargetPackage(targetCfg.targetPackage);
    };
  }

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
      } else if (msg.method === 'logs.entry' && msg.params?.deviceId === selectedDeviceId) {
        appendDeviceLogEntry(msg.params);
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
      if (toggleDeviceLogsBtn) {
        toggleDeviceLogsBtn.disabled = true;
        toggleDeviceLogsBtn.textContent = '▶ Cihaz Logları';
        toggleDeviceLogsBtn.className = 'secondary small';
      }
      deviceLogStreaming = false;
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
