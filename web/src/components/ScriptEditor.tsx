import React, { useEffect, useState } from 'react';
import type { PackageConfig, ScriptItem } from '../../../src/protocol/types';

interface ScriptEditorProps {
  t: (key: string) => string;
  script: ScriptItem;
  configs: PackageConfig[];
  onSave: (updated: ScriptItem) => Promise<boolean>;
  onSaveAndRestart: (updated: ScriptItem, pkgName: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export const ScriptEditor: React.FC<ScriptEditorProps> = ({
  t,
  script,
  configs,
  onSave,
  onSaveAndRestart,
  onDelete,
}) => {
  const [name, setName] = useState(script.name);
  const [code, setCode] = useState(script.code);
  const [restartPkg, setRestartPkg] = useState(configs[0]?.packageName ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(script.name);
    setCode(script.code);
  }, [script.id, script.name, script.code]);

  useEffect(() => {
    if (!restartPkg && configs.length > 0) {
      setRestartPkg(configs[0].packageName);
    }
  }, [configs, restartPkg]);

  const dirty = name !== script.name || code !== script.code;
  const lineCount = code.split('\n').length;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({ ...script, name: name.trim() || script.name, code });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRestart = async () => {
    if (!restartPkg) return;
    setSaving(true);
    try {
      await onSaveAndRestart({ ...script, name: name.trim() || script.name, code }, restartPkg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }}>
      <div className="editor-toolbar" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
        <span className={`pill ${script.type === 'pre' ? 'info' : 'ok'}`}>{script.type.toUpperCase()}</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={{ width: 220 }}
        />
        <span className="pill">{lineCount} lines</span>
        {dirty && <span className="pill warn">Unsaved</span>}
        <div style={{ flex: 1 }} />
        <button type="button" disabled={saving} onClick={handleSave}>
          {t('scripts.save')}
        </button>
        {configs.length > 0 && (
          <>
            <select value={restartPkg} onChange={(e) => setRestartPkg(e.target.value)}>
              {configs.map((c) => (
                <option key={c.id} value={c.packageName}>
                  {c.packageName}
                </option>
              ))}
            </select>
            <button type="button" className="secondary" disabled={saving || !restartPkg} onClick={handleSaveRestart}>
              {t('scripts.saveRestart')}
            </button>
          </>
        )}
        <button type="button" className="danger" disabled={saving} onClick={() => onDelete(script.id)}>
          {t('scripts.delete')}
        </button>
      </div>

      <textarea
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
            e.preventDefault();
            void handleSave();
          } else if (e.key === 'Tab') {
            e.preventDefault();
            const target = e.currentTarget;
            const start = target.selectionStart;
            const end = target.selectionEnd;
            const next = code.slice(0, start) + '  ' + code.slice(end);
            setCode(next);
            requestAnimationFrame(() => {
              target.selectionStart = target.selectionEnd = start + 2;
            });
          }
        }}
        spellCheck={false}
        style={{
          flex: 1,
          width: '100%',
          resize: 'none',
          border: 'none',
          outline: 'none',
          background: 'var(--bg)',
          color: 'var(--text)',
          fontFamily: 'var(--mono)',
          fontSize: 13,
          lineHeight: 1.6,
          padding: 16,
          whiteSpace: 'pre',
          overflow: 'auto',
        }}
      />
    </div>
  );
};
