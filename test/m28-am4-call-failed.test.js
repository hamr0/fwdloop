// M28 amendment 4: a failed AI call says so, and never blames the job. Six causes (refused connection, wrong address, dropped reply, provider error, cut-off reply,
// no answer in time), a draft and a run for each, through the real provider against local addresses only ($0, no key that is a key).
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { spawn } from 'node:child_process';
import http from 'node:http';
import {
  existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { writeFlow } from '../src/flow.js';
import { loadCatalogue } from '../src/catalogue.js';
import { readAudit, readHistory } from '../src/books.js';
import { runFlow, continueRun, requestStop, makeParkingAskStep } from '../src/runner.js';
import { sendViaPrimitive } from '../src/send.js';
import { valuesHash, writeRunValues } from '../src/runvalues.js';
import { getRunDetail } from '../src/panel/data.js';
import {
  killChildrenAfter, tickedConfig, until, untilDraft, world,
} from './m4e-world.mjs';
import { childGone } from './m19-s9-world.mjs';

killChildrenAfter();

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
const CAT = loadCatalogue().primitives;
const DEADLINE_DRAFT = path.join(HERE, 'fixtures', 'm28-am4-deadline-draft.mjs');
const DEADLINE_STEP = path.join(HERE, 'fixtures', 'm28-am4-deadline-step.mjs');
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';

const HEAD = 'The AI call failed before a usable plan came back. Nothing was signed and nothing was sent.';
const LAST = {
  first: 'What to do: draft again. This draft is kept on disk and is never reused.',
  answers: 'What to do: draft again. Your answers are kept in the card. Nothing can be signed until a plan is green.',
  revise: 'What to do: draft again. Your edits are kept. Nothing can be signed until a plan is green.',
};
const OLD_WORDS = /did not pass the checks|model's provider|model provider|checks kept failing|used up its tries/;

// ---- one local server, one behaviour per path ----
const seen = { mixed: 0 };
const reply = (res, message, finish) => {
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ choices: [{ finish_reason: finish, message }], model: 'fake-ticked', usage: { prompt_tokens: 100, completion_tokens: 20 } }));
};
const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => { raw += c; });
  req.on('end', () => {
    const kind = req.url.split('/')[1];
    const fail = () => { res.writeHead(500, { 'content-type': 'application/json' }); res.end('{"error":{"message":"upstream exploded (fake)"}}'); };
    if (kind === 'drop') return req.socket.destroy();
    if (kind === 'e500') return fail();
    if (kind === 'half') { res.writeHead(200, { 'content-type': 'application/json', 'content-length': '999' }); res.write('{"cho'); return setTimeout(() => req.socket.destroy(), 50); }
    if (kind === 'hang') return undefined;
    if (kind === 'cut') return reply(res, { content: '' }, 'length');
    // mixed: the first try saves a text that fails its checks (and ends its own turn); every later try is a provider error
    const asked = JSON.parse(raw);
    if (asked.messages.some((m) => m.role === 'tool')) return reply(res, { content: 'done' }, 'stop');
    seen.mixed += 1;
    if (seen.mixed > 1) return fail();
    return reply(res, { content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'emit_artifact', arguments: JSON.stringify({ text: 'too short, no headings', done: true }) } }] }, 'tool_calls');
  });
});
let port = 0;
let deadPort = 0;
const listening = new Promise((resolve) => {
  const gone = http.createServer().listen(0, '127.0.0.1', () => {
    deadPort = gone.address().port;
    gone.close(() => server.listen(0, '127.0.0.1', () => { port = server.address().port; resolve(); }));
  });
});
await listening; // before any test: a server that starts listening after the close hook ran would keep the process alive
after(() => { server.closeAllConnections(); server.close(); });

const baseUrlOf = (cause) => (cause === 'refused' ? `http://127.0.0.1:${deadPort}/v1` : cause === 'nohost' ? 'http://no-such-host.invalid/v1' : `http://127.0.0.1:${port}/${cause}/v1`);
const configFor = (cause, extra = {}) => {
  const c = tickedConfig(extra);
  c.providers.DEEPSEEK_API_KEY.baseUrl = baseUrlOf(cause === 'timeout' ? 'hang' : cause);
  return JSON.stringify(c);
};
const CAUSES = ['refused', 'nohost', 'drop', 'e500', 'half', 'timeout'];

// ---- drafting ----
/** A world whose drafts call the real provider (no test double), pointed at `cause`. */
async function draftWorld(cause) {
  const w = await world({ limit: 5, extraEnv: { FWDLOOP_TEST_DRAFT_PROVIDER: cause === 'timeout' ? DEADLINE_DRAFT : '' } });
  writeFileSync(path.join(w.home, 'config.json'), configFor(cause, { monthlyLimitUsd: 5 }));
  return w;
}
/** The settled card, once the draft child has exited too: it writes its result first, and a Revise in that gap is refused as `draft-live`. */
const ended = async (w, id) => {
  const j = await untilDraft(w.dir, id, async () => { const s = (await w.get(`/api/author/${id}`)).json(); return ['green', 'red', 'stopped', 'questions-open'].includes(s?.phase) ? s : null; });
  await childGone(w, id);
  return j;
};
const planLines = (j) => [...(j.stepList ?? []), ...(j.revises ?? []).flatMap((r) => r.lines ?? [])];
function assertCardSays(j, after_, label) {
  assert.equal(j.phase, 'red', `${label}: ${JSON.stringify(j)}`);
  const lines = String(j.say).split('\n');
  assert.equal(lines.length, 3, `${label}: ${j.say}`);
  assert.equal(lines[0], HEAD, label);
  assert.equal(lines[2], LAST[after_], label);
  assert.ok(lines[1].startsWith('What it said: ') && lines[1].length > 'What it said: '.length + 3, `${label}: the error is kept: ${lines[1]}`);
  assert.ok(typeof j.callError === 'string' && lines[1].endsWith(j.callError.replace(/\s*[\r\n]\s*/g, ' ')), label);
}

for (const cause of CAUSES) {
  test(`a first draft, ${cause}: the card says the AI call failed in three lines, and the step list names the call, not a failed plan check`, async () => {
    const w = await draftWorld(cause);
    const r = await w.post('/api/author/draft', w.card());
    assert.equal(r.status, 202, r.text);
    const j = await ended(w, r.json().draftId);
    assertCardSays(j, 'first', cause);
    if (cause === 'e500') assert.match(j.say, /upstream exploded/);
    const labels = planLines(j).map((l) => l.label).join('\n');
    assert.match(labels, /The AI call failed: /, labels);
    assert.doesNotMatch(labels, /plan checks|model's provider/, labels);
    assert.doesNotMatch(j.say, OLD_WORDS);
  });
}

test('a CSV job (its look at the sheet fails) reads the same three lines', async () => {
  const w = await draftWorld('refused');
  writeFileSync(path.join(w.inDir, 'sales.csv'), 'Name,Amount\na,1\n');
  const r = await w.post('/api/author/draft', w.card({ job: 'Read my sales\n~the total of Amount is shown\nWrite it out', inputs: `sales: ${path.join(w.inDir, 'sales.csv')}` }));
  assert.equal(r.status, 202, r.text);
  assertCardSays(await ended(w, r.json().draftId), 'first', 'csv');
});

/** A draft made with the test double (so it can ask or go green), then the next draft of it calls a dead provider. */
async function doubleThenDead(job) {
  const w = await world({ limit: 5 });
  const id = (await w.post('/api/author/draft', w.card(job === undefined ? {} : { job }))).json().draftId;
  const first = await ended(w, id);
  w.env.FWDLOOP_TEST_DRAFT_PROVIDER = '';
  writeFileSync(path.join(w.home, 'config.json'), configFor('e500', { monthlyLimitUsd: 5 }));
  return { w, id, first };
}
async function answered() {
  const { w, id, first } = await doubleThenDead(`${(await import('./m4e-box-fixture.mjs')).BOX_JOB}\nQMARK`);
  assert.equal(first.phase, 'questions-open', JSON.stringify(first));
  for (let k = first.openK; k <= first.total; k += 1) {
    const r = await w.post(`/api/author/${id}/answer`, { k, answer: 'the resume file', choice: 'rule' }); // eslint-disable-line no-await-in-loop
    assert.equal(r.status < 300, true, r.text);
  }
  const j = await ended(w, id);
  return { w, id, j };
}
async function revised() {
  const { w, id, first } = await doubleThenDead();
  assert.equal(first.phase, 'green', JSON.stringify(first));
  const { JOB } = await import('./m4e-world.mjs');
  const r = await w.post(`/api/author/${id}/revise`, w.card({ job: JOB.replace('Read my resume,', 'Read my resume EDIT,') }));
  assert.equal(r.status < 300, true, r.text);
  const j = await ended(w, id);
  return { w, id, j };
}

test('a redraft after your answers and a Revise add their own last line; a failed Revise still uses one of the 2 revises', async () => {
  assertCardSays((await answered()).j, 'answers', 'answers');
  const { j } = await revised();
  assertCardSays(j, 'revise', 'revise');
  assert.equal(j.revisesLeft, 1);
});

test('a plan the checker refused still says the plan did not pass (item 6)', async () => {
  const w = await world({ limit: 5, mode: 'bad' });
  const r = await w.post('/api/author/draft', w.card());
  const j = await ended(w, r.json().draftId);
  assert.equal(j.phase, 'red');
  assert.match(j.say, /^The plan the AI drafted did not pass the checks\./);
  assert.equal(j.callError, undefined);
});

test('a draft answer cut off at its length limit does not get the AI-call words (item 6)', async () => {
  const w = await draftWorld('cut');
  const r = await w.post('/api/author/draft', w.card());
  const j = await ended(w, r.json().draftId);
  assert.doesNotMatch(String(j.say), /The AI call failed/);
  assert.equal(j.callError, undefined);
});

const spill = (chrome) => chrome.ev(`(function(){var e=document.getElementById('chat-card-error');var r=e.getBoundingClientRect();var lh=parseFloat(getComputedStyle(e).lineHeight)||16;
  return {page:document.documentElement.scrollWidth-document.documentElement.clientWidth,box:e.scrollWidth-e.clientWidth,right:r.right,vw:innerWidth,rows:e.innerText.split("\\n").length}})()`);
async function onPage(w, button, last, label) {
  const chrome = await launchChrome();
  if (!chrome) return false;
  try {
    for (const width of [1280, 390, 320]) {
      await chrome.open(`http://127.0.0.1:${w.h.port}/`, width); // eslint-disable-line no-await-in-loop
      assert.ok(await chrome.waitFor('(document.getElementById("chat-card-error").innerText || "").indexOf("The AI call failed") !== -1', 30000), `${label} ${width}`);
      assert.ok(await chrome.waitFor(`document.getElementById("chat-main-btn").textContent === ${JSON.stringify(button)}`), `${label} ${width}: ${await chrome.ev('document.getElementById("chat-main-btn").textContent')}`);
      const text = await chrome.ev('document.getElementById("chat-card-error").innerText');
      assert.equal(text.split('\n').length, 3, `${label} ${width}: ${text}`);
      assert.equal(text.split('\n')[2], last, `${label} ${width}`);
      const s = await spill(chrome); // eslint-disable-line no-await-in-loop
      assert.ok(s.page <= 0 && s.box <= 0 && s.right <= s.vw, `${label} ${width}: ${JSON.stringify(s)}`);
    }
  } finally { chrome.close(); }
  return true;
}

test('page at 1280, 390 and 320: three lines, one per line, no spill; the button reads Draft again after a first draft and Draft after answers and a Revise', { skip: SKIP && 'no browser' }, async (t) => {
  const first = await draftWorld('refused');
  const id = (await first.post('/api/author/draft', first.card())).json().draftId;
  await ended(first, id);
  if (!await onPage(first, 'Draft again', LAST.first, 'first')) { t.skip('no chromium installed'); return; }
  await onPage((await answered()).w, 'Draft', LAST.answers, 'answers');
  await onPage((await revised()).w, 'Draft', LAST.revise, 'revise');
});

// ---- running ----
/** job2 with step 1 made a softgreen step (so its tries are tries the learnings read), signed in a scratch world with its own config home. */
function runWorld(cause) {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-am4-run-'));
  const w = { base, root: path.join(base, 'flows'), dest: path.join(base, 'dest'), src: path.join(base, 'src'), home: path.join(base, 'cfg', 'fwdloop') };
  for (const d of [w.root, w.dest, w.src]) mkdirSync(d, { recursive: true });
  mkdirSync(w.home, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(w.home, 'config.json'), configFor(cause, { monthlyLimitUsd: 5 }));
  writeFileSync(path.join(w.src, 'resume.docx'), 'Resume text.');
  writeFileSync(path.join(w.src, 'jd.md'), 'JD text.');
  const declaration = JSON.parse(fixture('job2.m1.declaration.json'));
  declaration.steps[0].close = declaration.steps[2].close;
  declaration.guardrailClasses['1'] = 'softgreen';
  const prose = fixture('job2-with-sources.signed.txt').replaceAll('file:poc/m0/out', `file:${w.dest}`).replace('\n2.', '\n   guardrail: 3 sections, all under 600 words\n2.');
  const made = writeFlow({ root: w.root, name: 'job2', proseText: prose, declaration, signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z', catalogue: CAT });
  assert.equal(made.ok, true, made.ok ? '' : made.reds.join('\n'));
  w.flowDir = path.join(w.root, 'job2');
  return w;
}
const runCli = (w, cause, runId = 'run-1', extraEnv = {}) => new Promise((resolve) => {
  const env = { PATH: process.env.PATH ?? '', HOME: w.base, NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: w.home, DEEPSEEK_API_KEY: 'sk-fake-not-a-key', ...(cause === 'timeout' ? { FWDLOOP_TEST_MODEL_STEP: DEADLINE_STEP } : {}), ...extraEnv };
  const child = spawn(process.execPath, [BIN, 'run', 'job2', '--root', w.root, '--source', `resume=${path.join(w.src, 'resume.docx')}`, '--source', `jd=${path.join(w.src, 'jd.md')}`, '--model', 'fake-ticked', '--run-id', runId], { env });
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
  child.on('close', (code) => { clearTimeout(timer); resolve({ code, out }); });
});
const ran = (w, runId = 'run-1') => {
  const runDir = path.join(w.flowDir, 'runs', runId);
  const audit = readAudit(runDir);
  const detail = getRunDetail({ root: w.root, flow: 'job2', runId, catalogue: CAT });
  const ledger = path.join(w.home, 'learn', 'ledger.json');
  return { runDir, audit, detail, history: readHistory(w.flowDir).at(-1), ledger: existsSync(ledger) ? readFileSync(ledger, 'utf8') : '' };
};

// tries: a refused connection and a dropped reply are a transport fault, retried once inside one try; the others are up to the step's strikes
const TRIES = { refused: 1, nohost: 3, drop: 1, e500: 3, half: 3, timeout: 3 };

for (const cause of CAUSES) {
  test(`a run, ${cause}: ends "Stopped at line 1: the AI call failed.", keeps the error, books what it booked before, and leaves no learnings note`, async () => {
    const w = runWorld(cause);
    const r = await runCli(w, cause);
    const x = ran(w);
    assert.equal(r.code, 1, r.out);
    assert.equal(x.history.outcome, 'provider-red', r.out);
    assert.ok(x.detail.summary.ended, `${r.out}\n${JSON.stringify(x.history)}\n${JSON.stringify(x.detail.summary)}`);
    assert.match(x.detail.summary.ended.reason, /Stopped at line 1: the AI call failed\.$/, x.detail.summary.ended.reason);
    const all = `${r.out}\n${JSON.stringify(x.detail)}\n${JSON.stringify(x.audit)}`;
    assert.doesNotMatch(all, OLD_WORDS);
    const kept = JSON.parse(readFileSync(path.join(x.runDir, 'log.json'), 'utf8')).red;
    assert.match(kept, cause === 'timeout' ? /The model did not answer in time: / : /The AI call failed: /, kept);
    assert.equal(x.audit.filter((a) => Number.isInteger(a.attempt)).length, TRIES[cause], JSON.stringify(x.audit));
    assert.equal(x.history.spentUsd, 0);
    assert.equal(x.history.spendComplete, false, 'the cost of a failed call is unknown, never 0');
    const l = x.ledger === '' ? { rows: [], pending: [] } : JSON.parse(x.ledger);
    assert.deepEqual([l.rows, l.pending], [[], []], `no learnings note: ${x.ledger}`);
  });
}

test('a run where one try failed a check and the others failed at the provider ends as before (item 6); a cut-off answer too', async () => {
  seen.mixed = 0;
  const w = runWorld('mixed');
  await runCli(w, 'mixed');
  const x = ran(w);
  assert.equal(x.audit.filter((a) => String(a.gap).includes('AI call failed')).length, x.audit.length - 1, `the first try failed a check, the rest the call: ${JSON.stringify(x.audit.map((a) => a.gap))}`);
  assert.ok(x.audit.length > 1);
  assert.notEqual(x.history.outcome, 'provider-red');
  assert.doesNotMatch(x.detail.summary.ended.reason, /AI call failed\.$/);
  const c = runWorld('cut');
  await runCli(c, 'cut');
  const y = ran(c);
  assert.notEqual(y.history.outcome, 'provider-red');
  assert.doesNotMatch(y.detail.summary.ended.reason, /AI call failed\.$/);
});

// ---- resumed runs (item 7), in process with a model step that reports the typed failed call ----
const failedCall = { ok: false, callFailed: true, red: 'The AI call failed: boom', costUsd: null };
const good = { resume: { ok: true, costUsd: 0.001, artifact: { text: '## summary of work history blurb\nx.\n## professional skills\ny.\n## soft skills\nz.', done: true } } };
const inProcess = (w, modelStep) => ({
  root: w.root, name: 'job2', runId: 'run-1', catalogue: CAT, modelStep, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01', ceilingUsd: 0.01, askStep: makeParkingAskStep(),
});
const sourcesOf = (w) => [{ id: 'resume', path: path.join(w.src, 'resume.docx') }, { id: 'jd', path: path.join(w.src, 'jd.md') }];

test('a run you stopped and resumed keeps the old end line (item 7)', async () => {
  const w = runWorld('refused');
  const runDir = path.join(w.flowDir, 'runs', 'run-1');
  const first = await runFlow({ ...inProcess(w, async () => { requestStop(runDir); return good.resume; }), sources: sourcesOf(w) });
  assert.equal(first.outcome, 'stopped', first.red);
  const second = await continueRun(inProcess(w, async () => failedCall));
  assert.equal(second.outcome, 'struck-out', JSON.stringify(second));
  const failed = readAudit(runDir).filter((a) => a.gap === failedCall.red);
  assert.equal(failed.length, 3, `the step was really tried after the resume: ${JSON.stringify(readAudit(runDir))}`);
});

test('after a money-cap halt, the step whose earlier tries came before it keeps the old end line', async () => {
  const w = runWorld('refused');
  const runDir = path.join(w.flowDir, 'runs', 'run-1');
  const first = await runFlow({ ...inProcess(w, async () => ({ ok: true, costUsd: 0.245, artifact: { text: 'no sections here', done: true } })), sources: sourcesOf(w) });
  assert.equal(first.outcome, 'cap-halt', first.red);
  const values = { capUsd: 1, destination: w.dest, askWaits: { 4: '30m' } };
  const sig = JSON.parse(readFileSync(path.join(w.flowDir, 'signature.json'), 'utf8')).flow;
  const hash = valuesHash({ flow: 'job2', flowSignatureHash: sig, runId: 'run-1', version: 1, values });
  assert.equal(writeRunValues(runDir, { flow: 'job2', flowSignatureHash: sig, runId: 'run-1', version: 1, values, hash, signedBy: 'hamr', at: '2026-10-06T00:00:00Z' }).ok, true);
  const second = await continueRun(inProcess(w, async () => failedCall));
  assert.notEqual(second.outcome, 'provider-red', JSON.stringify(second));
});

test('a run ended by failed calls books the money as before: known costs stay a complete sum (item 4)', async () => {
  const w = runWorld('refused');
  const first = await runFlow({ ...inProcess(w, async () => ({ ...failedCall, costUsd: 0.001 })), sources: sourcesOf(w) });
  assert.equal(first.outcome, 'provider-red', first.red);
  const x = ran(w);
  assert.ok(Math.abs(x.history.spentUsd - 0.003) < 1e-9, String(x.history.spentUsd));
  assert.equal(x.history.spendComplete, true, 'every call had a known cost');
  assert.deepEqual(x.audit.filter((a) => Number.isInteger(a.attempt)).map((a) => a.spendComplete), [true, true, true]);
});

test('a transport fault twice still reads an incomplete sum, as before', async () => {
  const w = runWorld('refused');
  const first = await runFlow({ ...inProcess(w, async () => ({ ...failedCall, transport: true, costUsd: 0.001 })), sources: sourcesOf(w) });
  assert.equal(first.outcome, 'provider-red', first.red);
  const x = ran(w);
  assert.ok(Math.abs(x.history.spentUsd - 0.002) < 1e-9, String(x.history.spentUsd));
  assert.equal(x.history.spendComplete, false);
});

test('the unreached fallback wording is the new one (item 5)', async () => {
  const { stepProviderFailedText } = await import('../src/refusalwords.js');
  assert.equal(stepProviderFailedText('g', 1, undefined), 'Step "g", try 1: the AI call failed twice in a row.');
});

// ---- a host with more than one address: node's error has an EMPTY message and the reasons inside it ----
const TWO_DEAD = `--import ${path.join(HERE, 'fixtures', 'm28-am4-two-dead-addresses.mjs')}`;
const twoDeadConfig = () => {
  const c = JSON.parse(configFor('refused', { monthlyLimitUsd: 5 }));
  c.providers.DEEPSEEK_API_KEY.baseUrl = `http://two-dead.test:${deadPort}/v1`;
  return JSON.stringify(c);
};
const BOTH = /connect \S+ 127\.0\.0\.1:\d+.*; connect \S+ ::1:\d+/;

test('two dead addresses, a draft: the card keeps both reasons, the step list too, and the button reads Draft again', async () => {
  await listening;
  const w = await world({ limit: 5, extraEnv: { FWDLOOP_TEST_DRAFT_PROVIDER: '', NODE_OPTIONS: TWO_DEAD } });
  writeFileSync(path.join(w.home, 'config.json'), twoDeadConfig());
  const id = (await w.post('/api/author/draft', w.card())).json().draftId;
  const j = await ended(w, id);
  assertCardSays(j, 'first', 'two dead');
  assert.match(j.say.split('\n')[1], BOTH);
  assert.match(planLines(j).map((l) => l.label).join('\n'), /The AI call failed: connect /);
  if (SKIP) return;
  await onPage(w, 'Draft again', LAST.first, 'two dead');
});

test('two dead addresses, a run: the why line carries the reasons, in one try as for a refused connection', async () => {
  await listening;
  const w = runWorld('refused');
  writeFileSync(path.join(w.home, 'config.json'), twoDeadConfig());
  const r = await runCli(w, 'refused', 'run-1', { NODE_OPTIONS: TWO_DEAD });
  const x = ran(w);
  assert.equal(x.history.outcome, 'provider-red', r.out);
  const kept = JSON.parse(readFileSync(path.join(x.runDir, 'log.json'), 'utf8')).red;
  assert.match(kept, /The AI call failed: connect /);
  assert.match(kept, BOTH);
  assert.equal(x.audit.filter((a) => Number.isInteger(a.attempt)).length, TRIES.refused);
});

// the page decides by the typed field being there, not by what it says (a draft saved with an empty error by the build before this fix)
test('the button reads Draft again for a failed call whose saved error is empty', { skip: SKIP && 'no browser' }, async (t) => {
  const w = await draftWorld('refused');
  const id = (await w.post('/api/author/draft', w.card())).json().draftId;
  await ended(w, id);
  const file = path.join(w.dir(id), 'draft', 'log.json');
  const log = JSON.parse(readFileSync(file, 'utf8'));
  for (const e of log.log) if (typeof e.callError === 'string') e.callError = '';
  writeFileSync(file, JSON.stringify(log));
  const chrome = await launchChrome();
  if (!chrome) { t.skip('no chromium installed'); return; }
  try {
    await chrome.open(`http://127.0.0.1:${w.h.port}/`, 1280);
    assert.ok(await chrome.waitFor('document.getElementById("chat-main-btn").textContent === "Draft again"'), await chrome.ev('document.getElementById("chat-main-btn").textContent'));
  } finally { chrome.close(); }
});

test('the text of a thrown call error is never empty: its message, else the distinct inner messages, else its code, else its name', async () => {
  const { callErrorText } = await import('../src/provider.js');
  assert.equal(callErrorText(new Error('socket hang up')), 'socket hang up');
  assert.equal(callErrorText(new AggregateError([new Error('a'), new Error('b'), new Error('a'), new Error('')], '')), 'a; b');
  assert.equal(callErrorText(Object.assign(new AggregateError([new Error(' ')], '  '), { code: 'ENETUNREACH' })), 'ENETUNREACH');
  assert.equal(callErrorText(new TypeError('')), 'TypeError');
  assert.equal(callErrorText('thrown words'), 'thrown words');
  assert.equal(callErrorText({}), 'Error');
});
