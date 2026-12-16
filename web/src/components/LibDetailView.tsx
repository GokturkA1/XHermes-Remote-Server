import React, { useEffect, useState } from 'react';
import type { DynamicLibraryItem, ElfSymbolItem } from '../../../src/protocol/types';

interface LibDetailViewProps {
  t: (key: string) => string;
  lib: DynamicLibraryItem;
  readOnly?: boolean;
  loadSymbols: (fileName: string) => Promise<ElfSymbolItem[]>;
  onDelete?: (id: string) => Promise<void>;
}

export const LibDetailView: React.FC<LibDetailViewProps> = ({
  t,
  lib,
  readOnly = false,
  loadSymbols,
  onDelete,
}) => {
  const [symbols, setSymbols] = useState<ElfSymbolItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSymbols([]);

    loadSymbols(lib.fileName)
      .then((list) => {
        if (!cancelled) setSymbols(Array.isArray(list) ? list : []);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lib.fileName, loadSymbols]);

  const safeSymbols = Array.isArray(symbols) ? symbols : [];
  const filtered = safeSymbols.filter(
    (s) => !filter || String(s.name || '').toLowerCase().includes(filter.toLowerCase()),
  );

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="panel-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>{lib.name}</h2>
          <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>
            {lib.fileName} • {lib.abi} • {lib.loadStage}
            {lib.sizeBytes ? ` • ${(lib.sizeBytes / 1024).toFixed(1)} KB` : ''}
          </div>
        </div>
        {!readOnly && onDelete && (
          <button
            type="button"
            className="danger"
            disabled={deleting}
            onClick={async () => {
              if (deleting) return;
              setDeleting(true);
              try {
                await onDelete(lib.id);
              } finally {
                setDeleting(false);
              }
            }}
          >
            {deleting ? t('common.deleting') : t('libs.delete')}
          </button>
        )}
      </div>

      <div className="panel-card form-stack" style={{ flex: 1, minHeight: 0 }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: 14 }}>
            {t('libs.symbols')} ({filtered.length})
          </h3>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t('libs.filterSymbols')}
            style={{ width: 240 }}
          />
        </div>

        {loading ? (
          <div className="empty-state">{t('libs.loadingSymbols')}</div>
        ) : error ? (
          <div className="pill err">{error}</div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">{t('libs.noSymbols')}</div>
        ) : (
          <div style={{ overflow: 'auto', maxHeight: 420, fontFamily: 'var(--mono)', fontSize: 12 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted)' }}>
                  <th style={{ padding: '6px 8px' }}>Type</th>
                  <th style={{ padding: '6px 8px' }}>Symbol</th>
                  <th style={{ padding: '6px 8px' }}>Address</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((sym, idx) => (
                  <tr key={`${sym.name}-${idx}`} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                    <td style={{ padding: '5px 8px' }}>
                      <span className={`pill ${sym.type === 'FUNC' ? 'info' : ''}`}>{sym.type}</span>
                    </td>
                    <td style={{ padding: '5px 8px', wordBreak: 'break-all' }}>{sym.name}</td>
                    <td style={{ padding: '5px 8px', color: 'var(--muted)' }}>{sym.address || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
