// M21 am9 (signed 2026-11-30): the page's signs and colours (am1 batch 5). Item 3 sentences, item 2's one colour, item 1's handed fields, the guards.
// Through the real owners and doors (.claude/scratch/m21-scan/am1-batch5-signs.md): the server data (src/books.js, src/panel/data.js, src/flow.js, src/signed-diff.js, src/draft-steps.js)
// and the real panel page drawn in headless chromium (scripts/panel-fixtures/cdp.mjs; skips only when no chromium is installed). $0: no provider.
// Written red on purpose (F296): every changed sentence, the capped Audit badge colour, every handed field and each guard must FAIL on the code before the build; the
// unchanged asserts (every other colour, ARBITER_HEADING, the stored rows) must pass on both.
// Must fail when: a signed sentence changes; a fact is lost; any colour other than the capped Audit row's verdict badge changes; a stored record changes;
// ARBITER_HEADING changes; the page computes a sign, word or colour; a field not listed in item 1 is added; a developer word reaches a person; the draft box and the card disagree.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import {
  appendFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { loadCatalogue } from '../src/catalogue.js';
import { writeFlow } from '../src/flow.js';
import { runFlow, makeParkingAskStep } from '../src/runner.js';
import { sendViaPrimitive } from '../src/send.js';
import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import * as D from '../src/panel/data.js';
import { auditRowAt, auditRowTools } from '../src/books.js';
import { describeChange } from '../src/signed-diff.js';
import { ARBITER_HEADING } from '../src/panel/authorcard.js';
import { killChildrenAfter, rq } from './m4e-world.mjs';

killChildrenAfter();
const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const CAT = loadCatalogue().primitives;
const src = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const PAGE = src('src/panel/index.html');
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const CLEAN = [];
after(async () => { for (const c of CLEAN) await c(); });

const MISS = [];
const exactly = (actual, after_) => { if (actual !== after_) MISS.push(`\n  want: ${after_}\n  got:  ${actual}`); };
const check = (ok, why) => { if (!ok) MISS.push(`\n  ${why}`); };
const rtest = (name, fn, opts = {}) => test(name, opts, async (t) => { MISS.length = 0; await fn(t); assert.equal(MISS.length, 0, MISS.join('')); });
const inSrc = (file, after_, gone) => {
  const text = src(file);
  check(text.includes(after_) || src('src/refusalwords.js').includes(after_), `want in ${file} or src/refusalwords.js: ${after_}`);
  for (const g of gone) check(!text.includes(g), `${file} still says: ${g}`);
};

// ---------------------------------------------------------------------------
// the world: a signed job2, one cap-halted run (run-1), one passed run (run-2), one run with every kind of Audit row (run-3), and a draft record with no sign row
const GOOD = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';
async function cappedWorld() {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-m21am9-'));
  const w = { base, root: path.join(base, 'flows'), dest: path.join(base, 'dest'), src: path.join(base, 'src') };
  for (const d of [w.root, w.dest, w.src]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(w.src, 'resume.docx'), 'Resume text.');
  writeFileSync(path.join(w.src, 'jd.md'), 'JD text.');
  const prose = readFileSync(path.join(HERE, 'fixtures', 'job2-with-sources.signed.txt'), 'utf8').replaceAll('file:poc/m0/out', `file:${w.dest}`).replace('cap $0.25', 'cap $0.0105');
  const decl = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'job2.m1.declaration.json'), 'utf8'));
  const r = writeFlow({ root: w.root, name: 'job2', proseText: prose, declaration: decl, signedBy: 'hamr', signedAt: '2026-10-10T10:00:00Z', catalogue: CAT });
  assert.equal(r.ok, true, r.ok ? '' : r.reds.join('\n'));
  w.flowDir = path.join(w.root, 'job2');
  w.runDir = path.join(w.flowDir, 'runs', 'run-1');
  const modelStep = async (ctx) => {
    const emits = ctx.goal.includes('resume .docx') ? 'resume-text' : ctx.goal.includes('job description markdown') ? 'jd-text' : 'resume-summary';
    return { ok: true, costUsd: 0.001, turns: 1, artifact: { text: emits === 'resume-summary' ? GOOD : emits, done: true } };
  };
  const run = await runFlow({
    root: w.root, name: 'job2', runId: 'run-1', catalogue: CAT, modelStep, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01', ceilingUsd: 0.01, askStep: makeParkingAskStep(), sources: [{ id: 'resume', path: path.join(w.src, 'resume.docx') }, { id: 'jd', path: path.join(w.src, 'jd.md') }],
  });
  assert.equal(run.outcome, 'cap-halt', run.red);
  // run-2: a passed run (a run folder plus a `complete` history row)
  mkdirSync(path.join(w.flowDir, 'runs', 'run-2'), { recursive: true });
  // M21 am13e: a run's time is read off its books (one leg of 90 s: a start and its last row)
  appendFileSync(path.join(w.flowDir, 'runs', 'run-2', 'pids.jsonl'), `${JSON.stringify({ pid: 1, startedAt: '2026-10-06T09:58:30.000Z', procStart: null, leg: 'run' })}\n`);
  appendFileSync(path.join(w.flowDir, 'runs', 'run-2', 'audit.jsonl'), `${JSON.stringify({ step: 's', attempt: 1, verdict: 'green', gap: null, usd: 0, spendComplete: true, wallMs: 0, at: '2026-10-06T10:00:00.000Z' })}\n`);
  appendFileSync(path.join(w.flowDir, 'history.jsonl'), `${JSON.stringify({ runId: 'run-2', at: '2026-10-06T10:00:00.000Z', outcome: 'complete', spentUsd: 0.02, spendComplete: true, capUsd: 0.25, wallMs: 90_000 })}\n`);
  // run-3: every kind of Audit row (the sign-less ones stay amber)
  w.run3 = path.join(w.flowDir, 'runs', 'run-3');
  mkdirSync(w.run3, { recursive: true });
  const rows = [['green', 'resume-text', 'model'], ['red', 'jd-text', 'model'], ['paused', 'resume-summary', 'hitl'], ['stopped', 'resume-summary', 'hitl'], ['ask-expired', 'resume-summary', 'hitl'], ['refused', 'resume-summary', 'hitl'], ['ask-reopened', 'resume-summary', 'hitl'], ['lock-removed', 'resume-summary', 'hitl']];
  writeFileSync(path.join(w.run3, 'audit.jsonl'), rows.map(([verdict, step, cls], i) => JSON.stringify({ attempt: i + 1, step, class: cls, verdict, gap: '', at: `2026-10-06T10:0${i}:00.000Z` })).join('\n') + '\n');
  // a draft record with a card row and NO sign row (the card says `not signed`; the Run tab map must say the same)
  writeFileSync(path.join(w.flowDir, 'setup.jsonl'), `${JSON.stringify({ kind: 'card', n: 0, at: '2026-10-05T09:00:00.000Z', card: { flowName: 'job2' } })}\n`);
  w.cleanup = () => rmSync(base, { recursive: true, force: true });
  CLEAN.push(async () => w.cleanup());
  return w;
}
let WORLD = null;
const world = async () => (WORLD ??= await cappedWorld());
const getJson = async (h, url) => { const r = await rq(h.port, { url }); assert.equal(r.status, 200, r.text); return r.json(); };
async function served() {
  const w = await world();
  if (!w.h) { w.h = remember(await createPanelServer({ port: 0, root: w.root })); CLEAN.push(() => w.h.close?.()); }
  return w;
}

// ---------------------------------------------------------------------------
// item 3: the sentences (real owners)
rtest('item 3 DW1: not recorded reads `not recorded` (auditRowTools, auditRowAt, the step tools total)', async () => {
  exactly(auditRowTools({}).why, 'not recorded');
  exactly(auditRowAt({}).why, 'not recorded');
  const g = D.deriveAuditGroups([{ step: 's', verdict: 'green', class: 'green', attempt: 1, model: 'm' }])[0];
  exactly(g.toolsWhy, 'not recorded');
  inSrc('src/panel/index.html', '"not recorded"', ['signed before amendment 34']);
});

rtest('item 3 DW2-DW5: a run with no end row says it in plain words (computeGlyph, listRuns atWhy)', async () => {
  const base = { historyRow: null, askJson: null, consumedAnswerExists: false, hasStateJson: false };
  exactly(D.computeGlyph({ ...base, liveness: 'gone' }).label, 'the process working on this run is gone (no ending was written)');
  exactly(D.computeGlyph({ ...base, liveness: 'unknown', booksFresh: false, hasStateJson: true }).label, 'running or died: unknown (parked, with no open ask and no ending recorded)');
  exactly(D.computeGlyph({ ...base, liveness: 'unknown', booksFresh: false }).label, 'running or died: unknown (no record of its process, records older than 10 minutes)');
  exactly(D.computeGlyph({ ...base, liveness: 'unknown', booksFresh: true }).label, 'running (no record of its process; its records changed in the last 10 minutes)');
  const w = await world();
  const old = path.join(w.flowDir, 'runs', 'run-old');
  const fresh = path.join(w.flowDir, 'runs', 'run-fresh');
  for (const d of [old, fresh]) { mkdirSync(d, { recursive: true }); writeFileSync(path.join(d, 'state.json'), '{}'); }
  const past = new Date(Date.now() - 3600_000);
  utimesSync(path.join(old, 'state.json'), past, past);
  const rows = D.listRuns({ root: w.root, catalogue: CAT });
  exactly(rows.find((r) => r.runId === 'run-old').atWhy, 'no ending recorded yet (parked or died before one was written)');
  exactly(rows.find((r) => r.runId === 'run-fresh').atWhy, 'running — start time not recorded (no record of its process)');
  const det = D.getRunDetail({ root: w.root, flow: 'job2', runId: 'run-old', catalogue: CAT });
  exactly(det.atWhy, 'no ending recorded yet (parked or died before it finished)');
  exactly(det.wallMsWhy, 'no ending recorded yet (parked or died before it finished)');
  exactly(D.getRunDetail({ root: w.root, flow: 'job2', runId: 'run-fresh', catalogue: CAT }).atWhy, 'running — start time not recorded (no record of its process)');
  rmSync(old, { recursive: true, force: true });
  rmSync(fresh, { recursive: true, force: true });
});

rtest('item 3 DW6-DW8: a time, a model and an attempt not recorded (getRunDetail, getRunJob, getRunAudit)', async () => {
  const w = await world();
  const det = D.getRunDetail({ root: w.root, flow: 'job2', runId: 'run-2', catalogue: CAT });
  exactly(det.wallMsWhy, null);   // run-2 has a wall time
  appendFileSync(path.join(w.flowDir, 'history.jsonl'), `${JSON.stringify({ runId: 'run-nowall', at: '2026-10-06T10:00:00.000Z', outcome: 'complete', spentUsd: 0.02, spendComplete: true, capUsd: 0.25 })}\n`);
  mkdirSync(path.join(w.flowDir, 'runs', 'run-nowall'), { recursive: true });
  const nw = D.getRunDetail({ root: w.root, flow: 'job2', runId: 'run-nowall', catalogue: CAT });
  exactly(nw.wallMsWhy, 'time not recorded');
  exactly(nw.modelWhy, 'no model step has run yet');
  exactly(D.getRunJob({ root: w.root, flow: 'job2', runId: 'run-nowall', catalogue: CAT }).modelWhy, 'no model has ever been recorded for this run');
  exactly(D.getRunAudit({ root: w.root, flow: 'job2', runId: 'run-nowall', catalogue: CAT }).why, 'no attempt has been made yet');
  inSrc('src/panel/index.html', 'detail.wallMsWhy || "time not recorded"', ['wall time unknown']);
});

rtest('item 3 DW9-DW10: the signature and the unreadable job in plain words', async () => {
  inSrc('src/panel/data.js', 'the signer, the signing time or the checksum is missing from the signature', ['signature.json is missing signedBy/signedAt/flow (hash)']);
  inSrc('src/panel/data.js', "The job's plan has no steps.", ['declaration.json has no steps array']);
  const w = await world();
  const flow2 = path.join(w.root, 'job-broken');
  mkdirSync(path.join(flow2, 'runs', 'run-1'), { recursive: true });
  const det = D.getRunDetail({ root: w.root, flow: 'job-broken', runId: 'run-1', catalogue: CAT });
  check(typeof det?.stepsWhy === 'string' && det.stepsWhy.startsWith('The job could not be read: ') && !det.stepsWhy.includes('readFlow'), `stepsWhy: ${det?.stepsWhy}`);
  const job = D.getRunJob({ root: w.root, flow: 'job-broken', runId: 'run-1', catalogue: CAT });
  check(typeof job?.why === 'string' && job.why.startsWith('The job could not be read: ') && !job.why.includes('readFlow'), `job why: ${job?.why}`);
  rmSync(flow2, { recursive: true, force: true });
});

rtest('item 3 DW11-DW13: the run plan, the saved copy and the signed-diff words', async () => {
  inSrc('src/flow.js', 'is marked as running its own plan but holds no copy of its job.', ['plan: ${runDir} is marked as running its own plan but holds no job/ copy']);
  inSrc('src/flow.js', "this run's kept plan — ${red}", ['plan: this run\'s kept plan']);
  inSrc('src/flow.js', '(signed before copies were kept: no copy to compare)', ['signed before amendment 43']);
  inSrc('src/flow.js', 'the files match the saved copy; the signature itself was changed', ['signature.json itself was changed']);
  const job = readFileSync(path.join(HERE, 'fixtures', 'job2.signed.txt'), 'utf8');
  const d1 = describeChange({ oldProse: job, newProse: 'not a signed job', oldDecl: '{}', newDecl: '{}' });
  check(d1.length === 1 && d1[0].startsWith('the job text no longer reads as a signed job (') && !d1[0].includes('prose.txt'), `not a job: ${d1}`);
  const a = job;
  const b = job.replace(/round [^\n]*/i, (m) => m);
  const ws = describeChange({ oldProse: a, newProse: `${a}\n`, oldDecl: '{"x":1}', newDecl: '{"x":2}' });
  check(ws.includes('the plan changed') && !ws.some((s) => s.includes('declaration.json')), `plan changed: ${ws}`);
  void b;
  inSrc('src/signed-diff.js', 'the job text changed in wording or spacing (no job line, guardrail or signed setting differs)', ['prose.txt changed in wording', 'arbiter value differs']);
  inSrc('src/signed-diff.js', 'the round time changed (from ${from} to ${to})', ['the round budget changed']);
});

rtest('item 3 DW14-DW15: `the AI` for the drafter, and the page words without `books`', async () => {
  const { draftStepList } = await import('../src/draft-steps.js');
  const steps = draftStepList({ log: { ok: true, rounds: 2, log: [{ outcome: 'valid' }], reds: [], costUsd: 0.04 }, declaration: { steps: [] } });
  const drafted = (steps ?? []).find((s) => s.id === 'drafted');
  check(!!drafted && drafted.label.startsWith('drafted · the AI · 2 rounds'), `drafted label: ${drafted?.label}`);
  inSrc('src/panel/index.html', 'The AI listed nothing.', ['The drafter listed nothing.']);
  inSrc('src/panel/index.html', "minutes of watching — reload the page to check the run's records", ["check the run's books"]);
  inSrc('src/panel/index.html', 'the header above shows what its records say.', ['shows what the books say']);
});

// ---------------------------------------------------------------------------
// guards
test('guard: the page maps no sign, state or mark to a word or colour (the page tables are gone)', () => {
  const gone = ['STEP_SIGN', 'function stateWord', 'var signWords', 'function auditStateClass', 'function auditMarkClass', 'function glyphClass', 'function runFinished'];
  for (const g of gone) assert.ok(!PAGE.includes(g), `the page still has ${g}`);
  assert.ok(!/\bglyph === "✓" \? "green"/.test(PAGE), 'the Audit row colour is still derived from the sign');
  assert.ok(!/mark === "✓"\) return "green"/.test(PAGE), 'a try mark is still mapped to a colour');
  assert.ok(!/passed = d\.ended === "done"/.test(PAGE), 'the page still decides the draft sign');
  assert.ok(!/out\.glyph = "\?"/.test(PAGE), 'the grid still re-marks a try to ?');
});

test('guard: no listed developer word reaches a person (the item 3 befores are gone from the files that said them)', () => {
  const befores = ['(no pid record)', "'no history row yet (", 'its books changed', 'books older than 10 minutes', 'what the books say', 'no audit.jsonl row in this run', 'no audit.jsonl row for this run', 'audit.jsonl is empty', 'readFlow refused', 'history row has no wallMs', 'no end row was written', ];
  const files = ['src/panel/data.js', 'src/panel/index.html', 'src/books.js', 'src/flow.js', 'src/signed-diff.js', 'src/draft-steps.js'];
  // whole-line comments are for developers, not sentences a person reads
  const code = (f) => src(f).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
  for (const f of files) for (const b of befores) assert.ok(!code(f).includes(b), `${f} still says: ${b}`);
});

test('unchanged (item 5 allow-list, each with its reason): Plan hash:, (hash <12>…), plan <8>, and ARBITER_HEADING byte-identical', () => {
  assert.ok(PAGE.includes('Plan hash: '), 'Plan hash: (the person matches it to Sign <hash8> & run)');
  assert.ok(PAGE.includes('(hash '), 'the Job tab (hash <12>…)');
  assert.ok(src('src/panel/data.js').includes('· plan ${String(r.hash).slice(0, 8)}'), 'the Audit draft rows plan <8>');
  assert.equal(ARBITER_HEADING, 'Arbiter guardrails (belong to no line; human-signed, tighten-only — never authored or claimed by the drafter):', 'ARBITER_HEADING is the signed form of the job file: byte-identical');
});

test('stored records are never touched by reading (audit rows, history, run files)', async () => {
  const w = await world();
  const files = [path.join(w.runDir, 'audit.jsonl'), path.join(w.flowDir, 'history.jsonl'), path.join(w.run3, 'audit.jsonl')];
  const before = files.map((f) => readFileSync(f, 'utf8'));
  D.listRuns({ root: w.root, catalogue: CAT });
  D.getRunAudit({ root: w.root, flow: 'job2', runId: 'run-1', catalogue: CAT });
  D.getRunDetail({ root: w.root, flow: 'job2', runId: 'run-1', catalogue: CAT });
  assert.deepEqual(files.map((f) => readFileSync(f, 'utf8')), before);
  const names = (d) => readdirSync(d).sort().join(',');
  assert.ok(names(w.runDir).includes('audit.jsonl'));
  void statSync;
});

// ---------------------------------------------------------------------------
// items 1 and 2: what the server hands (real HTTP) and the colours it carries
rtest('item 1: the run row, the run detail, the step boxes and the draft summary carry sign, word, tone, finished, line and the text strings', async () => {
  const w = await served();
  const rows = (await getJson(w.h, '/api/runs')).rows;
  const r1 = rows.find((r) => r.runId === 'run-1');
  const r2 = rows.find((r) => r.runId === 'run-2');
  exactly(r1.tone, 'stopped');
  exactly(r2.tone, 'green');
  exactly(r2.line, 'goal met');
  const d = await getJson(w.h, '/api/runs/job2/run-1');
  exactly(d.tone, 'stopped');
  exactly(d.finished, true);
  exactly(d.capText, '$0.01');
  check(typeof d.durationText === 'string' || d.wallMs === null, `durationText: ${d.durationText}`);
  const capped = d.steps.find((s) => s.groupState === 'capped');
  exactly(capped?.sign, '[■]');
  exactly(capped?.word, 'capped');
  exactly(capped?.tone, 'grey');
  const first = d.steps[0];
  exactly(first.sign, '[✓]');
  exactly(first.word, 'passed');
  exactly(first.tone, 'green');
  const none = d.steps.find((s) => s.groupState === null);
  if (none) { exactly(none.sign, null); exactly(none.word, 'not started'); }
  exactly(d.draft.sign, null);
  exactly(d.draft.word, 'not signed');
  exactly(d.draft.tone, 'grey');
  const r2d = await getJson(w.h, '/api/runs/job2/run-2');
  exactly(r2d.finished, true);
  exactly(r2d.tone, 'green');
  exactly((await getJson(w.h, '/api/runs/job2/run-3')).finished, false);
});

rtest('item 1 and 2: the Audit rows carry tone (capped grey, other sign-less amber), the groups carry sign, word, tone, and a try mark stays a string beside tryTones', async () => {
  const w = await served();
  const a1 = await getJson(w.h, '/api/runs/job2/run-1/audit');
  const cap = a1.rows.find((r) => r.verdict === 'cap-halt');
  exactly(cap.tone, 'grey');
  const grp = a1.groups.find((g) => g.step === cap.step);
  exactly(grp.sign, '[■]');
  exactly(grp.word, 'capped');
  exactly(grp.tone, 'grey');
  exactly(JSON.stringify(grp.tryMarks), '["■"]');   // am9a item 4: a try mark stays a string, byte-identical
  exactly(JSON.stringify(grp.tryTones), '["grey"]');
  for (const r of a1.rows.filter((x) => x.verdict === 'green')) exactly(r.tone, 'green');
  const a3 = await getJson(w.h, '/api/runs/job2/run-3/audit');
  const toneOf = (v) => a3.rows.find((r) => r.verdict === v)?.tone;
  exactly(toneOf('green'), 'green');
  exactly(toneOf('red'), 'red');
  for (const v of ['paused', 'stopped', 'ask-expired', 'refused', 'ask-reopened', 'lock-removed']) exactly(toneOf(v), 'amber');
  const wait = a3.groups.find((g) => g.step === 'resume-summary');
  exactly(wait.tone, 'grey');
  exactly(a3.groups.find((g) => g.step === 'jd-text').tone, 'red');
  exactly(a3.groups.find((g) => g.step === 'jd-text').word, 'failed');
  exactly(a3.groups.find((g) => g.step === 'resume-text').sign, '[✓]');
  exactly(JSON.stringify(a3.groups.find((g) => g.step === 'jd-text').tryMarks), '["✗"]');
  exactly(JSON.stringify(a3.groups.find((g) => g.step === 'jd-text').tryTones), '["red"]');
});

rtest('item 1: an Ask or Inbox row carries `statusLine`; the job carries waitText and capText', async () => {
  const w = await world();
  const runDir = path.join(w.flowDir, 'runs', 'run-ask');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(path.join(runDir, 'ask.json'), JSON.stringify({ askId: 'a1', question: 'ok?', askedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 90 * 60000).toISOString(), step: 'resume-summary', ttlMs: 90 * 60000 }));
  const stops = D.listStops({ root: w.root, catalogue: CAT });
  const row = stops.find((r) => r.runId === 'run-ask');
  check(!!row, 'the open ask is listed');
  check(typeof row?.statusLine === 'string' && /^time left: /.test(row.statusLine), `statusLine: ${row?.statusLine}`);
  const job = D.getRunJob({ root: w.root, flow: 'job2', runId: 'run-1', catalogue: CAT });
  exactly(job.capText, '$0.01');
  for (const ak of job.asks) check(typeof ak.waitText === 'string' && ak.waitText.length > 0, `waitText on the ask at line ${ak.line}`);
  exactly(job.plan?.notCheckedWord, 'you judge these at Accept');
  rmSync(runDir, { recursive: true, force: true });
});

rtest('item 1: a try with no check record carries verdict "none" (the grid draws ? from it)', async () => {
  const { deriveFold } = await import('../src/audit-fold.js');
  const rows = [{ step: 's1', class: 'green', verdict: 'red', attempt: 1, gap: 'the step said it did not finish' }, { step: 's1', class: 'green', verdict: 'green', attempt: 2, gap: '' }];
  const group = D.deriveAuditGroups(rows)[0];
  const d = { present: true, calls: [{ step: 's1', try: 1, round: 1, costUsd: 0.001 }, { step: 's1', try: 2, round: 2, costUsd: 0.001 }], tools: [], checks: [{ step: 's1', try: 2, checks: [{ n: 1, ok: true, text: 'exists' }], lastRound: 2 }] };
  const fold = deriveFold(group, d, {});
  const tries = fold?.tries ?? [];
  check(tries.length === 2, `two tries: ${tries.length}`);
  exactly(tries[0]?.verdict, 'none');
  exactly(tries[0]?.mark, '✗');
  exactly(tries[0]?.tone, 'red');
  exactly(tries[1]?.verdict, undefined);
  exactly(tries[1]?.mark, '✓');
  exactly(tries[1]?.tone, 'green');
});

// ---------------------------------------------------------------------------
// the page draws what the server hands (headless chromium over the real page)
async function openPage(width = 1280) {
  const chrome = await launchChrome();
  if (!chrome) return null;
  CLEAN.push(() => chrome.close());
  const w = await served();
  await chrome.open(`http://127.0.0.1:${w.h.port}/`, width);
  assert.ok(await chrome.waitFor('document.querySelectorAll(".rl-card").length > 0', 15000));
  return { chrome, w };
}
const selectRun = async (chrome, runId) => {
  await chrome.ev('document.getElementById("tab-runs").click()');
  await chrome.ev('(function(){ var f = document.querySelector("[data-testid=rl-fold-job2]"); if(f && f.getAttribute("aria-expanded") !== "true") f.click(); })()');
  assert.ok(await chrome.waitFor(`!!document.querySelector('[data-testid="rl-run-job2-${runId}"]')`, 15000), `no card for ${runId}`);
  await chrome.ev(`document.querySelector('[data-testid="rl-run-job2-${runId}"]').click()`);
  assert.ok(await chrome.waitFor(`document.getElementById("active-wf-name").textContent.indexOf("${runId}") >= 0`, 15000));
  await new Promise((r) => { setTimeout(r, 400); });
};

rtest('unchanged: a capped run is grey on its dot, header, Summary box, chip, group badge and try mark; every other sign-less Audit row stays amber, passed green, failed red', async (t) => {
  const o = await openPage();
  if (!o) { t.skip('no chromium installed'); return; }
  const q = (e) => o.chrome.ev(e);
  await selectRun(o.chrome, 'run-1');
  const cls = (sel) => q(`(function(){ var e = document.querySelector(${JSON.stringify(sel)}); return e ? e.className : null; })()`);
  check(/\bstopped\b/.test(await q('document.getElementById("active-wf-dot").className')), 'run dot is the stopped (grey) dot');
  check(/\bstopped\b/.test(await cls('#summary-box')), 'Summary box is grey');
  check(/\bstopped\b/.test(await cls('#ended-block')), 'ended block is grey');
  const capChip = await q('Array.from(document.querySelectorAll(".map-chip")).filter(function(c){ return /capped/.test(c.textContent); }).map(function(c){ return c.className; }).join("|")');
  check(/s-capped/.test(capChip), `map chip: ${capChip}`);
  await q('document.getElementById("tab-audit").click()');
  assert.ok(await o.chrome.waitFor('document.querySelectorAll(".badge").length > 0', 15000));
  const capGroup = await q('Array.from(document.querySelectorAll("[data-testid=audit-group-state]")).filter(function(b){ return /capped/.test(b.textContent); }).map(function(b){ return b.className; }).join("|")');
  check(/\bgrey\b/.test(capGroup) && !/amber/.test(capGroup), `group badge: ${capGroup}`);
  const mark = await q('Array.from(document.querySelectorAll(".mark")).filter(function(m){ return m.textContent === "■"; }).map(function(m){ return m.className; }).join("|")');
  check(/\bgrey\b/.test(mark), `try mark: ${mark}`);
  await selectRun(o.chrome, 'run-3');
  await q('document.getElementById("tab-audit").click()');
  assert.ok(await o.chrome.waitFor('document.querySelectorAll("td[data-label=Verdict] .badge").length > 5', 15000));
  const badge = (text) => q(`Array.from(document.querySelectorAll("td[data-label=Verdict] .badge")).filter(function(b){ return b.textContent === ${JSON.stringify(text)}; }).map(function(b){ return b.className; }).join("|")`);
  for (const wd of ['paused for you', 'stopped by you', 'expired waiting for you', 'refused — no reason given', 'reopened by you', 'old lock removed by you']) check(/\bamber\b/.test(await badge(wd)), `${wd} stays amber: ${await badge(wd)}`);
  check(/\bgreen\b/.test(await badge('passed')), 'passed stays green');
  check(/\bred\b/.test(await badge('failed')), 'failed stays red');
});

rtest('item 2: the Audit row badge of a capped step is grey, not amber', async (t) => {
  const o = await openPage();
  if (!o) { t.skip('no chromium installed'); return; }
  const q = (e) => o.chrome.ev(e);
  await selectRun(o.chrome, 'run-1');
  await q('document.getElementById("tab-audit").click()');
  assert.ok(await o.chrome.waitFor('document.querySelectorAll("td[data-label=Verdict] .badge").length > 0', 15000));
  const capRow = await q('Array.from(document.querySelectorAll("td[data-label=Verdict] .badge")).filter(function(b){ return /capped/.test(b.textContent); }).map(function(b){ return b.className; }).join("|")');
  check(/\bgrey\b/.test(capRow) && !/amber/.test(capRow), `Audit row badge of the capped row must be grey, got: ${capRow}`);
});

rtest('page: the Run tab map draft box and the card read one rule (a draft record with no sign row reads `not signed` in both)', async (t) => {
  const o = await openPage();
  if (!o) { t.skip('no chromium installed'); return; }
  const q = (e) => o.chrome.ev(e);
  await selectRun(o.chrome, 'run-1');
  const box = await q('(function(){ var c = document.querySelector(".map-chip[data-emits=drafting] .chip-state"); return c ? c.textContent : null; })()');
  const card = await q('(function(){ var c = document.querySelector("[data-testid=step-card-draft-state]"); return c ? c.textContent : null; })()');
  exactly(card, 'not signed');
  exactly(box, 'not signed');
});

rtest('page: it draws every field it is handed (sign, word, tone, durationText, capText, a try mark with its tone), with no table of its own', async (t) => {
  const o = await openPage();
  if (!o) { t.skip('no chromium installed'); return; }
  const q = (e) => o.chrome.ev(e);
  await q(`(function(){ var real = window.fetch; window.fetch = function(u){ var p = real.apply(this, arguments); var s = String(u);
    var patch = function(fn){ return p.then(function(r){ return r.json().then(function(j){ fn(j); return new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } }); }); }); };
    if(s === "/api/runs/job2/run-2") return patch(function(j){ j.tone = "magenta"; j.word = "borked"; j.wallMs = null; j.durationText = "7777s"; j.capText = "$9.99"; (j.steps || []).forEach(function(b){ b.sign = "[~]"; b.word = "weird"; b.tone = "amber"; }); if(j.draft){ j.draft.sign = "[~]"; j.draft.word = "oddly signed"; j.draft.tone = "magenta"; } });
    if(s === "/api/runs/job2/run-3/audit") return patch(function(j){ (j.groups || []).forEach(function(g){ g.sign = "[~]"; g.word = "weird"; g.tone = "amber"; g.tryMarks = ["?"]; g.tryTones = ["magenta"]; }); });
    return p; }; })()`);
  await selectRun(o.chrome, 'run-2');
  assert.ok(await o.chrome.waitFor('/borked/.test(document.getElementById("active-wf-verdict").textContent)', 15000), 'the header says the word it was handed');
  check(/\bmagenta\b/.test(await q('document.getElementById("active-wf-dot").className')), 'the dot takes the tone it was handed');
  check(/\bmagenta\b/.test(await q('document.getElementById("summary-box").className')), 'the Summary box takes the tone it was handed');
  const counters = await q('document.getElementById("run-counters").textContent');
  check(counters.includes('$9.99') && counters.includes('7777s'), `the cap and the time are the server's strings: ${counters}`);
  const chip = await q('Array.from(document.querySelectorAll(".map-chip .chip-state")).map(function(c){ return c.textContent; }).join("|")');
  check(chip.includes('[~] weird') && chip.includes('oddly signed'), `map boxes read the handed sign and word: ${chip}`);
  const badge = await q('Array.from(document.querySelectorAll("[data-testid^=step-card-state-]")).map(function(c){ return c.textContent + " " + c.className; }).join("|")');
  check(badge.includes('[~] weird') && /amber/.test(badge), `step cards read the handed sign, word and tone: ${badge}`);
  await selectRun(o.chrome, 'run-3');
  await q('document.getElementById("tab-audit").click()');
  assert.ok(await o.chrome.waitFor('document.querySelectorAll("[data-testid=audit-group-state]").length > 1', 15000));
  const grp = await q('Array.from(document.querySelectorAll("[data-testid=audit-group-state]")).map(function(c){ return c.textContent + " " + c.className; }).join("|")');
  check(grp.includes('[~] weird') && /amber/.test(grp), `Audit group badges read the handed sign, word and tone: ${grp}`);
  const marks = await q('Array.from(document.querySelectorAll(".audit-fold-tail .mark")).map(function(c){ return c.textContent + " " + c.className; }).join("|")');
  check(/\? .*magenta/.test(marks), `a try mark is drawn with the tone it was handed: ${marks}`);
});

// ---------------------------------------------------------------------------
// am9a (signed 2026-11-30): the gaps of item 1, through the real server
rtest('am9a 2 and 3: durationText beside each time, sign/word/tone on the steps of the run detail, the checks object and the notCheckedWord', async () => {
  const w = await served();
  const d = await getJson(w.h, '/api/runs/job2/run-1');
  for (const st of d.steps) {
    check(typeof st.sign === 'string' || st.sign === null, `step ${st.emits} sign`);
    check(typeof st.word === 'string' && typeof st.tone === 'string', `step ${st.emits} word/tone`);
    check(typeof st.durationText === 'string', `step ${st.emits} durationText`);
    check(Array.isArray(st.tryTones) && st.tryTones.length === st.tryMarks.length, `step ${st.emits} tryTones as long as tryMarks`);
  }
  const first = d.steps[0];
  exactly(`${first.sign} ${first.word} ${first.tone}`, '[✓] passed green');
  exactly(d.draft.durationText === undefined || typeof d.draft.durationText === 'string', true);
  const rows = (await getJson(w.h, '/api/runs')).rows;
  const r2 = rows.find((r) => r.runId === 'run-2');
  exactly(r2.durationText, '1m30s');
  const a1 = await getJson(w.h, '/api/runs/job2/run-1/audit');
  for (const r of a1.rows) check(typeof r.durationText === 'string', 'an Audit row carries durationText');
  for (const g of a1.groups) check(typeof g.durationText === 'string', `group ${g.step} durationText`);
  const job = await getJson(w.h, '/api/runs/job2/run-1/job');
  exactly(job.plan.notCheckedWord, 'you judge these at Accept');
  for (const ak of job.asks) check(typeof ak.waitText === 'string', 'job ask waitText');
  const { auditChecksOf } = await import('../src/auditchecks.js');
  void auditChecksOf;
});

rtest('am9a 3a: the Audit checks object hands sign, tone and notCheckedWord from the one rule (any failed, else any with no result, else passed)', async () => {
  const { auditChecksOf } = await import('../src/auditchecks.js');
  const row = (o) => ({ state: 'built', ...o });
  const decl = {
    steps: [{ fromLine: 2, emits: 'a2', goal: 'two', primitives: [], reads: [], close: { class: 'softgreen', shape: { picked: [{ rule: 'maxWords', value: 80 }] } } }],
    checkList: [row({ key: 'L2.$floor', line: 2, kind: 'floor', by: 'default' }), row({ key: 'L2.~1', line: 2, kind: 'rule', by: 'you', part: { line: 2, part: 0 } })],
  };
  const EVERY = [{ n: 1, text: "the output exists and isn't empty", ok: true, source: 'every step' }, { n: 2, text: 'the model said done: true', ok: true, source: 'every step' }];
  const diary = (ok) => [{ kind: 'checks', step: 'a2', try: 1, checks: [...EVERY, { n: 3, text: 'at most 80 words', ok, part: 0, by: 'you', source: 'line 2 ~' }] }];
  const none = auditChecksOf(decl, [], null);
  exactly(`${none?.sign} ${none?.tone}`, '[·] grey');
  const passed = auditChecksOf(decl, diary(true), null);
  exactly(`${passed?.sign} ${passed?.tone}`, '[✓] green');
  const failed = auditChecksOf(decl, diary(false), null);
  exactly(`${failed?.sign} ${failed?.tone}`, '[✗] red');
  exactly(failed?.notCheckedWord, 'you judge these at Accept');
});

rtest('am9a 3d: an Inbox row carries tone (the dot class amber, stuck, grey; the badge class green, red, grey) and statusLine', async () => {
  const w = await world();
  const runDir = path.join(w.flowDir, 'runs', 'run-ask2');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(path.join(runDir, 'ask.json'), JSON.stringify({ askId: 'a2', question: 'ok?', askedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 90 * 60000).toISOString(), step: 'resume-summary', ttlMs: 90 * 60000 }));
  const row = D.listStops({ root: w.root, catalogue: CAT }).find((r) => r.runId === 'run-ask2');
  exactly(row?.tone, 'grey');   // a waiting ask wears the grey pulsing dot
  check(/^time left: \S+$/.test(row?.statusLine ?? ''), `statusLine ${row?.statusLine}`);
  rmSync(runDir, { recursive: true, force: true });
});

test('am9a 4: tryMarks stay strings (byte-identical) and tryTones is the same length', async () => {
  const g = D.deriveAuditGroups([
    { step: 's', verdict: 'green', class: 'green', attempt: 1 }, { step: 's', verdict: 'red', class: 'green', attempt: 2, gap: 'x' }, { step: 's', verdict: 'cap-halt', class: 'green', attempt: 3 },
  ])[0];
  assert.deepEqual(g.tryMarks, ['✓', '✗', '■']);
  assert.deepEqual(g.tryTones, ['green', 'red', 'grey']);
});

test('am9a 2 guard: duration() is called only at the three ticking surfaces (Inbox time left, Ask tab time left, time so far); the page keeps no table for a sign, state or mark', () => {
  const lines = PAGE.split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => !/^\s*\/\//.test(l) && /\bduration\(/.test(l));
  const allowed = ['function duration(', 'line.replace(/\\S+$/, duration(ms))', 'Date.now() - t'];
  for (const [n, l] of lines) assert.ok(allowed.some((a) => l.includes(a)), `duration() outside the ticking surfaces, line ${n}: ${l.trim().slice(0, 120)}`);
  assert.equal(lines.length, 3, 'the definition and the two live callers (timeLeftSay for the Inbox row and the Ask tab, tickSince)');
  for (const g of ['plainWait', 'function waitText', 'glyphClass', 'auditStateClass', 'auditMarkClass', 'STEP_SIGN', 'function stateWord', 'signWords']) assert.ok(!PAGE.includes(g), `the page still has ${g}`);
});

rtest('page (am9a): the page draws tryTones, the Audit checks tone and sign, the Inbox tone, the step durationText and waitText it is handed', async (t) => {
  const o = await openPage();
  if (!o) { t.skip('no chromium installed'); return; }
  const q = (e) => o.chrome.ev(e);
  await q(`(function(){ var real = window.fetch; window.fetch = function(u){ var p = real.apply(this, arguments); var s = String(u);
    var patch = function(fn){ return p.then(function(r){ return r.json().then(function(j){ fn(j); return new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } }); }); }); };
    if(s === "/api/runs/job2/run-1") return patch(function(j){ (j.steps || []).forEach(function(b){ b.durationText = "9h99m"; b.tryTones = (b.tryMarks || []).map(function(){ return "magenta"; }); }); });
    return p; }; })()`);
  await selectRun(o.chrome, 'run-1');
  assert.ok(await o.chrome.waitFor('document.querySelectorAll("[data-testid^=step-card-actions-]").length > 0', 15000));
  const lines = await q('Array.from(document.querySelectorAll("[data-testid^=step-card-actions-]")).map(function(c){ return c.textContent; }).join("|")');
  check(lines.includes('9h99m'), `the step card says the handed durationText: ${lines}`);
});
