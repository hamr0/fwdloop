// Speed (F358, F360): the runs list, the flows list and the Inbox remember a finished run whose files did not change. The answer must always be the one a
// panel with nothing remembered would give. "Fresh" here is the same list built from a copy of the flows root (its own memory key, so nothing is remembered).
// $0: a signed job2 from the M4e world, no model, no provider. The real `fs.readFileSync` is counted to show what a remembered call does not read.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs, {
  appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync,
} from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

const reads = [];
const realRead = fs.readFileSync;
let afterRead = null; // one test's hook: told each path after it was read
fs.readFileSync = function counted(p, ...rest) { reads.push(String(p)); const out = realRead.call(this, p, ...rest); afterRead?.(String(p)); return out; };
syncBuiltinESMExports();

const { killChildrenAfter, until } = await import('./m4e-world.mjs');
const { CAT, greenWorld, seedGreen, setTrigger, DAILY } = await import('./m9-trigger-world.mjs');
const {
  flowFilesSig, listRuns, listStops, openRunMemory, runFilesSig,
} = await import('../src/panel/data.js');
const { createFlowsDoor } = await import('../src/panel/authorflows.js');
const { answerAsk, writeAskArchive } = await import('../src/ask.js');
const { readFlow, writeFlow } = await import('../src/flow.js');
const { isFwdloopAlive, procStartOf } = await import('../src/liveness.js');

const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'fwdloop');

killChildrenAfter();
test.after(() => { fs.readFileSync = realRead; syncBuiltinESMExports(); });

const NOW = Date.parse('2026-10-20T12:00:00Z');
const inRuns = (root) => reads.filter((p) => p.startsWith(root) && p.includes(`${path.sep}runs${path.sep}`));
const runDirOf = (flowDir, id) => path.join(flowDir, 'runs', id);
const auditRow = (model) => `${JSON.stringify({ step: 's', attempt: 1, verdict: 'green', gap: null, usd: 0, spendComplete: true, wallMs: 0, at: '2026-10-06T10:00:00.000Z', model })}\n`;

/** job2 signed, with `seed-pass` (green, ended), and `run-ask`: parked at an open ask, no end row. */
async function setup() {
  const g = await greenWorld();
  const { w, flowDir } = g;
  appendFileSync(path.join(runDirOf(flowDir, 'seed-pass'), 'audit.jsonl'), auditRow('aaaa-model'));
  const parked = runDirOf(flowDir, 'run-ask');
  mkdirSync(parked, { recursive: true });
  const ask = { askId: 'a1', question: 'Is it right?', askedAt: '2026-10-19T10:00:00.000Z', expiresAt: '2036-10-19T10:00:00.000Z', evidence: { artifact: { done: true } } };
  writeFileSync(path.join(parked, 'ask.json'), JSON.stringify(ask));
  assert.equal(writeAskArchive({ runDir: parked, ...ask }).ok, true);
  return g;
}

/** An open ask's time left moves with the clock, not with any file. */
const timeless = (rows) => rows.map((r) => (r.waiting ? { ...r, timeLeftMs: 0, statusLine: r.statusLine === undefined ? undefined : '' } : r));

const flowsDoor = (root, home) => createFlowsDoor({
  root, home, skipMonthly: true, loadEnv: () => ({ ok: true, env: {}, refusal: null }), starter: { startingFor: () => null }, monthlyClaim: () => ({}), modelRefusal: () => [],
});

function lists(root, home, extra = {}) {
  const door = flowsDoor(root, home);
  return {
    runs: timeless(listRuns({ root, catalogue: CAT, now: () => NOW, ...extra })),
    stops: timeless(listStops({ root, catalogue: CAT, ...(extra.resumeAttempt ? { resumeAttempt: extra.resumeAttempt } : {}) })),
    flows: door.flows().body.flows,
  };
}

/** The remembered answer beside the fresh one, compared per list; returns the remembered one. */
function same(w, label, extra) {
  const remembered = lists(w.root, w.home, extra);
  const copy = mkdtempSync(path.join(tmpdir(), 'fwdloop-speed-fresh-'));
  cpSync(w.root, copy, { recursive: true, preserveTimestamps: true });
  const fresh = lists(copy, w.home, extra);
  rmSync(copy, { recursive: true, force: true });
  for (const k of ['runs', 'stops', 'flows']) assert.deepEqual(remembered[k], fresh[k], `${label}: ${k}`);
  return remembered;
}

test('a second call with nothing changed reads no file of an ended run for the runs list and the Inbox', async () => {
  const { w, flowDir } = await setup();
  seedGreen(w, 'job2', 'run-2');
  listRuns({ root: w.root, catalogue: CAT, now: () => NOW });
  listStops({ root: w.root, catalogue: CAT });
  reads.length = 0;
  listRuns({ root: w.root, catalogue: CAT, now: () => NOW });
  listStops({ root: w.root, catalogue: CAT });
  const touched = inRuns(flowDir).filter((p) => !p.includes(`${path.sep}run-ask${path.sep}`));
  assert.deepEqual(touched, []);
});

test('a second flows list reads no books of an ended run (its audit is not read again)', async () => {
  const { w, flowDir } = await setup();
  lists(w.root, w.home);
  reads.length = 0;
  lists(w.root, w.home);
  assert.deepEqual(inRuns(flowDir).filter((p) => p.includes(`${path.sep}seed-pass${path.sep}`) && p.endsWith('audit.jsonl')), []);
});

test('remembered = fresh after: a new run, a run ending, an ask answered, a run removed, a same-size rewrite, a history line, the job signed again', async () => {
  const { w, flowDir, read } = await setup();
  const first = same(w, 'start');
  assert.equal(first.flows.length, 1);

  seedGreen(w, 'job2', 'run-2');
  const added = same(w, 'a new run');
  assert.equal(added.runs.filter((r) => r.runId === 'run-2').length, 1);

  const ending = runDirOf(flowDir, 'run-3');
  mkdirSync(ending);
  writeFileSync(path.join(ending, 'audit.jsonl'), auditRow('cccc-model'));
  same(w, 'a run with no end yet');
  appendFileSync(path.join(flowDir, 'history.jsonl'), `${JSON.stringify({ runId: 'run-3', at: '2026-10-06T11:00:00.000Z', outcome: 'struck-out', spentUsd: 0.01, spendComplete: true, capUsd: 0.25, wallMs: 1000, signatureHash: 'x' })}\n`);
  same(w, 'a run ending');

  const a = answerAsk({ runDir: runDirOf(flowDir, 'run-ask'), askId: 'a1', decision: 'redo', reason: 'no', clock: () => '2026-10-20T11:00:00.000Z' });
  assert.equal(a.ok, true, JSON.stringify(a));
  same(w, 'an ask answered');

  rmSync(runDirOf(flowDir, 'run-2'), { recursive: true, force: true });
  const gone = same(w, 'a run removed');
  assert.equal(gone.runs.filter((r) => r.runId === 'run-2').length, 0);

  const audit = path.join(runDirOf(flowDir, 'seed-pass'), 'audit.jsonl');
  const stamp = new Date('2026-10-06T10:00:00.000Z'); // a whole second, so it can be put back exactly
  utimesSync(audit, stamp, stamp);
  same(w, 'before the rewrite');
  const before = statSync(audit);
  const text = readFileSync(audit, 'utf8');
  assert.match(text, /aaaa-model/);
  writeFileSync(audit, text.replace('aaaa-model', 'bbbb-model'));
  utimesSync(audit, stamp, stamp);
  assert.equal(statSync(audit).size, before.size, 'the same size');
  assert.equal(statSync(audit).mtimeMs, before.mtimeMs, 'the same mtime: only ctime tells');
  const rewritten = same(w, 'a same-size rewrite');
  assert.match(String(rewritten.runs.find((r) => r.runId === 'seed-pass').model?.label ?? JSON.stringify(rewritten.runs.find((r) => r.runId === 'seed-pass').model)), /bbbb-model/);

  appendFileSync(path.join(flowDir, 'history.jsonl'), `${JSON.stringify({ runId: 'seed-pass', at: '2026-10-07T10:00:00.000Z', outcome: 'struck-out', spentUsd: 0.05, spendComplete: true, capUsd: 0.25, wallMs: 90_000, signatureHash: 'x' })}\n`);
  const later = same(w, 'history gaining a line');
  assert.notEqual(later.runs.find((r) => r.runId === 'seed-pass').glyph, '[✓]');

  const signed = read();
  const prose = readFileSync(path.join(flowDir, 'prose.txt'), 'utf8');
  const declaration = JSON.parse(readFileSync(path.join(flowDir, 'declaration.json'), 'utf8'));
  assert.match(prose, /0\.25/);
  const again = writeFlow({
    root: w.root, name: 'job2', proseText: prose.replace('0.25', '0.35'), declaration, signedBy: 'test', signedAt: '2026-10-19T10:00:00Z', catalogue: CAT, replaces: { flowHash: signed.signature.flow },
  });
  assert.equal(again.ok, true, JSON.stringify(again));
  assert.equal(readFlow({ root: w.root, name: 'job2', catalogue: CAT }).arbiter.capUsd, 0.35);
  const resigned = same(w, 'the job signed again');
  assert.ok(resigned.flows.every((f) => f.capUsd === 0.35), JSON.stringify(resigned.flows.map((f) => f.capUsd)));
});

test('a history row written just after the flows list read the history shows on the next call', async () => {
  const { w, flowDir } = await setup();
  const history = path.join(flowDir, 'history.jsonl');
  afterRead = (p) => {
    if (p !== history) return;
    afterRead = null;
    appendFileSync(history, `${JSON.stringify({ runId: 'seed-pass', at: '2026-10-07T10:00:00.000Z', outcome: 'struck-out', spentUsd: 0.05, spendComplete: true, capUsd: 0.25, wallMs: 1000, signatureHash: 'x' })}\n`);
  };
  flowsDoor(w.root, w.home).flows(); // the flows list alone: the runs list reads the history too
  assert.equal(afterRead, null, 'the row was written');
  same(w, 'a row written after the read');
});

test('a run with a live resume attempt or a start in progress is built again, never answered from memory', async () => {
  const { w, flowDir } = await setup();
  const ended = runDirOf(flowDir, 'seed-pass');
  const call = (extra) => {
    reads.length = 0;
    listRuns({ root: w.root, catalogue: CAT, now: () => NOW, ...extra });
    return reads.filter((p) => p.startsWith(ended)).length;
  };
  call({});
  assert.equal(call({}), 0, 'remembered');
  const attempt = (flow, runId) => (runId === 'seed-pass' ? { askId: 'a1', state: 'in-flight', tries: 1, maxTries: 3 } : null);
  assert.ok(call({ resumeAttempt: attempt }) > 0, 'a live resume attempt: read again');
  same(w, 'a live resume attempt', { resumeAttempt: attempt });
  call({});
  assert.ok(call({ startingRun: (flow, runId) => runId === 'seed-pass' }) > 0, 'a start in progress: read again');
  same(w, 'a start in progress', { startingRun: (flow, runId) => runId === 'seed-pass' });

  listStops({ root: w.root, catalogue: CAT });
  reads.length = 0;
  listStops({ root: w.root, catalogue: CAT, resumeAttempt: attempt });
  assert.ok(reads.some((p) => p.startsWith(ended)), 'the Inbox reads it again too');
});

test('a removed run leaves the memory', async () => {
  const { w, flowDir } = await setup();
  const dir = seedGreen(w, 'job2', 'run-2');
  const sig = `${flowFilesSig(flowDir)}|${runFilesSig(dir)}`;
  listRuns({ root: w.root, catalogue: CAT, now: () => NOW });
  listStops({ root: w.root, catalogue: CAT });
  const probe = (reader) => {
    let built = false;
    openRunMemory(reader, w.root, CAT).answer(dir, sig, false, () => { built = true; return { value: [], keep: false }; });
    return built;
  };
  assert.equal(probe('runs'), false, 'it was remembered');
  assert.equal(probe('stops'), false, 'it was remembered');
  rmSync(dir, { recursive: true, force: true });
  listRuns({ root: w.root, catalogue: CAT, now: () => NOW });
  listStops({ root: w.root, catalogue: CAT });
  assert.equal(probe('runs'), true);
  assert.equal(probe('stops'), true);
  assert.equal(existsSync(dir), false);
});

test('Scheduled: a job with no schedule file is not read; a job with one shows the same card as before', async () => {
  const { w, flowDir } = await setup();
  assert.equal((await setTrigger(w, DAILY)).status, 200);
  // a second signed job with no schedule file
  const signed = path.join(w.root, 'job-none');
  cpSync(flowDir, signed, { recursive: true });
  rmSync(path.join(signed, 'schedule.json'));
  rmSync(path.join(signed, 'runs'), { recursive: true }); // no runs, so the runs list opens none of this job's files: any read of it is the Scheduled section's
  reads.length = 0;
  const cards = (await w.get('/api/runs')).json().scheduled;
  assert.equal(existsSync(path.join(flowDir, 'schedule.json')), true);
  assert.deepEqual(cards.map((c) => [c.flow, c.runId]), [['job2', 'run-ask']]);
  assert.ok(cards[0].words.length > 0 && cards[0].at !== null && cards[0].in !== null, JSON.stringify(cards[0]));
  assert.deepEqual(reads.filter((p) => p.startsWith(signed) && !p.endsWith('schedule.json')), [], 'the unscheduled job is not read for the Scheduled section');
  assert.ok(reads.some((p) => p.startsWith(flowDir)), 'the scheduled one is');
});

test('/api/runs, which reads the start folders once for the whole list, still shows a starting run as [▶] starting', async () => {
  const { w } = await setup();
  const child = spawn(process.execPath, [BIN, 'panel', '--root', path.join(w.work, 'livepanel'), '--port', '0'], { stdio: 'ignore' });
  try {
    await until(() => procStartOf(child.pid) !== null && isFwdloopAlive(child.pid) === true);
    const start = path.join(w.root, '.starts', 's-0000000001-aaaa');
    mkdirSync(start, { recursive: true, mode: 0o700 });
    writeFileSync(path.join(start, 'start.json'), JSON.stringify({ kind: 'run', flow: 'job2', runId: 'run-1', startedAt: new Date().toISOString() }));
    writeFileSync(path.join(start, 'pid.json'), JSON.stringify({ pid: child.pid, procStart: procStartOf(child.pid), startedAt: Date.now() }));
    mkdirSync(runDirOf(path.join(w.root, 'job2'), 'run-1'), { recursive: true });
    const row = (await w.get('/api/runs')).json().rows.find((r) => r.runId === 'run-1');
    assert.equal(row.glyph, '[▶]', JSON.stringify(row));
    assert.equal(row.label, 'starting');
  } finally { child.kill('SIGKILL'); }
});
