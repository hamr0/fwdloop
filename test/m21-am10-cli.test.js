// M21 amendment 10 (docs/wiki/the-module-ladder.md, signed 2026-11-30): the CLI's words. $0: the real bin/fwdloop (spawned as a child, like test/cli.test.js) or the owner it prints through.
// Result lines: `runResultReport` (src/runreport.js) is the one function bin/fwdloop prints a run's result with; parked, complete and failed endings are also driven through the real CLI below.
// Must be able to fail: on HEAD every changed line reads red and every unchanged line (item 9) reads green.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mkdirSync, readFileSync, writeFileSync, readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

import { writeFlow } from '../src/flow.js';
import { loadCatalogue } from '../src/catalogue.js';
import { runResultReport } from '../src/runreport.js';
import { RESUME_LOCKED_EXIT } from '../src/liveness.js';
import { appendSpendRow } from '../src/provider.js';
import { sandboxSend } from './send-sandbox.js';
import { job2Fixture } from './drafter-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
const FAKE_MODEL_STEP = path.join(HERE, 'fixtures', 'cli-fake-model-step.mjs');
const FAKE_DRAFT = path.join(HERE, 'fixtures', 'cli-fake-draft-provider.mjs');
const BIN_TEXT = readFileSync(BIN, 'utf8');
const fixture = (name) => readFileSync(path.join(HERE, 'fixtures', name), 'utf8');
const CATALOGUE = loadCatalogue().primitives;
const tmp = (p) => mkdtempSync(path.join(tmpdir(), `fwdloop-am10-${p}-`));

const cliEnv = (extra = {}) => ({
  PATH: process.env.PATH ?? '', ...extra, NODE_ENV: 'test', FWDLOOP_TEST_MODEL_STEP: FAKE_MODEL_STEP,
});
const cli = (args, env = cliEnv()) => spawnSync(process.execPath, [BIN, ...args], { env, encoding: 'utf8', timeout: 20_000 });

function jobRoot(tag) {
  const root = tmp(tag);
  const w = writeFlow({
    root, name: 'job2', proseText: sandboxSend(fixture('job2-with-sources.signed.txt')), declaration: JSON.parse(fixture('job2.m1.declaration.json')), signedBy: 'hamr', signedAt: '2026-09-25T12:00:00Z', catalogue: CATALOGUE,
  });
  assert.equal(w.ok, true);
  const src = tmp(`${tag}-src`);
  writeFileSync(path.join(src, 'resume.docx'), 'Resume text goes here.');
  writeFileSync(path.join(src, 'jd.md'), 'JD text goes here.');
  const sources = ['--source', `resume=${path.join(src, 'resume.docx')}`, '--source', `jd=${path.join(src, 'jd.md')}`];
  return { root, sources, runDir: (id) => path.join(root, 'job2', 'runs', id) };
}
const lines = (s) => s.split('\n').filter((l) => l !== '');

// ---- items 1 and 2: the result lines (every outcome through the owner the CLI prints with) ----
const rep = (result) => runResultReport(result, { rootArg: '/r' });
const texts = (r, stream) => r.lines.filter((l) => l.stream === stream).map((l) => l.text);

test('item 1 RL1: parked prints the panel word first, then the parked line and the answer line byte for byte', () => {
  const r = rep({ outcome: 'paused', askId: 'A1', expiresAt: '2026-01-01T00:00:00.000Z', spentUsd: 0.002 });
  assert.deepEqual(r.lines, [
    { stream: 'out', text: 'waiting on you (parked, unanswered)' },
    { stream: 'out', text: 'parked: askId=A1 expiresAt=2026-01-01T00:00:00.000Z spentUsd=0.002' },
    { stream: 'out', text: 'fwdloop answer A1 accept|redo "<reason>"|rerun "<reason>" --root /r' },
  ]);
  assert.equal(r.exitCode, undefined);
});

test('item 1 RL2: complete prints `passed — goal met` before `complete:`', () => {
  assert.deepEqual(rep({ outcome: 'complete', spentUsd: 0.3 }).lines, [
    { stream: 'out', text: 'passed — goal met' },
    { stream: 'out', text: 'complete: spentUsd=0.3' },
  ]);
});

test('item 1 RL3: rerun prints the ended-on-purpose sentence first; the old line and the new run\'s own lines follow unchanged', () => {
  const r = rep({
    outcome: 'rerun', runId: 'run-1', newRunId: 'run-2', spentUsd: 0.1, newRun: { outcome: 'complete', spentUsd: 0.2 },
  });
  assert.deepEqual(r.lines.map((l) => l.text), [
    'You ended this run on purpose; a fresh run was started.',
    'rerun: oldRunId=run-1 newRunId=run-2 spentUsd=0.1',
    'passed — goal met',
    'complete: spentUsd=0.2',
  ]);
});

test('item 1 RL4: stopped prints `stopped — <red>` before the old line, which keeps the red', () => {
  const red = 'stopped by you before step 2 ("Draft it")';
  assert.deepEqual(rep({ outcome: 'stopped', spentUsd: 0, red }).lines.map((l) => l.text), [`stopped — ${red}`, `stopped: spentUsd=0 — ${red}`]);
});

test('item 1 RL5: ask-expired prints the plain line first on stderr; the old line and exit code 1 stay', () => {
  const r = rep({ outcome: 'ask-expired', spentUsd: 0.5 });
  assert.deepEqual(r.lines, [
    { stream: 'err', text: 'fwdloop: expired — Stopped: nobody answered in time.' },
    { stream: 'err', text: 'fwdloop: ask-expired — run cancelled, spentUsd=0.5' },
  ]);
  assert.equal(r.exitCode, 1);
});

test('item 1 RL6: skipped prints `skipped — Nothing spent.` before `skipped:`; exit code unset', () => {
  const r = rep({ outcome: 'skipped', spentUsd: 0 });
  assert.deepEqual(r.lines, [
    { stream: 'out', text: 'skipped — Nothing spent.' },
    { stream: 'out', text: 'skipped: spentUsd=0' },
  ]);
  assert.equal(r.exitCode, undefined);
});

test('item 2 RL7: every ending with the panel word `failed` prints it for the code; the red stays', () => {
  for (const code of ['red', 'not-done', 'struck-out', 'attempt-fallback', 'close-casualty', 'provider-red', 'pricing-red', 'preflight-red', 'redo-halt', 'ask-timeout']) {
    const r = rep({ outcome: code, red: 'Step "x": it broke' });
    assert.deepEqual(r.lines, [{ stream: 'err', text: 'fwdloop: failed — Step "x": it broke' }], code);
    assert.equal(r.exitCode, 1, code);
  }
  assert.deepEqual(rep({ outcome: 'red' }).lines, [{ stream: 'err', text: 'fwdloop: failed' }], 'no red: no dash');
});

test('item 2 RL7: cap-halt says `capped` once (the red begins with it and stands alone)', () => {
  const red = 'capped — money cap: step "x" try 2 could not fit under the cap ($0.25; $0.20 spent so far)';
  const r = rep({ outcome: 'cap-halt', red });
  assert.deepEqual(r.lines, [{ stream: 'err', text: `fwdloop: ${red}` }]);
  assert.equal(r.lines[0].text.match(/capped/g).length, 1);
  assert.equal(r.exitCode, 1);
});

test('item 2 RL7: refused stays `refused`, resume-locked keeps exit 75, an unknown code prints as today', () => {
  assert.deepEqual(rep({ outcome: 'refused', red: 'resume: This run is not waiting for an answer.' }).lines, [{ stream: 'err', text: 'fwdloop: refused — resume: This run is not waiting for an answer.' }]);
  const locked = rep({ outcome: 'refused', red: 'resume: This run is already being resumed by another process.', code: 'resume-locked' });
  assert.equal(locked.exitCode, RESUME_LOCKED_EXIT);
  assert.equal(RESUME_LOCKED_EXIT, 75);
  assert.equal(locked.lines[0].text, 'fwdloop: refused — resume: This run is already being resumed by another process.');
  assert.deepEqual(rep({ outcome: 'weird-new-code', red: 'r' }).lines, [{ stream: 'err', text: 'fwdloop: weird-new-code — r' }]);
});

test('items 1-2 through the real CLI: a run parks (plain line first), resumes to a pass (plain line first), and a red step reads failed', () => {
  const w = jobRoot('real-run');
  const run = cli(['run', 'job2', '--root', w.root, ...w.sources, '--run-id', 'run-1']);
  assert.equal(run.status, 0, run.stderr);
  const out = lines(run.stdout);
  const at = out.findIndex((l) => l.startsWith('parked: askId='));
  assert.ok(at > 0, run.stdout);
  assert.equal(out[at - 1], 'waiting on you (parked, unanswered)');
  assert.match(out[at + 1], /^fwdloop answer \S+ accept\|redo "<reason>"\|rerun "<reason>" --root /);
  const askId = /askId=(\S+)/.exec(run.stdout)[1];
  assert.equal(cli(['answer', askId, 'accept', '--root', w.root]).status, 0);
  const res = cli(['resume', 'run-1', '--flow', 'job2', '--root', w.root]);
  assert.equal(res.status, 0, res.stderr);
  const ro = lines(res.stdout);
  const ci = ro.findIndex((l) => /^complete: spentUsd=/.test(l));
  assert.ok(ci > 0, res.stdout);
  assert.equal(ro[ci - 1], 'passed — goal met');
});

test('item 2 through the real CLI: a step that fails ends `fwdloop: failed — <red>` on stderr, exit 1, no raw code', () => {
  const w = jobRoot('real-red');
  const run = cli(['run', 'job2', '--root', w.root, ...w.sources, '--run-id', 'run-1'], { ...cliEnv(), FWDLOOP_TEST_MODEL_STEP: path.join(HERE, 'fixtures', 'm21-am10-red-step.mjs') });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  const err = lines(run.stderr);
  assert.ok(err.some((l) => /^fwdloop: failed — /.test(l)), run.stderr);
  assert.ok(!err.some((l) => /^fwdloop: (red|not-done|struck-out|attempt-fallback|close-casualty|provider-red|pricing-red|preflight-red|redo-halt|ask-timeout)\b/.test(l)), run.stderr);
});

// ---- items 3 and 4: the inbox and show lines ----
test('item 3 IN1: the inbox reads the time left as the panel writes it (`6m23s left`), word order and the rest unchanged', () => {
  const w = jobRoot('inbox');
  const run = cli(['run', 'job2', '--root', w.root, ...w.sources, '--run-id', 'run-1']);
  assert.equal(run.status, 0, run.stderr);
  const rd = w.runDir('run-1');
  const askId = /askId=(\S+)/.exec(run.stdout)[1];
  const ends = new Date(Date.now() + 383_000).toISOString();
  for (const f of [path.join(rd, 'ask.json'), path.join(rd, 'asks', `${askId}.json`), path.join(rd, 'state.json')]) {
    const j = JSON.parse(readFileSync(f, 'utf8'));
    j.expiresAt = ends;
    writeFileSync(f, JSON.stringify(j));
  }
  const r = cli(['inbox', '--root', w.root]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, new RegExp(`^${askId}  flow=job2 run=run-1 \\[open\\] 6m(1[89]|2[0-3])s left — check it with me`, 'm'), r.stdout);
  assert.doesNotMatch(r.stdout, /\d{3,}s left/);
});

test('item 3: a deadline in the past still reads `[expired] expired —`, never a countdown', () => {
  const w = jobRoot('inbox-exp');
  const run = cli(['run', 'job2', '--root', w.root, ...w.sources, '--run-id', 'run-1']);
  const rd = w.runDir('run-1');
  const askId = /askId=(\S+)/.exec(run.stdout)[1];
  for (const f of [path.join(rd, 'ask.json'), path.join(rd, 'asks', `${askId}.json`), path.join(rd, 'state.json')]) {
    const j = JSON.parse(readFileSync(f, 'utf8'));
    j.expiresAt = new Date(Date.now() - 3600_000).toISOString();
    writeFileSync(f, JSON.stringify(j));
  }
  const r = cli(['inbox', '--root', w.root]);
  assert.match(r.stdout, /\[expired\] expired — check it with me/);
});

test('item 4 IN2: an ask that cannot be parsed reads the signed sentence, a dash and the system message; no file name', () => {
  const w = jobRoot('in2');
  const bad = path.join(w.root, 'job2', 'runs', 'bad-run-1');
  mkdirSync(bad, { recursive: true });
  writeFileSync(path.join(bad, 'ask.json'), '{ not valid json');
  const r = cli(['inbox', '--root', w.root]);
  assert.equal(r.status, 0, r.stderr);
  const l = lines(r.stdout).find((x) => x.includes('run=bad-run-1'));
  assert.match(l, /^flow=job2 run=bad-run-1 \[unreadable\] This ask cannot be read — \S/);
  assert.ok(!l.includes('ask.json'), l);
});

test('item 4 IN3: a deadline that cannot be read reads the signed sentence and the bad value; no file or field name', () => {
  const w = jobRoot('in3');
  const bad = path.join(w.root, 'job2', 'runs', 'bad-expiry-run-1');
  mkdirSync(bad, { recursive: true });
  writeFileSync(path.join(bad, 'ask.json'), JSON.stringify({ askId: 'ask-1', question: 'q', askedAt: '2026-09-24T13:23:36.913Z', expiresAt: 'not-a-real-date' }));
  const r = cli(['inbox', '--root', w.root]);
  const l = lines(r.stdout).find((x) => x.includes('run=bad-expiry-run-1'));
  assert.equal(l, 'flow=job2 run=bad-expiry-run-1 [unreadable] This ask\'s deadline could not be read — "not-a-real-date"');
});

test('item 4 SH1-SH3: the show lines name no ask.json (source of the three failure lines; a failed read of a found ask cannot be staged through the CLI)', () => {
  assert.ok(BIN_TEXT.includes('`show: no ask on file for askId "${askId}"`'));
  assert.ok(BIN_TEXT.includes('`show: the ask for askId "${askId}" — ${askRead.red}`'));
  assert.ok(BIN_TEXT.includes('`show: the ask for askId "${askId}" is not valid JSON — ${err.message}`'));
  assert.ok(!/show: (no )?ask\.json/.test(BIN_TEXT));
});

// ---- item 5: the draft's, sign's and tools words ----
test('item 5 DS2: the sign refusal names the target, not target.json', () => {
  assert.ok(BIN_TEXT.includes("sign refused — the draft's target has no readable name"));
  assert.ok(!BIN_TEXT.includes('target.json name'));
});

test('item 5 DS4: the three tools-list refusals use the one signed sentence; the word `catalogue` is in no CLI line', () => {
  assert.equal((BIN_TEXT.match(/toolsListUnreadableText\(loaded\.reds\.join\('; '\)\)/g) ?? []).length, 3);
  assert.ok(!/fail\(`catalogue: /.test(BIN_TEXT));
});

test('item 5 DS3: the model-served-differently warning has no `spend:` frame and no `hash`, both model names stay', () => {
  const seen = [];
  const on = (w) => seen.push(w.message);
  process.on('warning', on);
  const dir = tmp('warn');
  appendSpendRow(path.join(dir, 'spend.jsonl'), {
    kind: 'draft', provider: 'p', model: 'model-a', modelReturned: 'model-b', costUsd: 0,
  });
  return new Promise((resolve) => { setImmediate(() => { process.off('warning', on); resolve(); }); }).then(() => {
    assert.deepEqual(seen, ['asked for model "model-a" but the provider served "model-b" — what you signed records the request, not what ran']);
  });
});

// ---- item 6: the price refusal's one owner, same words ----
const BROKEN = 'not json {';
function brokenConfigWorld(tag) {
  const work = tmp(tag);
  const cfg = path.join(work, 'cfg');
  mkdirSync(cfg, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(cfg, 'config.json'), BROKEN);
  const home = path.join(work, 'home');
  mkdirSync(home);
  writeFileSync(path.join(work, 'prose.txt'), job2Fixture().proseG);
  return { work, cfg, home };
}

test('item 6: the price refusal of `draft` hands its refusal-record words and prints them, the same sentence as before', () => {
  const w = brokenConfigWorld('price-draft');
  const env = { PATH: process.env.PATH ?? '', HOME: w.home, NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: w.cfg };
  const r = cli(['draft', path.join(w.work, 'prose.txt'), '--out', path.join(w.work, 'out'), '--root', path.join(w.work, 'flows'), '--name', 'x'], env);
  assert.equal(r.status, 1, r.stderr);
  const rec = lines(r.stderr).find((l) => l.startsWith('fwdloop: refusal-record '));
  const { box, words } = JSON.parse(rec.slice('fwdloop: refusal-record '.length));
  assert.equal(box, 'model');
  assert.match(words, / — refusing to draft rather than guess the price\. Nothing spent\.$/);
  assert.ok(lines(r.stderr).includes(`fwdloop: ${words}`), 'printed words equal the record words');
  assert.ok(!words.startsWith('draft refused'), 'this refusal keeps its own words as the printed line');
});

test('item 6: the price refusal of `run`, `resume` and `continue` reads `<message> — refusing to start rather than guess the price. Nothing spent.`', () => {
  const w = jobRoot('price-run');
  const parked = cli(['run', 'job2', '--root', w.root, ...w.sources, '--run-id', 'run-1']);
  assert.equal(parked.status, 0, parked.stderr);
  assert.equal(cli(['answer', /askId=(\S+)/.exec(parked.stdout)[1], 'accept', '--root', w.root]).status, 0);
  const work = tmp('price-run-cfg');
  const cfg = path.join(work, 'cfg');
  mkdirSync(cfg, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(cfg, 'config.json'), BROKEN);
  const env = { PATH: process.env.PATH ?? '', NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: cfg, HOME: work };
  const msg = `fwdloop: ${path.join(cfg, 'config.json')} is not readable JSON — fix or remove it — refusing to start rather than guess the price. Nothing spent.\n`;
  for (const args of [
    ['run', 'job2', '--root', w.root, ...w.sources, '--run-id', 'run-2'],
    ['resume', 'run-1', '--flow', 'job2', '--root', w.root],
    ['continue', 'run-1', '--flow', 'job2', '--root', w.root],
  ]) {
    const r = cli(args, env);
    assert.equal(r.status, 1, args[0]);
    assert.equal(r.stderr, msg, args[0]);
  }
});

test('item 6: the sentence is typed once, in src/refusalwords.js (price-unreadable); bin/fwdloop holds no copy', () => {
  assert.ok(!BIN_TEXT.includes('rather than guess the price'));
  const owner = readFileSync(path.join(HERE, '..', 'src', 'refusalwords.js'), 'utf8');
  assert.equal((owner.match(/rather than guess the price/g) ?? []).length, 1, 'one sentence, `start` or `draft` as its word, beside monthlyUnreadableText');
  assert.equal((BIN_TEXT.match(/priceUnreadableText\(/g) ?? []).length, 3);
});

// ---- item 7 (am10a): the draft's red line; the stop-by-stop proof is test/m21-am10a-stop-reds.test.js ----
test('item 7: the draft red line reads `the draft failed — <reds>` with no RED and no stop code in the source', () => {
  assert.ok(BIN_TEXT.includes('fwdloop: the draft failed — ${joinReds(plainReds(result.reds))}'));
  assert.ok(!BIN_TEXT.includes('draft RED'));
});

// ---- item 9: unchanged lines, with their readers ----
test('item 9: the machine-read lines of a refused draft are byte-identical (`draft refused at $0 — `, then the refusal-record)', () => {
  const work = tmp('refused');
  const cfg = path.join(work, 'cfg');
  mkdirSync(cfg, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ monthlyLimitUsd: 5 }));
  mkdirSync(path.join(work, 'home'));
  writeFileSync(path.join(work, 'prose.txt'), job2Fixture().proseG.replace('guardrail: cap $0.25 per run', 'guardrail: cap $0.001 per run'));
  const env = { PATH: process.env.PATH ?? '', HOME: path.join(work, 'home'), NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: cfg, FWDLOOP_TEST_DRAFT_PROVIDER: FAKE_DRAFT };
  const r = cli(['draft', path.join(work, 'prose.txt'), '--out', path.join(work, 'out'), '--root', path.join(work, 'flows'), '--name', 'x'], env);
  assert.equal(r.status, 1);
  const words = 'Cap $0.001 is below one drafting round\'s worst case for deepseek-flash, $0.0288. Raise Cap $ or pick another model.';
  assert.equal(r.stderr, `fwdloop: draft refused at $0 — ${words}\nfwdloop: refusal-record ${JSON.stringify({ box: 'capUsd', words })}\n`);
});

test('item 9: `draft dir:` and the sign line of a green draft, the answered:, expiresAt: and question: lines, exit codes 0 and 1', () => {
  const work = tmp('green');
  const cfg = path.join(work, 'cfg');
  mkdirSync(cfg, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ monthlyLimitUsd: 5 }));
  mkdirSync(path.join(work, 'home'));
  writeFileSync(path.join(work, 'prose.txt'), job2Fixture().proseG);
  const env = { PATH: process.env.PATH ?? '', HOME: path.join(work, 'home'), NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: cfg, FWDLOOP_TEST_DRAFT_PROVIDER: FAKE_DRAFT };
  const out = path.join(work, 'out');
  const r = cli(['draft', path.join(work, 'prose.txt'), '--out', out, '--root', path.join(work, 'flows'), '--name', 'x', '--no-questions'], env);
  assert.equal(r.status, 0, r.stderr);
  const o = lines(r.stdout);
  assert.match(o[0], new RegExp(`^draft dir: ${out}  cost: \\$0\\.\\d+$`));
  assert.match(o[1], new RegExp(`^DRAFTED — NOT SIGNED\\. To sign: fwdloop sign ${out} --approve [0-9a-f]{64}$`));
  const w = jobRoot('show');
  const run = cli(['run', 'job2', '--root', w.root, ...w.sources, '--run-id', 'run-1']);
  const askId = /askId=(\S+)/.exec(run.stdout)[1];
  const show = cli(['show', askId, '--root', w.root]);
  assert.match(show.stdout, /^question: check it with me,$/m);
  assert.match(show.stdout, /^expiresAt: \d{4}-\d\d-\d\dT[\d:.]+Z$/m);
  const ans = cli(['answer', askId, 'accept', '--root', w.root]);
  assert.equal(ans.stdout, `answered: askId=${askId} decision=accept\n`);
  assert.equal(ans.status, 0);
});

test('item 9: `inbox: no open asks` and the legacy and unreadable brackets are unchanged', () => {
  const w = jobRoot('empty-inbox');
  assert.equal(cli(['inbox', '--root', w.root]).stdout, 'inbox: no open asks\n');
  const legacy = path.join(w.root, 'job2', 'runs', 'legacy-run-1');
  mkdirSync(legacy, { recursive: true });
  writeFileSync(path.join(legacy, 'ask.json'), JSON.stringify({ question: 'check it with me,', evidence: { text: 'x' }, askedAt: '2026-09-24T13:23:36.913Z', attempt: 1 }));
  assert.match(cli(['inbox', '--root', w.root]).stdout, /^flow=job2 run=legacy-run-1 \[legacy \(not answerable\)\] — check it with me,$/m);
});

test('item 9: bin/fwdloop still holds the machine-read literals (refusal-record, step lines, the refused prefix, the signed lines)', () => {
  for (const lit of ['fwdloop: refusal-record ${JSON.stringify({ box, words })}', 'draft refused at $0 — ${words}', 'fwdloop: ${kind} ${JSON.stringify(rec)}', 'draft dir: ${resolve(values.out)}  cost: ${cost}', 'DRAFTED — NOT SIGNABLE YET: the plan raised a question. Answer it in the panel (fwdloop panel); the panel drafts again with your answers.', 'answered: askId=${', 'inbox: no open asks', 'run: run dir "${']) {
    assert.ok(BIN_TEXT.includes(lit), lit);
  }
  assert.ok(readdirSync(path.join(HERE, '..', 'src')).includes('runreport.js'));
});
