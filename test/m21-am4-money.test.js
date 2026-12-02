// M21 am4 (signed 2026-11-29): the money words, BEFORE the build. Each am4 item 1-6 sentence has one assertion on its exact signed "after" text, through
// the real owner or door the batch file names (.claude/scratch/m21-scan/am1-batch1-money.md); item 7 sentences are asserted unchanged. Written red on purpose
// (F291): every changing row must FAIL on the code as it stood at c373eaf5 and pass on the build; every item 7 row passes on both.
// $0: fake providers and a fake model step; every scratch folder is a tracked mkdtemp.
// Must fail when: a row passes on the old code (it does not test the change); a money figure moves; an unknown cost reads $0 or any word other than
// `cost unknown` (the CLI `cost: unknown` line aside); an item 7 sentence changes; a recorded outcome code changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mkdirSync, readFileSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { fnSrc } from '../scripts/panel-fixtures/fn-src.mjs';
import { endedWords, scheduleBlockWords } from '../src/summary-words.js';
import { loadCatalogue } from '../src/catalogue.js';
import { writeFlow } from '../src/flow.js';
import {
  runFlow, continueRun, resumeRun, makeParkingAskStep,
} from '../src/runner.js';
import { answerAsk } from '../src/ask.js';
import { sendViaPrimitive } from '../src/send.js';
import { valuesHash, writeRunValues } from '../src/runvalues.js';
import { lookAtShape } from '../src/shapelook.js';
import { draft } from '../src/drafter.js';
import { buildReadout } from '../src/authoring.js';
import { describeChange } from '../src/signed-diff.js';
import { checkFactWords } from '../src/factwords.js';
import { writeSetup } from '../src/setup.js';
import { monthlyRefusalText, monthlyNote } from '../src/monthly.js';
import { potSplit } from '../src/draftspend.js';
import {
  costDisplay, deriveAuditGroups, summarizeSpendRows, getDraftBlock, computeGlyph,
} from '../src/panel/data.js';
import { createTriggerDoor, readOutcomes } from '../src/panel/authortrigger.js';
import { createScheduler } from '../src/panel/scheduler.js';
import { RATES, MODEL, fakeProvider, toolReply, validArgs, job2Fixture } from './drafter-fixture.mjs';
import {
  world, killChildrenAfter, until, FAKE_DRAFT, FAKE_STEP,
} from './m4e-world.mjs';
import { greenWorld, setTrigger } from './m9-trigger-world.mjs';
import { capText, durationText } from '../src/timewords.js';
import { SAY_SRC } from './page-words.mjs';

killChildrenAfter();

const HERE = path.dirname(new URL(import.meta.url).pathname);
const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
const PAGE = readFileSync(path.join(HERE, '..', 'src', 'panel', 'index.html'), 'utf8');
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const CAT = loadCatalogue().primitives;
const tmp = (p) => mkdtempSync(path.join(tmpdir(), `fwdloop-m21am4-${p}-`));

// ---------------------------------------------------------------------------
// the page: the page's REAL functions, cut out of src/panel/index.html (scripts/panel-fixtures/fn-src.mjs) and run in a vm; no browser needed for these rows
// ---------------------------------------------------------------------------
/** The page functions `names` (with their indent) in one context, plus a free-name scope: any name the page defines elsewhere is a quiet stub, `document` records what is set. */
function pageCtx(cuts) {
  const els = {};
  const stub = () => new Proxy(function stubFn() { return stub(); }, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub() });
  const document = { getElementById: (id) => (els[id] ??= { style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, appendChild() {}, querySelector: () => null }) };
  const scope = new Proxy({ document }, { get: (t, k) => (typeof k !== 'string' ? undefined : (k in t ? t[k] : stub())), has: (t, k) => typeof k === 'string' && !(k in globalThis) && !['detail', 'st', 'r', 'n', 'm', 'atLeast', 'spendComplete', 'need', 'g', 'arguments'].includes(k) });
  const src = cuts.map(([n, ind]) => fnSrc(PAGE, n, ind)).join('\n');
  return { els, scope, src };
}
const pageFn = (name, deps = []) => {
  const { scope, src } = pageCtx([['escapeXml', '  '], ['duration', '  '], ...deps, [name, '  ']]);
  return new Function('scope', `with (scope) { ${SAY_SRC}${src}\nreturn ${name}; }`)(scope);
};

// ---------------------------------------------------------------------------
// item 1: "Nothing spent." is the one tail
// ---------------------------------------------------------------------------
test('item 1: the Run tab ENDED line of a skipped, pre-run-check and refused run ends "Nothing spent."', () => {
  const base = { line: null, destination: null, canResume: false };
  assert.equal(endedWords({ ...base, outcome: 'skipped', skipReason: 'closed' }).reason, 'Skipped: closed. Nothing spent.');
  assert.equal(endedWords({ ...base, outcome: 'preflight-red' }).reason, 'It did not start: the job could not pass its pre-run checks. Nothing spent.');
  assert.equal(endedWords({ ...base, outcome: 'refused' }).reason, 'It did not start: the run was refused. Nothing spent.');
});

test('item 1: the New job card model pick refusals (the Draft door) end "Nothing spent."', async () => {
  const w = await world();
  const refused = async (card) => (await w.post('/api/author/draft', card)).json().refusals.filter((x) => x.field === 'model').map((x) => x.say);
  assert.deepEqual(await refused(w.card({ provider: '', model: '' })), ['Pick a model. Nothing spent.']);
  assert.deepEqual(await refused(w.card({ provider: 'OTHER_KEY' })), ['OTHER_KEY is not set up: put its key in your keys file and type its Base URL in Settings > Providers. Nothing spent.']);
  assert.deepEqual(await refused(w.card({ model: 'not-ticked' })), ['Tick not-ticked in Settings > Providers with both prices first. Nothing spent.']);
});

test('item 1: nothing ticked ("Tick a model in Settings > Providers.") ends "Nothing spent."', async () => {
  const w = await world();
  const { updateConfig } = await import('../src/config.js');
  updateConfig({ models: { DEEPSEEK_API_KEY: [{ model: 'fake-ticked', use: false }] } }, { home: w.home });
  const r = await w.post('/api/author/draft', w.card({ provider: '', model: '' }));
  assert.deepEqual(r.json().refusals.filter((x) => x.field === 'model').map((x) => x.say), ['Tick a model in Settings > Providers. Nothing spent.']);
});

test('item 1: "nothing needs drafting" ends "Nothing spent."', async () => {
  const w = await world();
  const { flow } = await w.signedFlow();
  w.seedPassed(flow);
  const r = await w.post('/api/author/draft', { ...w.card({ flowName: flow }), reuseOf: { flow, fromRun: 'seed-pass' } });
  assert.equal(r.status, 409, r.text);
  assert.equal(r.json().say, 'No job field changed, so nothing needs drafting. Use Run or Sign & run. Nothing spent.');
});

test('item 1: "The draft could not be started" ends "Nothing spent." (a child that cannot be spawned)', async () => {
  // a NUL byte in a key value makes node refuse the spawn: the door's own spawn-failure path, with the real error code
  const w = await world({ authorOpts: { loadEnv: () => ({ ok: true, env: { PATH: process.env.PATH, BAD: 'a\0b' }, refusal: null, keyNames: ['DEEPSEEK_API_KEY'] }) } });
  const r = await w.post('/api/author/draft', w.card());
  assert.equal(r.status, 500, r.text);
  assert.match(r.json().say, /^The draft could not be started \([A-Z_]+\)\. Nothing spent\.$/);
});

// ---------------------------------------------------------------------------
// item 2: monthly limit, price and spend-record refusals
// ---------------------------------------------------------------------------
const MONTHLY_PROBLEM = 'The monthly limit is unreadable';
const MONTHLY_SAY = `${MONTHLY_PROBLEM} — refusing rather than guess the monthly limit. Nothing spent.`;

test('item 2: a scheduled start that cannot read the monthly limit is refused with the one sentence', async () => {
  const clock = { t: new Date(2026, 9, 13, 8).getTime() };
  const g = await greenWorld({ authorOpts: { now: () => clock.t }, scheduler: { intervalMs: 0 } });
  const inbox = path.join(g.w.work, 'inbox'); mkdirSync(inbox);
  assert.equal((await setTrigger(g.w, { kind: 'new-file', role: 'jd', folder: inbox })).status, 200);
  const slot = JSON.parse(readFileSync(path.join(g.flowDir, 'model.json'), 'utf8')).slot;
  const door = createTriggerDoor({
    root: g.w.root,
    flowsDoor: { editBlock: () => null, scheduleBusy: () => null, lastSourcesOf: () => ({ sources: { resume: path.join(g.w.inDir, 'resume.md'), jd: path.join(g.w.inDir, 'jd.md') } }) },
    starter: { canStart: () => null, start: () => ({ status: 202, body: { ok: true, runId: 'run-9', startId: 's' } }) },
    loadEnv: () => ({ ok: true, env: {}, keyNames: [slot] }),
    monthlyClaim: () => ({ problem: MONTHLY_PROBLEM }),
    modelRefusal: () => [],
    now: () => clock.t,
  });
  const sched = createScheduler({ door, now: () => clock.t, intervalMs: 0 });
  writeFileSync(path.join(inbox, 'd.md'), '# jd\n');
  for (let i = 0; i < 12; i++) sched.tick();
  assert.deepEqual(readOutcomes(g.flowDir).map((r) => [r.outcome, r.why]), [['refused', MONTHLY_SAY]]);
});

const cli = (args, env) => spawnSync(process.execPath, [BIN, ...args], { env, encoding: 'utf8', timeout: 60_000 });
const cliHome = (config) => {
  const home = path.join(tmp('cfg'), 'fwdloop');
  mkdirSync(home, { recursive: true, mode: 0o700 });
  if (config !== undefined) writeFileSync(path.join(home, 'config.json'), config);
  return home;
};
const cliEnv = (home, extra = {}) => ({ PATH: process.env.PATH ?? '', NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: home, FWDLOOP_TEST_MODEL_STEP: FAKE_STEP, FWDLOOP_TEST_DRAFT_PROVIDER: FAKE_DRAFT, ...extra });
function draftArgs() {
  const work = tmp('draft');
  const prose = path.join(work, 'prose.txt');
  writeFileSync(prose, job2Fixture().prose);
  return ['draft', prose, '--out', path.join(work, 'd'), '--root', path.join(work, 'flows'), '--name', 'x'];
}

test('item 2: the CLI start with an unreadable monthly limit says the one sentence, not "refusing to start"', () => {
  const r = cli(draftArgs(), cliEnv(cliHome('{not json')));
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, / — refusing rather than guess the monthly limit\. Nothing spent\./);
  assert.doesNotMatch(r.stderr, /refusing to start rather than guess/);
});

test('item 2: no price to hold (draft) reads "Tick a model in Settings > Providers with both prices first."', async () => {
  const fx = job2Fixture();
  const r = await draft({ proseText: fx.prose, provider: fakeProvider([toolReply(validArgs())]), rates: null, modelId: MODEL });
  assert.equal(r.ok, false);
  assert.deepEqual(r.reds, ['Tick a model in Settings > Providers with both prices first.']);
});

test('item 2: the run\'s spend cannot be recorded at start (the hold cannot be written)', () => {
  const home = cliHome();
  mkdirSync(path.join(home, 'runs.jsonl')); // a folder where the record file must be: the append fails
  const r = cli(draftArgs(), cliEnv(home));
  assert.notEqual(r.status, 0);
  assert.ok(r.stderr.includes("This run's spend could not be recorded, so it did not start. Nothing spent."), r.stderr);
});

/** A signed job #2 flow in a scratch root (copied from test/m4e-am4-resume.test.js `mk`: that file runs its tests on import, so its helper cannot be imported). */
function mkRun(tag, cap) {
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
    let emits; let text;
    if (ctx.goal.includes('resume .docx')) { emits = 'resume-text'; text = 'resume text'; } else if (ctx.goal.includes('job description markdown')) { emits = 'jd-text'; text = 'jd text'; } else {
      emits = 'resume-summary';
      text = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';
    }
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
const SPEND_RECORD_SAY = "This run's spend record cannot be read, so it will not be resumed. Nothing spent.";

test('item 2 + 3: a run stopped by the money cap says its reason in plain words (K1); Continue with a cap not above what is spent says the Resume sentence (M5)', async () => {
  const w = mkRun('cap', '0.0105');
  const model = stepFn();
  const r1 = await runFlow({ ...runArgs(w, model, { askStep: makeParkingAskStep() }), sources: w.sources });
  assert.equal(r1.outcome, 'cap-halt', 'the recorded outcome code does not change');
  assert.match(r1.red, /^capped — money cap: step ".+" try 1 could not fit under the cap \(\$0\.0105; \$0\.001 spent so far\)$/);
  signCap(w, 1, 0.001); // exactly what is spent
  const r = await continueRun(runArgs(w, model));
  assert.equal(r.outcome, 'refused');
  assert.equal(r.red.replace(/^continue: /, ''), 'The cap must be above what is already spent (at least $0.01).');
});

test('item 2: a spend record that cannot be read on Continue refuses with the one sentence (M4)', async () => {
  const w = mkRun('books-c', '0.0105');
  const model = stepFn();
  const r1 = await runFlow({ ...runArgs(w, model, { askStep: makeParkingAskStep() }), sources: w.sources });
  assert.equal(r1.outcome, 'cap-halt');
  const f = path.join(w.runDir, 'audit.jsonl');
  const lines = readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  lines[0].usd = 'lots';
  writeFileSync(f, `${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
  signCap(w, 1, 0.25);
  const r = await continueRun(runArgs(w, model));
  assert.equal(r.outcome, 'refused');
  assert.equal(r.red.replace(/^continue: /, ''), SPEND_RECORD_SAY);
});

test('item 2: a spend record that cannot be read on Resume (a non-number spent; a spent below its own audit sum) refuses with the one sentence (M4)', async () => {
  for (const [tag, edit] of [['nan', (s) => ({ ...s, spent: 'not-a-number' })], ['low', (s) => ({ ...s, spent: s.spent / 2 })]]) {
    const w = mkRun(`books-r-${tag}`, '0.25');
    const model = stepFn();
    const parked = await runFlow({ ...runArgs(w, model, { askStep: makeParkingAskStep() }), sources: w.sources });
    assert.equal(parked.outcome, 'paused', parked.red);
    assert.equal(answerAsk({ runDir: parked.runDir, askId: parked.askId, decision: 'accept' }).ok, true);
    const sp = path.join(parked.runDir, 'state.json');
    writeFileSync(sp, JSON.stringify(edit(JSON.parse(readFileSync(sp, 'utf8')))));
    // eslint-disable-next-line no-await-in-loop
    const r = await resumeRun(runArgs(w, model));
    assert.equal(r.outcome, 'refused', tag);
    assert.equal(r.red.replace(/^resume: /, ''), SPEND_RECORD_SAY, tag);
  }
});

test('item 2: the Resume box says "This run\'s spend record cannot be read. Nothing was signed."', async () => {
  const w = await world({ limit: 5 });
  const { flowDir } = await w.signedFlow({ capUsd: '0.05' });
  const start = (await w.post('/api/author/run', { flow: 'job2', inputs: w.inputs(), runId: 'r1' })).json();
  assert.equal(start.ok, true);
  const detail = await until(async () => { const d = (await w.get('/api/runs/job2/r1')).json(); return d?.glyph === '[■]' ? d : null; });
  assert.equal(detail.outcome, 'cap-halt');
  const f = path.join(flowDir, 'runs', 'r1', 'audit.jsonl');
  const rows = readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  rows[0].usd = 'lots';
  writeFileSync(f, `${rows.map((l) => JSON.stringify(l)).join('\n')}\n`);
  const r = await w.post('/api/author/resume-prepare', { flow: 'job2', runId: 'r1', capUsd: '0.25' });
  assert.equal(r.status, 409, r.text);
  assert.equal(r.json().say, "This run's spend record cannot be read. Nothing was signed.");
});

test('item 2: a bad monthly limit in Settings reads the one sentence in both places', async () => {
  const w = await world();
  const say = 'The monthly limit must be a number above 0, or empty for no limit. Nothing was saved.';
  assert.equal((await w.post('/api/settings/money', {})).json().say, say, 'no limit field sent');
  assert.equal((await w.post('/api/settings/money', { monthlyLimitUsd: 0 })).json().say, say, 'a limit of 0');
});

test('item 2: the AI\'s shape look not made for lack of money says "the money for this draft was used up" (no "ceiling")', async () => {
  const r = await lookAtShape({
    texts: { a: 'x' }, jobLines: [{ n: 1, text: 'list it' }], lineNums: [1], ceilingUsd: 0.25, callModel: async () => ({ budget: true }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.reason, "the AI's look at the shape of the answer was not made: the money for this draft was used up");
});

// ---------------------------------------------------------------------------
// item 3: the SCHEDULE line shows the Runs-list word
// ---------------------------------------------------------------------------
test('item 3: the Run tab SCHEDULE line shows capped / passed, not the raw outcome code', () => {
  const f = (outcome) => scheduleBlockWords({
    trigger: { kind: 'daily', hour: 8, minute: 15 }, last: { at: new Date(2026, 9, 15, 8, 15).toISOString(), runId: 'run-3', outcome, catchUp: false }, nextSlotMs: null, armed: false, problem: null,
  }).line2;
  assert.match(f('cap-halt'), / · run-3 · capped · /);
  assert.match(f('complete'), / · run-3 · passed · /);
  assert.doesNotMatch(f('cap-halt'), /cap-halt/);
});

// ---------------------------------------------------------------------------
// item 4: cost words, one formatter
// ---------------------------------------------------------------------------
test('item 4: the sign-page readout reads "cost unknown" and "at least $X", never UNKNOWN / "(incomplete: ...)"', () => {
  const line = (costUsd, spendComplete) => buildReadout({
    declaration: { steps: [{ fromLine: 1, goal: 'read it', primitives: ['read'], reads: ['a'], emits: 'x', close: { class: 'hitl' } }], inputFacts: {} },
    arbiter: { capUsd: 5, sources: [{ role: 'a', path: '/x' }], asks: [], sends: [] },
    lines: [{ n: 1, text: 'read it,', guardrail: null }],
    name: 'f', modelId: 'm', costUsd, rounds: 2, spendComplete, root: '/r',
  }).split('\n').find((l) => l.startsWith('Drafted by:'));
  assert.match(line(null, false), /, cost unknown$/);
  assert.equal(line(0.0123, false), 'Drafted by: m in 2 round(s), cost at least $0.0123');
  assert.equal(line(0.0123, true), 'Drafted by: m in 2 round(s), cost $0.0123');
});

const drawLine = (r) => r.stdout.split('\n').find((l) => l.startsWith('draft dir:'));

test('item 4: the CLI draft line reads "cost: unknown" when no round was priced', () => {
  const r = cli(draftArgs(), cliEnv(cliHome('{"monthlyLimitUsd": 5}'), { FWDLOOP_TEST_DRAFT_PROVIDER: path.join(HERE, 'fixtures', 'm21-am4-unpriced-provider.mjs') }));
  const out = drawLine(r);
  assert.ok(out, `${r.stdout}\n${r.stderr}`);
  assert.match(out, /  cost: unknown$/);
});

test('item 4: the CLI draft line reads "cost: at least $X" for a floor (no "(incomplete: ...)")', () => {
  const r = cli(draftArgs(), cliEnv(cliHome('{"monthlyLimitUsd": 5}'), { FWDLOOP_TEST_DRAFT_MODE: 'timeout' }));
  const out = drawLine(r);
  assert.ok(out, `${r.stdout}\n${r.stderr}`);
  assert.match(out, /  cost: at least \$0\.\d{4}$/);
});

test('item 4: the server cost words say "cost unknown" for no number (costDisplay), and "at least $X" / "$X" stay', () => {
  const cd = costDisplay(null, true);
  assert.deepEqual(cd, { ok: false, why: 'cost unknown' });
  assert.equal(costDisplay(0.1234, false).display, 'at least $0.1234');
  assert.equal(costDisplay(0.1234, true).display, '$0.1234');
});

test('item 4: an Audit step with no priced row says "cost unknown" in its header', () => {
  const g = deriveAuditGroups([{ step: 's', attempt: 1, class: null, verdict: 'green', usd: null, wallMs: 5 }])[0];
  assert.equal(g.costWhy, 'cost unknown');
});

test('item 4: no number reads "no model round has been priced yet" (Summary) and "no priced spend yet" (Runs card) and the page keeps no copy', () => {
  assert.deepEqual(summarizeSpendRows([]), { empty: true, why: 'no model round has been priced yet' });
  assert.equal(PAGE.includes('spend.jsonl rows'), false, 'the page keeps no sentence naming a file');
});

test('item 4: the page says "cost unknown" for the Audit cost cell (money) and the Runs card (runSpendText)', () => {
  const money = pageFn('money');
  assert.equal(money(undefined, true), 'cost unknown');
  assert.equal(money(0.0123, false), 'at least $0.0123');
  assert.equal(money(0.0123, true), '$0.0123');
  const runSpendText = pageFn('runSpendText');
  assert.equal(runSpendText({}), 'cost unknown');
  assert.equal(runSpendText({ spend: '$0.0100' }), '$0.0100');
});

test('item 4: the page says "cost unknown" on the Needs you / Running now card', () => {
  const html = pageFn('rlJumpCardHtml')({ flow: 'f', runId: 'run-1', startedAt: '2026-10-01T09:00:00Z' }, false);
  assert.match(String(html), /cost unknown/);
});

test('item 4: the Run header says "cost unknown" for a run with no spend', () => {
  const { els, scope, src } = pageCtx([['escapeXml', '  '], ['duration', '  '], ['renderRun', '  ']]);
  const renderRun = new Function('scope', `with (scope) { ${SAY_SRC}${src}\nreturn renderRun; }`)(scope);
  try { renderRun({ flow: 'f', runId: 'run-1', glyph: '[✗]', tone: 'red', capUsd: 5, capText: capText(5), spend: null, wallMs: 1000, durationText: durationText(1000), finished: true }); } catch { /* the rest of the paint is not under test */ }
  assert.match(els['run-counters'].innerHTML, /^cost unknown of \$5\.00 cap &middot; took /);
});

test('item 4: the Tickets grid says "spent cost unknown"', () => {
  const html = pageFn('tgStatsHTML')({ counts: { wait: 0, stop: 0, done: 1, skip: 0 }, spent: null });
  assert.match(String(html), /spent <b>cost unknown<\/b>/);
});

test('item 4: Settings reads "at least $X" and "at least N min" (no "≥") and "cost unknown" for no number', () => {
  const fmtUsd = pageFn('fmtUsd');
  const fmtMinutes = pageFn('fmtMinutes');
  assert.equal(fmtUsd(0.1234, true), 'at least $0.1234');
  assert.equal(fmtUsd(0.1234, false), '$0.1234');
  assert.equal(fmtUsd(null, false), 'cost unknown');
  assert.equal(fmtMinutes(12, true), 'at least 12 min');
});

// ---------------------------------------------------------------------------
// item 5: cap figures with two decimals
// ---------------------------------------------------------------------------
test('item 5: the sign-page readout reads the cap as $5.00', () => {
  const out = buildReadout({
    declaration: { steps: [{ fromLine: 1, goal: 'read it', primitives: ['read'], reads: ['a'], emits: 'x', close: { class: 'hitl' } }], inputFacts: {} },
    arbiter: { capUsd: 5, sources: [{ role: 'a', path: '/x' }], asks: [], sends: [] },
    lines: [{ n: 1, text: 'read it,', guardrail: null }],
    name: 'f', modelId: 'm', costUsd: 0.01, rounds: 1, spendComplete: true, root: '/r',
  });
  assert.ok(out.split('\n').includes('Cap per run (signed by you in the prose): $5.00'));
});

test('item 5: "the cap changed" reads $5.00 to $8.00', () => {
  const prose = fixture('job2-with-sources.signed.txt');
  const decl = fixture('job2.m1.declaration.json');
  const diff = describeChange({ oldProse: prose.replace('cap $0.25', 'cap $5'), newProse: prose.replace('cap $0.25', 'cap $8'), oldDecl: decl, newDecl: decl });
  assert.ok(diff.includes('the cap changed (from $5.00 to $8.00)'), JSON.stringify(diff));
});

test('item 5: the Audit Draft card row reads "cap $5.00" for a cap typed as 5', () => {
  const root = tmp('setup');
  const sessionDir = path.join(root, 'session');
  const planDir = path.join(sessionDir, 'draft');
  mkdirSync(planDir, { recursive: true });
  writeFileSync(path.join(sessionDir, 'card.json'), JSON.stringify({ job: 'x', flowName: 'f', capUsd: '5' }));
  writeFileSync(path.join(planDir, 'questions.json'), JSON.stringify({ questions: [] }));
  const flowDir = path.join(root, 'flow');
  mkdirSync(flowDir);
  const w = writeSetup({ flowDir, sessionDir, planDir, hash: 'h'.repeat(64), signedBy: 't', signedAt: '2026-11-11T11:00:00.000Z' });
  assert.equal(w.ok, true, JSON.stringify(w));
  const card = getDraftBlock(flowDir, flowDir).rows.find((r) => r.action === 'card (you)');
  assert.ok(card, 'the card row');
  assert.match(card.gap, /^flow f · cap \$5\.00 · /);
});

// ---------------------------------------------------------------------------
// item 6: the fact-form refusal ends "Nothing was signed."
// ---------------------------------------------------------------------------
test('item 6: the fact-form refusal ends "Nothing was signed."', () => {
  const kept = {
    dropped: new Map(), words: new Set(), labels: new Set(['price']), forms: [{ labels: new Set(['price']), lang: 'de' }],
  };
  const reds = checkFactWords({
    part: { source: 'p', facts: [{ name: 'price', anchor: 'price', shape: 'number', lang: 'en' }] }, text: 'price: 5', line: 3, kept,
  }).filter((x) => x.code === 'rubric-fact-form-unsigned');
  assert.equal(reds.length, 1);
  assert.equal(reds[0].detail, 'line 3: the fact "price" must sign lang "de", as the page look found. Nothing was signed.');
});

// ---------------------------------------------------------------------------
// item 7: signed, checked, unchanged (these pass before and after)
// ---------------------------------------------------------------------------
test('item 7: the signed money sentences are unchanged', () => {
  assert.equal(potSplit(1, { usd: 0.0123, notPriced: 2 }).line, 'Cap $1.00 · drafting spent at most $0.0123 (2 rounds not priced) · this run up to $0.9877');
  const room = { limitUsd: 0.1, leftUsd: 0.05, heldUsd: 0, heldRuns: 0, needUsd: 0.25, atLeast: false };
  assert.match(monthlyRefusalText(room), /^Max \$0\.05 left this month \(monthly limit \$0\.10\); this needs \$0\.25\./);
  assert.deepEqual(monthlyNote({ ok: false, holdId: '', room }), { text: 'needs $0.25 ($0.05 left monthly)', red: true });
  assert.equal(monthlyNote({ ok: true, holdId: '', room }).text, '$0.05 left monthly');
  assert.equal(computeGlyph({ historyRow: { outcome: 'cap-halt' }, resumable: true }).label, 'capped — money cap; raise it and Resume');
});

test('item 4: the Runs card line for a run with no history row and no priced spend reads "no priced spend yet"', async () => {
  const w = mkRun('list', '0.25');
  mkdirSync(w.runDir, { recursive: true });
  const { listRuns } = await import('../src/panel/data.js');
  const row = listRuns({ root: w.root, catalogue: CAT, resumeAttempt: () => null, startingRun: () => false }).find((r) => r.runId === 'run-1');
  assert.ok(row, 'the run is listed');
  assert.equal(row.spend, null);
  assert.equal(row.spendWhy, 'no priced spend yet');
});
