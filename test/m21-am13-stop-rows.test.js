// M21 am13 item 1 (signed 2026-12-01): a Stop is a row of its own in the Grouped Audit, like bareloop v0.65.0: `[■] stopped · <step> · <cost> · try <N> <marks> · you pressed Stop`,
// then one divider per resume `stopped: you pressed Stop · resumed <time>` (the time from the pids.jsonl row that began that leg). The server decides every word, sign and colour;
// the page draws them. $0: a fake modelStep, the run goes through the real runner (Stop at try 2, Resume), then the real panel Audit door and the real page.
// Must fail when: the Grouped view of the saved run lacks the stopped row or the divider (red on HEAD); a run that never Stopped gains either; a divider has no stopped row before it;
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

test('am13 item 1: a run that Stopped at try 2 and resumed has a stopped row and a divider in the Grouped view, from the server, with the pid row\'s time', async () => {
  const w = await savedRun(2);
  const { audit } = await door(w);
  const g = audit.groups.find((x) => x.step === 'resume-summary');
  assert.equal(g.stops.length, 1);
  const s = g.stops[0];
  assert.deepEqual([s.sign, s.word, s.reason], ['[■]', 'stopped', 'you pressed Stop']);
  assert.equal(s.tryCount, 2);
  assert.equal(s.position, 2, 'two try blocks come before the Stop: the row sits after them, the divider before the next');
  assert.deepEqual(s.tryMarks, ['✗', '✗']);
  const resumedAt = readPidRows(w.runDir).find((r) => r.leg === 'continue').startedAt;
  assert.equal(s.divider, `stopped: you pressed Stop · resumed ${shortStamp(resumedAt)}`);
  assert.equal(g.state, 'done', 'the group header keeps its state: the last own row passed');
  // the other steps never Stopped
  assert.deepEqual(audit.groups.filter((x) => x.stops && x.stops.length).map((x) => x.step), ['resume-summary']);
  // the Flat rows are the stored rows, unchanged
  assert.deepEqual(audit.rows.filter((r) => r.verdict === 'stopped').map((r) => r.gap), readAudit(w.runDir).filter((r) => r.verdict === 'stopped').map((r) => r.gap));
  assert.equal(JSON.stringify(audit.rows).includes('you pressed Stop'), false);
});

test('am13 item 1: a run that never Stopped gains neither the row nor the divider', async () => {
  const w = await savedRun(null);
  const { audit } = await door(w);
  assert.deepEqual(audit.groups.filter((x) => x.stops && x.stops.length).map((x) => x.step), []);
  assert.equal(readAudit(w.runDir).some((r) => r.verdict === 'stopped'), false);
});

test('am13 item 1: the page source holds no `you pressed Stop` (the server owns the words)', () => {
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

test('am13 item 1 (walk): an Ask step stopped at its ask and resumed (the re-ask keeps try 1) has the stop row and divider BETWEEN its two try lines, the rounds table after', async () => {
  const w = await askStopRun();
  const { audit } = await door(w);
  const g = audit.groups.find((x) => x.step === 'resume-summary-approved');
  assert.equal(g.stops.length, 1);
  assert.equal(g.stops[0].position, 1, 'one try line (the first pause) comes before the Stop');
  const chrome = await launchChrome();
  if (!chrome) return;
  CLOSERS.push(async () => chrome.close());
  const { h } = await door(w);
  for (const width of [1280, 390, 320]) {
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelector("#audit-group-resume-summary-approved [data-testid=audit-stop-row]")', 20000));
    const order = await chrome.ev('(function(){var g=document.getElementById("audit-group-resume-summary-approved"),t=Array.prototype.slice.call(g.querySelectorAll("[data-testid=audit-try-line]")),r=g.querySelector("[data-testid=audit-stop-row]"),d=g.querySelector("[data-testid=audit-stop-divider]"),rt=g.querySelector(".rounds-table");function b(a,c){return !!(a.compareDocumentPosition(c)&4);}return t.length===2&&b(t[0],r)&&b(r,d)&&b(d,t[1])&&(!rt||b(t[1],rt));})()');
    assert.equal(order, true, `at ${width}: try line 1, the stopped row, the divider, try line 2, then the rounds table`);
    const spill = await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    assert.ok(spill <= 0, `sideways scroll ${spill} at ${width}`);
  }
});

test('am13 item 1: a Stop before any try of its step sits before the first try line (position 0)', async () => {
  const w = await savedRun(null);
  const base = readAudit(w.runDir).find((r) => r.step === 'resume-summary-approved' && r.verdict === 'paused');
  appendAudit(w.runDir, { ...base, verdict: 'stopped', attempt: null, gap: 'stopped by you before step 4', at: new Date(Date.parse(base.at) - 5000).toISOString() });
  const { h, audit } = await door(w);
  assert.equal(audit.groups.find((x) => x.step === 'resume-summary-approved').stops[0].position, 0);
  const chrome = await launchChrome();
  if (!chrome) return;
  CLOSERS.push(async () => chrome.close());
  await chrome.open(`http://127.0.0.1:${h.port}/`, 390);
  assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
  await chrome.ev('document.getElementById("tab-audit").click()');
  assert.ok(await chrome.waitFor('document.querySelector("#audit-group-resume-summary-approved [data-testid=audit-stop-row]")', 20000));
  assert.equal(await chrome.ev('(function(){var g=document.getElementById("audit-group-resume-summary-approved");return !!(g.querySelector("[data-testid=audit-stop-row]").compareDocumentPosition(g.querySelector("[data-testid=audit-try-line]"))&4);})()'), true);
});

const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
for (const width of [1280, 390, 320]) {
  test(`am13 item 1 at ${width}: the real Grouped Audit draws the stopped row and the divider; nothing spills sideways`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const w = await savedRun(2);
    const { h } = await door(w);
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelector("#audit-group-resume-summary [data-testid=audit-stop-row]")', 20000), 'the stopped row is INSIDE the step group');
    const row = await chrome.ev('document.querySelector("[data-testid=audit-stop-row]").textContent');
    const div = await chrome.ev('document.querySelector("[data-testid=audit-stop-divider]").textContent');
    assert.match(row, /^\[■\] stopped\s*·.*try 2 ✗✗.*·\s*you pressed Stop$/s);
    const resumedAt = readPidRows(w.runDir).find((r) => r.leg === 'continue').startedAt;
    assert.equal(div, `── stopped: you pressed Stop · resumed ${shortStamp(resumedAt)} ──`);
    assert.equal(await chrome.ev('document.querySelector("#audit-group-resume-summary [data-testid=audit-divider-inside]") === null && !!document.querySelector("#audit-group-resume-summary [data-testid=audit-stop-divider]")'), true, 'the divider is INSIDE the step group');
    // between the tries: try 2's line, the stopped row, the divider, then try 3's line
    const order = await chrome.ev('(function(){var g=document.getElementById("audit-group-resume-summary"),t=Array.prototype.filter.call(g.querySelectorAll(".audit-try"),function(e){return /^try [23] /.test(e.textContent);}),r=g.querySelector("[data-testid=audit-stop-row]"),d=g.querySelector("[data-testid=audit-stop-divider]");function before(a,b){return !!(a.compareDocumentPosition(b)&4);}return t.length===2&&before(t[0],r)&&before(r,d)&&before(d,t[1]);})()');
    assert.equal(order, true, 'try 2, the stopped row, the divider, try 3');
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=audit-stop-row]").length'), 1);
    const spill = await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    assert.ok(spill <= 0, `sideways scroll ${spill}`);
    const boxes = await chrome.ev('Array.from(document.querySelectorAll("[data-testid=audit-stop-row],[data-testid=audit-stop-divider]")).map(function(e){return e.scrollWidth-e.clientWidth;})');
    assert.ok(boxes.every((x) => x <= 0), `a stop box spills: ${boxes}`);
  });
}
