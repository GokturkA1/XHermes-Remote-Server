import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PackageConfig, ScriptItem } from '../../../src/protocol/types';

interface ScriptEditorProps {
  t: (key: string) => string;
  script: ScriptItem;
  configs: PackageConfig[];
  onSave: (updated: ScriptItem) => Promise<boolean>;
  onSaveAndRestart: (updated: ScriptItem, pkgName: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const JS_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
  'default', 'delete', 'do', 'else', 'export', 'extends', 'false', 'finally',
  'for', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'null',
  'return', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try',
  'typeof', 'undefined', 'var', 'void', 'while', 'yield',
]);

const JS_BUILTINS = new Set([
  'console', 'globalThis', '__XHermes', 'Object', 'Array', 'JSON', 'Promise',
  'Map', 'Set', 'Error', 'Number', 'String', 'Boolean', 'Math', 'Date', 'Reflect', 'Proxy',
]);

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightJs(source: string): string {
  // For very large files (>80 KB), skip regex tokenizing to keep typing instant
  if (source.length > 80_000) return escapeHtml(source) + '\n';
  const tokenRe =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\[\s\S]|[^`])*`|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g;

  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(source)) !== null) {
    if (m.index > last) out += escapeHtml(source.slice(last, m.index));
    const tok = m[0];
    const esc = escapeHtml(tok);
    if (tok.startsWith('//') || tok.startsWith('/*')) {
      out += `<span class="tok-comment">${esc}</span>`;
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      out += `<span class="tok-string">${esc}</span>`;
    } else if (/^\d|^0x/i.test(tok)) {
      out += `<span class="tok-number">${esc}</span>`;
    } else if (JS_KEYWORDS.has(tok)) {
      out += `<span class="tok-keyword">${esc}</span>`;
    } else if (JS_BUILTINS.has(tok)) {
      out += `<span class="tok-builtin">${esc}</span>`;
    } else {
      out += esc;
    }
    last = m.index + tok.length;
  }
  if (last < source.length) out += escapeHtml(source.slice(last));
  return out + '\n';
}

function getPkgName(c: PackageConfig): string {
  return String((c as any).targetPackage || c.packageName || '').trim();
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
  const [code, setCode] = useState(script.code ?? '');
  const [saving, setSaving] = useState(false);

  const packageNames = useMemo(
    () => Array.from(new Set(configs.map(getPkgName).filter(Boolean))),
    [configs],
  );
  const [restartPkg, setRestartPkg] = useState(packageNames[0] ?? '');

  const gutterRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const insertSnippet = (snippet: string) => {
    const el = textareaRef.current;
    if (!el) {
      setCode((prev) => prev + (prev.endsWith('\n') ? '' : '\n') + snippet + '\n');
      return;
    }
    const start = el.selectionStart ?? code.length;
    const end = el.selectionEnd ?? code.length;
    const next = code.slice(0, start) + snippet + code.slice(end);
    setCode(next);
    requestAnimationFrame(() => {
      el.focus();
      el.selectionStart = el.selectionEnd = start + snippet.length;
    });
  };

  useEffect(() => {
    setName(script.name);
    setCode(script.code ?? '');
  }, [script.id, script.name, script.code]);

  useEffect(() => {
    if ((!restartPkg || !packageNames.includes(restartPkg)) && packageNames.length > 0) {
      setRestartPkg(packageNames[0]);
    }
  }, [packageNames, restartPkg]);

  const dirty = name !== script.name || code !== (script.code ?? '');
  const lineCount = useMemo(() => code.split('\n').length, [code]);
  const gutterText = useMemo(
    () => Array.from({ length: lineCount }, (_, i) => String(i + 1)).join('\n'),
    [lineCount],
  );
  const highlightedHtml = useMemo(() => highlightJs(code), [code]);

  const syncScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (gutterRef.current) gutterRef.current.scrollTop = el.scrollTop;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = el.scrollTop;
      highlightRef.current.scrollLeft = el.scrollLeft;
    }
  };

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
    <div className="editor-pane" style={{ flex: 1 }}>
      <div className="editor-toolbar">
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className={`pill ${script.type === 'pre' ? 'info' : 'ok'}`}>{script.type.toUpperCase()}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: 220 }} />
          <span className="pill">
            {lineCount} {t('scripts.lines')}
          </span>
          {dirty && <span className="pill warn">{t('scripts.unsaved')}</span>}
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button type="button" disabled={saving} onClick={handleSave}>
            {t('scripts.save')}
          </button>
          {packageNames.length > 0 && (
            <>
              <select value={restartPkg} onChange={(e) => setRestartPkg(e.target.value)} style={{ minWidth: 160 }}>
                {packageNames.map((pkg) => (
                  <option key={pkg} value={pkg}>
                    {pkg}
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
      </div>

      <div className="snippet-bar">
        <button type="button" className="snippet-btn" onClick={() => insertSnippet(`console.log('[XHermes]', );`)}>
          console.log
        </button>
        <button type="button" className="snippet-btn" onClick={() => insertSnippet(`__XHermes.callSymbol('lib.so', 'fn', 'i32', ['i32'], [1])`)}>
          FFI callSymbol
        </button>
        <button type="button" className="snippet-btn" onClick={() => insertSnippet(`__XHermes.getBundleOptions('bundle.id')`)}>
          getBundleOptions
        </button>
        <button type="button" className="snippet-btn" onClick={() => insertSnippet(`__XHermes.onEvent('topic', (payload) => {\n  console.log(payload);\n});`)}>
          onEvent
        </button>
      </div>

      <div className="code-shell">
        <div ref={gutterRef} className="gutter" aria-hidden="true">
          {gutterText}
        </div>
        <div className="code-stage">
          <pre
            ref={highlightRef}
            className="code-highlight"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: highlightedHtml }}
          />
          <textarea
            ref={textareaRef}
            className="code-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onScroll={syncScroll}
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
          />
        </div>
      </div>

      <div className="editor-statusbar">
        <span>
          {lineCount} {t('scripts.lines')} • {code.length} chars ({(code.length / 1024).toFixed(1)} KB)
        </span>
        <span>Hermes JavaScript • UTF-8 • Ctrl+S</span>
      </div>
    </div>
  );
};
