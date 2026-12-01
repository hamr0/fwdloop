// M21 am3 (F293): the 8th reader. A step granted read/grep/edit reaches a .txt through bare-agent's own shell tools; with `decode: 'utf8-else-1252'` a Windows-1252
// file (byte 0xE9) reads "Café", never U+FFFD, a UTF-8 copy reads as before, edit keeps the file's own encoding, and write stays UTF-8.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { readRunInputs } from '../src/runfile.js';
import { resolvePrimitives } from '../src/primitives.js';
import { loadCatalogue } from '../src/catalogue.js';
import { freezeAndRecord } from './freeze-fixture.mjs';

const CATALOGUE = loadCatalogue().primitives;
const TXT_1252 = Buffer.concat([Buffer.from('Caf'), Buffer.from([0xe9]), Buffer.from(' opens at nine.\n')]);
const TXT_UTF8 = Buffer.from('Café opens at nine.\n', 'utf8');

async function world(bytes) {
  const work = mkdtempSync(path.join(tmpdir(), 'fwd-m21-am3-shell-'));
  const src = path.join(work, 'notes.txt');
  writeFileSync(src, bytes);
  const run = path.join(work, 'run');
  mkdirSync(run);
  const r = await freezeAndRecord(run, [{ id: 'doc', path: src }]);
  assert.equal(r.ok, true, JSON.stringify(r));
  const entry = readRunInputs(run).entries.find((e) => e.id === 'doc');
  const inputs = [{ id: 'doc', frozen: path.join(run, 'inputs', path.basename(entry.frozen)) }];
  const { tools, reds } = resolvePrimitives(CATALOGUE, ['read', 'grep', 'edit', 'write'], { runDir: run, inputs });
  assert.deepEqual(reds ?? [], []);
  return { work, run, tools };
}

for (const [label, bytes] of [['Windows-1252 .txt', TXT_1252], ['UTF-8 .txt', TXT_UTF8]]) {
  test(`${label}: the AI's read tool (by role) shows "Café", no U+FFFD`, async () => {
    const w = await world(bytes);
    try {
      const r = await w.tools.read.execute({ role: 'doc' });
      const text = typeof r === 'string' ? r : JSON.stringify(r);
      assert.equal(text.includes('Café opens at nine.'), true, text);
      assert.equal(text.includes('�'), false);
    } finally { rmSync(w.work, { recursive: true, force: true }); }
  });

  test(`${label}: the AI's grep tool (by role) finds "Café", no U+FFFD`, async () => {
    const w = await world(bytes);
    try {
      const r = await w.tools.grep.execute({ role: 'doc', pattern: 'opens' });
      const text = JSON.stringify(r);
      assert.equal(text.includes('Café opens at nine.'), true, text);
      assert.equal(text.includes('�'), false);
    } finally { rmSync(w.work, { recursive: true, force: true }); }
  });

  test(`${label}: the AI's edit tool keeps the file's own bytes outside the edit`, async () => {
    const w = await world(bytes);
    try {
      const target = path.join(w.run, 'out', 'notes.txt');
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, bytes);
      await w.tools.edit.execute({ path: target, oldText: 'nine', newText: 'ten' });
      const want = Buffer.from(bytes.toString('latin1').replace('nine', 'ten'), 'latin1');
      assert.equal(readFileSync(target).equals(want), true);
    } finally { rmSync(w.work, { recursive: true, force: true }); }
  });
}

test('the AI\'s write tool is unchanged: "Café" is written as UTF-8', async () => {
  const w = await world(TXT_UTF8);
  try {
    const target = path.join(w.run, 'out', 'w.txt');
    await w.tools.write.execute({ path: target, content: 'Café\n' });
    assert.equal(readFileSync(target).equals(Buffer.from([0x43, 0x61, 0x66, 0xc3, 0xa9, 0x0a])), true);
  } finally { rmSync(w.work, { recursive: true, force: true }); }
});
