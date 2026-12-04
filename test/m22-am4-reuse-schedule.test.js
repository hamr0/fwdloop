// M22 amendment 4 (docs/wiki/the-module-ladder.md): a schedule picked on the Reuse card goes with the new job's draft; a When choice left as it was starts the new job at By hand;
// the old job's own schedule is never changed. Real panel, headless chromium (skips only when none is installed), fake provider, $0. The draft request is read at the fetch.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { killChildrenAfter, world } from './m4e-world.mjs';
import { seedGreen, setTrigger } from './m9-trigger-world.mjs';

killChildrenAfter();
const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const BTN = 'document.getElementById("chat-main-btn")';
const JOB = 'document.getElementById("jf-run-jobbox")';
const typeIn = (c, id, v) => c.ev(`(function(){ var e = document.getElementById("${id}"); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event("input", {bubbles: true})); })()`);
const setSel = (c, id, v) => c.ev(`var s = document.getElementById(${JSON.stringify(id)}); s.value = ${JSON.stringify(v)}; s.dispatchEvent(new Event("change", {bubbles: true}))`);
const click = (c, id) => c.ev(`document.getElementById(${JSON.stringify(id)}).click()`);
const checked = (c, id) => c.ev(`document.getElementById(${JSON.stringify(id)}).checked`);

// open the Reuse card on job2 (optionally signed with a schedule first), change the job, leave the button at Start drafting
async function openReuse(t, signed) {
  const chrome = await launchChrome();
  if (!chrome) { t.skip('no chromium installed'); return null; }
  CLOSERS.push(async () => chrome.close());
  const w = await world({ limit: 5 });
  await w.signedFlow();
  seedGreen(w);
  if (signed) assert.equal((await setTrigger(w, signed)).status, 200);
  rmSync(path.join(w.root, '.drafts'), { recursive: true, force: true });
  await chrome.open(`http://127.0.0.1:${w.h.port}/`, 1280);
  assert.ok(await chrome.waitFor('!document.querySelector(\'input[name="jf-mode"][value="run"]\').disabled'));
  await chrome.ev('document.querySelector(\'input[name="jf-mode"][value="run"]\').click()');
  assert.ok(await chrome.waitFor('document.getElementById("jf-run-flow") && !document.getElementById("jf-run").hidden'));
  await chrome.ev('document.getElementById("jf-run-flow").focus(); document.getElementById("jf-run-flow").value = "job2"; document.getElementById("jf-run-flow").dispatchEvent(new Event("input", {bubbles: true}))');
  assert.ok(await chrome.waitFor('document.querySelectorAll("[data-testid=rw-item]").length > 0'));
  await chrome.ev('document.querySelector("[data-testid=rw-item]").click()');
  assert.ok(await chrome.waitFor(`${JOB} && ${JOB}.value.length > 0 && document.getElementById("jf-when") && !document.getElementById("jf-when").disabled`));
  await chrome.ev('window.__bodies = []; var of = window.fetch; window.fetch = function(u, op){ if(String(u).indexOf("/api/author/draft") !== -1) window.__bodies.push(op.body); return of.apply(this, arguments); }');
  return { chrome, w };
}
async function editJobAndStart(chrome) {
  const original = await chrome.ev(`${JOB}.value`);
  await typeIn(chrome, 'jf-run-jobbox', `${original}\nand one more step`);
  assert.ok(await chrome.waitFor(`${BTN}.textContent === "Start drafting" && ${BTN}.disabled === false`), await chrome.ev(`${BTN}.textContent`));
  await chrome.ev(`${BTN}.click()`);
  assert.ok(await chrome.waitFor('window.__bodies.length === 1'));
  return JSON.parse(await chrome.ev('window.__bodies[0]'));
}

test('am4 (a): every 15 minutes picked on Reuse with the job changed goes into the new job\'s draft as its Schedule', { skip: SKIP && 'no browser' }, async (t) => {
  const o = await openReuse(t);
  if (!o) return;
  await setSel(o.chrome, 'jf-when', 'every-minutes');
  await click(o.chrome, 'jf-when-min-15');
  const body = await editJobAndStart(o.chrome);
  assert.deepEqual(body.schedule, { kind: 'every-minutes', minutes: 15 });
  assert.ok(body.reuseOf, 'it is a Reuse draft');
});

test('am4 (b): Mon and Wed at 07:05 picked on Reuse go into the draft in the shape the New card sends for that pick', { skip: SKIP && 'no browser' }, async (t) => {
  const o = await openReuse(t);
  if (!o) return;
  const { chrome } = o;
  await setSel(chrome, 'jf-when', 'days');
  for (const d of WEEK) if ((await checked(chrome, `jf-when-day-${d}`)) !== ['mon', 'wed'].includes(d)) await click(chrome, `jf-when-day-${d}`);
  await typeIn(chrome, 'jf-when-time', '07:05');
  const body = await editJobAndStart(chrome);
  assert.deepEqual(body.schedule, { kind: 'ticks', days: ['mon', 'wed'], hour: 7, minute: 5 });
});

test('am4 (c): a job with its own schedule, When left as it was, job changed: the new job\'s draft carries no schedule (never copied on its own)', { skip: SKIP && 'no browser' }, async (t) => {
  const o = await openReuse(t, { kind: 'daily', hour: 9, minute: 0 });
  if (!o) return;
  const body = await editJobAndStart(o.chrome);
  assert.equal(body.schedule, undefined, JSON.stringify(body.schedule));
});

test('am4 (d): the old job\'s own schedule.json is the same bytes after a Reuse draft that picked another When', { skip: SKIP && 'no browser' }, async (t) => {
  const o = await openReuse(t, { kind: 'daily', hour: 9, minute: 0 });
  if (!o) return;
  const file = path.join(o.w.root, 'job2', 'schedule.json');
  const before = readFileSync(file, 'utf8');
  await setSel(o.chrome, 'jf-when', 'every-minutes');
  await click(o.chrome, 'jf-when-min-30');
  const body = await editJobAndStart(o.chrome);
  assert.deepEqual(body.schedule, { kind: 'every-minutes', minutes: 30 });
  assert.equal(readFileSync(file, 'utf8'), before);
});
