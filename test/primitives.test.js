// Tests for src/primitives.js — M2 piece 2. $0, real filesystem against
// temp directories only, no network.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mkdirSync, writeFileSync, readFileSync, readdirSync, symlinkSync, renameSync, existsSync,
} from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { resolvePrimitives, rolePrimitiveFor, GateRefusal } from '../src/primitives.js';
import { loadCatalogue } from '../src/catalogue.js';

const loaded = loadCatalogue();
assert.equal(loaded.ok, true, loaded.ok ? '' : loaded.reds.join('\n'));
const CATALOGUE = loaded.primitives;

function tmpRunDir() {
  return mkdtempSync(path.join(tmpdir(), 'fwdloop-primitives-'));
}

test('menu-is-inventory: a verb not in the catalogue is a red, not a stub, and simply absent from tools', () => {
  const runDir = tmpRunDir();
  const { tools, reds } = resolvePrimitives(CATALOGUE, ['not-a-real-verb'], { runDir });
  assert.equal(tools['not-a-real-verb'], undefined);
  assert.ok(reds.some((r) => r === 'The job uses "not-a-real-verb", which this version does not know.'));
});

test('a catalogue-present but unimplemented verb (e.g. litectx\'s "forget", refused by M7: memory lasts one run) reds naming the gap, other verbs still resolve', () => {
  const runDir = tmpRunDir();
  const { tools, reds } = resolvePrimitives(CATALOGUE, ['forget', 'read'], { runDir });
  assert.equal(tools.forget, undefined);
  assert.ok(tools.read);
  assert.ok(reds.some((r) => r === 'The job uses "forget", which this version cannot run yet.'));
});

test('read: a path inside the run dir succeeds', async () => {
  const runDir = tmpRunDir();
  writeFileSync(path.join(runDir, 'note.txt'), 'hello');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], { runDir });
  const text = await tools.read.execute({ path: path.join(runDir, 'note.txt') });
  assert.match(text, /hello/);
});

test('read: a path outside the sandbox (run dir + frozen inputs) reds naming the path, never silently reads it', async () => {
  const runDir = tmpRunDir();
  const outsideDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-outside-'));
  const outsidePath = path.join(outsideDir, 'secret.txt');
  writeFileSync(outsidePath, 'should never be read');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], { runDir });
  await assert.rejects(
    () => tools.read.execute({ path: outsidePath }),
    (err) => {
      assert.match(err.message, /outside the sandbox/);
      assert.ok(err.message.includes(outsidePath), 'the red must name the refused path');
      return true;
    },
  );
});

test('read: a frozen input path (outside the run dir, inside its own inputs dir) is allowed', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-inputs-'));
  const framePath = path.join(inputsDir, 'resume.txt');
  writeFileSync(framePath, 'resume text');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'resume', frozen: framePath }],
  });
  const text = await tools.read.execute({ path: framePath });
  assert.match(text, /resume text/);
});

test('write: a path outside the run dir reds, never writes', async () => {
  const runDir = tmpRunDir();
  const outsideDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-outside-write-'));
  const outsidePath = path.join(outsideDir, 'should-not-exist.txt');
  const { tools } = resolvePrimitives(CATALOGUE, ['write'], { runDir });
  await assert.rejects(() => tools.write.execute({ path: outsidePath, content: 'x' }), /outside the sandbox/);
});

test('write: a path inside <runDir>/out succeeds', async () => {
  const runDir = tmpRunDir();
  const { tools } = resolvePrimitives(CATALOGUE, ['write'], { runDir });
  const target = path.join(runDir, 'out', 'out.txt');
  await tools.write.execute({ path: target, content: 'written' });
  assert.equal(readFileSync(target, 'utf8'), 'written');
});

// CHANGED behaviour (fix-once switch-over, fix-ledger "step write may
// overwrite frozen inputs"): a write to the run dir ROOT used to succeed
// (the old lexical `isPathAllowed` treated the whole run dir as one
// writable root). bareguard's Gate scopes write to `<runDir>/out` only —
// the run dir root (where state.json/audit.jsonl/spend.jsonl/inputs/ live)
// is readable but no longer writable.
test('write: a path in the run dir ROOT (not out/) now reds — the run dir is read-only for write', async () => {
  const runDir = tmpRunDir();
  const { tools } = resolvePrimitives(CATALOGUE, ['write'], { runDir });
  const target = path.join(runDir, 'out.txt');
  await assert.rejects(() => tools.write.execute({ path: target, content: 'x' }), /outside the sandbox/);
});

test('readDocx: reads a small real .docx fixture by role, never a raw path', async () => {
  const runDir = tmpRunDir();
  const fixturePath = path.join(process.cwd(), 'test', 'fixtures');
  mkdirSync(fixturePath, { recursive: true });
  // Reuse the repo's own small real .docx fixture if one exists under poc/m0/fixtures; else skip
  // gracefully — this test only proves the role-lookup wiring, not the docx byte parser itself
  // (that parser is src/docx.js's own borrowed logic, unchanged from the POC).
  const candidateDirs = [
    path.join(process.cwd(), 'poc', 'm0', 'fixtures'),
    path.join(process.cwd(), 'poc', 'm0', 'out'),
  ];
  let docxPath = null;
  for (const dir of candidateDirs) {
    try {
      const entries = readdirSync(dir);
      const found = entries.find((f) => f.endsWith('.docx'));
      if (found) { docxPath = path.join(dir, found); break; }
    } catch { /* dir may not exist */ }
  }
  if (!docxPath) {
    // No real .docx fixture is checked in — prove the role-not-found red instead, which is this
    // wiring's own responsibility regardless of parser content.
    const { tools } = resolvePrimitives(CATALOGUE, ['readDocx'], { runDir, inputs: [] });
    await assert.rejects(() => tools.readDocx.execute({ role: 'resume' }), /no frozen input for role "resume"/);
    return;
  }
  const { tools } = resolvePrimitives(CATALOGUE, ['readDocx'], {
    runDir, inputs: [{ id: 'resume', frozen: docxPath }],
  });
  const result = await tools.readDocx.execute({ role: 'resume' });
  assert.equal(typeof result.text, 'string');
  assert.ok(result.text.length > 0);
});

test('addressCells: reads a small CSV fixture as addressable cells, by role', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-csv-'));
  const csvPath = path.join(inputsDir, 'aging.csv');
  writeFileSync(csvPath, 'Customer,Amount\nAcme Corp,150.00\n');
  const { tools } = resolvePrimitives(CATALOGUE, ['addressCells'], {
    runDir, inputs: [{ id: 'aging', frozen: csvPath }],
  });
  const result = await tools.addressCells.execute({ role: 'aging' });
  assert.equal(result.kind, 'cells');
  assert.deepEqual(result.header, ['Customer', 'Amount']);
  assert.equal(result.rows[0].cells.A, 'Acme Corp');
  assert.equal(result.rows[0].cells.B, '150.00');
});

test('addressCells: an unknown role reds naming the role and the available ones', async () => {
  const runDir = tmpRunDir();
  const { tools } = resolvePrimitives(CATALOGUE, ['addressCells'], { runDir, inputs: [] });
  await assert.rejects(() => tools.addressCells.execute({ role: 'nope' }), /no frozen input for role "nope"/);
});

// ---------------------------------------------------------------------------
// Item 1: text sources (`read`/`grep`) are readable by role, not just by
// sandboxed path — the live gap the job #2 run hit (jd-text granted `read`
// but the executor context carries no paths to try).
// ---------------------------------------------------------------------------

test('read: by role returns the frozen file\'s text', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-'));
  const jdPath = path.join(inputsDir, 'jd.md');
  writeFileSync(jdPath, 'job description text');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'jd', frozen: jdPath }],
  });
  const text = await tools.read.execute({ role: 'jd' });
  assert.match(text, /job description text/);
});

test('read: an unknown role reds naming the role and the available ones', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-'));
  const jdPath = path.join(inputsDir, 'jd.md');
  writeFileSync(jdPath, 'text');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'jd', frozen: jdPath }],
  });
  await assert.rejects(() => tools.read.execute({ role: 'nope' }), /no frozen input for role "nope" \(available: jd\)/);
});

test('read/grep: Object.prototype names as role get the named refusal, not a TypeError', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-'));
  const jdPath = path.join(inputsDir, 'jd.md');
  writeFileSync(jdPath, 'text');
  const { tools } = resolvePrimitives(CATALOGUE, ['read', 'grep'], {
    runDir, inputs: [{ id: 'jd', frozen: jdPath }],
  });
  for (const role of ['__proto__', 'constructor', 'toString']) {
    for (const verb of ['read', 'grep']) {
      await assert.rejects(() => tools[verb].execute({ role, pattern: 'x' }), (e) => {
        assert.match(e.message, new RegExp(`${verb}: no frozen input for role "${role}"`));
        return true;
      });
    }
  }
});

test('read: a path outside the sandbox still reds even when roles are available', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-'));
  const jdPath = path.join(inputsDir, 'jd.md');
  writeFileSync(jdPath, 'text');
  const outsideDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-outside-role-'));
  const outsidePath = path.join(outsideDir, 'secret.txt');
  writeFileSync(outsidePath, 'nope');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'jd', frozen: jdPath }],
  });
  await assert.rejects(() => tools.read.execute({ path: outsidePath }), /outside the sandbox/);
});

test('read: role wins when both path and role are given', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-'));
  const jdPath = path.join(inputsDir, 'jd.md');
  writeFileSync(jdPath, 'the role content');
  const outsideDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-outside-both-'));
  const outsidePath = path.join(outsideDir, 'ignored.txt');
  writeFileSync(outsidePath, 'must never be read');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'jd', frozen: jdPath }],
  });
  const text = await tools.read.execute({ path: outsidePath, role: 'jd' });
  assert.match(text, /the role content/);
});

test('read/grep: the tool description and role enum name only TEXT roles — a .docx role is not offered (F41 item 3)', () => {
  const runDir = tmpRunDir();
  const { tools } = resolvePrimitives(CATALOGUE, ['read', 'grep'], {
    runDir, inputs: [{ id: 'resume', frozen: '/x/resume.docx' }, { id: 'jd', frozen: '/x/jd.md' }],
  });
  assert.match(tools.read.description, /Available roles: jd\b/);
  assert.doesNotMatch(tools.read.description, /resume/);
  assert.match(tools.grep.description, /Available roles: jd\b/);
  assert.doesNotMatch(tools.grep.description, /resume/);
  assert.ok(tools.read.parameters.properties.role);
  assert.deepEqual(tools.read.parameters.properties.role.enum, ['jd']);
  assert.deepEqual(tools.grep.parameters.properties.role.enum, ['jd']);
});

test('rolePrimitiveFor: maps frozen path extension to the primitive that owns its text', () => {
  assert.equal(rolePrimitiveFor('/x/jd.md'), 'read');
  assert.equal(rolePrimitiveFor('/x/notes.txt'), 'read');
  assert.equal(rolePrimitiveFor('/x/resume.docx'), 'readDocx');
  assert.equal(rolePrimitiveFor('/x/aging.csv'), 'addressCells');
  assert.equal(rolePrimitiveFor('/x/scan.pdf'), null);
});

test('read: a .docx role is refused BY NAME naming readDocx, never returning file bytes', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-docx-'));
  const resumePath = path.join(inputsDir, 'resume.docx');
  writeFileSync(resumePath, 'PK\x03\x04 fake zip bytes that must never come back as text');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'resume', frozen: resumePath }],
  });
  await assert.rejects(
    () => tools.read.execute({ role: 'resume' }),
    /read: role "resume" is a \.docx — use readDocx/,
  );
});

test('grep: a .csv role is refused BY NAME naming addressCells', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-csv-'));
  const sheetPath = path.join(inputsDir, 'sheet.csv');
  writeFileSync(sheetPath, 'a,b\n1,2\n');
  const { tools } = resolvePrimitives(CATALOGUE, ['grep'], {
    runDir, inputs: [{ id: 'sheet', frozen: sheetPath }],
  });
  await assert.rejects(
    () => tools.grep.execute({ pattern: 'x', role: 'sheet' }),
    /grep: role "sheet" is a \.csv — use addressCells/,
  );
});

test('read: an unknown-extension role is refused naming "no text primitive serves it", not silently read', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-pdf-'));
  const pdfPath = path.join(inputsDir, 'scan.pdf');
  writeFileSync(pdfPath, '%PDF-1.4 fake');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'scan', frozen: pdfPath }],
  });
  await assert.rejects(
    () => tools.read.execute({ role: 'scan' }),
    /read: role "scan" is a \.pdf — no text primitive serves it/,
  );
});

test('read: this refusal fires even when the model passes a role never offered in the schema\'s enum (defence beyond the schema)', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-defence-'));
  const resumePath = path.join(inputsDir, 'resume.docx');
  writeFileSync(resumePath, 'zip bytes');
  const jdPath = path.join(inputsDir, 'jd.md');
  writeFileSync(jdPath, 'jd text');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'resume', frozen: resumePath }, { id: 'jd', frozen: jdPath }],
  });
  // The schema's enum offers only "jd" — "resume" is not in it — yet the refusal
  // must still fire by name, not fall through to "no frozen input for role".
  assert.deepEqual(tools.read.parameters.properties.role.enum, ['jd']);
  await assert.rejects(
    () => tools.read.execute({ role: 'resume' }),
    /read: role "resume" is a \.docx — use readDocx/,
  );
});

test('read: still works by role for a text (.md) input alongside a .docx input', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-mixed-'));
  const resumePath = path.join(inputsDir, 'resume.docx');
  writeFileSync(resumePath, 'zip bytes');
  const jdPath = path.join(inputsDir, 'jd.md');
  writeFileSync(jdPath, 'the real jd text');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'resume', frozen: resumePath }, { id: 'jd', frozen: jdPath }],
  });
  const text = await tools.read.execute({ role: 'jd' });
  assert.match(text, /the real jd text/);
});

test('read: with only a .docx input, the description says "(none)" and there is no role property, but path still works', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-noneleft-'));
  const resumePath = path.join(inputsDir, 'resume.docx');
  writeFileSync(resumePath, 'zip bytes');
  const { tools } = resolvePrimitives(CATALOGUE, ['read'], {
    runDir, inputs: [{ id: 'resume', frozen: resumePath }],
  });
  assert.match(tools.read.description, /Available roles: \(none\)/);
  assert.equal(tools.read.parameters.properties.role, undefined);
  // path route is untouched: a plain text file in the run dir still reads fine.
  writeFileSync(path.join(runDir, 'note.txt'), 'plain text');
  const text = await tools.read.execute({ path: path.join(runDir, 'note.txt') });
  assert.match(text, /plain text/);
});

test('grep: by role searches the frozen file\'s text', async () => {
  const runDir = tmpRunDir();
  const inputsDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-role-grep-'));
  const jdPath = path.join(inputsDir, 'jd.md');
  writeFileSync(jdPath, 'requirements: five years experience\nlocation: remote');
  const { tools } = resolvePrimitives(CATALOGUE, ['grep'], {
    runDir, inputs: [{ id: 'jd', frozen: jdPath }],
  });
  const result = await tools.grep.execute({ pattern: 'remote', role: 'jd' });
  assert.match(JSON.stringify(result), /remote/);
});

// ---------------------------------------------------------------------------
// bareguard 0.19.2: a symlinked scope root is refused at construct (we turn
// the throw into a red + NO tools) and re-checked on every check() (a root or
// ancestor swapped to a symlink after start denies with `.symlinkRoot`).
// ---------------------------------------------------------------------------

const SYMLINK_VERBS = ['read', 'grep', 'write', 'readDocx', 'addressCells'];

test('symlinked <runDir>/out: resolvePrimitives builds NO tool, reds naming bareguard\'s message, outside file untouched', () => {
  const runDir = tmpRunDir();
  const outside = tmpRunDir();
  writeFileSync(path.join(outside, 'x.txt'), 'original');
  symlinkSync(outside, path.join(runDir, 'out'));
  const { tools, reds } = resolvePrimitives(CATALOGUE, SYMLINK_VERBS, { runDir });
  assert.deepEqual(Object.keys(tools), [], 'fail closed: not even readDocx/addressCells');
  assert.equal(reds.length, 1);
  assert.match(reds[0], /^The files this step may use could not be set up: /);
  assert.match(reds[0], /is or contains a symlink/);
  assert.equal(readFileSync(path.join(outside, 'x.txt'), 'utf8'), 'original');
});

test('runDir reached through a symlinked ancestor: same refusal', () => {
  const real = tmpRunDir();
  const holder = tmpRunDir();
  const link = path.join(holder, 'link');
  symlinkSync(real, link);
  const runDir = path.join(link, 'run');
  const { tools, reds } = resolvePrimitives(CATALOGUE, SYMLINK_VERBS, { runDir });
  assert.deepEqual(Object.keys(tools), []);
  assert.match(reds.join('\n'), /is or contains a symlink/);
});

test('out swapped to a symlink AFTER resolvePrimitives: write refused with fs.writeScope.symlinkRoot, nothing lands outside', async () => {
  const runDir = tmpRunDir();
  const outside = tmpRunDir();
  const { tools, reds } = resolvePrimitives(CATALOGUE, ['write'], { runDir });
  assert.deepEqual(reds, []);
  symlinkSync(outside, path.join(runDir, 'out'));
  await assert.rejects(
    () => tools.write.execute({ path: 'out/x.txt', content: 'pwned' }),
    (err) => err instanceof GateRefusal && err.rule === 'fs.writeScope.symlinkRoot',
  );
  assert.equal(existsSync(path.join(outside, 'x.txt')), false);
});

test('runDir ancestor swapped for a symlink after resolvePrimitives: read and write refused with .symlinkRoot', async () => {
  const holder = tmpRunDir();
  const runDir = path.join(holder, 'run');
  mkdirSync(runDir);
  writeFileSync(path.join(runDir, 'a.txt'), 'secret');
  const other = tmpRunDir();
  mkdirSync(path.join(other, 'out'));
  writeFileSync(path.join(other, 'a.txt'), 'other');
  const { tools } = resolvePrimitives(CATALOGUE, ['read', 'write'], { runDir });
  renameSync(runDir, path.join(holder, 'run-moved'));
  symlinkSync(other, runDir);
  await assert.rejects(
    () => tools.read.execute({ path: 'a.txt' }),
    (err) => err instanceof GateRefusal && err.rule === 'fs.readScope.symlinkRoot',
  );
  await assert.rejects(
    () => tools.write.execute({ path: 'out/x.txt', content: 'pwned' }),
    (err) => err instanceof GateRefusal && err.rule === 'fs.writeScope.symlinkRoot',
  );
  assert.equal(existsSync(path.join(other, 'out', 'x.txt')), false);
});

test('M6a: wiredMenu returns only WIRED_VERBS entries, none unwired, and honours skills', async () => {
  const { wiredMenu, WIRED_VERBS } = await import('../src/primitives.js');
  const menu = wiredMenu(['core']);
  assert.ok(menu.length > 0);
  assert.ok(menu.every((e) => WIRED_VERBS.has(e.verb)), 'every entry is wired');
  assert.ok(!menu.some((e) => e.verb === 'remember' || e.verb === 'forget'), 'remember and forget (unwired) are absent');
  assert.ok(menu.some((e) => e.verb === 'compress'), 'compress (wired by M7) is on the menu');
  assert.deepEqual(wiredMenu(['nosuchskill']), []);
});
