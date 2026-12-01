// M21 am13 item 1 (signed 2026-12-01) as REPLACED by am13d (signed 2026-12-01; the saved-run fixture is test/m21-am13d-stop-folds.test.js): a Stop splits the step into one fold per leg.
// The stopped fold's header reads `[■] stopped · <step> · <cost of that leg> · try <N> <marks> · you pressed Stop`; the divider `stopped: you pressed Stop · resumed <time>` (the time
// from the pids.jsonl row that began that leg) sits at the top level before the next fold. The server decides every word, sign and colour; the page draws them.
// $0: a fake modelStep, the run goes through the real runner (Stop at try 2, Resume), then the real panel Audit door and the real page.
// Must fail when: the Grouped view of the saved run is not two folds with the divider before the second; a run that never Stopped gains either; a divider has no stopped fold before it;
// a Flat row changes; the page source holds the literal `you pressed Stop`; the time is read from anywhere but the pid row.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { writeFlow } from '../src/flow.js';
import { loadCatalogue } from '../src/catalogue.js';
import { appendAudit, readAudit, readPidRows } from '../src/books.js';
import {
  runFlow, continueRun, makeParkingAskStep, requestStop,
} from '../src/runner.js';
import { sendViaPrimitive } from '../src/send.js';
import { shortStamp } from '../src/summary-words.js';
import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const CAT = loadCatalogue().primitives;
const GOOD = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';
const HANDLES = [];
const CLOSERS = [];
after(() => Promise.all([...HANDLES.map((h) => h.close()), ...CLOSERS.map((c) => c())]));

/** A saved job2 run. `stopAt`: the try (of the summary step) a Stop lands in, then Resume finishes it; null: a run that never Stops. */
async function savedRun(stopAt) {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-am13s-'));
  const w = { base, root: path.join(base, 'flows'), home: path.join(base, 'cfg', 'fwdloop') };
  const dest = path.join(base, 'dest');
  const src = path.join(base, 'src');
  for (const d of [w.root, w.home, dest, src]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(src, 'resume.docx'), 'Resume text.');
  writeFileSync(path.join(src, 'jd.md'), 'JD text.');
  const r = writeFlow({
    root: w.root, name: 'job2', proseText: fixture('job2-with-sources.signed.txt').replaceAll('file:poc/m0/out', `file:${dest}`), declaration: JSON.parse(fixture('job2.m1.declaration.json')), signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z', catalogue: CAT,
  });
  assert.equal(r.ok, true);
  w.runDir = path.join(w.root, 'job2', 'runs', 'run-1');
  const sources = [{ id: 'resume', path: path.join(src, 'resume.docx') }, { id: 'jd', path: path.join(src, 'jd.md') }];
  const fake = ({ red = false, onCall } = {}) => async (ctx) => {
    const summary = ctx.goal.includes('Draft the summary');
    if (summary) { fake.n = (fake.n ?? 0) + 1; if (onCall) onCall(fake.n); }
    return { ok: true, costUsd: 0.001, turns: 1, artifact: { text: summary ? (red ? 'no headings here' : GOOD) : 'x', done: true } };
  };
  const args = (modelStep) => ({
    root: w.root, name: 'job2', runId: 'run-1', catalogue: CAT, modelStep, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01', ceilingUsd: 0.01, askStep: makeParkingAskStep(),
  });
  if (stopAt === null) {
    assert.equal((await runFlow({ ...args(fake()), sources })).outcome, 'paused');
    return w;
  }
  assert.equal((await runFlow({ ...args(fake({ red: true, onCall: (n) => { if (n === stopAt) requestStop(w.runDir); } })), sources })).outcome, 'stopped');
  fake.n = 0;
  assert.equal((await continueRun(args(fake()))).outcome, 'paused');
  return w;
}

async function door(w) {
  const h = remember(await createPanelServer({ port: 0, root: w.root, settings: { home: w.home, env: {} } }));
  HANDLES.push(h);
  return { h, audit: await (await fetch(`http://127.0.0.1:${h.port}/api/runs/job2/run-1/audit`)).json() };
}

test('am13d: a model step Stopped at try 2 and resumed is two folds in the Grouped view, from the server: the stopped fold, then the divider with the pid row\'s time, then the later tries', async () => {
  const w = await savedRun(2);
  const { audit } = await door(w);
  const [a, b, ...more] = audit.groups.filter((x) => x.step === 'resume-summary');
  assert.equal(more.length, 0);
  assert.equal(audit.groups.filter((x) => x.step === 'resume-summary').length, 2);
  assert.deepEqual([a.sign, a.word, a.stopReason], ['[■]', 'stopped', 'you pressed Stop']);
  assert.equal(a.state, 'user-stopped');
  assert.equal(a.tryCount, 2);
  assert.deepEqual(a.tryMarks, ['✗', '✗']);
  assert.equal(a.rows.at(-1).verdict, 'stopped', 'the first fold ends with the stopped row');
  assert.equal(a.dividerBefore ?? null, null);
  const resumedAt = readPidRows(w.runDir).find((r) => r.leg === 'continue').startedAt;
  assert.equal(b.dividerBefore, `stopped: you pressed Stop · resumed ${shortStamp(resumedAt)}`);
  assert.equal(b.state, 'done', 'the fold after the resume reads its state from its own last row: it passed');
  assert.equal(b.stopReason ?? null, null);
  assert.equal(b.tryCount, 1, 'only its own tries');
  assert.deepEqual(b.tryMarks, ['✓']);
  assert.equal(a.rows.length + b.rows.length, readAudit(w.runDir).filter((r) => r.step === 'resume-summary').length, 'every row is in exactly one fold');
  if (a.fold && b.fold) assert.equal(a.fold.tries.length + b.fold.tries.length, a.tryCount + b.tryCount, 'each fold lists only its own tries');
  // the other steps never Stopped
  assert.deepEqual(audit.groups.filter((x) => x.dividerBefore || x.stopReason || x.stops).map((x) => x.step), ['resume-summary', 'resume-summary'], 'its two folds, no other step');
  // the Flat rows are the stored rows, unchanged
  assert.deepEqual(audit.rows.filter((r) => r.verdict === 'stopped').map((r) => r.gap), readAudit(w.runDir).filter((r) => r.verdict === 'stopped').map((r) => r.gap));
  assert.equal(JSON.stringify(audit.rows).includes('you pressed Stop'), false);
});

test('am13d: a run that never Stopped gains no fold, no reason and no divider', async () => {
  const w = await savedRun(null);
  const { audit } = await door(w);
  assert.deepEqual(audit.groups.filter((x) => x.dividerBefore || x.stopReason || x.stops).map((x) => x.step), []);
  assert.equal(new Set(audit.groups.map((x) => x.step)).size, audit.groups.length, 'one fold per step');
  assert.equal(readAudit(w.runDir).some((r) => r.verdict === 'stopped'), false);
});

test('am13d: the page source holds no `you pressed Stop` (the server owns the words)', () => {
  assert.equal(readFileSync(path.join(HERE, '..', 'src', 'panel', 'index.html'), 'utf8').includes('you pressed Stop'), false);
});

/** The walk's shape (walk-m21-exp2 run-2): an Ask step Stopped at its ask, resumed, asked again and accepted. The re-ask keeps attempt 1 (a stored row is never reworded). */
async function askStopRun() {
  const w = await savedRun(null);
  const base = readAudit(w.runDir).find((r) => r.step === 'resume-summary-approved' && r.verdict === 'paused');
  const t = (ms) => new Date(Date.parse(base.at) + ms).toISOString();
  const row = (verdict, ms, extra = {}) => appendAudit(w.runDir, { ...base, verdict, at: t(ms), gap: null, ...extra });
  row('stop-asked', 10, { attempt: null, gap: 'stop asked by you at 12/01 20:35' });
  row('stopped', 20, { attempt: null, gap: 'stopped by you at the ask of step 4' });
  row('paused', 30);
  row('green', 40);
  return w;
}

test('am13d (walk shape): an Ask step stopped at its ask and resumed (the re-ask keeps try 1) is two folds, each counting only its own try', async () => {
  const w = await askStopRun();
  const { audit } = await door(w);
  const [a, b, ...more] = audit.groups.filter((x) => x.step === 'resume-summary-approved');
  assert.equal(more.length, 0);
  assert.deepEqual(a.rows.map((r) => r.verdict), ['paused', 'stop-asked', 'stopped']);
  assert.deepEqual(b.rows.map((r) => r.verdict), ['paused', 'green']);
  assert.deepEqual([a.sign, a.word, a.tryCount, a.tryMarks, a.stopReason], ['[■]', 'stopped', 1, ['·'], 'you pressed Stop']);
  assert.deepEqual([b.sign, b.word, b.tryCount, b.tryMarks], ['[✓]', 'passed', 1, ['✓']]);
  assert.ok(b.dividerBefore.startsWith('stopped: you pressed Stop · resumed '));
  const chrome = await launchChrome();
  if (!chrome) return;
  CLOSERS.push(async () => chrome.close());
  const { h } = await door(w);
  for (const width of [1280, 390, 320]) {
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelectorAll("[data-testid=audit-group-resume-summary-approved]").length === 2', 20000));
    const order = await chrome.ev('(function(){var f=document.querySelectorAll("[data-testid=audit-group-resume-summary-approved]"),d=document.querySelector("[data-testid=audit-stop-divider]");return !!d&&d.closest(".audit-group")===null&&f[0].nextElementSibling===d&&d.nextElementSibling===f[1]&&!document.querySelector("[data-testid=audit-stop-row]");})()');
    assert.equal(order, true, `at ${width}: fold, divider at the top level, fold; no stop row inside a fold`);
    const spill = await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    assert.ok(spill <= 0, `sideways scroll ${spill} at ${width}`);
  }
});

test('am13d: a Stop before any try of its step is a fold of its own with no tries, before the fold of the later tries', async () => {
  const w = await savedRun(null);
  const base = readAudit(w.runDir).find((r) => r.step === 'resume-summary-approved' && r.verdict === 'paused');
  // the Stop is written before the step's first try, so it sits before it in the book
  const file = path.join(w.runDir, 'audit.jsonl');
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const at = lines.findIndex((l) => { const r = JSON.parse(l); return r.step === 'resume-summary-approved' && r.verdict === 'paused'; });
  lines.splice(at, 0, JSON.stringify({ ...base, verdict: 'stopped', attempt: null, gap: 'stopped by you before step 4', at: new Date(Date.parse(base.at) - 5000).toISOString() }));
  writeFileSync(file, `${lines.join('\n')}\n`);
  const { audit } = await door(w);
  const folds = audit.groups.filter((x) => x.step === 'resume-summary-approved');
  assert.equal(folds.length, 2);
  assert.deepEqual(folds[0].rows.map((r) => r.verdict), ['stopped']);
  assert.deepEqual([folds[0].sign, folds[0].word, folds[0].tryCount], ['[■]', 'stopped', 0]);
  assert.deepEqual(folds[1].rows.map((r) => r.verdict), ['paused']);
  assert.ok(folds[1].dividerBefore.startsWith('stopped: you pressed Stop · resumed '));
});

const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
for (const width of [1280, 390, 320]) {
  test(`am13d at ${width}: the real Grouped Audit draws the stopped fold, the top-level divider and the fold after it; nothing spills sideways`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const w = await savedRun(2);
    const { h } = await door(w);
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelectorAll("[data-testid=audit-group-resume-summary]").length === 2', 20000), 'two folds for the step');
    const head = (i) => chrome.ev(`document.querySelectorAll("[data-testid=audit-group-resume-summary]")[${i}].querySelector("h4").textContent`);
    assert.match(await head(0), /^\[■\] stopped\s*·.*try 2 ✗✗.*·\s*you pressed Stop/s);
    assert.match(await head(1), /^\[✓\] passed\s*·.*try 1 ✓/s);
    const div = await chrome.ev('document.querySelector("[data-testid=audit-stop-divider]").textContent');
    const resumedAt = readPidRows(w.runDir).find((r) => r.leg === 'continue').startedAt;
    assert.equal(div, `── stopped: you pressed Stop · resumed ${shortStamp(resumedAt)} ──`);
    const order = await chrome.ev('(function(){var f=document.querySelectorAll("[data-testid=audit-group-resume-summary]"),d=document.querySelector("[data-testid=audit-stop-divider]");return d.closest(".audit-group")===null&&f[0].nextElementSibling===d&&d.nextElementSibling===f[1];})()');
    assert.equal(order, true, 'the divider is at the top level between the two folds');
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=audit-stop-divider]").length'), 1);
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=audit-stop-row]").length'), 0, 'no stop row inside a fold');
    const spill = await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    assert.ok(spill <= 0, `sideways scroll ${spill}`);
    const boxes = await chrome.ev('Array.from(document.querySelectorAll("[data-testid=audit-stop-divider],[data-testid=audit-group-resume-summary] h4")).map(function(e){return e.scrollWidth-e.clientWidth;})');
    assert.ok(boxes.every((x) => x <= 0), `a box spills: ${boxes}`);
  });
}
