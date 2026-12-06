// M22 piece I (docs/wiki/the-module-ladder.md, M22 item 2 I and amendment 3): the page. The New job card's Schedule and the Run card's When show By hand, "Every … minutes" with the 15 / 30 / 60 radios
// (60 the default) and "Every … at" with seven day tick boxes and a time; the markup is bareloop's tag page (`.day-ticks`, `.day-tick`). A schedule signed before this opens on the ticks.
// Real panel, headless chromium (skips only when none is installed), at 1280, 390 and 320 px: nothing spills sideways. Fake provider, $0.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import path from 'node:path';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { killChildrenAfter, world } from './m4e-world.mjs';
import { greenWorld, setTrigger } from './m9-trigger-world.mjs';

killChildrenAfter();
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const OLD_HOME = process.env.HOME;
after(() => { process.env.HOME = OLD_HOME; });
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const SPILL = '({ vw: document.documentElement.clientWidth, scrollW: document.documentElement.scrollWidth })';
const setSel = (c, id, value) => c.ev(`var s = document.getElementById(${JSON.stringify(id)}); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event("change", {bubbles: true}))`);
const setIn = (c, id, v) => c.ev(`var e = document.getElementById(${JSON.stringify(id)}); e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event("input", {bubbles: true}))`);
const click = (c, id) => c.ev(`document.getElementById(${JSON.stringify(id)}).click()`);
const checked = (c, id) => c.ev(`document.getElementById(${JSON.stringify(id)}).checked`);
const shown = (c, id) => c.ev(`document.getElementById(${JSON.stringify(id)}).offsetParent !== null`);
const optionsOf = (c, id) => c.ev(`Array.from(document.getElementById(${JSON.stringify(id)}).options).filter(function(o){ return !o.hidden && !o.disabled; }).map(function(o){ return o.value + "|" + o.textContent; })`);
/** every shown box of a field stays inside the screen */
const inside = (c, field) => c.ev(`(function(){ var vw = document.documentElement.clientWidth; return Array.from(document.querySelectorAll("#${field} select, #${field} input")).filter(function(e){ return e.offsetParent !== null; }).map(function(e){ var r = e.getBoundingClientRect(); return {id: e.id, left: r.left, right: r.right, vw: vw}; }); })()`);

async function openNew(width) {
  const w = await world({ limit: 5 });
  const home = path.join(w.work, 'home');
  mkdirSync(home);
  writeFileSync(path.join(home, '.mcp.json'), JSON.stringify({ mcpServers: { github: { command: 'true' } } }));
  process.env.HOME = home;
  const chrome = await launchChrome();
  if (!chrome) return null;
  CLOSERS.push(async () => chrome.close());
  await chrome.send('Page.enable');
  await chrome.open(`http://127.0.0.1:${w.h.port}/`, width);
  await chrome.ev('document.getElementById("tab-chat").click()');
  assert.ok(await chrome.waitFor('!!document.getElementById("jf-sched")'), 'the card has a Schedule');
  return { chrome, w };
}

for (const width of [1280, 390, 320]) {
  test(`New job card at ${width}px: Schedule offers each flow type its list, the ticks and the minute radios show and send what they show, nothing spills`, { skip: SKIP && 'no browser' }, async (t) => {
    const o = await openNew(width);
    if (!o) { t.skip('no chromium installed'); return; }
    const c = o.chrome;
    assert.deepEqual(await optionsOf(c, 'jf-sched'), ['hand|By hand', 'every-minutes|Every … minutes', 'days|Every … at'], 'plain, no file input');
    await setIn(c, 'jf-inputs', 'resume: /full/path/to/resume.md');
    assert.deepEqual(await optionsOf(c, 'jf-sched'), ['hand|By hand', 'every-minutes|Every … minutes', 'days|Every … at', 'file-updated|When <file> is updated', 'new-file|When a new file arrives in <folder>'], 'plain, with a file input');
    await setSel(c, 'jf-flowtype', 'mcp');
    assert.deepEqual(await optionsOf(c, 'jf-sched'), ['hand|By hand', 'every-minutes|Every … minutes', 'days|Every … at'], 'MCP gets no file choice');
    await setSel(c, 'jf-flowtype', 'tickets');
    assert.deepEqual((await optionsOf(c, 'jf-sched')).map((x) => x.split('|')[0]), ['hand', 'every-minutes', 'days', 'new-ticket'], 'Tickets: a new ticket and no file choice');
    await setSel(c, 'jf-flowtype', 'plain');
    // unique ids on the whole page
    assert.deepEqual(await c.ev('(function(){ var seen = {}, dup = []; Array.from(document.querySelectorAll("[id]")).forEach(function(e){ if(seen[e.id]) dup.push(e.id); seen[e.id] = 1; }); return dup; })()'), [], 'element ids are unique');
    // the minute radios: 15 / 30 / 60, 60 the default
    await setSel(c, 'jf-sched', 'every-minutes');
    for (const m of [15, 30, 60]) assert.equal(await shown(c, `jf-sched-min-${m}`), true, `radio ${m} shows`);
    assert.equal(await checked(c, 'jf-sched-min-60'), true, '60 is the default');
    assert.equal(await shown(c, 'jf-sched-time'), false, 'no time box under Every … minutes');
    let spill = await c.ev(SPILL);
    assert.ok(spill.scrollW <= spill.vw, `minutes at ${width}: ${JSON.stringify(spill)}`);
    for (const b of await inside(c, 'jf-sched-field')) assert.ok(b.left >= 0 && b.right <= b.vw, `${b.id} stays inside the screen at ${width}`);
    // the day ticks: seven boxes in week order, a time box
    await setSel(c, 'jf-sched', 'days');
    assert.deepEqual(await c.ev('Array.from(document.querySelectorAll("#jf-sched-days input[type=checkbox]")).map(function(e){ return e.id; })'), WEEK.map((d) => `jf-sched-day-${d}`));
    assert.equal(await shown(c, 'jf-sched-time'), true);
    assert.equal(await c.ev('document.getElementById("jf-sched-day")'), null, 'the single weekday select is gone');
    spill = await c.ev(SPILL);
    assert.ok(spill.scrollW <= spill.vw, `ticks at ${width}: ${JSON.stringify(spill)}`);
    for (const b of await c.ev(`(function(){ var vw = document.documentElement.clientWidth; return Array.from(document.querySelectorAll("#jf-sched-days label, #jf-sched-time")).filter(function(e){ return e.offsetParent !== null; }).map(function(e){ var r = e.getBoundingClientRect(); return {id: e.id || e.textContent, left: r.left, right: r.right, vw: vw}; }); })()`)) {
      assert.ok(b.left >= 0 && b.right <= b.vw, `${b.id} stays inside the screen at ${width}`);
    }
    // the card sends the choice it shows
    // the draft answer is held 0.8 s so the card stays locked a moment: without the unlock wait below the day ticks are clicked while disabled and this goes red
    await c.ev('window.__bodies = []; var of = window.fetch; window.fetch = function(u, op){ if(String(u).indexOf("/api/author/draft") !== -1) window.__bodies.push(op.body); var r = of.apply(this, arguments); if(window.__SLOW) return new Promise(function(res){ setTimeout(function(){ res(r); }, 800); }); return r; }; window.__SLOW = true');
    await setIn(c, 'jf-name', 'sched-card');
    await setIn(c, 'jf-job', 'Read what comes in\nWrite it out');
    await setIn(c, 'jf-dest-folder', path.join(o.w.work, 'dest'));
    await setIn(c, 'jf-cap-money', '0.25');
    const sent = [
      ['every-minutes', async () => { await click(c, 'jf-sched-min-15'); }, { kind: 'every-minutes', minutes: 15 }],
      ['days', async () => { for (const d of WEEK) if ((await checked(c, `jf-sched-day-${d}`)) !== ['mon', 'wed', 'fri'].includes(d)) await click(c, `jf-sched-day-${d}`); await setIn(c, 'jf-sched-time', '07:05'); }, { kind: 'ticks', days: ['mon', 'wed', 'fri'], hour: 7, minute: 5 }],
    ];
    let n = 0;
    for (const [pickId, fill, want] of sent) {
      // the first click starts a draft that locks the card (syncCardLock disables the ticks and radios); a person cannot click a disabled box, so wait for the unlock before picking
      assert.ok(await c.waitFor('!document.getElementById("jf-sched").disabled && !document.getElementById("jf-sched-day-mon").disabled && !document.getElementById("jf-sched-min-15").disabled', 15000), 'the card unlocks');
      await setSel(c, 'jf-sched', pickId);
      await fill();
      assert.ok(await c.waitFor('document.getElementById("chat-main-btn").disabled === false'));
      await c.ev('document.getElementById("chat-main-btn").click()');
      n += 1;
      assert.ok(await c.waitFor(`window.__bodies.length === ${n}`));
      assert.deepEqual(JSON.parse(await c.ev(`window.__bodies[${n - 1}]`)).schedule, want, pickId);
    }
  });

  test(`Run card at ${width}px: When shows the ticks and the minute radios; a signed daily opens on seven ticks, weekdays on Mon-Fri, weekly on its day, every-minutes on its radio; click 1 and 2 sign the ticks`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const { w } = await greenWorld();
    rmSync(path.join(w.root, '.drafts'), { recursive: true, force: true });
    await chrome.open(`http://127.0.0.1:${w.h.port}/`, width);
    const pickJob = async () => {
      assert.ok(await chrome.waitFor('!document.querySelector(\'input[name="jf-mode"][value="run"]\').disabled'));
      await chrome.ev('document.querySelector(\'input[name="jf-mode"][value="run"]\').click()');
      assert.ok(await chrome.waitFor('document.getElementById("jf-run-flow") && !document.getElementById("jf-run").hidden'));
      await chrome.ev('document.getElementById("jf-run-flow").focus(); document.getElementById("jf-run-flow").value = "job2"; document.getElementById("jf-run-flow").dispatchEvent(new Event("input", {bubbles: true}))');
      assert.ok(await chrome.waitFor('document.querySelectorAll("[data-testid=rw-item]").length > 0'));
      await chrome.ev('document.querySelector("[data-testid=rw-item]").click()');
      assert.ok(await chrome.waitFor('document.getElementById("jf-when") && !document.getElementById("jf-when").disabled'));
    };
    const ticksNow = () => chrome.ev(`${JSON.stringify(WEEK)}.filter(function(d){ return document.getElementById("jf-when-day-" + d).checked; })`);
    await pickJob();
    assert.deepEqual((await optionsOf(chrome, 'jf-when')).map((x) => x.split('|')[0]), ['hand', 'every-minutes', 'days', 'file-updated', 'new-file']);
    assert.equal(await checked(chrome, 'jf-when-min-60'), true, '60 is the default');
    // sign every 30 minutes: two clicks
    await setSel(chrome, 'jf-when', 'every-minutes');
    await click(chrome, 'jf-when-min-30');
    const spill = await chrome.ev(SPILL);
    assert.ok(spill.scrollW <= spill.vw, `${JSON.stringify(spill)}`);
    for (const b of await inside(chrome, 'jf-when-field')) assert.ok(b.left >= 0 && b.right <= b.vw, `${b.id} stays inside the screen at ${width}`);
    assert.ok(await chrome.waitFor('document.getElementById("chat-main-btn").textContent === "Sign schedule" && document.getElementById("chat-main-btn").disabled === false'));
    await chrome.ev('document.getElementById("chat-main-btn").click()');
    assert.ok(await chrome.waitFor('document.getElementById("chat-main-btn").textContent === "Confirm: every 30 minutes"'), await chrome.ev('document.getElementById("chat-main-btn").textContent + " / " + document.getElementById("jf-err-when").textContent'));
    await chrome.ev('document.getElementById("chat-main-btn").click()');
    assert.ok(await chrome.waitFor('document.getElementById("jf-run-flow").value === ""', 6000));
    const { readSchedule } = await import('../src/schedule.js');
    assert.deepEqual(readSchedule(w.root + '/job2').trigger, { kind: 'every-minutes', minutes: 30 });
    // an old signed schedule opens on the ticks
    for (const [signed, want] of [
      [{ kind: 'daily', hour: 9, minute: 0 }, WEEK], [{ kind: 'weekdays', hour: 9, minute: 0 }, WEEK.slice(0, 5)], [{ kind: 'weekly', day: 'wed', hour: 9, minute: 0 }, ['wed']],
      [{ kind: 'days', days: ['mon', 'fri'], hour: 9, minute: 0 }, ['mon', 'fri']],
    ]) {
      assert.equal((await setTrigger(w, signed)).status, 200);
      await chrome.open(`http://127.0.0.1:${w.h.port}/`, width);
      await pickJob();
      assert.equal(await chrome.ev('document.getElementById("jf-when").value'), 'days', signed.kind);
      assert.deepEqual(await ticksNow(), want, signed.kind);
      assert.equal(await chrome.ev('document.getElementById("chat-main-btn").textContent').then((x) => /^Run now/.test(x)), true, `${signed.kind}: opened, unchanged: the button is still Run now`);
    }
  });
}
