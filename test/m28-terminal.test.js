// M28 items 1-3, the terminal (docs/wiki/the-module-ladder.md "M28 scope" item 2: "The terminal never asks. It counts the row, unless the command names the sheet whose last row to leave out."): the real
// `bin/fwdloop draft`, `run` and `resume`, fake provider and fake model step. $0, no key.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  writeFileSync, mkdirSync, rmSync, readFileSync, existsSync, readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { signDraft } from '../src/authoring.js';
import { job2Fixture } from './drafter-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
const FAKE_DRAFT = path.join(HERE, 'fixtures', 'm28-draft-provider.mjs');
const FAKE_STEP = path.join(HERE, 'fixtures', 'm4e-fake-model-step.mjs');
const SHEET = 'Id,Amount\n1,10\n2,22\nTotal,32\n';
const CUT = 'Id,Amount\n1,10\n2,22\n';

/** @param {import('node:test').TestContext} t */
function world(t) {
  const work = mkdtempSync(path.join(tmpdir(), 'fwdloop-m28-cli-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const home = path.join(work, 'home');
  const cfg = path.join(work, 'cfg');
  const out = path.join(work, 'out');
  mkdirSync(home);
  mkdirSync(out);
  mkdirSync(cfg, { mode: 0o700 });
  writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ monthlyLimitUsd: 5 }));
  const sheet = path.join(work, 'resume.csv');
  writeFileSync(sheet, SHEET);
  writeFileSync(path.join(work, 'jd.md'), '# J\n');
  const prose = job2Fixture().prose.replace(/source resume = file:\S+/, `source resume = file:${sheet}`).replace(/source jd = file:\S+/, `source jd = file:${path.join(work, 'jd.md')}`).replace('file:poc/m0/out', `file:${out}`);
  writeFileSync(path.join(work, 'prose.txt'), prose);
  const env = {
    PATH: process.env.PATH ?? '', HOME: home, NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: cfg, FWDLOOP_TEST_DRAFT_PROVIDER: FAKE_DRAFT, FWDLOOP_TEST_MODEL_STEP: FAKE_STEP,
  };
  const root = path.join(work, 'flows');
  const cli = (...args) => spawnSync(process.execPath, [BIN, ...args], { env, encoding: 'utf8', timeout: 90000 });
  const flowDir = path.join(root, 'job2');
  return {
    work, root, sheet, env, cli, flowDir,
    draft: (...args) => cli('draft', path.join(work, 'prose.txt'), '--out', path.join(work, 'draft'), '--root', root, '--name', 'job2', ...args),
    sign() {
      const hash = readFileSync(path.join(work, 'draft', 'spec.hash'), 'utf8').trim();
      const r = signDraft({ dir: path.join(work, 'draft'), approve: hash, signedBy: 'test', env: {} });
      assert.equal(r.ok, true, String(r.reds));
    },
    run: (id, ...args) => cli('run', 'job2', '--root', root, '--run-id', id, '--source', `resume=${sheet}`, '--source', `jd=${path.join(work, 'jd.md')}`, ...args),
    input: (id) => JSON.parse(readFileSync(path.join(flowDir, 'runs', id, 'run.json'), 'utf8')).inputs.find((e) => e.id === 'resume'),
  };
}

test('the terminal counts the last row unless the command names the sheet; a named sheet it cannot ask is refused at $0; a rerun keeps the old answer', (t) => {
  const w = world(t);
  const d = w.draft('--leave-out-last-row', 'resume');
  assert.equal(d.status, 0, d.stderr + d.stdout);
  w.sign();

  const plain = w.run('plain');
  assert.equal(plain.status, 0, plain.stderr + plain.stdout);
  assert.equal(w.input('plain').lastRow, undefined);
  assert.equal(readFileSync(w.input('plain').frozen, 'utf8'), SHEET);

  const left = w.run('left', '--leave-out-last-row', 'resume');
  assert.equal(left.status, 0, left.stderr + left.stdout);
  assert.equal(w.input('left').lastRow.answer, 'yes');
  assert.equal(readFileSync(w.input('left').frozen, 'utf8'), CUT);
  assert.equal(readFileSync(w.sheet, 'utf8'), SHEET, 'the person\'s file is not written');

  const bad = w.run('bad', '--leave-out-last-row', 'jd');
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /run: --leave-out-last-row jd\. Nothing spent\./);
  assert.equal(existsSync(path.join(w.flowDir, 'runs', 'bad')), false, 'no run folder is left');

  const askId = /fwdloop answer (\S+) /.exec(left.stdout)?.[1];
  assert.ok(askId, left.stdout);
  const answered = w.cli('answer', askId, 'rerun', 'again please', '--root', w.root);
  assert.equal(answered.status, 0, answered.stderr + answered.stdout);
  const rerun = w.cli('resume', 'left', '--flow', 'job2', '--root', w.root);
  assert.equal(rerun.status, 0, rerun.stderr + rerun.stdout);
  const id = readdirSync(path.join(w.flowDir, 'runs')).find((n) => n.startsWith('left-rerun'));
  assert.ok(id, rerun.stdout);
  assert.equal(w.input(id).lastRow.answer, 'yes');
  assert.equal(readFileSync(w.input(id).frozen, 'utf8'), CUT);
});

test('a draft naming a sheet that is not an input is refused at $0, by name', (t) => {
  const w = world(t);
  const d = w.draft('--leave-out-last-row', 'nosuch');
  assert.notEqual(d.status, 0);
  assert.match(d.stderr, /draft: --leave-out-last-row nosuch\. Nothing spent\./);
});

test('a draft naming the sheet sends the AI no request holding the left-out row (without the flag it does)', (t) => {
  const sent = (...args) => {
    const w = world(t);
    w.env.FWDLOOP_TEST_DRAFT_SENT = path.join(w.work, 'sent');
    w.draft(...args);
    return existsSync(w.env.FWDLOOP_TEST_DRAFT_SENT) ? readFileSync(w.env.FWDLOOP_TEST_DRAFT_SENT, 'utf8') : '';
  };
  assert.match(sent(), /Total,32|Total \| 32/);
  const cut = sent('--leave-out-last-row', 'resume');
  assert.ok(cut.length > 0);
  assert.doesNotMatch(cut, /Total,32|Total \| 32/);
});
