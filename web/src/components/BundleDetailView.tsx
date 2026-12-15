import React, { useEffect, useState } from 'react';
import type { InstalledBundle } from '../../../src/protocol/types';

interface BundleDetailViewProps {
  t: (key: string) => string;
  bundle: InstalledBundle;
  onToggle: (id: string, enabled: boolean) => Promise<void>;
  onSaveOptions: (id: string, values: Record<string, unknown>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onInspectEmbeddedLib: (fileName: string, displayName: string) => void;
}

export const BundleDetailView: React.FC<BundleDetailViewProps> = ({
  t,
  bundle,
  onToggle,
  onSaveOptions,
  onDelete,
  onInspectEmbeddedLib,
}) => {
  const [optionValues, setOptionValues] = useState<Record<string, unknown>>(bundle.optionValues ?? {});

  useEffect(() => {
    setOptionValues(bundle.optionValues ?? {});
  }, [bundle.id, bundle.optionValues]);

  return (
    <div style={{ flex: 1, overflow: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="panel-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>
            {bundle.name} <span className="pill">v{bundle.version}</span>
          </h2>
          <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 4 }}>
            {bundle.id} • {bundle.targetPackage} {bundle.author ? `• ${bundle.author}` : ''}
          </div>
          {bundle.description && (
            <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text)' }}>{bundle.description}</p>
          )}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button
            type="button"
            className={bundle.enabled ? 'secondary' : ''}
            onClick={() => onToggle(bundle.id, !bundle.enabled)}
          >
            {bundle.enabled ? t('bundles.toggleOn') : t('bundles.toggleOff')}
          </button>
          <button type="button" className="danger" onClick={() => onDelete(bundle.id)}>
            {t('bundles.uninstall')}
          </button>
        </div>
      </div>

      {bundle.options && bundle.options.length > 0 && (
        <div className="panel-card form-stack">
          <h3 style={{ margin: 0, fontSize: 14 }}>{t('bundles.options')}</h3>
          {bundle.options.map((opt) => {
            const val = optionValues[opt.key] ?? opt.default ?? '';
            return (
              <label key={opt.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{opt.label}</div>
                  {opt.description && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{opt.description}</div>}
                </div>
                {opt.type === 'boolean' ? (
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => setOptionValues((prev) => ({ ...prev, [opt.key]: e.target.checked }))}
                  />
                ) : opt.type === 'select' && opt.choices ? (
                  <select
                    value={String(val)}
                    onChange={(e) => setOptionValues((prev) => ({ ...prev, [opt.key]: e.target.value }))}
                  >
                    {opt.choices.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type={opt.type === 'number' ? 'number' : 'text'}
                    value={String(val)}
                    onChange={(e) =>
                      setOptionValues((prev) => ({
                        ...prev,
                        [opt.key]: opt.type === 'number' ? Number(e.target.value) : e.target.value,
                      }))
                    }
                    style={{ width: 220 }}
                  />
                )}
              </label>
            );
          })}
          <div>
            <button type="button" onClick={() => onSaveOptions(bundle.id, optionValues)}>
              {t('bundles.saveOptions')}
            </button>
          </div>
        </div>
      )}

      {bundle.libraries && bundle.libraries.length > 0 && (
        <div className="panel-card form-stack">
          <h3 style={{ margin: 0, fontSize: 14 }}>{t('bundles.libs')}</h3>
          {bundle.libraries.map((lib, idx) => {
            const storedFile = `bundles/${bundle.id}/${lib.file.split('/').pop()}`;
            return (
              <div key={idx} className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{lib.name || lib.file}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    {lib.abi || 'any'} • {lib.loadStage || 'before_bundle'}
                  </div>
                </div>
                <button
                  type="button"
                  className="secondary small"
                  onClick={() => onInspectEmbeddedLib(storedFile, lib.name || lib.file)}
                >
                  ƒ Symbols
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
