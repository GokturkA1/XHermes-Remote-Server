(() => {
  const i18n = window.XHermesI18n;
  const t = (key, vars) => (i18n ? i18n.t(key, vars) : key);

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
  const streamingDeviceIds = new Set();
  let logEntries = [];
  let lastStatusKey = 'topbar.disconnected';
  let lastStatusKind = '';
  let lastTelemetryData = null;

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
  const langToggleBtn = $('langToggleBtn');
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
  const logDeviceSelect = $('logDeviceSelect');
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

  function getDeviceNameById(deviceId) {
    if (!deviceId) return '';
    const d = devices.find((x) => x.deviceId === deviceId);
    return d ? d.deviceName : deviceId;
  }

  function pushLogEntry(entry) {
    const item = {
      timestamp: entry.timestamp || new Date().toLocaleTimeString(),
      level: entry.level || 'info',
      tag: entry.tag || 'Studio',
      category: String(entry.category || 'system').toLowerCase(),
      message: entry.message ?? '',
      deviceId: entry.deviceId || null,
      deviceName: entry.deviceName || (entry.deviceId ? getDeviceNameById(entry.deviceId) : ''),
      kind: entry.kind || 'system', // system | device | repl-in | repl-out
      meta: entry.meta || '',
    };
    logEntries.push(item);
    if (logEntries.length > 800) logEntries.shift();
    if (!matchesLogFilter(item)) return;
    renderSingleLogLine(item);
  }

  function log(msg, level = 'info', category = 'system', extra = {}) {
    pushLogEntry({
      timestamp: new Date().toLocaleTimeString(),
      level,
      tag: extra.tag || (category === 'repl' ? 'REPL' : 'Studio'),
      category,
      message: msg,
      deviceId: extra.deviceId || null,
      deviceName: extra.deviceName || '',
      kind: extra.kind || 'system',
      meta: extra.meta || '',
    });
  }

  function setStatus(keyOrText, kind = '', isKey = true) {
    lastStatusKey = isKey ? keyOrText : '';
    lastStatusKind = kind;
    statusBadgeText.textContent = isKey ? t(keyOrText) : keyOrText;
    statusBadge.className = 'pill' + (kind ? ` ${kind}` : '');
  }

  function getTargetLogDeviceId() {
    const sel = logDeviceSelect ? logDeviceSelect.value : 'all';
    if (sel && sel !== 'all') return sel;
    return selectedDeviceId || devices[0]?.deviceId || null;
  }

  function syncLogDeviceOptions() {
    if (!logDeviceSelect) return;
    const prev = logDeviceSelect.value || 'all';
    const opts = [`<option value="all">${escHtml(t('console.deviceAll'))}</option>`];
    devices.forEach((d) => {
      const streamingMark = streamingDeviceIds.has(d.deviceId) ? '● ' : '';
      opts.push(`<option value="${escHtml(d.deviceId)}">${streamingMark}${escHtml(d.deviceName)}</option>`);
    });
    logDeviceSelect.innerHTML = opts.join('');
    if (prev !== 'all' && devices.some((d) => d.deviceId === prev)) {
      logDeviceSelect.value = prev;
    } else {
      logDeviceSelect.value = 'all';
    }
    updateLogStreamButton();
  }

  function updateLogStreamButton() {
    if (!toggleDeviceLogsBtn) return;
    const targetId = getTargetLogDeviceId();
    const sel = logDeviceSelect ? logDeviceSelect.value : 'all';
    const isStreaming =
      sel === 'all'
        ? streamingDeviceIds.size > 0
        : Boolean(targetId && streamingDeviceIds.has(targetId));
    toggleDeviceLogsBtn.disabled = !isConnected || !targetId;
    toggleDeviceLogsBtn.textContent = isStreaming ? t('console.stopLogs') : t('console.startLogs');
    toggleDeviceLogsBtn.className = (isStreaming ? 'success' : 'secondary') + ' small';
  }

  function syncDeviceControls() {
    const hasDevice = Boolean(isConnected && selectedDeviceId);
    createScriptBtn.disabled = !hasDevice;
    uploadSoBtn.disabled = !hasDevice;
    installBundleBtn.disabled = !hasDevice;
    addPkgBtn.disabled = !hasDevice;
    if (exportBackupBtn) exportBackupBtn.disabled = !hasDevice;
    if (importBackupBtn) importBackupBtn.disabled = !hasDevice;
    if (replPkgSelect) replPkgSelect.disabled = !hasDevice;
    if (replCodeInput) replCodeInput.disabled = !hasDevice;
    if (replRunBtn) replRunBtn.disabled = !hasDevice;
    const hasScript = Boolean(hasDevice && selectedScript);
    codeInput.disabled = !hasScript;
    saveScriptBtn.disabled = !hasScript;
    if (saveRestartBtn) saveRestartBtn.disabled = !hasScript;
    copyCodeBtn.disabled = !hasScript;
    downloadCodeBtn.disabled = !hasScript;
    if (!hasScript) deleteScriptBtn.style.display = 'none';
    updateLogStreamButton();
  }

  function resetDeviceState() {
    selectedDeviceId = null;
    scripts = [];
    configs = [];
    libs = [];
    bundles = [];
    installedApps = [];
    hookedPackages = [];
    selectedScript = null;
    selectedBundleId = null;
    selectedLibId = null;
    selectedConfigId = null;
    lastTelemetryData = null;
    deviceTelemetry.classList.remove('visible');
    deviceTelemetry.innerHTML = '';

    editorTitle.textContent = t('editor.selectScript');
    editorTypePill.style.display = 'none';
    codeInput.value = '';
    setDirty(false);
    syncEditorVisuals();

    switchMainView('welcome');
    renderScripts();
    renderBundles();
    renderConfigs();
    renderLibs();
    refreshReplPackageOptions();
    syncDeviceControls();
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
        ...hookedPackages,
        ...bundles.filter((b) => b.enabled).map((b) => b.targetPackage),
        ...configs.filter((c) => c.enabled).map((c) => c.targetPackage),
        ...bundles.map((b) => b.targetPackage),
        ...configs.map((c) => c.targetPackage),
      ].filter(Boolean)),
    );
    replPkgSelect.innerHTML = pkgs.length
      ? pkgs.map((p) => `<option value="${escHtml(p)}" ${p === prev ? 'selected' : ''}>${escHtml(p)}</option>`).join('')
      : `<option value="">${escHtml(t('console.replNoPkg'))}</option>`;
  }

  async function runHermesRepl() {
    if (!selectedDeviceId) return toast(t('msg.selectDeviceFirst'), 'warn');
    const pkg = (replPkgSelect?.value || '').trim();
    const code = (replCodeInput?.value || '').trim();
    if (!pkg) return toast(t('msg.replSelectPkg'), 'warn');
    if (!code) return;
    consoleDrawer.classList.remove('collapsed');
    consoleToggleIcon.textContent = '▾';
    const devName = getDeviceNameById(selectedDeviceId);
    pushLogEntry({
      level: 'info',
      tag: pkg,
      category: 'repl',
      message: `› ${code}`,
      deviceId: selectedDeviceId,
      deviceName: devName,
      kind: 'repl-in',
    });
    if (replRunBtn) {
      replRunBtn.disabled = true;
      replRunBtn.textContent = t('console.replRunning');
    }
    try {
      const res = await sendRpc('repl.eval', { deviceId: selectedDeviceId, packageName: pkg, code, timeoutMs: 12000 });
      if (res && res.ok) {
        pushLogEntry({
          level: 'ok',
          tag: `${pkg} (${res.durationMs ?? 0}ms)`,
          category: 'repl',
          message: String(res.value ?? 'undefined'),
          deviceId: selectedDeviceId,
          deviceName: devName,
          kind: 'repl-out',
        });
      } else {
        pushLogEntry({
          level: 'err',
          tag: pkg,
          category: 'repl',
          message: res?.error || 'Evaluation failed',
          deviceId: selectedDeviceId,
          deviceName: devName,
          kind: 'system',
        });
      }
      if (replCodeInput) replCodeInput.value = '';
    } catch (err) {
      pushLogEntry({
        level: 'err',
        tag: pkg,
        category: 'repl',
        message: err.message,
        deviceId: selectedDeviceId,
        deviceName: devName,
        kind: 'system',
      });
    } finally {
      if (replRunBtn) {
        replRunBtn.disabled = !selectedDeviceId;
        replRunBtn.textContent = t('console.replRun');
      }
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
    const devId = entry.deviceId || selectedDeviceId || null;
    pushLogEntry({
      timestamp: entry.timestamp || new Date().toLocaleTimeString(),
      level: entry.level === 'error' ? 'err' : entry.level || 'info',
      tag: entry.tag || 'XHermes',
      category: String(entry.category || 'xhermes').toLowerCase(),
      message: entry.message || '',
      deviceId: devId,
      deviceName: getDeviceNameById(devId),
      kind: 'device',
    });
  }

  function matchesLogFilter(item) {
    const devFilter = logDeviceSelect ? logDeviceSelect.value : 'all';
    if (devFilter !== 'all' && item.deviceId && item.deviceId !== devFilter) {
      return false;
    }
    const f = logCatFilter ? logCatFilter.value : 'all';
    if (f === 'all') return true;
    if (f === 'error') return item.level === 'err' || item.level === 'error' || item.level === 'warn';
    return item.category === f;
  }

  function formatLevelPill(item) {
    if (item.kind === 'repl-in') return ['REPL', 'repl'];
    if (item.kind === 'repl-out') return ['OUT', 'ok'];
    const lvl = String(item.level || 'info').toLowerCase();
    if (lvl === 'ok') return ['OK', 'ok'];
    if (lvl === 'err' || lvl === 'error') return ['ERR', 'err'];
    if (lvl === 'warn' || lvl === 'warning') return ['WRN', 'warn'];
    if (lvl === 'debug') return ['DBG', 'debug'];
    return ['INF', 'info'];
  }

  function renderSingleLogLine(item) {
    const wasNearBottom = logBox.scrollHeight - logBox.scrollTop - logBox.clientHeight < 42;
    logCount++;
    logCountPill.textContent = String(logCount);
    const line = document.createElement('div');
    const lvlClass = item.level === 'error' ? 'err' : item.level || 'info';
    const kindClass = item.kind === 'repl-in' ? 'repl-in' : item.kind === 'repl-out' ? 'repl-out' : '';
    line.className = `log-line ${lvlClass} ${kindClass}`.trim();

    const [lvlLabel, lvlCls] = formatLevelPill(item);
    const catUpper = String(item.category || 'SYS').toUpperCase();
    const catMap = { FFI: 'cat-FFI', JS: 'cat-RN', RN: 'cat-RN', XHERMES: 'cat-CORE', CORE: 'cat-CORE', BUNDLE: 'cat-BUNDLE', REPL: 'cat-REPL', REMOTE: 'cat-REMOTE' };
    const catCls = catMap[catUpper] || '';

    const devBadge = item.deviceName
      ? `<span class="log-dev" title="${escHtml(item.deviceId || '')}">${escHtml(item.deviceName)}</span>`
      : '';
    const tagBadge = item.tag
      ? `<span class="log-cat ${catCls}">${escHtml(item.tag)}${item.kind === 'device' ? '/' + escHtml(catUpper) : ''}</span>`
      : '';

    let msgHtml = escHtml(item.message);
    if (item.kind === 'repl-out') {
      msgHtml = highlightJs(String(item.message || '')).replace(/\n$/, '');
    }

    line.innerHTML =
      `<span class="ts">${escHtml(item.timestamp)}</span>` +
      `<span class="log-lvl ${lvlCls}">${lvlLabel}</span>` +
      devBadge +
      tagBadge +
      `<span class="msg">${msgHtml}</span>`;

    logBox.appendChild(line);
    if (logBox.children.length > 800) {
      logBox.removeChild(logBox.firstChild);
    }
    if (wasNearBottom || item.kind === 'repl-in' || item.kind === 'repl-out') {
      logBox.scrollTop = logBox.scrollHeight;
    }
  }

  function rerenderFilteredLogs() {
    logBox.innerHTML = '';
    logCount = 0;
    logEntries.filter(matchesLogFilter).forEach(renderSingleLogLine);
    logCountPill.textContent = String(logCount);
    logBox.scrollTop = logBox.scrollHeight;
  }

  if (logDeviceSelect) {
    logDeviceSelect.onchange = (e) => {
      e.stopPropagation();
      updateLogStreamButton();
      rerenderFilteredLogs();
    };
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
      const sel = logDeviceSelect ? logDeviceSelect.value : 'all';
      const targetId = getTargetLogDeviceId();
      if (!targetId) return toast(t('msg.selectDeviceFirst'), 'warn');

      const stopIds =
        sel === 'all' && streamingDeviceIds.size > 0
          ? Array.from(streamingDeviceIds)
          : streamingDeviceIds.has(targetId)
            ? [targetId]
            : [];

      try {
        if (stopIds.length > 0) {
          for (const id of stopIds) {
            await sendRpc('logs.stop', { deviceId: id }).catch(() => {});
            streamingDeviceIds.delete(id);
            log(t('msg.logsStopped', { device: getDeviceNameById(id) }), 'info', 'system', { deviceId: id });
          }
          syncLogDeviceOptions();
        } else {
          await sendRpc('logs.start', { deviceId: targetId });
          streamingDeviceIds.add(targetId);
          syncLogDeviceOptions();
          consoleDrawer.classList.remove('collapsed');
          consoleToggleIcon.textContent = '▾';
          log(t('msg.logsStarted', { device: getDeviceNameById(targetId) }), 'ok', 'system', { deviceId: targetId });
        }
      } catch (err) {
        const msg = err.message.includes('Method not found')
          ? err.message
          : t('msg.logsErr', { err: err.message });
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
      if (!lines.trim()) return toast(t('msg.noLogsToExport'), 'warn');
      const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `xhermes-logs-${Date.now()}.log`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast(t('msg.logsDownloaded'), 'ok');
    };
  }

  async function restartTargetPackage(pkg) {
    if (!selectedDeviceId || !pkg) return;
    try {
      const res = await sendRpc('apps.restart', { deviceId: selectedDeviceId, packageName: pkg });
      const method = res?.usedRoot ? 'root' : 'shizuku/ipc';
      const msg = t('msg.restartSent', { pkg, method });
      log(msg, 'ok');
      toast(msg, 'ok');
    } catch (err) {
      const msg = t('msg.restartErr', { err: err.message });
      log(msg, 'err');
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
    fileSizeStatus.textContent = `${t('editor.statusStats', { lines, size: formatSize(new Blob([val]).size) })} • JavaScript`;
    updateCursorStatus();
  }

  function updateCursorStatus() {
    const pos = codeInput.selectionStart || 0;
    const before = codeInput.value.slice(0, pos);
    const lines = before.split('\n');
    cursorStatus.textContent = t('editor.statusLine', { line: lines.length, col: lines[lines.length - 1].length + 1 });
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
    wrapToggleBtn.textContent = `${t('editor.wrap')}: ${wrapped ? t('common.onShort') : t('common.offShort')}`;
  };

  copyCodeBtn.onclick = async () => {
    if (!selectedScript) return;
    await navigator.clipboard.writeText(codeInput.value);
    toast(t('msg.scriptCopied'), 'ok');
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

  const CODE_SNIPPETS = {
    ffi: `const nativeAdd = globalThis.__XHermes.bindSync('libdemo.so', 'add_i32', 'i32', ['i32', 'i32']);\nconsole.log('[XHermes] FFI result:', nativeAdd(20, 22));\n`,
    fetch: `const origFetch = globalThis.fetch;\nglobalThis.fetch = async function (...args) {\n  console.log('[XHermes] fetch ->', args[0]);\n  return origFetch.apply(this, args);\n};\n`,
    console: `['log', 'warn', 'error'].forEach((lvl) => {\n  const orig = console[lvl].bind(console);\n  console[lvl] = (...args) => orig('[XHermes]', ...args);\n});\n`,
    guard: `if (globalThis.__XHermes && globalThis.__XHermes.ffiReady) {\n  console.log('[XHermes] mode:', globalThis.__XHermes.ffiMode, 'abi:', globalThis.__XHermes.abi);\n}\n`,
  };

  document.querySelectorAll('.snippet-btn').forEach((btn) => {
    btn.onclick = () => {
      if (codeInput.disabled) return;
      const key = btn.dataset.snippet || '';
      const snippet = CODE_SNIPPETS[key] || key.replace(/\\n/g, '\n');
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
      mcpToolsCountBadge.textContent = infoRes.mcpEnabled ? t('modal.mcpToolsCount', { count: toolsCount }) : t('modal.mcpOff');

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
          pairQrHint.textContent = tok ? t('modal.qrHintWithToken') : t('modal.qrHintNoToken');
        }
      } catch (err) {
        pairQrContainer.innerHTML = `<span style="color:#b00020;font-size:11px;padding:6px;text-align:center">${escHtml(t('modal.qrError'))}</span>`;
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
    toast(t('msg.copiedUrl'), 'ok');
  };

  if (copyPairUriBtn) {
    copyPairUriBtn.onclick = async () => {
      const { uri } = buildPairUri();
      await navigator.clipboard.writeText(uri);
      toast(t('msg.copiedPair'), 'ok');
    };
  }

  copyMcpBtn.onclick = async () => {
    await navigator.clipboard.writeText(mcpSnippetBox.textContent);
    toast(t('msg.copiedMcp'), 'ok');
    log(t('msg.copiedMcp'), 'ok');
  };

  if (exportBackupBtn) {
    exportBackupBtn.onclick = async () => {
      if (!selectedDeviceId) return toast(t('msg.selectDeviceFirst'), 'warn');
      try {
        const res = await sendRpc('backup.export', { deviceId: selectedDeviceId });
        const blob = new Blob([JSON.stringify(res.backup || res, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `xhermes-backup-${selectedDeviceId}-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
        log(t('msg.backupExported'), 'ok');
        toast(t('msg.backupExported'), 'ok');
      } catch (err) {
        toast(err.message, 'err', 4500);
      }
    };
  }

  if (importBackupBtn && importBackupInput) {
    importBackupBtn.onclick = () => {
      if (!selectedDeviceId) return toast(t('msg.selectDeviceFirst'), 'warn');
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
        const msg = t('msg.backupImported', { configs: res.configsCount, scripts: res.scriptsCount });
        log(msg, 'ok');
        toast(msg, 'ok');
        await selectDevice(selectedDeviceId, true);
      } catch (err) {
        toast(t('msg.backupErr', { err: err.message }), 'err', 4500);
      }
    };
  }

  saveFixedTokenBtn.onclick = async () => {
    const currentToken = tokenInput.value.trim();
    const newToken = fixedTokenInput.value.trim();
    if (!currentToken) return toast(t('msg.tokenNeedCurrent'), 'warn');
    if (newToken.length < 6) return toast(t('msg.tokenMinLen'), 'warn');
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
      if (!res.ok) throw new Error(data.error || t('common.error'));
      tokenInput.value = newToken;
      localStorage.setItem('xhermes_token', newToken);
      fixedTokenInput.value = '';
      updateModalSnippets();
      log(t('msg.tokenSaved'), 'ok');
      toast(t('msg.tokenSaved'), 'ok');
    } catch (e) {
      toast(`${t('common.error')}: ${e.message}`, 'err');
    }
  };

  // ── XHMP v1 WebSocket Client ─────────────────────────────────────────────
  function sendRpc(method, params = {}) {
    return new Promise((resolve, reject) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return reject(new Error(t('msg.notConnected')));
      const id = `web-${reqSeq++}`;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ jsonrpc: '2.0', id, method, params }));
    });
  }

  function renderTelemetry() {
    if (!lastTelemetryData || !selectedDeviceId) {
      deviceTelemetry.classList.remove('visible');
      deviceTelemetry.innerHTML = '';
      return;
    }
    const { modActive, abi, fw } = lastTelemetryData;
    deviceTelemetry.innerHTML = `
      <span class="pill ${modActive ? 'ok' : 'err'}" style="padding:2px 8px;font-size:10px">
        ${modActive ? escHtml(t('telemetry.lsposedOk')) : escHtml(t('telemetry.lsposedNo'))}
      </span>
      <span class="pill" style="padding:2px 8px;font-size:10px">${escHtml(abi)}</span>
      ${fw ? `<span style="color:var(--muted);font-size:10.5px">${escHtml(fw)}</span>` : ''}
    `;
    deviceTelemetry.classList.add('visible');
  }

  function renderDevices() {
    deviceCountBadge.textContent = String(devices.length);
    deviceList.innerHTML = '';
    if (!devices.length) {
      deviceList.innerHTML = `<div class="empty-state">${escHtml(isConnected ? t('sidebar.waitingDevices') : t('sidebar.connectFirst'))}</div>`;
      deviceTelemetry.classList.remove('visible');
      syncLogDeviceOptions();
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
    syncLogDeviceOptions();
  }

  function renderScripts() {
    updateTabCounts();
    scriptList.innerHTML = '';
    const q = (scriptSearchInput.value || '').trim().toLowerCase();
    const filtered = scripts.filter(
      (sc) => !q || sc.name.toLowerCase().includes(q) || sc.id.toLowerCase().includes(q),
    );
    if (!filtered.length) {
      scriptList.innerHTML = `<div class="empty-state">${escHtml(scripts.length ? t('scripts.noMatch') : t('scripts.empty'))}</div>`;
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
          if (!confirm(t('editor.dirtyConfirm', { name: selectedScript.name }))) {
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
      configList.innerHTML = `<div class="empty-state">${escHtml(configs.length ? t('apps.noMatch') : t('apps.empty'))}</div>`;
      return;
    }

    const toggleFields = [
      ['enabled', t('apps.active')],
      ['blockOriginalBundle', 'Block'],
      ['injectWebView', 'WebView'],
      ['hollowProcess', 'Hollow'],
      ['dynamicLibrariesEnabled', 'DynLib'],
    ];

    filtered.forEach((cfg) => {
      const el = document.createElement('div');
      el.className = 'item-card' + (selectedConfigId === cfg.id && activeMainView === 'apps' ? ' active' : '');
      const isHooked = hookedPackages.includes(cfg.targetPackage);
      const actionsHtml = toggleFields
        .map(([f, label]) => `<span class="toggle-chip ${cfg[f] ? 'on' : ''}" data-field="${f}">${escHtml(label)}</span>`)
        .join('');

      el.innerHTML = `
        <div class="title">
          <span style="font-family:var(--mono);font-size:12px">${escHtml(cfg.targetPackage)}</span>
          <span class="mini-tag ${isHooked ? 'post' : ''}">${escHtml(isHooked ? t('apps.lspActive') : t('apps.registered'))}</span>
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
            log(t('msg.cfgUpdated', { pkg: cfg.targetPackage, field, val: !cfg[field] }), 'ok');
            await selectDevice(selectedDeviceId, true);
          } catch (err) {
            log(`${t('common.error')}: ${err.message}`, 'err');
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
      libList.innerHTML = `<div class="empty-state">${escHtml(t('libs.empty'))}</div>`;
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
          <button class="${l.enabled ? 'success' : 'secondary'} small" data-act="toggle">${escHtml(l.enabled ? t('common.active') : t('common.passive'))}</button>
          <button class="secondary small" data-act="inspect">${escHtml(t('common.symbols'))}</button>
          <button class="danger small" data-act="delete">${escHtml(t('common.delete'))}</button>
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
        try {
          await sendRpc('libs.upsert', { deviceId: selectedDeviceId, lib: { ...l, enabled: !l.enabled } });
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
      };
      el.querySelector('[data-act="delete"]').onclick = async (e) => {
        e.stopPropagation();
        if (!confirm(t('lib.deleteConfirm', { name: l.name }))) return;
        try {
          await sendRpc('libs.delete', { deviceId: selectedDeviceId, id: l.id });
          if (selectedLibId === l.id) {
            selectedLibId = null;
            switchMainView('welcome');
          }
          log(t('msg.libDeleted', { name: l.name }), 'warn');
          toast(t('msg.libDeleted', { name: l.name }), 'info');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
      };
      libList.appendChild(el);
    });
  }

  function renderBundles() {
    updateTabCounts();
    bundleList.innerHTML = '';
    if (!bundles.length) {
      bundleList.innerHTML = `<div class="empty-state">${escHtml(t('bundles.empty'))}</div>`;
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
          <button class="${b.enabled ? 'success' : 'secondary'} small" data-act="toggle">${escHtml(b.enabled ? t('common.active') : t('common.passive'))}</button>
          <button class="secondary small" data-act="inspect">${escHtml(t('common.inspect'))}</button>
          <button class="danger small" data-act="delete">${escHtml(t('common.remove'))}</button>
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
        try {
          await sendRpc('bundles.toggle', { deviceId: selectedDeviceId, id: b.id, enabled: !b.enabled });
          log(t('msg.bundleToggled', { name: b.name, state: !b.enabled ? t('common.onShort') : t('common.offShort') }), 'ok');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
      };
      el.querySelector('[data-act="delete"]').onclick = async (e) => {
        e.stopPropagation();
        if (!confirm(t('bundle.removeConfirm', { name: b.name }))) return;
        try {
          await sendRpc('bundles.delete', { deviceId: selectedDeviceId, id: b.id });
          if (selectedBundleId === b.id) {
            selectedBundleId = null;
            switchMainView('welcome');
          }
          log(t('msg.bundleRemoved', { name: b.name }), 'warn');
          toast(t('msg.bundleRemoved', { name: b.name }), 'info');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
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
      [t('bundle.optBlockOriginal'), Boolean(b.settings?.blockOriginalBundle)],
      [t('bundle.optInjectWebView'), Boolean(b.settings?.injectWebView)],
      [t('bundle.optWebViewDebug'), Boolean(b.settings?.enableWebViewDebugging)],
      [t('bundle.optHollowProcess'), Boolean(b.settings?.hollowProcess)],
    ];

    const libsHtml = (b.libraries && b.libraries.length)
      ? b.libraries.map((bl, idx) => `
          <div class="kv-box">
            <div class="row" style="justify-content:space-between;align-items:center;gap:8px">
              <div style="min-width:0;flex:1">
                <div class="k">${escHtml(bl.loadStage)} • ABI: ${escHtml(bl.abi)}</div>
                <div class="v">${escHtml(bl.name)} ${bl.sizeBytes ? `(${formatSize(bl.sizeBytes)})` : ''}</div>
              </div>
              <button class="secondary small" data-bd-lib-idx="${idx}" type="button">ƒ ${escHtml(t('common.symbols'))}</button>
            </div>
            ${bl.sha256 ? `<div style="font-size:10px;color:var(--dim);margin-top:4px;font-family:var(--mono);word-break:break-all">SHA256: ${escHtml(bl.sha256)}</div>` : ''}
          </div>
        `).join('')
      : `<div class="empty-state">${escHtml(t('bundle.noEmbeddedLibs'))}</div>`;

    const optsSchema = Array.isArray(b.optionsSchema) ? b.optionsSchema : [];
    const optsValues = b.optionValues || {};
    const optionsCardHtml = optsSchema.length
      ? `
        <div class="detail-card">
          <h3>
            <span>${escHtml(t('bundle.optionsTitle', { count: optsSchema.length }))}</span>
            <button id="bdSaveOptsBtn" class="small">${escHtml(t('bundle.saveOptions'))}</button>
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
          <div class="sub">${escHtml(t('bundle.idTarget', { id: b.id, pkg: b.targetPackage }))}</div>
        </div>
        <div class="row">
          <button id="bdRestartBtn" class="secondary small">${escHtml(t('common.restart'))}</button>
          <button id="bdToggleBtn" class="${b.enabled ? 'success' : 'secondary'}">${escHtml(b.enabled ? t('common.active') : t('common.passive'))}</button>
          <button id="bdDeleteBtn" class="danger">${escHtml(t('bundle.removeBtn'))}</button>
        </div>
      </div>

      ${optionsCardHtml}

      ${b.description ? `<div class="detail-card"><h3>${escHtml(t('bundle.description'))}</h3><p style="margin:0;font-size:13px;line-height:1.6;color:var(--text)">${escHtml(b.description)}</p></div>` : ''}

      <div class="detail-card">
        <h3>${escHtml(t('bundle.infoTitle'))}</h3>
        <div class="kv-grid">
          <div class="kv-box"><div class="k">${escHtml(t('bundle.targetPackage'))}</div><div class="v">${escHtml(b.targetPackage)}</div></div>
          <div class="kv-box"><div class="k">${escHtml(t('bundle.author'))}</div><div class="v">${escHtml(b.author || t('common.unspecified'))}</div></div>
          <div class="kv-box"><div class="k">${escHtml(t('bundle.manifestVersion'))}</div><div class="v">v${escHtml(b.manifestVersion || 1)}</div></div>
          <div class="kv-box"><div class="k">${escHtml(t('bundle.installedAt'))}</div><div class="v">${escHtml(installedDate)}</div></div>
        </div>
      </div>

      <div class="detail-card">
        <h3>${escHtml(t('bundle.scopeSettings'))}</h3>
        <div class="row" style="flex-wrap:wrap;gap:8px">
          ${settingsList.map(([lbl, on]) => `<span class="pill ${on ? 'ok' : ''}">${on ? '✓' : '✕'} ${escHtml(lbl)}</span>`).join('')}
          ${b.settings?.webViewUrl ? `<span class="pill info">URL: ${escHtml(b.settings.webViewUrl)}</span>` : ''}
        </div>
      </div>

      <div class="detail-card">
        <h3>${escHtml(t('bundle.embeddedLibs', { count: (b.libraries || []).length }))}</h3>
        <div class="kv-grid">${libsHtml}</div>
      </div>

      ${b.preScript ? `
        <div class="detail-card">
          <h3><span>Pre-Script (${escHtml(b.preScriptFile || 'pre.js')})</span><button class="secondary small" id="bdCopyPre">${escHtml(t('editor.copy'))}</button></h3>
          <pre class="code-preview">${highlightJs(b.preScript)}</pre>
        </div>
      ` : ''}

      ${b.postScript ? `
        <div class="detail-card">
          <h3><span>Post-Script (${escHtml(b.postScriptFile || 'post.js')})</span><button class="secondary small" id="bdCopyPost">${escHtml(t('editor.copy'))}</button></h3>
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
          toast(t('msg.bundleOptsSaved'), 'ok');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          toast(t('msg.bundleOptsErr', { err: err.message }), 'err', 4500);
        }
      };
    }

    $('bdToggleBtn').onclick = async () => {
      try {
        await sendRpc('bundles.toggle', { deviceId: selectedDeviceId, id: b.id, enabled: !b.enabled });
        toast(t('msg.bundleToggled', { name: b.name, state: !b.enabled ? t('common.onShort') : t('common.offShort') }), 'ok');
        await selectDevice(selectedDeviceId, true);
      } catch (err) {
        log(`${t('common.error')}: ${err.message}`, 'err');
        toast(err.message, 'err', 4500);
      }
    };
    $('bdDeleteBtn').onclick = async () => {
      if (!confirm(t('bundle.removeConfirm', { name: b.name }))) return;
      try {
        await sendRpc('bundles.delete', { deviceId: selectedDeviceId, id: b.id });
        selectedBundleId = null;
        switchMainView('welcome');
        toast(t('msg.bundleRemoved', { name: b.name }), 'info');
        await selectDevice(selectedDeviceId, true);
      } catch (err) {
        log(`${t('common.error')}: ${err.message}`, 'err');
        toast(err.message, 'err', 4500);
      }
    };
    const cpPre = $('bdCopyPre');
    if (cpPre) cpPre.onclick = async () => { await navigator.clipboard.writeText(b.preScript); toast(t('msg.preCopied'), 'ok'); };
    const cpPost = $('bdCopyPost');
    if (cpPost) cpPost.onclick = async () => { await navigator.clipboard.writeText(b.postScript); toast(t('msg.postCopied'), 'ok'); };
  }

  async function openLibDetail(lib) {
    selectedLibId = lib.id;
    switchMainView('lib');
    renderLibs();

    libDetailContainer.innerHTML = `
      <div class="detail-header">
        <div>
          <h2>${escHtml(lib.name)} <span class="pill info" style="vertical-align:middle">${escHtml(lib.abi)}</span></h2>
          <div class="sub">${escHtml(t('lib.stageSub', { file: lib.fileName, stage: lib.loadStage }))}</div>
        </div>
        <div class="row">
          <button id="ldToggleBtn" class="${lib.enabled ? 'success' : 'secondary'}">${escHtml(lib.enabled ? t('common.active') : t('common.passive'))}</button>
          <button id="ldDeleteBtn" class="danger">${escHtml(t('common.delete'))}</button>
        </div>
      </div>

      <div class="detail-card">
        <h3>${escHtml(t('lib.infoTitle'))}</h3>
        <div class="kv-grid">
          <div class="kv-box"><div class="k">${escHtml(t('lib.displayName'))}</div><div class="v">${escHtml(lib.name)}</div></div>
          <div class="kv-box"><div class="k">${escHtml(t('lib.fileName'))}</div><div class="v">${escHtml(lib.fileName)}</div></div>
          <div class="kv-box"><div class="k">${escHtml(t('lib.loadStage'))}</div><div class="v">${escHtml(lib.loadStage)}</div></div>
          <div class="kv-box"><div class="k">${escHtml(t('lib.targetAbi'))}</div><div class="v">${escHtml(lib.abi)}</div></div>
          <div class="kv-box"><div class="k">${escHtml(t('lib.size'))}</div><div class="v">${lib.sizeBytes ? formatSize(lib.sizeBytes) : '—'}</div></div>
          <div class="kv-box"><div class="k">${escHtml(t('lib.hermesExport'))}</div><div class="v">${escHtml(lib.hermesExportHint || '—')}</div></div>
        </div>
        ${lib.sha256 ? `<div class="kv-box"><div class="k">SHA-256</div><div class="v">${escHtml(lib.sha256)}</div></div>` : ''}
      </div>

      <div class="detail-card">
        <h3>
          <span>${escHtml(t('lib.elfSymbols'))}</span>
          <span id="ldSymCount" class="pill">${escHtml(t('common.loading'))}</span>
        </h3>
        <input id="ldSymSearch" type="search" placeholder="${escHtml(t('lib.symSearchPlaceholder'))}" />
        <div id="ldSymBody"><div class="empty-state">${escHtml(t('lib.symLoading'))}</div></div>
      </div>
    `;

    $('ldToggleBtn').onclick = async () => {
      try {
        await sendRpc('libs.upsert', { deviceId: selectedDeviceId, lib: { ...lib, enabled: !lib.enabled } });
        await selectDevice(selectedDeviceId, true);
      } catch (err) {
        log(`${t('common.error')}: ${err.message}`, 'err');
        toast(err.message, 'err', 4500);
      }
    };
    $('ldDeleteBtn').onclick = async () => {
      if (!confirm(t('lib.deleteConfirm', { name: lib.name }))) return;
      try {
        await sendRpc('libs.delete', { deviceId: selectedDeviceId, id: lib.id });
        selectedLibId = null;
        switchMainView('welcome');
        toast(t('msg.libDeleted', { name: lib.name }), 'info');
        await selectDevice(selectedDeviceId, true);
      } catch (err) {
        log(`${t('common.error')}: ${err.message}`, 'err');
        toast(err.message, 'err', 4500);
      }
    };

    try {
      const res = await sendRpc('libs.symbols', { deviceId: selectedDeviceId, fileName: lib.fileName, id: lib.id });
      const sym = res.symbols || { functions: [], objects: [], other: [], total: 0 };
      const allObjs = [...(sym.objects || []), ...(sym.other || [])];
      $('ldSymCount').textContent = t('lib.symCount', { fns: (sym.functions || []).length, objs: allObjs.length, total: sym.total || 0 });

      const renderSyms = () => {
        const q = ($('ldSymSearch')?.value || '').trim().toLowerCase();
        const fns = (sym.functions || []).filter((n) => !q || n.toLowerCase().includes(q));
        const objs = allObjs.filter((n) => !q || n.toLowerCase().includes(q));
        if (!fns.length && !objs.length) {
          $('ldSymBody').innerHTML = `<div class="empty-state">${escHtml(t('lib.symEmpty'))}</div>`;
          return;
        }
        const itemsHtml = [
          ...fns.slice(0, 400).map((s) => `<div class="symbol-item" data-sym="${escHtml(s)}" title="${escHtml(t('lib.symBindTitle'))}"><span class="sym-name">fn ${escHtml(s)}</span><span class="sym-copy">bind()</span></div>`),
          ...objs.slice(0, 150).map((s) => `<div class="symbol-item obj" data-sym="${escHtml(s)}" title="${escHtml(t('lib.symCopyTitle'))}"><span class="sym-name">obj ${escHtml(s)}</span><span class="sym-copy">${escHtml(t('lib.symCopyLabel'))}</span></div>`),
        ].join('');
        $('ldSymBody').innerHTML = `<div class="symbol-list">${itemsHtml}</div>`;
        $('ldSymBody').querySelectorAll('.symbol-item').forEach((item) => {
          item.onclick = async () => {
            const symName = item.dataset.sym;
            const snippet = item.classList.contains('obj')
              ? symName
              : `const ${symName.replace(/[^a-zA-Z0-9_$]/g, '_')} = globalThis.__XHermes.bind("${lib.name}", "${symName}", "i32", []);`;
            await navigator.clipboard.writeText(snippet);
            toast(t('msg.copied', { text: symName }), 'ok');
          };
        });
      };
      $('ldSymSearch').addEventListener('input', renderSyms);
      renderSyms();
    } catch (e) {
      $('ldSymCount').textContent = t('common.error');
      $('ldSymCount').className = 'pill err';
      $('ldSymBody').innerHTML = `<div class="empty-state" style="color:var(--error)">${escHtml(e.message)}</div>`;
    }
  }

  async function openAppsManager(focusConfigId = null) {
    if (focusConfigId !== undefined && focusConfigId !== null) {
      selectedConfigId = focusConfigId;
    }
    switchMainView('apps');
    renderConfigs();

    if (selectedDeviceId && installedApps.length === 0) {
      appsManagerContainer.innerHTML = `<div class="empty-state">${escHtml(t('apps.loading'))}</div>`;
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
        ['enabled', t('apps.swEnabled'), t('apps.swEnabledDesc')],
        ['blockOriginalBundle', t('apps.swBlock'), t('apps.swBlockDesc')],
        ['injectWebView', t('apps.swWebView'), t('apps.swWebViewDesc')],
        ['enableWebViewDebugging', t('apps.swWebViewDebug'), t('apps.swWebViewDebugDesc')],
        ['hollowProcess', t('apps.swHollow'), t('apps.swHollowDesc')],
        ['dynamicLibrariesEnabled', t('apps.swDynLib'), t('apps.swDynLibDesc')],
      ];
      cfgDetailHtml = `
        <div class="detail-card">
          <h3>
            <span>${escHtml(t('apps.cfgTitle'))} <code style="color:var(--text)">${escHtml(activeCfg.targetPackage)}</code></span>
            <div class="row">
              <span class="pill ${isHooked ? 'ok' : 'err'}">${escHtml(isHooked ? t('apps.inScope') : t('apps.outOfScope'))}</span>
              <button id="amRestartCfgBtn" class="secondary small">${escHtml(t('common.restart'))}</button>
              <button id="amDeleteCfgBtn" class="danger small">${escHtml(t('common.remove'))}</button>
            </div>
          </h3>
          <div class="form-stack">
            ${switches.map(([field, title, desc]) => `
              <div class="setting-switch-row">
                <div>
                  <div class="st-title">${escHtml(title)}</div>
                  <div class="st-desc">${escHtml(desc)}</div>
                </div>
                <button class="${activeCfg[field] ? 'success' : 'secondary'} small" data-cfg-toggle="${field}">
                  ${escHtml(activeCfg[field] ? t('common.on') : t('common.off'))}
                </button>
              </div>
            `).join('')}
          </div>
          ${activeCfg.injectWebView ? `
            <div class="row" style="margin-top:4px">
              <input id="amWebViewUrlInput" type="url" value="${escHtml(activeCfg.webViewUrl || '')}" placeholder="https://example.com" style="flex:1" />
              <button id="amSaveWebViewUrlBtn" class="small">${escHtml(t('apps.saveUrl'))}</button>
            </div>
          ` : ''}
          <div class="kv-grid">
            <div class="kv-box">
              <div class="k">${escHtml(t('apps.preScript'))}</div>
              <select id="amPreSelect" style="width:100%;margin-top:6px">
                <option value="">${escHtml(t('common.none'))}</option>
                ${preScripts.map((s) => `<option value="${escHtml(s.id)}" ${activeCfg.preScriptId === s.id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="kv-box">
              <div class="k">${escHtml(t('apps.postScript'))}</div>
              <select id="amPostSelect" style="width:100%;margin-top:6px">
                <option value="">${escHtml(t('common.none'))}</option>
                ${postScripts.map((s) => `<option value="${escHtml(s.id)}" ${activeCfg.postScriptId === s.id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}
              </select>
            </div>
          </div>
          ${activeCfg.dynamicLibrariesEnabled ? `
            <div>
              <div class="section-title" style="margin-bottom:6px">${escHtml(t('apps.injectedLibs'))}</div>
              <div class="row" style="flex-wrap:wrap;gap:6px">
                ${libs.length ? libs.map((l) => {
                  const sel = (activeCfg.dynamicLibraryIds || []).includes(l.id);
                  return `<span class="toggle-chip ${sel ? 'on' : ''}" data-cfg-lib="${escHtml(l.id)}">${sel ? '✓ ' : ''}${escHtml(l.name)} (${escHtml(l.loadStage)})</span>`;
                }).join('') : `<small style="color:var(--dim)">${escHtml(t('apps.noLibsYet'))}</small>`}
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
                    <strong style="font-size:13px">${escHtml(t('apps.fridaTitle'))}</strong>
                    <div style="font-size:11px;color:var(--muted)">${escHtml(t('apps.fridaDesc'))}</div>
                  </div>
                  <button id="amFgToggleBtn" class="${fg.enabled ? 'success' : 'secondary'} small" type="button">${escHtml(fg.enabled ? t('common.onShort') : t('common.offShort'))}</button>
                </div>
                ${fg.enabled ? `
                  <div class="grid-2" style="gap:8px;margin-bottom:8px">
                    <div>
                      <div class="section-title" style="margin-bottom:4px">${escHtml(t('apps.fridaLib'))}</div>
                      <select id="amFgLibSelect" style="width:100%">
                        <option value="">${escHtml(t('apps.fridaAuto'))}</option>
                        ${libs.map((l) => `<option value="${escHtml(l.id)}" ${fg.libraryId === l.id ? 'selected' : ''}>${escHtml(l.name)} (${escHtml(l.abi)})</option>`).join('')}
                      </select>
                    </div>
                    <div>
                      <div class="section-title" style="margin-bottom:4px">${escHtml(t('apps.fridaModeStage'))}</div>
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
                      <button id="amFgSaveBtn" class="small" type="button">${escHtml(t('modal.save'))}</button>
                    </div>
                  ` : `
                    <div style="margin-bottom:8px">
                      <textarea id="amFgScriptInput" rows="3" style="width:100%;font-family:var(--mono);font-size:12px">${escHtml(fg.scriptCode)}</textarea>
                      <div class="row" style="justify-content:flex-end;margin-top:6px">
                        <button id="amFgSaveBtn" class="small" type="button">${escHtml(t('apps.fridaSaveScript'))}</button>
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
          <h2>${escHtml(t('apps.title'))}</h2>
          <div class="sub">${escHtml(t('apps.subtitle', { total: installedApps.length, rn: installedApps.filter((a) => a.isReactNative).length, configured: configs.length }))}</div>
        </div>
        <button id="amRefreshAppsBtn" class="secondary small">${escHtml(t('apps.refresh'))}</button>
      </div>

      ${cfgDetailHtml}

      <div class="detail-card">
        <h3>
          <span>${escHtml(t('apps.installedTitle', { count: filteredApps.length }))}</span>
          <button id="amRnFilterBtn" class="${appsRnOnly ? 'success' : 'secondary'} small">
            ${escHtml(appsRnOnly ? t('apps.rnOnly') : t('apps.allApps'))}
          </button>
        </h3>
        <input id="amAppsSearch" type="search" value="${escHtml(appsSearchQuery)}" placeholder="${escHtml(t('apps.filterPlaceholder'))}" />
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
                       <button class="${existing.enabled ? 'success' : 'secondary'} small" data-app-toggle="${escHtml(existing.id)}">${escHtml(existing.enabled ? t('common.onShort') : t('common.offShort'))}</button>
                       <button class="secondary small" data-app-restart="${escHtml(app.packageName)}" title="${escHtml(t('apps.restartTitle'))}">↻</button>
                       <button class="secondary small" data-app-open="${escHtml(existing.id)}">${escHtml(t('apps.configureBtn'))}</button>
                     </div>`
                  : `<button class="small" data-app-add="${escHtml(app.packageName)}">${escHtml(t('apps.addBtn'))}</button>`
                }
              </div>
            `;
          }).join('') : `<div class="empty-state">${escHtml(t('apps.noAppsMatch'))}</div>`}
        </div>
      </div>
    `;

    // Wire events
    $('amRefreshAppsBtn').onclick = async () => {
      installedApps = [];
      await openAppsManager(selectedConfigId);
      toast(t('msg.appsRefreshed'), 'ok', 1800);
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
        try {
          await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: newCfg });
          selectedConfigId = newCfg.id;
          toast(t('msg.cfgAdded', { pkg }), 'ok');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
      };
    });

    appsManagerContainer.querySelectorAll('[data-app-toggle]').forEach((btn) => {
      btn.onclick = async () => {
        const cfg = configs.find((c) => c.id === btn.dataset.appToggle);
        if (!cfg) return;
        try {
          await sendRpc('configs.toggle', { deviceId: selectedDeviceId, id: cfg.id, field: 'enabled', value: !cfg.enabled });
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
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
        if (!confirm(t('apps.removeConfirm', { pkg: activeCfg.targetPackage }))) return;
        try {
          await sendRpc('configs.delete', { deviceId: selectedDeviceId, id: activeCfg.id });
          selectedConfigId = null;
          toast(t('msg.cfgRemoved', { pkg: activeCfg.targetPackage }), 'info');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
      };
      appsManagerContainer.querySelectorAll('[data-cfg-toggle]').forEach((btn) => {
        btn.onclick = async () => {
          const field = btn.dataset.cfgToggle;
          try {
            await sendRpc('configs.toggle', { deviceId: selectedDeviceId, id: activeCfg.id, field, value: !activeCfg[field] });
            await selectDevice(selectedDeviceId, true);
          } catch (err) {
            log(`${t('common.error')}: ${err.message}`, 'err');
            toast(err.message, 'err', 4500);
          }
        };
      });
      const saveUrlBtn = $('amSaveWebViewUrlBtn');
      if (saveUrlBtn) {
        saveUrlBtn.onclick = async () => {
          const url = $('amWebViewUrlInput').value.trim();
          try {
            await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: { ...activeCfg, webViewUrl: url } });
            toast(t('msg.webViewUrlSaved'), 'ok');
            await selectDevice(selectedDeviceId, true);
          } catch (err) {
            log(`${t('common.error')}: ${err.message}`, 'err');
            toast(err.message, 'err', 4500);
          }
        };
      }
      $('amPreSelect').onchange = async (e) => {
        try {
          await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: { ...activeCfg, preScriptId: e.target.value || null } });
          toast(t('msg.preUpdated'), 'ok');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
      };
      $('amPostSelect').onchange = async (e) => {
        try {
          await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: { ...activeCfg, postScriptId: e.target.value || null } });
          toast(t('msg.postUpdated'), 'ok');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
      };
      appsManagerContainer.querySelectorAll('[data-cfg-lib]').forEach((chip) => {
        chip.onclick = async () => {
          const libId = chip.dataset.cfgLib;
          const cur = activeCfg.dynamicLibraryIds || [];
          const next = cur.includes(libId) ? cur.filter((x) => x !== libId) : [...cur, libId];
          try {
            await sendRpc('configs.upsert', { deviceId: selectedDeviceId, config: { ...activeCfg, dynamicLibraryIds: next } });
            await selectDevice(selectedDeviceId, true);
          } catch (err) {
            log(`${t('common.error')}: ${err.message}`, 'err');
            toast(err.message, 'err', 4500);
          }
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
        try {
          await sendRpc('configs.upsert', {
            deviceId: selectedDeviceId,
            config: { ...activeCfg, fridaGadget: { ...curFg, ...patch } },
          });
          toast(t('msg.fridaUpdated'), 'ok');
          await selectDevice(selectedDeviceId, true);
        } catch (err) {
          log(`${t('common.error')}: ${err.message}`, 'err');
          toast(err.message, 'err', 4500);
        }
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
      selectedScript = null;
      selectedBundleId = null;
      selectedLibId = null;
      selectedConfigId = null;
    }
    syncDeviceControls();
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
      // Guard against stale response if device disconnected while awaiting RPCs
      if (selectedDeviceId !== deviceId || !isConnected) return;

      scripts = sRes.scripts || [];
      configs = cRes.configs || [];
      libs = lRes.libs || [];
      bundles = bRes.bundles || [];
      hookedPackages = hRes.packages || [];

      const abi = lRes.deviceAbi || 'arm64-v8a';
      const modActive = Boolean(stRes?.moduleActive);
      const fw = stRes?.frameworkInfo || '';
      lastTelemetryData = { modActive, abi, fw };
      renderTelemetry();

      renderScripts();
      renderBundles();
      renderConfigs();
      renderLibs();
      syncDeviceControls();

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
        log(
          `${t('msg.deviceSelected', { name: getDeviceNameById(deviceId) })} (${t('telemetry.stats', { scripts: scripts.length, configs: configs.length, bundles: bundles.length, libs: libs.length })})`,
          'ok',
          'system',
          { deviceId },
        );
      }
    } catch (e) {
      log(t('msg.deviceReadErr', { err: e.message }), 'err', 'system', { deviceId });
      toast(e.message, 'err');
    }
  }

  // ── Actions ──────────────────────────────────────────────────────────────
  addPkgBtn.onclick = async () => {
    if (!selectedDeviceId) return;
    const pkg = newPkgInput.value.trim();
    if (!pkg || !pkg.includes('.')) return toast(t('msg.invalidPkg'), 'warn');
    if (pkg.toLowerCase() === 'android') return toast(t('msg.cannotAddAndroid'), 'err');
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
      log(t('msg.cfgAdded', { pkg }), 'ok');
      toast(t('msg.cfgAdded', { pkg }), 'ok');
      await selectDevice(selectedDeviceId, true);
    } catch (e) {
      log(`${t('common.error')}: ${e.message}`, 'err');
      toast(e.message, 'err', 4500);
    }
  };
  newPkgInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !addPkgBtn.disabled) addPkgBtn.click();
  });

  installBundleBtn.onclick = async () => {
    const file = droppedBundleFile || bundleFileInput.files?.[0];
    if (!selectedDeviceId || !file) {
      return toast(t('msg.selectBundleFile'), 'warn');
    }
    const hdr = await readFileHeader(file, 4);
    if (hdr.length < 4 || hdr[0] !== 0x50 || hdr[1] !== 0x4b) {
      return toast(t('msg.onlyBundle'), 'err');
    }
    try {
      installBundleBtn.disabled = true;
      installBundleBtn.textContent = t('bundles.installing');
      const base64Data = await fileToBase64(file);
      const res = await sendRpc('bundles.install', { deviceId: selectedDeviceId, base64Data });
      const msg = t('msg.bundleInstalled', { name: res.bundle?.name || file.name, version: res.bundle?.version || '1.0' });
      log(msg, 'ok');
      toast(msg, 'ok');
      droppedBundleFile = null;
      bundleFileInput.value = '';
      bundleFileLabel.textContent = t('bundles.dropTitle');
      await selectDevice(selectedDeviceId, true);
    } catch (e) {
      log(`${t('common.error')}: ${e.message}`, 'err');
      toast(e.message, 'err', 5500);
    } finally {
      installBundleBtn.disabled = !selectedDeviceId;
      installBundleBtn.textContent = t('bundles.install');
    }
  };

  async function saveCurrentScript() {
    if (!selectedDeviceId || !selectedScript) return false;
    try {
      saveScriptBtn.disabled = true;
      const updated = { ...selectedScript, code: codeInput.value };
      await sendRpc('scripts.upsert', { deviceId: selectedDeviceId, script: updated });
      selectedScript = updated;
      setDirty(false);
      log(t('msg.saved', { name: updated.name }), 'ok');
      toast(t('msg.saved', { name: updated.name }), 'ok');
      return true;
    } catch (e) {
      log(t('msg.saveErr', { err: e.message }), 'err');
      toast(e.message, 'err', 4500);
      return false;
    } finally {
      saveScriptBtn.disabled = !selectedScript;
    }
  }
  saveScriptBtn.onclick = saveCurrentScript;

  if (saveRestartBtn) {
    saveRestartBtn.onclick = async () => {
      const ok = await saveCurrentScript();
      if (!ok || !selectedScript) return;
      const targetCfg =
        configs.find(
          (c) =>
            c.enabled &&
            (c.preScriptId === selectedScript.id || c.postScriptId === selectedScript.id),
        ) || configs.find((c) => c.enabled);
      if (!targetCfg) {
        return toast(t('msg.savedNoRestartTarget'), 'warn');
      }
      await restartTargetPackage(targetCfg.targetPackage);
    };
  }

  deleteScriptBtn.onclick = async () => {
    if (!selectedDeviceId || !selectedScript || selectedScript.id.startsWith('default-')) return;
    if (!confirm(t('editor.deleteConfirm', { name: selectedScript.name }))) return;
    try {
      await sendRpc('scripts.delete', { deviceId: selectedDeviceId, id: selectedScript.id });
      log(t('msg.scriptDeleted', { name: selectedScript.name }), 'warn');
      toast(t('msg.scriptDeleted', { name: selectedScript.name }), 'info');
      selectedScript = null;
      editorTitle.textContent = t('editor.selectScript');
      editorTypePill.style.display = 'none';
      codeInput.value = '';
      codeInput.disabled = true;
      saveScriptBtn.disabled = true;
      if (saveRestartBtn) saveRestartBtn.disabled = true;
      copyCodeBtn.disabled = true;
      downloadCodeBtn.disabled = true;
      deleteScriptBtn.style.display = 'none';
      setDirty(false);
      syncEditorVisuals();
      switchMainView('welcome');
      await selectDevice(selectedDeviceId, true);
    } catch (e) {
      log(`${t('common.error')}: ${e.message}`, 'err');
      toast(e.message, 'err', 4500);
    }
  };

  createScriptBtn.onclick = async () => {
    if (!selectedDeviceId) return;
    const name = newScriptNameInput.value.trim();
    if (!name) return toast(t('msg.enterScriptName'), 'warn');
    const type = newScriptTypeSelect.value;
    const newSc = {
      id: `script-web-${Math.random().toString(36).slice(2, 9)}`,
      name,
      type,
      code: `// ${name} (${type})\nconsole.log("[XHermes] ${name} loaded");\n`,
    };
    try {
      await sendRpc('scripts.upsert', { deviceId: selectedDeviceId, script: newSc });
      newScriptNameInput.value = '';
      log(t('msg.scriptCreated', { name }), 'ok');
      toast(t('msg.scriptCreated', { name }), 'ok');
      await selectDevice(selectedDeviceId, true);
      openScript(newSc);
    } catch (e) {
      log(`${t('common.error')}: ${e.message}`, 'err');
      toast(e.message, 'err', 4500);
    }
  };
  newScriptNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !createScriptBtn.disabled) createScriptBtn.click();
  });

  uploadSoBtn.onclick = async () => {
    const file = droppedSoFile || soFileInput.files?.[0];
    if (!selectedDeviceId || !file) return toast(t('msg.selectSoFile'), 'warn');
    const hdr = await readFileHeader(file, 4);
    if (hdr.length < 4 || hdr[0] !== 0x7f || hdr[1] !== 0x45 || hdr[2] !== 0x4c || hdr[3] !== 0x46) {
      return toast(t('msg.onlySo'), 'err');
    }
    const displayName = soNameInput.value.trim() || file.name;
    try {
      uploadSoBtn.disabled = true;
      uploadSoBtn.textContent = t('libs.uploading');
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
      log(t('msg.libUploaded', { name: `${displayName} (${formatSize(file.size)})` }), 'ok');
      toast(t('msg.libUploaded', { name: displayName }), 'ok');
      soNameInput.value = '';
      soExportInput.value = '';
      droppedSoFile = null;
      soFileInput.value = '';
      soFileLabel.textContent = t('libs.dropTitle');
      await selectDevice(selectedDeviceId, true);
    } catch (e) {
      log(`${t('common.error')}: ${e.message}`, 'err');
      toast(e.message, 'err', 4500);
    } finally {
      uploadSoBtn.disabled = !selectedDeviceId;
      uploadSoBtn.textContent = t('libs.upload');
    }
  };

  // ── Connect / Disconnect ─────────────────────────────────────────────────
  function rejectAllPending(reason) {
    pending.forEach((p) => {
      try { p.reject(new Error(reason)); } catch {}
    });
    pending.clear();
  }

  function connectOrDisconnect() {
    if (isConnected && ws) {
      ws.close();
      return;
    }
    const token = tokenInput.value.trim();
    if (!token) return toast(t('msg.enterToken'), 'warn');
    localStorage.setItem('xhermes_token', token);
    if (ws) ws.close();

    setStatus('topbar.connecting', 'warn', true);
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
        setStatus('topbar.connected', 'ok', true);
        connectBtn.textContent = t('topbar.disconnect');
        connectBtn.className = 'danger';
        refreshBtn.disabled = false;
        devices = hello.devices || [];
        renderDevices();
        syncDeviceControls();
        log(`${t('msg.connectedAuth')} (${devices.length})`, 'ok');
        toast(t('msg.connectedToast'), 'ok', 2000);
        if (devices.length === 1) selectDevice(devices[0].deviceId);
      } catch (e) {
        isConnected = false;
        setStatus('common.error', 'err', true);
        log(t('msg.authError', { err: e.message }), 'err');
        toast(t('msg.authError', { err: e.message }), 'err');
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
        const dev = msg.params.device;
        devices = devices.filter((d) => d.deviceId !== dev.deviceId).concat(dev);
        renderDevices();
        log(t('msg.deviceConnected', { name: dev.deviceName }), 'ok', 'system', { deviceId: dev.deviceId, deviceName: dev.deviceName });
        toast(t('msg.deviceConnectedToast', { name: dev.deviceName }), 'ok');
        if (!selectedDeviceId) selectDevice(dev.deviceId);
      } else if (msg.method === 'devices.disconnected') {
        const leftId = msg.params.deviceId;
        const leftName = getDeviceNameById(leftId);
        devices = devices.filter((d) => d.deviceId !== leftId);
        streamingDeviceIds.delete(leftId);
        if (selectedDeviceId === leftId) {
          resetDeviceState();
          if (devices.length > 0) {
            selectDevice(devices[0].deviceId);
          }
        }
        renderDevices();
        syncDeviceControls();
        log(t('msg.deviceDisconnected', { name: leftName }), 'warn', 'system', { deviceId: leftId, deviceName: leftName });
        toast(t('msg.deviceDisconnectedToast', { name: leftName }), 'warn');
      } else if (msg.method === 'logs.entry') {
        appendDeviceLogEntry(msg.params || {});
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

    ws.onerror = () => {
      log(t('msg.wsError'), 'err');
    };

    ws.onclose = () => {
      const wasConnected = isConnected;
      isConnected = false;
      rejectAllPending(t('msg.notConnected'));
      streamingDeviceIds.clear();
      devices = [];
      setStatus('topbar.disconnected', '', true);
      connectBtn.textContent = t('topbar.connect');
      connectBtn.className = '';
      refreshBtn.disabled = true;
      resetDeviceState();
      renderDevices();
      if (wasConnected) {
        log(t('msg.disconnected'), 'warn');
        toast(t('msg.disconnectedToast'), 'warn');
      }
    };
  }

  connectBtn.onclick = connectOrDisconnect;

  refreshBtn.onclick = async () => {
    try {
      const res = await sendRpc('devices.list');
      devices = res.devices || [];
      renderDevices();
      if (selectedDeviceId && devices.some((d) => d.deviceId === selectedDeviceId)) {
        await selectDevice(selectedDeviceId);
      } else if (devices.length === 1) {
        await selectDevice(devices[0].deviceId);
      } else if (!devices.length) {
        resetDeviceState();
      }
      toast(t('msg.appsRefreshed'), 'info', 1800);
    } catch (e) {
      toast(e.message, 'err');
    }
  };

  // ── Language Toggle (TR / EN) ────────────────────────────────────────────
  function applyLanguageUi() {
    if (i18n) i18n.applyDom();
    if (langToggleBtn && i18n) {
      langToggleBtn.textContent = i18n.getLang().toUpperCase();
    }
    if (lastStatusKey) {
      statusBadgeText.textContent = t(lastStatusKey);
    }
    connectBtn.textContent = isConnected ? t('topbar.disconnect') : t('topbar.connect');
    const wrapped = codeShell.classList.contains('wrap');
    wrapToggleBtn.textContent = `${t('editor.wrap')}: ${wrapped ? t('common.onShort') : t('common.offShort')}`;
    renderDevices();
    renderTelemetry();
    renderScripts();
    renderBundles();
    renderConfigs();
    renderLibs();
    syncEditorVisuals();
    updateLogStreamButton();
    if (activeMainView === 'bundle' && selectedBundleId) {
      const b = bundles.find((x) => x.id === selectedBundleId);
      if (b) openBundleDetail(b);
    } else if (activeMainView === 'lib' && selectedLibId) {
      const l = libs.find((x) => x.id === selectedLibId);
      if (l) openLibDetail(l);
    } else if (activeMainView === 'apps') {
      renderAppsManagerBody();
    }
    if (settingsModal.classList.contains('open')) {
      updateModalSnippets();
    }
  }

  if (langToggleBtn && i18n) {
    langToggleBtn.onclick = () => i18n.toggleLang();
    i18n.onChange(() => applyLanguageUi());
  }

  applyLanguageUi();
  loadServerInfo();
  syncDeviceControls();

  // Auto-connect if token was previously saved
  if (tokenInput.value.trim()) {
    connectOrDisconnect();
  }
})();
