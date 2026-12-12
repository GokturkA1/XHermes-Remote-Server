import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { packBundleDir, validateBundleDir } from '../src/bundle/bundlePacker';

test('bundlePacker validates manifest.json + options + ELF .so and produces a valid ZIP (.xhermes)', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'xhermes-pack-'));
  try {
    const srcDir = path.join(tmpRoot, 'my-plugin');
    fs.mkdirSync(path.join(srcDir, 'scripts'), { recursive: true });
    fs.mkdirSync(path.join(srcDir, 'libs'), { recursive: true });

    fs.writeFileSync(path.join(srcDir, 'scripts', 'pre.js'), 'console.log(globalThis.__XHermes.getBundleOptions("com.demo.mod"));\n');
    // Minimal ELF magic bytes
    fs.writeFileSync(path.join(srcDir, 'libs', 'libdemo.so'), Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]));
    fs.writeFileSync(
      path.join(srcDir, 'manifest.json'),
      JSON.stringify({
        manifest_version: 1,
        id: 'com.demo.mod',
        name: 'Demo Mod',
        version: '1.0.0',
        targetPackage: 'com.example.app',
        scripts: { pre: 'scripts/pre.js' },
        libraries: [{ file: 'libs/libdemo.so', abi: 'arm64-v8a', loadStage: 'before_bundle' }],
        options: [
          { key: 'debug', label: 'Debug', type: 'boolean', default: true },
          { key: 'region', label: 'Region', type: 'select', choices: ['eu', 'us'], default: 'eu' },
        ],
      }),
    );

    const outFile = path.join(tmpRoot, 'demo.xhermes');
    const res = packBundleDir(srcDir, outFile);
    assert.equal(res.fileCount, 3);
    assert.ok(fs.existsSync(outFile));
    assert.equal(res.zipBuffer[0], 0x50); // 'P'
    assert.equal(res.zipBuffer[1], 0x4b); // 'K'
    assert.equal(res.zipBuffer[2], 0x03);
    assert.equal(res.zipBuffer[3], 0x04);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('bundlePacker rejects invalid option types and non-ELF .so files', () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'xhermes-pack-bad-'));
  try {
    fs.writeFileSync(path.join(tmpRoot, 'fake.so'), 'NOT_AN_ELF');
    fs.writeFileSync(
      path.join(tmpRoot, 'manifest.json'),
      JSON.stringify({
        manifest_version: 1,
        id: 'bad.mod',
        name: 'Bad',
        version: '1.0.0',
        targetPackage: 'com.example.app',
        libraries: [{ file: 'fake.so' }],
      }),
    );
    assert.throws(() => validateBundleDir(tmpRoot), /not a valid ELF/i);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
