// M4e amendment 1 ("Destination is any folder", docs/wiki/the-module-ladder.md): negatives (a)-(f),
// proven against the one rule (`checkSendDestination`) and the real write (`sendViaPrimitive`).
// Everything lives in a scratch dir; FWDLOOP_CONFIG_HOME points inside it, so the real
// ~/.config/fwdloop is never read or written.

import assert from 'node:assert/strict';
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

import { checkSendDestination } from '../src/runner.js';
import { sendViaPrimitive } from '../src/send.js';
import { serializeArtifact } from '../src/ask.js';
import { sha256Hex } from '../src/sha256.js';

let base;
let savedHome;
let root;
let runDir;
let cfg;
let dest;
let ctx;
const ARTIFACT = { answer: 'accepted' };
const SHA = sha256Hex(serializeArtifact(ARTIFACT));
// M15 am3: the send writes `<job>-YYYY-MM-DD.md` (title, Passed line, the accepted body); the job here is `run1`
const NOW = new Date(2026, 10, 18, 12);
const FIRST = 'run1-2026-11-18.md';
const send = (target, jobName = 'run1') => sendViaPrimitive(target, jobName, ARTIFACT, SHA, { ...ctx, report: { runNo: 1, now: NOW, body: 'Answer: accepted' } });
const wrote = (folder) => (existsSync(folder) ? readdirSync(folder).filter((f) => f.startsWith('run1-')) : []);

before(() => {
  base = mkdtempSync(join(tmpdir(), 'fwdloop-dest-'));
  savedHome = process.env.FWDLOOP_CONFIG_HOME;
  cfg = join(base, 'cfg');
  root = join(base, 'flows');
  runDir = join(root, 'flowA', 'runs', 'r1');
  dest = join(base, 'dest');
  for (const d of [cfg, runDir, join(runDir, 'inputs'), join(root, 'flowB'), join(root, 'results'), join(root, '.drafts', 'x'), dest]) mkdirSync(d, { recursive: true });
  // a flow folder = holds any of the flow's files (FLOW_FILES in src/flow.js)
  writeFileSync(join(root, 'flowB', 'signature.json'), '{}');
  mkdirSync(join(root, 'flowB', 'sub'));
  process.env.FWDLOOP_CONFIG_HOME = cfg;
  ctx = { root, runDir };
});

after(() => {
  if (savedHome === undefined) delete process.env.FWDLOOP_CONFIG_HOME;
  else process.env.FWDLOOP_CONFIG_HOME = savedHome;
  rmSync(base, { recursive: true, force: true });
});

test('(a) an absolute folder outside the install folder is written with the accepted body as a plain-text report (M15 item 3, am3)', async () => {
  const r = await send(`file:${dest}`);
  assert.equal(r.ok, true, r.red);
  assert.equal(readFileSync(join(dest, FIRST), 'utf8'), '# run1 — run-1\nPassed · 18 Nov 2026\n\nAnswer: accepted\n');
  unlinkSync(join(dest, FIRST));
});

test('(b) a relative target keeps today\'s meaning: inside the install folder, fenced to it', () => {
  const ok = checkSendDestination('file:poc/m0/out');
  assert.equal(ok.ok, true, ok.red);
  assert.ok(ok.dir.endsWith('/poc/m0/out'));
  const escaped = checkSendDestination('file:../outside');
  assert.equal(escaped.ok, false);
  assert.match(escaped.red, /^The destination "file:\.\.\/outside" has no full path, so it must stay inside the fwdloop folder, and it does not \(/);
});

test('(c) the run folder, its inputs/, a flow folder and the config folder are refused at sign and at send', async () => {
  const refusals = [
    [runDir, /run's own folder/],
    [join(runDir, 'inputs'), /run's own folder/],
    [join(root, 'flowB'), /flow folder/],
    [root, /flow root/],
    [cfg, /config folder/],
  ];
  for (const [folder, why] of refusals) {
    for (const via of ['direct', 'symlink']) {
      let target = folder;
      if (via === 'symlink') {
        target = join(base, `link-${Math.abs(folder.length)}-${refusals.findIndex((x) => x[0] === folder)}`);
        symlinkSync(folder, target);
      }
      const signTime = checkSendDestination(`file:${target}`, { root });
      const sendTime = checkSendDestination(`file:${target}`, ctx);
      assert.equal(sendTime.ok, false, `${via} ${folder} must be refused at send`);
      assert.match(sendTime.red, why);
      // sign time has no run folder yet: the flow root and config folder still refuse
      if (!/run's own/.test(String(why))) assert.equal(signTime.ok, false, `${via} ${folder} must be refused at sign`);
      // eslint-disable-next-line no-await-in-loop
      const sent = await send(`file:${target}`);
      assert.equal(sent.ok, false);
      assert.deepEqual(wrote(folder), [], 'nothing written');
    }
  }
});

test('(d) a symlink swapped in after sign to point into a refused folder is refused at send', async () => {
  const link = join(base, 'swap');
  symlinkSync(dest, link);
  assert.equal(checkSendDestination(`file:${link}`, { root }).ok, true, 'fine at sign time');
  unlinkSync(link);
  symlinkSync(cfg, link);
  const r = await send(`file:${link}`);
  assert.equal(r.ok, false);
  assert.match(r.red, /config folder/);
  assert.deepEqual(wrote(cfg), []);
});

test('(e) an existing file with the report\'s name is never overwritten (M15 am3 item 1: the next free name is used)', async () => {
  const existing = join(dest, FIRST);
  writeFileSync(existing, 'KEEP ME');
  const r = await send(`file:${dest}`);
  assert.equal(r.ok, true, r.red);
  assert.equal(r.name, 'run1-2026-11-18-2.md');
  assert.equal(r.taken, FIRST);
  assert.equal(readFileSync(existing, 'utf8'), 'KEEP ME');
  unlinkSync(existing);
  unlinkSync(join(dest, r.name));
});

test('(f) a target that is a file, or missing, is refused at sign', () => {
  const file = join(dest, 'plain.txt');
  writeFileSync(file, 'x');
  for (const t of [file, join(base, 'no-such-folder')]) {
    const r = checkSendDestination(`file:${t}`, { root });
    assert.equal(r.ok, false);
    assert.match(r.red, /not an existing folder/);
  }
  unlinkSync(file);
});

test('(g) a plain folder under the root (not a flow) is allowed at sign and the send writes there', async () => {
  const folder = join(root, 'results');
  const signTime = checkSendDestination(`file:${folder}`, { root });
  assert.equal(signTime.ok, true, signTime.red);
  const r = await send(`file:${folder}`);
  assert.equal(r.ok, true, r.red);
  assert.match(readFileSync(join(folder, FIRST), 'utf8'), /\nAnswer: accepted\n$/);
  unlinkSync(join(folder, FIRST));
});

test('(h) inside a flow folder, the flow root itself, and .drafts are refused by name', () => {
  const cases = [
    [join(root, 'flowB', 'sub'), /is a flow folder/],
    [root, /is the flow root/],
    [join(root, '.drafts', 'x'), /is the panel drafts folder .*, which fwdloop keeps for its own files\./],
    [join(root, '.drafts'), /is the panel drafts folder .*, which fwdloop keeps for its own files\./],
  ];
  for (const [folder, why] of cases) {
    const d = checkSendDestination(`file:${folder}`, { root });
    assert.equal(d.ok, false, `${folder} must be refused`);
    assert.match(d.red, why);
  }
});
