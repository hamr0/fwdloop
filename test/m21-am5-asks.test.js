// M21 am5 (signed 2026-11-29): the Ask and answer words, BEFORE the build. Each am5 item 1-5 sentence has one assertion on its exact signed "after" text, through the real
// owner, door or CLI the batch file names (.claude/scratch/m21-scan/am1-batch2-asks.md, sections 2 and 8); the item 6 sentences are asserted unchanged. Written red on purpose
// (F292): every changing row and both guards must FAIL on the code as it stood at bebb389b and pass on the build; every item 6 row passes on both.
// $0: no provider; fake model steps; every scratch folder is a tracked mkdtemp. The answer door is reached three ways, all real: the CLI (`fwdloop answer`), the panel's
// POST /api/answer and /api/reopen on an in-process panel server, and the library the two call. The sentence is searched in the CLI's stderr and in the panel's whole reply body
// (any field), so the build may name its field as it likes; the CLI frame (`fwdloop: `) and the page's own text are not asserted.
// Must fail when: a row passes on the old code (it does not test the change); an item 6 sentence changes; a stored Audit row's text changes; the page or the resumer still
// decides by a sentence's words; a recorded outcome or verdict code changes.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import {
  chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { fnSrc } from '../scripts/panel-fixtures/fn-src.mjs';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { loadCatalogue } from '../src/catalogue.js';
import { writeFlow } from '../src/flow.js';
import { parseSignedText, unsignedAskTtls } from '../src/signed-text.js';
import {
  runFlow, resumeRun, continueRun, stopParkedRun, requestStop, makeParkingAskStep,
} from '../src/runner.js';
import { answerAsk, reopenAsk } from '../src/ask.js';
import { sendViaPrimitive } from '../src/send.js';
import { valuesHash, writeRunValues } from '../src/runvalues.js';
import { buildReadout } from '../src/authoring.js';
import { humanWords } from '../src/audit-fold.js';
import { removeOldLock } from '../src/panel/lock.js';
import { createPanelServer } from '../src/panel/server.js';
import { isAskWait, parseJobBox, cardFromSigned } from '../src/panel/authorcard.js';
import { checkValues } from '../src/panel/authorvalues.js';
import {
  deriveAskStepInfo, getRunAsks, STUCK_REASONS, STUCK_LABEL, STUCK_LOCK_LABEL, WAITING_LABEL, BROKEN_LABEL, BROKEN_ANSWER_WHY, CRASHED_LABEL,
} from '../src/panel/data.js';
import { spawnHolder } from './fixtures/lock-holder.mjs';
import {
  world, rq, killChildrenAfter, FAKE_STEP,
} from './m4e-world.mjs';
import { consumedAnswerName } from '../src/runnames.js';
import { SAY_SRC } from './page-words.mjs';

killChildrenAfter();

const HERE = path.dirname(new URL(import.meta.url).pathname);
const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
const PAGE = readFileSync(path.join(HERE, '..', 'src', 'panel', 'index.html'), 'utf8');
const RESUME_SRC = readFileSync(path.join(HERE, '..', 'src', 'panel', 'resume.js'), 'utf8');
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const CAT = loadCatalogue().primitives;
const tmp = (p) => mkdtempSync(path.join(tmpdir(), `fwdloop-m21am5-${p}-`));

// ---------------------------------------------------------------------------
// helpers. mkRun, stepFn, runArgs and signCap are file-local in test/m21-am4-money.test.js (that file runs its tests on import, so they cannot be imported): copied here.
// `cli` is copied for the same reason; the page cutters (`fnSrc`) are imported.
// ---------------------------------------------------------------------------
const cli = (args, env) => spawnSync(process.execPath, [BIN, ...args], { env, encoding: 'utf8', timeout: 60_000 });
const CLI_ENV = () => ({
  PATH: process.env.PATH ?? '', NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: tmp('cfg'), FWDLOOP_TEST_MODEL_STEP: FAKE_STEP,
});

/** A signed job #2 flow in a scratch root. */
function mkRun(tag, cap = '0.25') {
  const base = tmp(`run-${tag}`);
  const w = {
    base, root: path.join(base, 'flows'), dest: path.join(base, 'dest'), src: path.join(base, 'src'),
  };
  for (const d of [w.root, w.dest, w.src]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(w.src, 'resume.docx'), 'Resume text.');
  writeFileSync(path.join(w.src, 'jd.md'), 'JD text.');
  const prose = fixture('job2-with-sources.signed.txt').replaceAll('file:poc/m0/out', `file:${w.dest}`).replace('cap $0.25', `cap $${cap}`);
  const r = writeFlow({
    root: w.root, name: 'job2', proseText: prose, declaration: JSON.parse(fixture('job2.m1.declaration.json')), signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z', catalogue: CAT,
  });
  assert.equal(r.ok, true, r.ok ? '' : r.reds.join('\n'));
  w.flowDir = path.join(w.root, 'job2');
  w.runDir = path.join(w.flowDir, 'runs', 'run-1');
  w.sources = [{ id: 'resume', path: path.join(w.src, 'resume.docx') }, { id: 'jd', path: path.join(w.src, 'jd.md') }];
  return w;
}
function stepFn() {
  return async (ctx) => {
    let text;
    if (ctx.goal.includes('resume .docx')) text = 'resume text'; else if (ctx.goal.includes('job description markdown')) text = 'jd text';
    else text = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';
    return { ok: true, costUsd: 0.001, artifact: { text, done: true } };
  };
}
const runArgs = (w, modelStep, extra = {}) => ({
  root: w.root, name: 'job2', runId: 'run-1', catalogue: CAT, modelStep, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01', ceilingUsd: 0.01, ...extra,
});
function signCap(w, version, capUsd) {
  const values = { capUsd, destination: w.dest, askWaits: { 4: '30m' } };
  const sig = JSON.parse(readFileSync(path.join(w.flowDir, 'signature.json'), 'utf8')).flow;
  const hash = valuesHash({
    flow: 'job2', flowSignatureHash: sig, runId: 'run-1', version, values,
  });
  const r = writeRunValues(w.runDir, {
    version, runId: 'run-1', flow: 'job2', flowSignatureHash: sig, values, hash, signedBy: 'hamr', at: '2026-10-06T00:00:00Z',
  });
  assert.equal(r.ok, true, JSON.stringify(r));
}

/** A run parked at its ask (real runFlow, fake model step). */
async function parked(tag, cap = '0.25') {
  const w = mkRun(tag, cap);
  const model = stepFn();
  const r = await runFlow({ ...runArgs(w, model, { askStep: makeParkingAskStep() }), sources: w.sources });
  assert.equal(r.outcome, 'paused', r.red);
  return {
    w, model, runDir: r.runDir, askId: r.askId, root: w.root,
  };
}
const askPath = (run) => path.join(run.runDir, 'ask.json');
const readAskJson = (run) => JSON.parse(readFileSync(askPath(run), 'utf8'));
const editAsk = (run, fn) => writeFileSync(askPath(run), JSON.stringify(fn(readAskJson(run))));
/** The pre-M4a-1 shape: no `asks/` archive, so the Ask tab reads `ask.json` and the consumed markers (the reader that holds the old-ask words). */
const legacy = (run) => rmSync(path.join(run.runDir, 'asks'), { recursive: true, force: true });
const PAST = '2020-01-01T00:00:10.000Z';
const expireAsk = (run) => editAsk(run, (a) => ({ ...a, askedAt: '2020-01-01T00:00:00.000Z', expiresAt: PAST }));
/** The run answered (a real accept), so a resume has an answer to read. */
async function answered(tag) {
  const run = await parked(tag);
  assert.equal(answerAsk({ runDir: run.runDir, askId: run.askId, decision: 'accept' }).ok, true);
  return run;
}

/** Every panel this file starts, closed at the end. */
const PANELS = [];
after(async () => { await Promise.all(PANELS.map((h) => h.close())); });
async function panelOf(run) {
  if (run.panel === undefined) {
    run.panel = remember(await createPanelServer({ port: 0, root: run.root, resume: { env: { PATH: process.env.PATH, NODE_ENV: 'test' }, logDir: tmp('logs') } }));
    PANELS.push(run.panel);
  }
  return run.panel;
}
const post = async (run, url, body) => rq((await panelOf(run)).port, { method: 'POST', url, body: { flow: 'job2', runId: 'run-1', ...body } });
/** The panel's answer door and the CLI, for one answer: what each says (the panel's whole reply body; the CLI's stderr). */
const sayPanel = async (run, decision, reason, askId = run.askId) => (await post(run, '/api/answer', { askId, decision, ...(reason ? { reason } : {}) })).text;
const sayReopen = async (run, askId = run.askId) => (await post(run, '/api/reopen', { askId })).text;
const sayCli = (run, decision, reason) => cli(['answer', run.askId, decision, ...(reason ? [reason] : []), '--root', run.root], CLI_ENV()).stderr;
const noLeak = (run, text) => {
  assert.doesNotMatch(text, /answerAsk|reopenAsk|ask\.json|answer\.json|sha256/, text);
  assert.ok(!text.includes(run.runDir) && !text.includes(run.askId), text);
};
/** The same sentence from the CLI and the panel, with no frame word, path or askId in either. */
async function bothSay(run, sentence, decision, reason, { cliToo = true } = {}) {
  const p = await sayPanel(run, decision, reason);
  assert.ok(p.includes(sentence), `panel: ${p}`);
  if (cliToo) {
    const c = sayCli(run, decision, reason);
    assert.ok(c.includes(sentence), `cli: ${c}`);
    noLeak(run, c);
  }
}
/** Run `fn` with the run folder read-only (a write into it fails), then restore. Fails loudly as root, where chmod stops nothing. */
async function readOnly(run, fn) {
  assert.notEqual(process.getuid?.(), 0, 'cannot make a folder read-only as root');
  chmodSync(run.runDir, 0o555);
  try { return await fn(); } finally { chmodSync(run.runDir, 0o755); }
}
const pageFn = (name) => new Function(`${SAY_SRC}${fnSrc(PAGE, name, '  ')}\nreturn ${name};`)();

// ---------------------------------------------------------------------------
// item 1: the Ask line and its wait
// ---------------------------------------------------------------------------
test('item 1: an Ask with no wait reads "The Ask on line N has no wait. Write it like "Ask 30m:"." (signed-text owner)', () => {
  assert.deepEqual(unsignedAskTtls({ asks: [{ line: 4, ttlSigned: false }, { line: 5, ttlSigned: true }] }), ['The Ask on line 4 has no wait. Write it like "Ask 30m:".']);
});

const JOB2 = fixture('job2-with-sources.signed.txt');
const withLine4 = (text) => JOB2.replace('4. ask: check it with me,', `4. ${text}`);

test('item 1: a bad Ask mark reads "Line N: <what is wrong>: "<line text>"" in plain words, with no signed-text: / field "asks"', () => {
  // N is not pinned: the code names the file line (5 here, the numbered line 4 sits below a guardrail line); am5 writes only "Line N"
  const one = (t, tail) => {
    const r = parseSignedText(withLine4(t)).reds;
    assert.equal(r.length, 1, JSON.stringify(r));
    assert.ok(new RegExp(`^Line \\d+: ${tail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`).test(r[0]), r[0]);
  };
  one('ask 0m: check it with me,', 'the wait must be more than 0: "ask 0m: check it with me,"');
  one('ask:', 'there are no words after the mark: "ask:"');
  one('ask 30 minutes: check it with me,', 'it is not "Ask:" or "Ask 30m:": "ask 30 minutes: check it with me,"');
});

test('item 1: the old "guardrail: ask at line N" form reads the one sentence, with no arbiter: / field "asks"', () => {
  const text = JOB2.replace('4. ask: check it with me,', '4. check it with me,').replace('guardrail: cap $0.25 per run', 'guardrail: cap $0.25 per run\nguardrail: ask at line 4 ttl 30m');
  const reds = parseSignedText(text).reds.filter((r) => /ask/i.test(r));
  assert.equal(reds.length, 1, JSON.stringify(reds));
  assert.match(reds[0], /^Line \d+: mark the line itself with "Ask:" \(or "Ask 30m:"\) instead of writing an ask below\.$/);
});

test('item 1: the card reads a wait through the one reader, so "Ask 30s:" opens on the card (line, wait box, signed job back into the card)', () => {
  assert.equal(isAskWait('30s'), true);
  const j = parseJobBox('Ask 30s: check it with me');
  assert.deepEqual(j.refusals, []);
  assert.equal(j.steps[0].ask?.wait, '30s');
  const signed = parseSignedText(JOB2.replace('4. ask: check it with me,', '4. ask 30s: check it with me,'));
  assert.equal(signed.ok, true, JSON.stringify(signed.reds));
  const opened = cardFromSigned({ lines: signed.lines, arbiter: signed.arbiter });
  assert.equal(opened.ok, true, JSON.stringify(opened));
  assert.equal(opened.card.askWait, '30s');
});

const WAIT_SENTENCE = 'The ask wait must be a whole number with s, m or h, such as 30m or 1h.';
test('item 1: the card ask-wait refusal reads the one sentence (s, m or h), through the Draft door', async () => {
  const w = await world();
  const r = await w.post('/api/author/draft', w.card({ askWait: 'abc' }));
  assert.deepEqual(r.json().refusals.filter((x) => x.field === 'askWait').map((x) => x.say), [WAIT_SENTENCE]);
});

test('item 1: the card line refusal ends "(s for seconds, m for minutes, h for hours)."', () => {
  const { refusals } = parseJobBox('Ask 2x: check it with me');
  assert.equal(refusals.length, 1, JSON.stringify(refusals));
  assert.match(refusals[0].say, /Write it as "Ask: question" or "Ask 2h: question" \(s for seconds, m for minutes, h for hours\)\.$/);
});

test('item 1: the sign-page readout shows an Ask as "(wait 1h)", not "(ttl 1h)"', () => {
  const out = buildReadout({
    declaration: { steps: [{ fromLine: 3, goal: 'check it', primitives: [], reads: [], emits: 'x', close: { class: 'hitl' } }], inputFacts: {} },
    arbiter: { capUsd: 5, sources: [], asks: [{ line: 3, question: 'check it with me', ttlMs: 3600000 }], sends: [] },
    lines: [{ n: 3, text: 'check it,', guardrail: null }],
    name: 'f', modelId: 'm', costUsd: 0.01, rounds: 1, spendComplete: true, root: '/r',
  });
  assert.ok(out.split('\n').includes('  line 3: "check it with me" (wait 1h)'), out);
});

// ---------------------------------------------------------------------------
// item 2: the answer door, one sentence on the panel and the CLI
// ---------------------------------------------------------------------------
test('item 2: an ask that is no longer open reads "This ask is no longer open." (unknown askId; no ask file), answer and reopen doors', async () => {
  const run = await parked('a1');
  assert.ok((await sayPanel(run, 'accept', undefined, 'not-this-ask')).includes('This ask is no longer open.'));
  assert.ok((await sayReopen(run, 'not-this-ask')).includes('This ask is no longer open.'));
  unlinkSync(askPath(run));
  assert.ok((await sayPanel(run, 'accept')).includes('This ask is no longer open.'));
  assert.ok((await sayReopen(run)).includes('This ask is no longer open.'));
});

test('item 2: an expired answer reads "The time to answer ran out." on the CLI and "... Reopen it to give it more time." on the panel', async () => {
  const run = await parked('a2');
  expireAsk(run);
  const p = await sayPanel(run, 'accept');
  assert.ok(p.includes('The time to answer ran out. Reopen it to give it more time.'), p);
  const c = sayCli(run, 'accept');
  assert.ok(c.includes('The time to answer ran out.'), c);
  assert.ok(!c.includes('Reopen'), `the CLI has no reopen verb: ${c}`);
  noLeak(run, c);
});

test('item 2: an ask already answered reads "This ask was already answered." (answer and reopen doors, panel and CLI)', async () => {
  const run = await parked('a3');
  writeFileSync(path.join(run.runDir, consumedAnswerName(run.askId)), JSON.stringify({ askId: run.askId, decision: 'accept', answeredAt: new Date().toISOString() }));
  await bothSay(run, 'This ask was already answered.', 'accept');
  assert.ok((await sayReopen(run)).includes('This ask was already answered.'));
});

test('item 2: an ask whose deadline cannot be read reads "This ask\'s deadline could not be read." (answer, reopen with a bad deadline, reopen with no wait to repeat)', async () => {
  const sentence = 'This ask\'s deadline could not be read.';
  const run = await parked('a4');
  editAsk(run, (a) => ({ ...a, expiresAt: 'sometime' }));
  await bothSay(run, sentence, 'accept');
  assert.ok((await sayReopen(run)).includes(sentence), 'reopen: bad deadline');
  const run2 = await parked('a4b');
  expireAsk(run2);
  editAsk(run2, (a) => { const { askedAt, ...rest } = a; return rest; });
  assert.ok((await sayReopen(run2)).includes(sentence), 'reopen: no wait to repeat');
});

test('item 2: the stop before the action reads "This stop takes Accept only. Not now is Stop." for Redo', async () => {
  const run = await parked('a5');
  editAsk(run, (a) => ({ ...a, kind: 'action-stop' }));
  await bothSay(run, 'This stop takes Accept only. Not now is Stop.', 'redo', 'again');
});

test('item 2: a redo or rerun with no reason reads "Please write a reason for the redo." / "... for the rerun."', async () => {
  const run = await parked('a6');
  await bothSay(run, 'Please write a reason for the redo.', 'redo');
  await bothSay(run, 'Please write a reason for the rerun.', 'rerun');
});

test('item 2: an accept with no draft to hash reads "There is no draft to accept."', async () => {
  const run = await parked('a7');
  editAsk(run, ({ evidence, ...rest }) => rest);
  await bothSay(run, 'There is no draft to accept.', 'accept');
});

test('item 2: a not-recognised decision reads "That answer is not recognised."', async () => {
  const run = await parked('a10');
  await bothSay(run, 'That answer is not recognised.', 'maybe');
});

test('item 2: an answer that cannot be saved reads "Your answer could not be saved." with no tail (cannot write; broken saved answer cannot be set aside)', async () => {
  const sentence = 'Your answer could not be saved.';
  const run = await parked('a8');
  await readOnly(run, async () => {
    const p = await sayPanel(run, 'accept');
    assert.ok(p.includes(sentence), p);
    assert.ok(!p.includes('Nothing was changed') && !p.includes('Nothing was saved'), `the tail goes: ${p}`);
    const c = sayCli(run, 'accept');
    assert.ok(c.includes(sentence) && !c.includes('Nothing was'), c);
    noLeak(run, c);
  });
  const run2 = await parked('a8b');
  writeFileSync(path.join(run2.runDir, 'answer.json'), '{not json');
  await readOnly(run2, async () => {
    const p = await sayPanel(run2, 'accept');
    assert.ok(p.includes(sentence), `broken saved answer in the way: ${p}`);
  });
});

test('item 2: an ask file that cannot be read reads "This ask cannot be read." (not JSON; a symlink), answer and reopen doors', async () => {
  const sentence = 'This ask cannot be read.';
  const run = await parked('a9');
  writeFileSync(askPath(run), '{not json');
  assert.ok((await sayPanel(run, 'accept')).includes(sentence), 'answer: not JSON');
  assert.ok((await sayReopen(run)).includes(sentence), 'reopen: not JSON');
  const run2 = await parked('a9b');
  const real = path.join(run2.w.base, 'real-ask.json');
  writeFileSync(real, readFileSync(askPath(run2)));
  unlinkSync(askPath(run2));
  symlinkSync(real, askPath(run2));
  assert.ok((await sayPanel(run2, 'accept')).includes(sentence), 'answer: symlink');
});

test('item 2: the reopen refusals read the panel\'s sentences, on the panel door', async () => {
  const run = await parked('a11');
  assert.ok((await sayReopen(run)).includes('This ask has not run out of time yet.'));
  const run2 = await parked('a11b');
  expireAsk(run2);
  writeFileSync(path.join(run2.runDir, 'answer.json'), JSON.stringify({ askId: run2.askId, decision: 'accept', answeredAt: '2020-01-01T00:00:05.000Z' }));
  assert.ok((await sayReopen(run2)).includes('Your answer is saved. Continue the run instead.'));
});

test('item 2: the page keeps no regex over a refusal\'s words (guard)', () => {
  const src = fnSrc(PAGE, 'refusalText', '  ');
  assert.doesNotMatch(src, /byWords/, 'the word list is gone');
  assert.doesNotMatch(src, /\.test\(/, 'refusalText tests no regex');
  assert.doesNotMatch(src, /\/[^/\n]*(?:expired at|already answered|no open ask|unrecognised decision|non-blank reason)[^/\n]*\//, 'no regex over a library red\'s words');
});

test('item 2: the page keeps no table of refusal sentences either (they move to the server)', () => {
  const src = fnSrc(PAGE, 'refusalText', '  ');
  for (const s of ['This run is already carrying on', 'There is no saved answer to continue from', 'That run can\'t be found', 'This run has already ended']) {
    assert.ok(!src.includes(s), `the page still holds "${s}"`);
  }
});

// ---------------------------------------------------------------------------
// item 3: resume after an answer, and the runner's ask reds
// ---------------------------------------------------------------------------
const sayOf = (r, prefix) => { assert.equal(r.outcome, 'refused', JSON.stringify(r)); return r.red.replace(new RegExp(`^${prefix}: `), ''); };
const resumeSay = async (run) => sayOf(await resumeRun(runArgs(run.w, run.model)), 'resume');
const editState = (run, fn) => { const f = path.join(run.runDir, 'state.json'); writeFileSync(f, JSON.stringify(fn(JSON.parse(readFileSync(f, 'utf8'))))); };

test('item 3: resume reds read the signed sentences (not waiting; state unreadable; other job; no answer yet)', async () => {
  const run = await parked('s1');
  assert.equal(await resumeSay(run), 'No answer has been given yet.');
  editState(run, (s) => ({ ...s, flow: { ...s.flow, name: 'other' } }));
  assert.equal(await resumeSay(run), 'This run was waiting under a different job.');
  writeFileSync(path.join(run.runDir, 'state.json'), '{not json');
  assert.equal(await resumeSay(run), 'This run\'s saved state cannot be read.');
  unlinkSync(path.join(run.runDir, 'state.json'));
  assert.equal(await resumeSay(run), 'This run is not waiting for an answer.');
});

test('item 3: a resume whose saved job is not the one it waited under reads "The job saved with this run is not the job it was waiting under."', async () => {
  const run = await answered('s1b');
  editState(run, (s) => ({ ...s, signatureHash: 'not-the-signature' }));
  assert.equal(await resumeSay(run), 'The job saved with this run is not the job it was waiting under.');
});

test('item 3: a resume whose job cannot be read again reads "The job could not be read again: <reds>."', async () => {
  const run = await answered('s1c');
  writeFileSync(path.join(run.runDir, 'job', 'declaration.json'), '{not json');
  const say = await resumeSay(run);
  assert.match(say, /^The job could not be read again: .+\.$/, say);
});

test('item 3: a saved answer that cannot be read reads "Your saved answer could not be read." (not JSON; not an object; no saved time; a symlink)', async () => {
  const say = 'Your saved answer could not be read.';
  const mk = async (tag, put) => { const run = await parked(tag); put(run); return resumeSay(run); };
  const f = (run) => path.join(run.runDir, 'answer.json');
  assert.equal(await mk('s2a', (run) => writeFileSync(f(run), '{not json')), say, 'not JSON');
  assert.equal(await mk('s2b', (run) => writeFileSync(f(run), '[1]')), say, 'not an object');
  assert.equal(await mk('s2c', (run) => writeFileSync(f(run), JSON.stringify({ askId: run.askId, decision: 'accept' }))), say, 'no saved time');
  assert.equal(await mk('s2d', (run) => { const real = path.join(run.w.base, 'real-answer.json'); writeFileSync(real, '{}'); symlinkSync(real, f(run)); }), say, 'a symlink');
});

test('item 3: an answer for another ask, and an answer nobody recognises, read the signed sentences', async () => {
  const run = await parked('s3a');
  writeFileSync(path.join(run.runDir, 'answer.json'), JSON.stringify({ askId: 'another-ask', decision: 'accept', answeredAt: new Date().toISOString() }));
  assert.equal(await resumeSay(run), 'The saved answer is for a different ask.');
  const run2 = await parked('s3b');
  writeFileSync(path.join(run2.runDir, 'answer.json'), JSON.stringify({ askId: run2.askId, decision: 'maybe', answeredAt: new Date().toISOString() }));
  assert.equal(await resumeSay(run2), 'That answer is not recognised.');
});

test('item 3: an input that changed or went missing while the run waited reads the signed sentences (resume)', async () => {
  const run = await answered('s4a');
  const frozen = JSON.parse(readFileSync(path.join(run.runDir, 'state.json'), 'utf8')).inputsManifest.find((e) => e.id === 'resume').frozen;
  writeFileSync(frozen, 'changed behind the run');
  assert.equal(await resumeSay(run), 'The input "resume" changed while the run waited.');
  unlinkSync(frozen);
  assert.equal(await resumeSay(run), 'The input "resume" is missing.');
});

test('item 3: an input that changed or went missing on Continue reads the signed sentences', async () => {
  const w = mkRun('s4c', '0.0105');
  const model = stepFn();
  const r1 = await runFlow({ ...runArgs(w, model, { askStep: makeParkingAskStep() }), sources: w.sources });
  assert.equal(r1.outcome, 'cap-halt', r1.red);
  signCap(w, 1, 0.25);
  const frozen = JSON.parse(readFileSync(path.join(w.runDir, 'halt.json'), 'utf8')).inputsManifest.find((e) => e.id === 'resume').frozen;
  writeFileSync(frozen, 'changed behind the run');
  assert.equal(sayOf(await continueRun(runArgs(w, model)), 'continue'), 'The input "resume" changed while the run waited.');
  unlinkSync(frozen);
  assert.equal(sayOf(await continueRun(runArgs(w, model)), 'continue'), 'The input "resume" is missing.');
});

test('item 3: a run another process is resuming reads "This run is already being resumed by another process."', async () => {
  const run = await answered('s5a');
  const holder = await spawnHolder(tmp('holder'));
  try {
    writeFileSync(path.join(run.runDir, 'resume.lock'), holder.lockText);
    assert.equal(await resumeSay(run), 'This run is already being resumed by another process.');
  } finally { await holder.kill(); }
});

test('item 3: an old lock with no holder reads the signed "An old resume lock is in the way." on the resume red and the Resume offer', async () => {
  const run = await answered('s5b');
  writeFileSync(path.join(run.runDir, 'resume.lock'), '');
  assert.equal(await resumeSay(run), 'An old resume lock is in the way.');
  assert.equal(STUCK_REASONS['lock-no-holder'].why, 'An old resume lock is in the way.');
});

test('item 3: a lock that cannot be made reads "The resume could not start."', async () => {
  const run = await answered('s5c');
  const say = await readOnly(run, () => resumeSay(run));
  assert.equal(say, 'The resume could not start.');
});

test('item 3: the resumer that retries on a held lock reads a typed code, not the red\'s words (guard)', () => {
  assert.doesNotMatch(RESUME_SRC, /locked by another resumer/, 'resume.js still matches the lock red\'s words');
  assert.doesNotMatch(RESUME_SRC, /already being resumed by another process/, 'resume.js must not match the new sentence either');
});

test('item 3: an Ask nobody answered ends "Step "<goal>": nobody answered in time."; an unrecognised decision ends "Step "<goal>": that answer is not recognised."', async () => {
  const timeout = mkRun('s7a');
  const t = await runFlow({ ...runArgs(timeout, stepFn(), { askStep: async () => ({ decision: 'timeout' }) }), sources: timeout.sources });
  assert.equal(t.outcome, 'ask-timeout', 'the recorded outcome code does not change');
  assert.match(t.red, /^Step ".+": nobody answered in time\.$/, t.red);
  const bad = mkRun('s7b');
  const b = await runFlow({ ...runArgs(bad, stepFn(), { askStep: async () => ({ decision: 'bogus' }) }), sources: bad.sources });
  assert.equal(b.outcome, 'red');
  assert.match(b.red, /^Step ".+": that answer is not recognised\.$/, b.red);
});

test('item 3: a stop at an Ask reads "stopped by you at the ask of step N" at both sites (a stop pending as the turn reaches the ask; a stop of a parked run)', async () => {
  const w = mkRun('s7c');
  const inner = makeParkingAskStep();
  const r = await runFlow({ ...runArgs(w, stepFn(), { askStep: async (a) => { requestStop(a.runDir); return inner(a); } }), sources: w.sources });
  assert.equal(r.outcome, 'stopped', r.red);
  assert.equal(r.red, 'stopped by you at the ask of step 4');
  const run = await parked('s7d');
  const s = await stopParkedRun({
    root: run.root, name: 'job2', runId: 'run-1', catalogue: CAT,
  });
  assert.equal(s.outcome, 'stopped');
  assert.equal(s.red, 'stopped by you at the ask of step 4');
});

test('item 3: a stop that fails reads "The stop failed: the Ask could not be set aside."', async () => {
  const run = await parked('s6');
  const blocker = path.join(run.runDir, `ask.${run.askId}.stopped.json`);
  mkdirSync(blocker);
  writeFileSync(path.join(blocker, 'x'), 'x');
  const s = await stopParkedRun({
    root: run.root, name: 'job2', runId: 'run-1', catalogue: CAT,
  });
  assert.equal(s.outcome, 'stop-failed', 'the recorded outcome code does not change');
  assert.equal(s.red, 'The stop failed: the Ask could not be set aside.');
});

test('item 3: the line after an answer click says "not recorded", not "state unknown", when the run has no label', () => {
  const liveOutcome = pageFn('liveOutcome');
  const o = liveOutcome('a1', null, { asks: [], resume: null });
  assert.doesNotMatch(o.text, /state unknown/);
  assert.match(o.text, /not recorded$/);
});

// ---------------------------------------------------------------------------
// item 4: words shown for an Ask
// ---------------------------------------------------------------------------
test('item 4: the Audit Decision cell says "the ask expired" for an ask-timeout and an ask-expired verdict', () => {
  assert.equal(humanWords({ verdict: 'ask-timeout' }), 'the ask expired');
  assert.equal(humanWords({ verdict: 'ask-expired' }), 'the ask expired');
});

test('item 4: old asks read "question not kept" and "draft not kept" (no "(before M4a-1)")', async () => {
  const run = await parked('e2');
  // an old consumed ask: a consumed marker and no archive; the current ask.json is gone
  const old = 'old-ask-1';
  legacy(run);
  unlinkSync(askPath(run));
  writeFileSync(path.join(run.runDir, consumedAnswerName(old)), JSON.stringify({ askId: old, decision: 'accept', answeredAt: '2020-01-01T00:00:00.000Z' }));
  const row = getRunAsks({ root: run.root, flow: 'job2', runId: 'run-1', catalogue: CAT })?.asks?.find((a) => a.askId === old);
  assert.ok(row, 'the old ask is listed');
  assert.equal(row.questionWhy, 'question not kept');
  assert.equal(row.evidence.why, 'draft not kept');
});

test('item 4: evidence that cannot be read shows "no draft on file" on the Ask tab (no ask.json / unrecognised shape words)', async () => {
  const run = await parked('e3');
  legacy(run);
  const whyOf = () => getRunAsks({ root: run.root, flow: 'job2', runId: 'run-1', catalogue: CAT }).asks.find((a) => a.askId === run.askId).evidence.why;
  for (const evidence of [undefined, 'a string', { artifact: 5 }]) {
    editAsk(run, (a) => { const { evidence: _drop, ...rest } = a; return evidence === undefined ? rest : { ...rest, evidence }; });
    const why = whyOf();
    assert.ok([undefined, null, '', 'no draft on file'].includes(why), `evidence ${JSON.stringify(evidence)} shows: ${why}`);
  }
  const run2 = await parked('e3b');
  writeFileSync(path.join(run2.runDir, 'asks', `${run2.askId}.json`), '{not json');
  const why2 = getRunAsks({ root: run2.root, flow: 'job2', runId: 'run-1', catalogue: CAT }).asks.find((a) => a.askId === run2.askId).evidence.why;
  assert.ok([undefined, null, '', 'no draft on file'].includes(why2), `an archive that is not JSON shows: ${why2}`);
});

test('item 4: an old-format ask reads "an old ask that can no longer be answered; shown for the record"', async () => {
  const run = await parked('e4');
  legacy(run);
  editAsk(run, ({ askId, expiresAt, ...rest }) => rest);
  const row = getRunAsks({ root: run.root, flow: 'job2', runId: 'run-1', catalogue: CAT }).asks.find((a) => a.askId === null);
  assert.ok(row, 'the old ask is listed');
  assert.equal(row.why, 'an old ask that can no longer be answered; shown for the record');
});

test('item 4: an ask whose step cannot be told reads "The step for this ask could not be told." (all three causes)', () => {
  const say = 'The step for this ask could not be told.';
  const asks = [{ askId: 'a' }];
  assert.equal(deriveAskStepInfo(asks, [], null)[0].why, say, 'ask count does not match the paused rows');
  assert.equal(deriveAskStepInfo(asks, [{ verdict: 'paused', step: null }], null)[0].why, say, 'the paused row names no step');
  assert.equal(deriveAskStepInfo(asks, [{ verdict: 'paused', step: 'x' }], [{ emits: 'y', fromLine: 1 }])[0].why, say, 'no declared step matches');
});

/** `MM/DD HH:MM` in local time, as the Audit words show a time. @param {string} iso */
const mdhm = (iso) => { const d = new Date(iso); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const auditRows = (run) => readFileSync(path.join(run.runDir, 'audit.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

test('item 4: a NEW reopen writes "reopened by you at <MM/DD HH:MM>; deadline <MM/DD HH:MM> -> <MM/DD HH:MM>" (through the panel door)', async () => {
  const run = await parked('e6');
  expireAsk(run);
  const r = await post(run, '/api/reopen', { askId: run.askId });
  assert.equal(r.status, 200, r.text);
  const row = auditRows(run).find((x) => x.verdict === 'ask-reopened');
  assert.equal(row.gap, `reopened by you at ${mdhm(row.at)}; deadline ${mdhm(PAST)} -> ${mdhm(r.json().expiresAt)}`);
});

test('item 4: a NEW old-lock removal writes "removed by you at <MM/DD HH:MM>"', async () => {
  const run = await answered('e7a');
  writeFileSync(path.join(run.runDir, 'resume.lock'), '');
  const at = '2026-11-29T10:15:00.000Z';
  assert.equal(removeOldLock({ root: run.root, runDir: run.runDir, nowIso: at }).ok, true);
  assert.equal(auditRows(run).find((x) => x.verdict === 'lock-removed').gap, `removed by you at ${mdhm(at)}`);
});

test('item 4: a NEW stop writes "stop asked by you at <MM/DD HH:MM>" and "not honoured: the run had already ended"', async () => {
  const run = await answered('e7b');
  const send = async (...a) => { requestStop(run.runDir); return sendViaPrimitive(...a); };
  const r = await resumeRun(runArgs(run.w, run.model, { sendStep: send }));
  assert.equal(r.outcome, 'complete', r.red);
  const rows = auditRows(run);
  const asked = rows.find((x) => x.verdict === 'stop-asked');
  assert.equal(asked.gap, `stop asked by you at ${mdhm(asked.at)}`);
  assert.equal(rows.find((x) => x.verdict === 'stop-not-honoured').gap, 'not honoured: the run had already ended');
});

test('item 4: an Audit row already written stays byte-identical when a new row is appended (no stored text is reworded)', async () => {
  const run = await parked('e6old');
  expireAsk(run);
  const old = { step: 'ask', attempt: null, class: null, verdict: 'ask-reopened', gap: 'reopened by human via panel at 2026-11-01T10:00:00.000Z (ask old-1); deadline 2026-11-01T09:00:00.000Z -> 2026-11-01T11:00:00.000Z', usd: 0, spendComplete: true, wallMs: 0, model: null, modelMatch: null, strike: false, at: '2026-11-01T10:00:00.000Z', tokens: null, tools: null, refused: [] };
  const f = path.join(run.runDir, 'audit.jsonl');
  const before = `${readFileSync(f, 'utf8')}${JSON.stringify(old)}\n`;
  writeFileSync(f, before);
  assert.equal(reopenAsk({ runDir: run.runDir, askId: run.askId, by: 'human via panel' }).ok, true);
  const after2 = readFileSync(f, 'utf8');
  assert.ok(after2.startsWith(before), 'every earlier byte is unchanged');
  assert.ok(after2.length > before.length, 'the new row was appended');
});

// ---------------------------------------------------------------------------
// item 5: before the write
// ---------------------------------------------------------------------------
test('item 5: the two backstop reds after the signed stop read the signed sentences (no sha256, no send: prefix)', async () => {
  const dest = tmp('dest');
  const artifact = { text: 'x' };
  const report = { runNo: 1, now: new Date(2026, 10, 18, 12), body: 'Answer: accepted' };
  const ctx = { root: path.dirname(dest), runDir: path.join(dest, 'run'), report };
  mkdirSync(ctx.runDir, { recursive: true });
  const none = await sendViaPrimitive(`file:${dest}`, 'job', artifact, undefined, ctx);
  assert.equal(none.ok, false);
  assert.equal(none.red, 'No accepted result was recorded for this accept, so nothing was written.');
  const changed = await sendViaPrimitive(`file:${dest}`, 'job', artifact, 'f'.repeat(64), ctx);
  assert.equal(changed.ok, false);
  assert.equal(changed.red, 'The result changed after you accepted it, so nothing was written.');
});

// ---------------------------------------------------------------------------
// item 6: signed or plain, checked, unchanged (these pass before and after)
// ---------------------------------------------------------------------------
test('item 6: the signed and plain Ask words are unchanged', async () => {
  assert.equal(humanWords({ verdict: 'paused' }), 'paused for you');
  assert.equal(humanWords({ verdict: 'green' }), 'you accepted');
  assert.equal(WAITING_LABEL, 'waiting on you (parked, unanswered)');
  assert.equal(STUCK_LABEL, 'stuck — your answer is saved; the run stopped before using it');
  assert.equal(STUCK_LOCK_LABEL, 'stuck — an old resume lock is in the way');
  assert.equal(BROKEN_LABEL, 'Your saved answer could not be read.');
  assert.equal(BROKEN_ANSWER_WHY, 'Please answer again; the broken one is kept aside.');
  assert.equal(CRASHED_LABEL, 'crashed after taking your answer — start a fresh run');
  assert.ok(PAGE.includes('"Reopen for another "') && PAGE.includes('"Remove the old lock"') && PAGE.includes('time left'));
  const run = await parked('i6');
  legacy(run);
  expireAsk(run);
  const row = getRunAsks({ root: run.root, flow: 'job2', runId: 'run-1', catalogue: CAT }).asks.find((a) => a.askId === run.askId);
  assert.equal(row.reopen?.why, 'Nobody answered in time.');
  writeFileSync(path.join(run.runDir, 'answer.json'), JSON.stringify({ askId: run.askId, decision: 'accept', answeredAt: '2020-06-01T00:00:00.000Z' }));
  const late = getRunAsks({ root: run.root, flow: 'job2', runId: 'run-1', catalogue: CAT }).asks.find((a) => a.askId === run.askId);
  assert.equal(late.reopen?.why, 'Your answer came after the deadline.');
});

test('item 6: "Could not clear the late answer; nothing was reopened." is unchanged (the reopen door)', async () => {
  const run = await parked('i6b');
  expireAsk(run);
  writeFileSync(path.join(run.runDir, 'answer.json'), JSON.stringify({ askId: run.askId, decision: 'accept', answeredAt: '2020-06-01T00:00:00.000Z' }));
  const said = await readOnly(run, () => sayReopen(run));
  assert.ok(said.includes('Could not clear the late answer; nothing was reopened.'), said);
});

test('item 6: the Run door ask-wait sentence and the draft-question answer door are unchanged', async () => {
  const r = checkValues({
    allowedKeys: ['capUsd', 'destination', 'askWaits'], body: { askWaits: { 4: 'abc' } }, base: { capUsd: 0.25, destination: null, askWaits: { 4: '30m' } }, realRoot: tmp('root'), capOnly: false, floorUsd: 0, monthlyClaim: () => null,
  });
  assert.equal(r.ok, false);
  assert.deepEqual(r.refusals.map((x) => x.say), [WAIT_SENTENCE]);
  const { OPEN_QUESTION_CLI } = await import('../src/refusalwords.js');
  assert.equal(OPEN_QUESTION_CLI, 'A question the plan raised is still open. Answer it in the panel (fwdloop panel), then sign the plan it drafts after your answers. Nothing was signed.');
  assert.match(readFileSync(path.join(HERE, '..', 'src', 'authoring.js'), 'utf8'), /OPEN_QUESTION_CLI/);
});

test('item 6: the signed stop before the write and the existing readdir are unchanged', async () => {
  const { STOP_CHANGED, STOP_UNSEEN } = await import('../src/action-stop.js');
  assert.equal(STOP_CHANGED, 'This changed since you accepted it.');
  assert.equal(STOP_UNSEEN, 'You have not seen this yet.');
  assert.ok(existsSync(path.join(HERE, '..', 'src', 'panel', 'index.html')) && readdirSync(HERE).length > 0);
});
