// M21 am10 item 7 + am10a (docs/wiki/the-module-ladder.md): every stop of the draft prints `fwdloop: the draft failed — <reds>` with a non-empty red that says what failed.
// $0: the real `bin/fwdloop draft` with the fake draft provider (no key, no network). `write` and `scrub` are asserted in-process (am10a Done-when allows it): the CLI's own sweep cannot see a key in the fake provider's world.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  writeFileSync, mkdirSync, chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

import { draftToDir } from '../src/authoring.js';
import { DRAFT_MONEY_USED_UP, DRAFT_ANSWER_CUT_OFF, DRAFT_ANSWER_IN_TEXT, joinReds } from '../src/refusalwords.js';
import { plainReds } from '../src/plain-checks.js';
import {
  RATES, MODEL, job2Fixture, validArgs, fakeProvider, toolReply,
} from './drafter-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
const FAKE_DRAFT = path.join(HERE, 'fixtures', 'cli-fake-draft-provider.mjs');
const FAILED = 'fwdloop: the draft failed — ';

/** one real `fwdloop draft` of job #2 (one `~` rule), fresh scratch home and config; `cap` replaces the signed cap */
function draft(t, { cap, mode, key } = {}) {
  const work = mkdtempSync(path.join(tmpdir(), 'fwdloop-am10a-'));
  const cfg = path.join(work, 'cfg');
  mkdirSync(cfg, { recursive: true, mode: 0o700 });
  mkdirSync(path.join(work, 'home'));
  writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ monthlyLimitUsd: 5 }));
  const fx = job2Fixture();
  writeFileSync(path.join(work, 'prose.txt'), cap === undefined ? fx.proseG : fx.proseG.replace('guardrail: cap $0.25 per run', `guardrail: cap $${cap} per run`));
  const env = {
    PATH: process.env.PATH ?? '', HOME: path.join(work, 'home'), NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: cfg, FWDLOOP_TEST_DRAFT_PROVIDER: FAKE_DRAFT, ...(mode ? { FWDLOOP_TEST_DRAFT_MODE: mode } : {}), ...(key ? { DEEPSEEK_API_KEY: key } : {}),
  };
  return spawnSync(process.execPath, [BIN, 'draft', path.join(work, 'prose.txt'), '--out', path.join(work, 'out'), '--root', path.join(work, 'flows'), '--name', 'x', '--no-questions'], { env, encoding: 'utf8', timeout: 60000 });
}
const redLine = (r) => r.stderr.split('\n').find((l) => l.startsWith('fwdloop: draft RED') || l.startsWith(FAILED)) ?? '';

test('budget with empty last reds: the line says the money was used up, exit 1, no RED and no code', (t) => {
  const r = draft(t, { cap: 0.03, mode: 'bad' }); // the list's own turns use the money before the first declaration round
  assert.equal(r.status, 1, r.stderr);
  assert.equal(redLine(r), `${FAILED}${DRAFT_MONEY_USED_UP}`);
});

test('budget with non-empty last reds: the sentence first, the plain red after it, joined by joinReds', (t) => {
  const r = draft(t, { cap: 0.031, mode: 'bad' });
  assert.equal(r.status, 1, r.stderr);
  assert.equal(redLine(r), `${FAILED}${DRAFT_MONEY_USED_UP.replace(/\.$/, '')}; A step uses a tool that is not available for this job.`);
});

test('validator: the plain red says what failed', (t) => {
  const r = draft(t, { mode: 'bad' });
  assert.equal(r.status, 1, r.stderr);
  assert.equal(redLine(r), `${FAILED}A step uses a tool that is not available for this job.`);
});

test('structure (text instead of the tool): the plain red says what failed', (t) => {
  const r = draft(t, { mode: 'text' });
  assert.equal(r.status, 1, r.stderr);
  assert.equal(redLine(r), `${FAILED}${DRAFT_ANSWER_IN_TEXT}`);
});

test('structure (cut off at the output cap): the plain red says what failed', (t) => {
  const r = draft(t, { mode: 'truncated' });
  assert.equal(r.status, 1, r.stderr);
  assert.equal(redLine(r), `${FAILED}${DRAFT_ANSWER_CUT_OFF}`);
});

test('no stop prints RED or a stop code on the line', (t) => {
  for (const o of [{ mode: 'bad' }, { mode: 'text' }, { cap: 0.03, mode: 'bad' }]) {
    const r = draft(t, o);
    assert.doesNotMatch(r.stderr, /draft RED|\((budget|validator|structure|truncated|write|scrub|pre-flight)\)/);
  }
});

const inProcess = async (extra) => {
  const work = mkdtempSync(path.join(tmpdir(), 'fwdloop-am10a-ip-'));
  const proseFile = path.join(work, 'prose.txt');
  writeFileSync(proseFile, job2Fixture().prose);
  const dir = path.join(work, 'draft');
  return {
    dir, run: (over = {}) => draftToDir({
      proseFile, dir, root: path.join(work, 'flows'), name: 'job2', provider: fakeProvider([toolReply(validArgs())]), rates: RATES, modelId: MODEL, env: {}, slot: 'DEEPSEEK_API_KEY', ...extra, ...over,
    }),
  };
};

test('write (in-process, am10a): the red after a paid round that could not be written is non-empty and says what failed', async () => {
  const s = await inProcess();
  const p = fakeProvider([toolReply(validArgs())]);
  const gen = p.generate.bind(p);
  p.generate = async (...a) => { if (a[1]?.[0]?.name === 'emit_declaration') chmodSync(s.dir, 0o500); return gen(...a); }; // after the paid declaration round's spend is booked, like test/authoring.test.js hookedProvider
  let r;
  try { r = await s.run({ provider: p }); } finally { chmodSync(s.dir, 0o700); }
  assert.equal(r.stop, 'write');
  assert.match(joinReds(plainReds(r.reds)), /^The draft could not be written after the paid round \(/);
});

test('scrub (in-process, am10a): a draft holding a key value says so, non-empty', async () => {
  const KEY = 'sk-test-0123456789abcdef0123456789';
  const s = await inProcess();
  const r = await s.run({ env: { DEEPSEEK_API_KEY: KEY }, root: path.join(path.dirname(s.dir), `flows-${KEY}`) });
  assert.equal(r.ok, false);
  assert.match(joinReds(plainReds(r.reds)), /^\d+ file\(s\) of the draft contain a key value, so it can never be signed\.$/);
});
