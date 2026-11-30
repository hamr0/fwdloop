// M21 item 12 (F287 RED): a frozen input is checked on its BYTES, as it was hashed at freeze. A Windows-1252 file (byte 0xE9) is not UTF-8 text; reading it
// through the real run path (`readArtifactsMapChecked`, the reader every step read goes through) must stay green, and a copy whose bytes really changed must still be refused.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync, statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { readArtifactsMapChecked } from '../src/runner.js';
import { readRunInputs } from '../src/runfile.js';
import { freezeAndRecord } from './freeze-fixture.mjs';
import { sha256Hex } from '../src/sha256.js';

const CSV_1252 = Buffer.concat([Buffer.from('item,amount\nCaf'), Buffer.from([0xe9]), Buffer.from(' beans,12.50\n')]);
const TXT_1252 = Buffer.concat([Buffer.from('Caf'), Buffer.from([0xe9]), Buffer.from(' opens at nine.\n')]);

async function world(name, bytes) {
  const work = mkdtempSync(path.join(tmpdir(), 'fwd-m21-frozen-'));
  const src = path.join(work, name);
  writeFileSync(src, bytes);
  const run = path.join(work, 'run');
  mkdirSync(run);
  const r = await freezeAndRecord(run, [{ id: 'doc', path: src }]);
  assert.equal(r.ok, true, JSON.stringify(r));
  const entry = readRunInputs(run).entries.find((e) => e.id === 'doc');
  assert.equal(entry.sha256, sha256Hex(bytes), 'the recorded hash is of the bytes');
  return { work, run, frozen: path.join(run, 'inputs', path.basename(entry.frozen)) };
}

test('a frozen Windows-1252 CSV reads green through the run\'s own reader; changing one byte reads "the frozen copy changed since it was frozen"', async () => {
  const w = await world('expenses.csv', CSV_1252);
  try {
    const ok = readArtifactsMapChecked(w.run, ['doc']);
    assert.equal(ok.ok, true, JSON.stringify(ok));
    assert.equal(ok.map.doc.kind, 'cells');
    assert.equal(ok.map.doc.rows.length, 1);
    const bytes = readFileSync(w.frozen);
    bytes[bytes.length - 3] ^= 0x01; // one real byte changed
    writeFileSync(w.frozen, bytes);
    const bad = readArtifactsMapChecked(w.run, ['doc']);
    assert.equal(bad.ok, false);
    assert.equal(bad.red, 'The input "doc" changed after this run started.');
  } finally { rmSync(w.work, { recursive: true, force: true }); }
});

test('a frozen Windows-1252 text file reads green through the same reader (the text source); a changed byte is refused', async () => {
  const w = await world('notes.txt', TXT_1252);
  try {
    const ok = readArtifactsMapChecked(w.run, ['doc']);
    assert.equal(ok.ok, true, JSON.stringify(ok));
    assert.match(JSON.stringify(ok.map.doc), /opens at nine/);
    const bytes = readFileSync(w.frozen);
    bytes[0] ^= 0x01;
    writeFileSync(w.frozen, bytes);
    const bad = readArtifactsMapChecked(w.run, ['doc']);
    assert.equal(bad.ok, false);
    assert.equal(bad.red, 'The input "doc" changed after this run started.');
  } finally { rmSync(w.work, { recursive: true, force: true }); }
});

test('guard: only src/sha256.js builds a sha256 (every hash goes through sha256Hex)', () => {
  const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
  const hits = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.js$|^fwdloop$/.test(n) && p.slice(root.length + 1) !== 'src/sha256.js') {
        readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (/createHash\(/.test(l)) hits.push(`${p.slice(root.length + 1)}:${i + 1}`); });
      }
    }
  };
  walk(path.join(root, 'src')); walk(path.join(root, 'bin'));
  assert.deepEqual(hits, []);
});
