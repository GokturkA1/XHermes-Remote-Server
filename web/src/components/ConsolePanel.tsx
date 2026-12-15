import React, { useRef, useState } from 'react';
import type { LogEntry } from '../../../src/protocol/types';

export interface ConsoleItem {
  id: number;
  kind: 'log' | 'repl-in' | 'repl-out' | 'sys';
  level?: string;
  tag?: string;
  text: string;
  ts: string;
}

interface ConsolePanelProps {
  t: (key: string) => string;
  connected: boolean;
  hasDevice: boolean;
  streaming: boolean;
  entries: ConsoleItem[];
  replPackages: string[];
  onStartLogs: (filter?: string) => Promise<void>;
  onStopLogs: () => Promise<void>;
  onClear: () => void;
  onEvalRepl: (pkgName: string, code: string) => Promise<void>;
}

export const ConsolePanel: React.FC<ConsolePanelProps> = ({
  t,
  connected,
  hasDevice,
  streaming,
  entries,
  replPackages,
  onStartLogs,
  onStopLogs,
  onClear,
  onEvalRepl,
}) => {
  const [height, setHeight] = useState(210);
  const [filter, setFilter] = useState('');
  const [replPkg, setReplPkg] = useState('');
  const [replCode, setReplCode] = useState('');
  const [running, setRunning] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const dragStartH = useRef<number>(210);

  const effectivePkg = replPkg && replPackages.includes(replPkg) ? replPkg : (replPackages[0] ?? '');

  const visibleEntries = entries.filter(
    (e) => !filter || e.text.toLowerCase().includes(filter.toLowerCase()) || (e.tag ?? '').toLowerCase().includes(filter.toLowerCase()),
  );

  const startResize = (e: React.MouseEvent) => {
    dragStartY.current = e.clientY;
    dragStartH.current = height;
    const onMove = (ev: MouseEvent) => {
      if (dragStartY.current === null) return;
      const delta = dragStartY.current - ev.clientY;
      setHeight(Math.max(120, Math.min(520, dragStartH.current + delta)));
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
    if (item.level === 'E' || item.level === 'F' || item.level === 'err') return 'var(--error)';
    if (item.level === 'W' || item.level === 'warn') return 'var(--warning)';
    if (item.level === 'ok' || item.kind === 'repl-out') return 'var(--success)';
    if (item.kind === 'repl-in') return 'var(--primary)';
    return 'var(--text)';
  };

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
        onMouseDown={startResize}
        style={{ height: 5, cursor: 'ns-resize', background: 'transparent' }}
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
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('console.filter')}
          style={{ width: 180 }}
        />
        <div style={{ flex: 1 }} />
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
          <div
            key={item.id}
            style={{
              color: levelColor(item),
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              marginBottom: 2,
            }}
          >
            <span style={{ color: 'var(--dim)' }}>[{item.ts}]</span>{' '}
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
