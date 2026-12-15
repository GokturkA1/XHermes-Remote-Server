import test from 'node:test';
import assert from 'node:assert/strict';
import { generateQrSvg } from '../web/src/services/qrGenerator';

test('XHermesQR generates valid ISO QR SVG for pairing URI', () => {
  const uri = 'xhermes://pair?url=wss%3A%2F%2Fdemo.ngrok-free.app&token=abcdef1234567890';
  const svg = generateQrSvg(uri, 4);

  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<rect '));
  assert.ok(svg.endsWith('</svg>'));
  assert.throws(() => generateQrSvg('x'.repeat(400)), /exceeds supported length/i);
});
