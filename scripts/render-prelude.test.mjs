import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('the packaged v7 opening declares its colour matrix before playback', () => {
  const movie = readFileSync(new URL('../client/public/cinematics/prelude-v7.mp4', import.meta.url));
  const tag = movie.indexOf('colrnclx');
  assert.ok(tag > 0 && tag < movie.indexOf('mdat'));
  // BT.709 primaries, sRGB transfer, BT.601 matrix and limited range.
  assert.deepEqual([...movie.subarray(tag + 8, tag + 15)], [0, 1, 0, 13, 0, 6, 0]);
});

test('prelude encoding checks every frame of the selected version before invoking FFmpeg', t => {
  const root = mkdtempSync(join(tmpdir(), 'prelude-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const script = join(root, 'scripts', 'render-prelude.mjs');
  mkdirSync(join(root, 'scripts'));
  copyFileSync(new URL('./render-prelude.mjs', import.meta.url), script);
  const frames = join(root, 'assets', 'source', 'cinematics', 'prelude-v7', 'out', 'frames');
  mkdirSync(frames, { recursive: true });
  writeFileSync(join(frames, '0000.png'), '');
  writeFileSync(join(frames, '0002.png'), '');
  const encode = (...args) => spawnSync(process.execPath, [script, 'encode', ...args], { encoding: 'utf8' }).stderr;
  assert.match(encode(), /Missing prelude-v7 frame 0001/);
  assert.match(encode('--version', '5'), /Missing prelude-v5 frame 0000/);
  assert.match(encode('--version', '6'), /Missing prelude-v6 frame 0000/);
  assert.match(encode('--version', '7'), /Missing prelude-v7 frame 0001/);
  assert.match(encode('--version', '8'), /Expected --version 5, 6 or 7/);
});
