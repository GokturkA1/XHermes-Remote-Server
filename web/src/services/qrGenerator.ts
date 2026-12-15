/**
 * Minimal ISO/IEC 18004 QR Code SVG generator (Versions 1-10, ECC-L, Byte mode).
 * Zero runtime dependencies.
 */
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array<number>(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ res.shift()!;
    res.push(0);
    for (let i = 0; i < ecCount; i++) {
      res[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return res;
}

interface VersionSpec {
  version: number;
  size: number;
  dataCap: number;
  ecPerBlock: number;
  blocks: number;
  align: number[];
}

const VERSIONS: VersionSpec[] = [
  { version: 1, size: 21, dataCap: 19, ecPerBlock: 7, blocks: 1, align: [] },
  { version: 2, size: 25, dataCap: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  { version: 3, size: 29, dataCap: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  { version: 4, size: 33, dataCap: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  { version: 5, size: 37, dataCap: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  { version: 6, size: 41, dataCap: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
  { version: 7, size: 45, dataCap: 156, ecPerBlock: 20, blocks: 2, align: [6, 22, 38] },
  { version: 8, size: 49, dataCap: 194, ecPerBlock: 24, blocks: 2, align: [6, 24, 42] },
  { version: 9, size: 53, dataCap: 232, ecPerBlock: 30, blocks: 2, align: [6, 26, 46] },
  { version: 10, size: 57, dataCap: 274, ecPerBlock: 18, blocks: 4, align: [6, 28, 50] },
];

export function generateQrSvg(text: string, moduleSize = 4): string {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec = VERSIONS.find((v) => v.dataCap >= bytes.length + 3);
  if (!spec) {
    throw new Error('QR payload exceeds supported length');
  }

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, spec.version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = spec.dataCap * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const dataBytes: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    dataBytes.push(b);
  }

  const baseBlockLen = Math.floor(spec.dataCap / spec.blocks);
  const extraBlocks = spec.dataCap % spec.blocks;
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let cursor = 0;
  for (let b = 0; b < spec.blocks; b++) {
    const len = baseBlockLen + (b >= spec.blocks - extraBlocks ? 1 : 0);
    const slice = dataBytes.slice(cursor, cursor + len);
    cursor += len;
    dataBlocks.push(slice);
    ecBlocks.push(rsEncode(slice, spec.ecPerBlock));
  }

  const finalBytes: number[] = [];
  const maxDataLen = Math.max(...dataBlocks.map((d) => d.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) finalBytes.push(blk[i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const blk of ecBlocks) finalBytes.push(blk[i]);
  }

  const n = spec.size;
  const grid: Array<Array<number>> = Array.from({ length: n }, () => Array<number>(n).fill(0));
  const reserved: Array<Array<boolean>> = Array.from({ length: n }, () => Array<boolean>(n).fill(false));

  const setFn = (r: number, c: number, val: number) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    grid[r][c] = val;
    reserved[r][c] = true;
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const dark =
          r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFn(r0 + r, c0 + c, dark ? 1 : 0);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  for (let i = 8; i < n - 8; i++) {
    setFn(6, i, i % 2 === 0 ? 1 : 0);
    setFn(i, 6, i % 2 === 0 ? 1 : 0);
  }
  setFn(4 * spec.version + 9, 8, 1);

  for (const r of spec.align) {
    for (const c of spec.align) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(r + dr, c + dc, dark ? 1 : 0);
        }
      }
    }
  }

  // Reserve format info
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = true;
    reserved[n - 1 - i][8] = true;
  }

  // Place data bits with mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let upward = true;
  for (let col = n - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const row = upward ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[row][c]) continue;
        const byteIdx = bitIdx >> 3;
        const bit = byteIdx < finalBytes.length ? (finalBytes[byteIdx] >>> (7 - (bitIdx & 7))) & 1 : 0;
        bitIdx++;
        grid[row][c] = (row + c) % 2 === 0 ? bit ^ 1 : bit;
      }
    }
    upward = !upward;
  }

  // Format bits for ECC-L (01) + Mask 0 (000) -> 0x77c4
  const fmt = 0x77c4;
  const fmtCoords1: Array<[number, number]> = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fmtCoords2: Array<[number, number]> = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (let i = 0; i < 15; i++) {
    const bit = (fmt >>> (14 - i)) & 1;
    const [r1, c1] = fmtCoords1[i];
    const [r2, c2] = fmtCoords2[i];
    grid[r1][c1] = bit;
    grid[r2][c2] = bit;
  }

  const quiet = 4;
  const total = (n + quiet * 2) * moduleSize;
  const rects: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c]) {
        rects.push(`<rect x="${(c + quiet) * moduleSize}" y="${(r + quiet) * moduleSize}" width="${moduleSize}" height="${moduleSize}" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${total}" height="${total}"><rect width="100%" height="100%" fill="#ffffff"/><g fill="#111111">${rects.join('')}</g></svg>`;
}
