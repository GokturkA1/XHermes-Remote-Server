import assert from 'node:assert/strict';
import test from 'node:test';
import { DICT, translate } from '../web/src/i18n/index';
import { generateQrSvg } from '../web/src/services/qrGenerator';
import { detectLogCategory } from '../web/src/components/ConsolePanel';

test('Web Studio i18n dictionaries have full TR/EN key parity', () => {
  const trKeys = Object.keys(DICT.tr).sort();
  const enKeys = Object.keys(DICT.en).sort();
  assert.deepEqual(trKeys, enKeys);
  assert.equal(translate('en', 'topbar.connect'), 'Connect');
  assert.equal(translate('tr', 'topbar.connect'), 'Bağlan');
  assert.equal(translate('en', 'missing.key'), 'missing.key');
});

test('Web Studio QR generator produces valid SVG for xhermes://pair URI', () => {
  const svg = generateQrSvg('xhermes://pair?url=ws%3A%2F%2F192.168.1.10%3A8787%2Fws%2Fdevice&token=testtoken123', 4);
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<rect '));
  assert.ok(svg.endsWith('</svg>'));
});

test('Console detectLogCategory classifies strictly by logcat tag without body leakage', () => {
  assert.equal(
    detectLogCategory({ kind: 'log', tag: 'ReactNativeJS', text: '[XHermes] JSI FFI Vector test' }),
    'rn',
  );
  assert.equal(
    detectLogCategory({ kind: 'log', tag: 'XHermes', text: 'Loaded Hermes prelude via Vector' }),
    'xhermes',
  );
  assert.equal(
    detectLogCategory({ kind: 'log', tag: 'XHermes-FFI', text: 'Installed JSI HostFunctions' }),
    'ffi',
  );
  assert.equal(
    detectLogCategory({ kind: 'log', tag: 'XHermesFFI', text: 'dlopen ok' }),
    'ffi',
  );
  assert.equal(
    detectLogCategory({ kind: 'log', tag: 'LSPosed-Bridge', text: 'Loading module XHermes' }),
    'vector',
  );
  assert.equal(
    detectLogCategory({ kind: 'log', tag: 'Vector', text: 'Hooked target' }),
    'vector',
  );
  assert.equal(
    detectLogCategory({ kind: 'repl-in', text: '__XHermes' }),
    'repl',
  );
  assert.equal(
    detectLogCategory({ kind: 'sys', text: 'Connected' }),
    'sys',
  );
});
