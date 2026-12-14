import test from 'node:test';
import assert from 'node:assert/strict';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const qr = require('../public/qr.js');

test('XHermesQR generates valid ISO QR matrix & SVG for pairing URI', () => {
  const uri = 'xhermes://pair?url=wss%3A%2F%2Fdemo.ngrok-free.app&token=abcdef1234567890';
  const mat: Uint8Array[] = qr.generateQrMatrix(uri);

  assert.ok(Array.isArray(mat));
  const size = mat.length;
  // Version >= 3 for ~76 bytes (size = 4*v + 17)
  assert.ok(size >= 29 && (size - 17) % 4 === 0, `unexpected QR size ${size}`);

  // Verify 7x7 top-left finder outer ring + 3x3 dark core
  for (let i = 0; i < 7; i++) {
    assert.equal(mat[0][i], 1);
    assert.equal(mat[6][i], 1);
    assert.equal(mat[i][0], 1);
    assert.equal(mat[i][6], 1);
  }
  assert.equal(mat[3][3], 1);

  const svg: string = qr.renderQrSvg(uri, { quietZone: 2 });
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<path d="'));
  assert.ok(svg.endsWith('</svg>'));
});
