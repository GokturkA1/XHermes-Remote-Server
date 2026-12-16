import React, { useMemo, useRef, useState } from 'react';
import type { DeviceSummary, LogEntry } from '../../../src/protocol/types';

export type LogCategory = 'all' | 'xhermes' | 'ffi' | 'rn' | 'vector' | 'repl' | 'sys';

export interface ConsoleItem {
  id: number;
  kind: 'log' | 'repl-in' | 'repl-out' | 'sys';
  level?: string;
  tag?: string;
  category?: LogCategory;
  deviceId?: string;
  text: string;
  ts: string;
}

interface ConsolePanelProps {
  t: (key: string) => string;
  connected: boolean;
  hasDevice: boolean;
  devices: DeviceSummary[];
  selectedDeviceId: string | null;
  streaming: boolean;
  entries: ConsoleItem[];
  replPackages: string[];
  onStartLogs: (filter?: string) => Promise<void>;
  onStopLogs: () => Promise<void>;
  onClear: () => void;
  onEvalRepl: (pkgName: string, code: string) => Promise<void>;
}

export function detectLogCategory(item: Pick<ConsoleItem, 'kind' | 'tag' | 'text' | 'category'>): LogCategory {
  if (item.category && item.category !== 'all') return item.category;
  if (item.kind === 'repl-in' || item.kind === 'repl-out') return 'repl';
  if (item.kind === 'sys') return 'sys';

  // Prefer the actual logcat tag; fall back to leading "[Tag]" prefix in raw text only if tag is absent.
  let rawTag = (item.tag ?? '').trim();
  if (!rawTag) {
    const m = (item.text ?? '').match(/^\s*\[([^\]]+)\]/);
    if (m) rawTag = m[1].trim();
  }
  const tag = rawTag.toLowerCase();

  // Strict tag-based classification so message body keywords never hijack categories
  if (tag === 'reactnativejs') return 'rn';
  if (
    tag === 'xhermes-ffi' ||
    tag === 'xhermesffi' ||
    tag.startsWith('xhermes-ffi/') ||
    tag.startsWith('xhermesffi/')
  ) {
    return 'ffi';
  }
  if (tag === 'xhermes' || tag.startsWith('xhermes-') || tag.startsWith('xhermes/')) {
    return 'xhermes';
  }
  if (
    tag === 'vector' ||
    tag.startsWith('vector') ||
    tag === 'lsposed' ||
    tag.startsWith('lsposed') ||
    tag.startsWith('edxposed') ||
    tag.startsWith('xposed')
  ) {
    return 'vector';
  }

  return 'sys';
}

export const ConsolePanel: React.FC<ConsolePanelProps> = ({
  t,
  connected,
  hasDevice,
  devices,
  selectedDeviceId,
  streaming,
  entries,
  replPackages,
  onStartLogs,
  onStopLogs,
  onClear,
  onEvalRepl,
}) => {
  const [height, setHeight] = useState(235);
  const [filter, setFilter] = useState('');
  const [activeCat, setActiveCat] = useState<LogCategory>('all');
  const [logDeviceFilter, setLogDeviceFilter] = useState<string>('all');
  const [replPkg, setReplPkg] = useState('');
  const [replCode, setReplCode] = useState('');
  const [running, setRunning] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const dragStartH = useRef<number>(235);

  const effectivePkg = replPkg && replPackages.includes(replPkg) ? replPkg : (replPackages[0] ?? '');

  const deviceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of devices) map.set(d.deviceId, d.deviceName || d.deviceId);
    return map;
  }, [devices]);

  const deviceFilteredEntries = useMemo(() => {
    if (logDeviceFilter === 'all') return entries;
    return entries.filter((e) => !e.deviceId || e.deviceId === logDeviceFilter);
  }, [entries, logDeviceFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<LogCategory, number> = {
      all: deviceFilteredEntries.length,
      xhermes: 0,
      ffi: 0,
      rn: 0,
      vector: 0,
      repl: 0,
      sys: 0,
    };
    for (const e of deviceFilteredEntries) {
      const cat = detectLogCategory(e);
      if (cat !== 'all') counts[cat]++;
    }
    return counts;
  }, [deviceFilteredEntries]);

  const visibleEntries = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return deviceFilteredEntries.filter((e) => {
      if (activeCat !== 'all' && detectLogCategory(e) !== activeCat) return false;
      if (!q) return true;
      return e.text.toLowerCase().includes(q) || (e.tag ?? '').toLowerCase().includes(q);
    });
  }, [deviceFilteredEntries, activeCat, filter]);

  const startResize = (e: React.MouseEvent) => {
    dragStartY.current = e.clientY;
    dragStartH.current = height;
    const onMove = (ev: MouseEvent) => {
      if (dragStartY.current === null) return;
      const delta = dragStartY.current - ev.clientY;
      setHeight(Math.max(130, Math.min(540, dragStartH.current + delta)));
    };
    const onUp = () => {
      dragStartY.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const runRepl = async () => {
    if (!effectivePkg || !replCode.trim() || running) return;
    setRunning(true);
    try {
      await onEvalRepl(effectivePkg, replCode.trim());
    } finally {
      setRunning(false);
    }
  };

  const levelColor = (item: ConsoleItem): string => {
    const lvl = (item.level ?? '').toLowerCase();
    if (lvl === 'e' || lvl === 'f' || lvl === 'err' || lvl === 'error' || lvl === 'fatal') return 'var(--error)';
    if (lvl === 'w' || lvl === 'warn' || lvl === 'warning') return 'var(--warning)';
    if (lvl === 'ok' || item.kind === 'repl-out') return 'var(--success)';
    if (item.kind === 'repl-in') return 'var(--primary)';
    return 'var(--text)';
  };

  const catDefs: Array<{ id: LogCategory; label: string }> = [
    { id: 'all', label: t('console.cat.all') },
    { id: 'xhermes', label: 'XHermes' },
    { id: 'ffi', label: 'FFI' },
    { id: 'rn', label: 'ReactNativeJS' },
    { id: 'vector', label: 'Vector' },
    { id: 'repl', label: 'REPL' },
    { id: 'sys', label: t('console.cat.sys') },
  ];

  return (
    <div
      style={{
        height,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        borderTop: '1px solid var(--border)',
        background: 'var(--surface)',
        minWidth: 0,
        overflow: 'hidden',
      }}
    >
      <div
        className="console-resize-handle"
        onMouseDown={startResize}
        title="Resize console"
      />
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 12px',
          borderBottom: '1px solid var(--border)',
          flexWrap: 'wrap',
        }}
      >
        <strong style={{ fontSize: 12 }}>
          {t('console.logs')} ({visibleEntries.length})
        </strong>
        {streaming ? (
          <button type="button" className="small danger" disabled={!connected} onClick={onStopLogs}>
            ⏹ {t('console.stopLogs')}
          </button>
        ) : (
          <button type="button" className="small" disabled={!hasDevice} onClick={() => onStartLogs(filter || undefined)}>
            ▶ {t('console.startLogs')}
          </button>
        )}

        <select
          value={logDeviceFilter}
          onChange={(e) => setLogDeviceFilter(e.target.value)}
          style={{ padding: '4px 8px', fontSize: 11.5, maxWidth: 175 }}
          title={t('sidebar.devices')}
        >
          <option value="all">{t('console.allDevices')}</option>
          {devices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.deviceName}
              {d.deviceId === selectedDeviceId ? ' ★' : ''}
            </option>
          ))}
        </select>

        <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
          {catDefs.map((c) => {
            const active = activeCat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                className={`small ${active ? '' : 'secondary'}`}
                style={{ padding: '3px 8px', fontSize: 11, borderRadius: 999 }}
                onClick={() => setActiveCat(c.id)}
              >
                {c.label}
                {categoryCounts[c.id] > 0 ? ` (${categoryCounts[c.id]})` : ''}
              </button>
            );
          })}
        </div>

        <div style={{ flex: 1 }} />
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('console.filter')}
          style={{ width: 160 }}
        />
        <button type="button" className="small secondary" onClick={onClear}>
          {t('console.clear')}
        </button>
      </div>

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '8px 12px',
          fontFamily: 'var(--mono)',
          fontSize: 12,
          lineHeight: 1.45,
          minWidth: 0,
        }}
      >
        {visibleEntries.map((item) => (
          <div key={item.id} className="console-row" style={{ color: levelColor(item) }}>
            <span style={{ color: 'var(--dim)' }}>[{item.ts}]</span>{' '}
            {item.deviceId && devices.length > 1 && (
              <span style={{ color: 'var(--primary)', opacity: 0.9 }}>
                [{deviceNameMap.get(item.deviceId) ?? item.deviceId}]{' '}
              </span>
            )}
            {item.tag && <span style={{ color: 'var(--accent-cyan)' }}>[{item.tag}] </span>}
            {item.text}
          </div>
        ))}
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 12px',
          borderTop: '1px solid var(--border)',
          background: 'var(--surface-2)',
          flexShrink: 0,
        }}
      >
        <span className="pill info" style={{ fontSize: 10.5 }}>REPL</span>
        <select
          value={effectivePkg}
          onChange={(e) => setReplPkg(e.target.value)}
          disabled={!hasDevice || replPackages.length === 0}
          style={{ width: 210, flexShrink: 0 }}
        >
          {replPackages.length === 0 ? (
            <option value="">{t('console.selectPkg')}</option>
          ) : (
            replPackages.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))
          )}
        </select>
        <input
          value={replCode}
          onChange={(e) => setReplCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void runRepl();
          }}
          placeholder={t('console.replPlaceholder')}
          disabled={!hasDevice}
          style={{ flex: 1, minWidth: 0, fontFamily: 'var(--mono)' }}
        />
        <button
          type="button"
          className="small"
          disabled={!hasDevice || !effectivePkg || running}
          onClick={runRepl}
          style={{ flexShrink: 0 }}
        >
          {t('console.run')}
        </button>
      </div>
    </div>
  );
};

export function formatLogEntryText(entry: LogEntry): string {
  return entry.raw || entry.message || JSON.stringify(entry);
}
