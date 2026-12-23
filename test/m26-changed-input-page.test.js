// M26 and M26 am1 on the real page, headless chromium at 1280, 390 and 320 px: the sentence is drawn above the buttons on the Ask tab, the Result tab's card and the stop before the
// write; the Result tab and the Audit show it after the Accept; nothing spills sideways. $0: job2 run for real in process (test/m10-am4-world.mjs), the real panel.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { test, after } from 'node:test';

import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { world } from './m10-am4-world.mjs';
import { answerAsk } from '../src/ask.js';
import { loadCatalogue } from '../src/catalogue.js';
import { readAsk, resumeRun } from '../src/runner.js';
import { sendViaPrimitive } from '../src/send.js';

const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const LINE = /^The file resume\.docx changed since this run started\. These results are from the copy taken at \d\d\/\d\d \d\d:\d\d\.$/;

async function acceptAndResume(w) {
  assert.equal(answerAsk({ runDir: w.runDir, askId: readAsk(w.runDir).askId, decision: 'accept' }).ok, true);
  const done = await resumeRun({
    root: w.root, name: 'job2', runId: 'run-1', catalogue: loadCatalogue().primitives, modelStep: async () => { throw new Error('no model call after the accept'); }, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01',
  });
  assert.equal(done.outcome, 'complete', done.red);
}

async function open(w, width) {
  const chrome = await launchChrome();
  if (!chrome) return null;
  CLOSERS.push(async () => chrome.close());
  await chrome.open(`http://127.0.0.1:${w.port}/`, width);
  assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden'), 'the page opened the newest run');
  return chrome;
}
/** the sentences drawn in `scope`, and whether each ends above the first of its buttons */
const drawn = (chrome, scope, button) => chrome.ev(`(function(){ var s = document.querySelector(${JSON.stringify(scope)}); if(!s) return null; var b = s.querySelector(${JSON.stringify(button)}); var l = Array.from(s.querySelectorAll("[data-testid=changed-input]"));
  return { texts: l.map(function(e){ return e.textContent; }), above: l.every(function(e){ var r = e.getBoundingClientRect(); return r.height > 0 && b && r.bottom <= b.getBoundingClientRect().top; }), button: !!b }; })()`);
const noSpill = async (chrome, where) => {
  assert.equal(await chrome.ev('document.documentElement.scrollWidth <= window.innerWidth'), true, `no sideways page scroll: ${where}`);
  assert.equal(await chrome.ev('Array.from(document.querySelectorAll("[data-testid=changed-input]")).filter(function(e){ if(!e.offsetParent) return false; var r = e.getBoundingClientRect(); return r.right > window.innerWidth + 1 || r.left < -1 || e.scrollWidth > e.clientWidth + 1; }).length'), 0, `no spill: ${where}`);
};
const edit = (w) => writeFileSync(path.join(path.dirname(w.root), 'src', 'resume.docx'), 'EDITED WHILE PARKED');

for (const width of [1280, 390, 320]) {
  test(`browser ${width}: edited before the page is drawn: the sentence is above the buttons (Ask tab, Result card); after Accept, the Result tab and the Audit show it`, { skip: SKIP && 'no browser' }, async (t) => {
    const w = await world({ mode: 'park' });
    edit(w);
    const chrome = await open(w, width);
    if (!chrome) { t.skip('no chromium installed'); return; }
    await chrome.ev('document.getElementById("tab-ask").click()');
    assert.ok(await chrome.waitFor('document.querySelector("#ask-list [data-testid=btn-accept], #ask-list [data-testid=answer-doors] button") !== null'), 'the Ask tab drew its buttons');
    const ask = await drawn(chrome, '#ask-list [data-testid=answer-doors]', 'button');
    assert.equal(ask.texts.length, 1, JSON.stringify(ask));
    assert.match(ask.texts[0], LINE);
    assert.equal(ask.above, true);
    await noSpill(chrome, 'Ask tab');

    await chrome.ev('document.getElementById("tab-result").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=result-accept]") !== null'), 'the Your call card drew');
    const card = await drawn(chrome, '#result-door-card', '[data-testid=result-accept]');
    assert.equal(card.texts.length, 1, JSON.stringify(card));
    assert.match(card.texts[0], LINE);
    assert.equal(card.above, true);
    await noSpill(chrome, 'Result card');

    // accept in process (the panel's own resume would start a child that needs a provider), then load the page again
    await acceptAndResume(w);
    await chrome.open(`http://127.0.0.1:${w.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden'));
    await chrome.ev('document.getElementById("tab-result").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=result-head] [data-testid=changed-input]") !== null'), 'the Result tab shows the line after the Accept');
    assert.match(await chrome.ev('document.querySelector("[data-testid=result-head] [data-testid=changed-input]").textContent'), LINE);
    await noSpill(chrome, 'Result tab');

    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid^=audit-group-] h4[role=button]") !== null'), 'the Audit drew its steps');
    await chrome.ev('Array.from(document.querySelectorAll("[data-testid^=audit-group-] h4[role=button][aria-expanded=false]")).forEach(function(h){ h.click(); })');
    // where the sentence is drawn and shown, whichever shape the step took (folded step or table row)
    const seen = 'Array.from(document.querySelectorAll("[data-testid^=audit-group-] td, [data-testid^=audit-group-] .badge")).filter(function(e){ return e.textContent.indexOf("changed since this run started") !== -1 && e.getClientRects().length > 0; }).length';
    const found = await chrome.waitFor(`${seen} > 0`);
    assert.ok(found, 'the Audit shows the sentence');
    // am1 item 4: grey, not red (a long line in this table scrolls inside its own box, as every long Decision does)
    const cell = await chrome.ev(`(function(){ var e = Array.from(document.querySelectorAll("[data-testid^=audit-group-] td")).filter(function(x){ return x.textContent.indexOf("changed since this run started") !== -1 && x.getClientRects().length > 0; })[0];
      var p = document.createElement("span"); p.style.color = "var(--grey-dot)"; document.body.appendChild(p); var grey = getComputedStyle(p).color; p.remove(); return { colour: getComputedStyle(e).color, grey: grey }; })()`);
    assert.equal(cell.colour, cell.grey);
    assert.equal(await chrome.ev('document.documentElement.scrollWidth <= window.innerWidth'), true, 'no sideways scroll on the Audit');
  });

  test(`browser ${width}: an untouched file shows nothing on the Ask tab or the Result card`, { skip: SKIP && 'no browser' }, async (t) => {
    const w = await world({ mode: 'park' });
    const chrome = await open(w, width);
    if (!chrome) { t.skip('no chromium installed'); return; }
    await chrome.ev('document.getElementById("tab-ask").click()');
    assert.ok(await chrome.waitFor('document.querySelector("#ask-list [data-testid=answer-doors] button") !== null'));
    await chrome.ev('document.getElementById("tab-result").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=result-accept]") !== null'));
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=changed-input]").length'), 0);
  });
}
