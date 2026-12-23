// M26 and M26 am1 on the real page, headless chromium at 1280, 390 and 320 px: the sentence is drawn above the buttons on the Ask tab, the Result tab's card and the stop before the
// write; the Result tab and the Audit show it after the Accept; nothing spills sideways. M26 am3: on the Ask tab, the stop and the Result tab it starts "NOTE: " and is bold and red; the Audit keeps the sentence alone, grey. $0: job2 run for real in process (test/m10-am4-world.mjs), the real panel.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, after } from 'node:test';

import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { world } from './m10-am4-world.mjs';
import { answerAsk } from '../src/ask.js';
import { loadCatalogue } from '../src/catalogue.js';
import { makeParkingAskStep, readAsk, resumeRun, runFlow } from '../src/runner.js';
import { writeFlow } from '../src/flow.js';
import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { SEND_DIR } from './send-sandbox.js';
import { sendViaPrimitive } from '../src/send.js';

const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const LINE = /^NOTE: The file resume\.docx changed since this run started\. These results are from the copy taken at \d\d\/\d\d \d\d:\d\d\.$/;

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
/** am3 item 1: every sentence drawn and shown in `scope` is bold and red (the page's own --red). @param {string} shot a screenshot's name, taken only when FWDLOOP_SHOTS names a folder */
async function boldRed(chrome, scope, shot) {
  const got = await chrome.ev(`(function(){ var p = document.createElement("span"); p.style.color = "var(--red)"; document.body.appendChild(p); var red = getComputedStyle(p).color; p.remove();
    var l = Array.from(document.querySelectorAll(${JSON.stringify(`${scope} [data-testid=changed-input]`)}));
    return { red: red, seen: l.map(function(e){ var c = getComputedStyle(e); return [c.color, Number(c.fontWeight) >= 700, e.getClientRects().length > 0]; }) }; })()`);
  assert.ok(got.seen.length > 0, `${shot}: drawn`);
  for (const s of got.seen) assert.deepEqual(s, [got.red, true, true], `${shot}: red, bold, shown`);
  if (!process.env.FWDLOOP_SHOTS) return;
  await chrome.ev(`document.querySelector(${JSON.stringify(`${scope} [data-testid=changed-input]`)}).scrollIntoView({block:"center"})`);
  await chrome.screenshot(path.join(process.env.FWDLOOP_SHOTS, `${shot}.png`));
}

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
    await boldRed(chrome, '#ask-list', `am3-ask-${width}`);

    await chrome.ev('document.getElementById("tab-result").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=result-accept]") !== null'), 'the Your call card drew');
    const card = await drawn(chrome, '#result-door-card', '[data-testid=result-accept]');
    assert.equal(card.texts.length, 1, JSON.stringify(card));
    assert.match(card.texts[0], LINE);
    assert.equal(card.above, true);
    await noSpill(chrome, 'Result card');
    await boldRed(chrome, '#result-door-card', `am3-card-${width}`);

    // accept in process (the panel's own resume would start a child that needs a provider), then load the page again
    await acceptAndResume(w);
    await chrome.open(`http://127.0.0.1:${w.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden'));
    await chrome.ev('document.getElementById("tab-result").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=result-head] [data-testid=changed-input]") !== null'), 'the Result tab shows the line after the Accept');
    assert.match(await chrome.ev('document.querySelector("[data-testid=result-head] [data-testid=changed-input]").textContent'), LINE);
    await boldRed(chrome, '[data-testid=result-head]', `am3-result-${width}`);
    // am2 item 1: the answered Ask of the ended run shows none
    await chrome.ev('document.getElementById("tab-ask").click()');
    assert.ok(await chrome.waitFor('document.querySelector("#ask-list [data-testid=answer-doors]") !== null'), 'the Ask tab drew');
    assert.equal(await chrome.ev('document.querySelectorAll("#ask-list [data-testid=changed-input]").length'), 0);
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
    assert.equal(await chrome.ev('Array.from(document.querySelectorAll("[data-testid^=audit-group-]")).some(function(e){ return e.textContent.indexOf("NOTE:") !== -1; })'), false, 'am3 item 4: the Audit keeps the sentence alone');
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
    assert.equal(await chrome.ev('Array.from(document.querySelectorAll("#ask-list, #result-body")).some(function(e){ return e.textContent.indexOf("NOTE: ") !== -1; })'), false, 'am3: no NOTE');
  });
}

/** a job with no signed Ask, parked at the stop before the write, with the real panel on top. `names`: the input files, under the scratch folder; all are edited once parked */
async function stopWorld(names = ['aging.csv']) {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-m26p-'));
  const root = path.join(base, 'flows');
  mkdirSync(root);
  const step = (goal, fromLine, emits, reads, primitives) => ({ goal, primitives, reads, emits, fromLine, close: { class: 'hitl' } });
  const prose = `1. Write the note\n2. Write it out\n\nArbiter guardrails (belong to no line; human-signed, tighten-only):\nguardrail: cap $1 per run\nguardrail: send at line 2 to file:${SEND_DIR}\n`;
  const signed = writeFlow({
    root, name: 'job2', proseText: prose, declaration: { guardrailClasses: {}, unjudgeable: {}, refused: [], inputFacts: {}, steps: [step('Write the note', 1, 'n1', [], ['read']), step('Write it out', 2, 'out', ['n1'], ['write'])] },
    signedBy: 'hamr', signedAt: '2026-11-20T10:00:00Z', catalogue: loadCatalogue().primitives,
  });
  assert.equal(signed.ok, true, JSON.stringify(signed.reds));
  const files = names.map((n) => path.join(base, n));
  for (const f of files) { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, 'a,b\n1,2\n'); }
  const run = {
    root, name: 'job2', runId: 'run-1', catalogue: loadCatalogue().primitives, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-11-20',
  };
  const parked = await runFlow({
    ...run, modelStep: async () => ({ ok: true, costUsd: 0.001, artifact: { text: 'NOTE', done: true } }), askStep: makeParkingAskStep(), sources: files.map((f, i) => ({ id: `note${i}`, path: f })),
  });
  assert.equal(parked.outcome, 'paused', parked.red);
  for (const f of files) writeFileSync(f, 'a,b\n1,3\n');
  const h = remember(await createPanelServer({ port: 0, root, settings: { home: path.join(base, 'cfg'), env: {} } }));
  CLOSERS.push(() => h.close());
  const accept = async () => {
    assert.equal(answerAsk({ runDir: parked.runDir, askId: readAsk(parked.runDir).askId, decision: 'accept' }).ok, true);
    const done = await resumeRun({ ...run, modelStep: async () => { throw new Error('no model call after the accept'); } });
    assert.equal(done.outcome, 'complete', done.red);
  };
  return { port: h.port, files, accept };
}

for (const width of [1280, 390, 320]) {
  test(`browser ${width}: the stop before the write shows the sentence above Accept and Not now`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await open(await stopWorld(), width);
    if (!chrome) { t.skip('no chromium installed'); return; }
    await chrome.ev('document.getElementById("tab-ask").click()');
    assert.ok(await chrome.waitFor('document.querySelector("#ask-list [data-testid=action-bar] button") !== null'), 'the stop drew its buttons');
    const got = await drawn(chrome, '#ask-list [data-testid=answer-doors]', 'button');
    assert.equal(got.texts.length, 1, JSON.stringify(got));
    assert.match(got.texts[0], /^NOTE: The file aging\.csv changed since this run started\./);
    assert.equal(got.above, true);
    await noSpill(chrome, 'the stop');
    await boldRed(chrome, '#ask-list', `am3-stop-${width}`);
  });
}

// M26 am4: two input files with the same name, in long folders with no space to break at
const SAME = ['receivables-aging-report-from-the-north-region-office-march/aging.csv', 'receivables-aging-report-from-the-south-region-office-march/aging.csv'];

for (const width of [1280, 390, 320]) {
  test(`browser ${width}: am4: two input files of one name show two NOTEs with their full paths, on the Ask tab and the Result tab`, { skip: SKIP && 'no browser' }, async (t) => {
    const w = await stopWorld(SAME);
    const chrome = await open(w, width);
    if (!chrome) { t.skip('no chromium installed'); return; }
    const twoOf = (texts) => {
      assert.equal(texts.length, 2, JSON.stringify(texts));
      w.files.forEach((f, i) => assert.ok(texts[i].startsWith(`NOTE: The file ${f} changed since this run started.`), texts[i]));
    };
    await chrome.ev('document.getElementById("tab-ask").click()');
    assert.ok(await chrome.waitFor('document.querySelector("#ask-list [data-testid=action-bar] button") !== null'), 'the stop drew its buttons');
    const ask = await drawn(chrome, '#ask-list [data-testid=answer-doors]', 'button');
    twoOf(ask.texts);
    assert.equal(ask.above, true);
    await noSpill(chrome, 'Ask tab');
    await boldRed(chrome, '#ask-list', `am4-ask-${width}`);

    await chrome.ev('document.getElementById("tab-result").click()');
    assert.ok(await chrome.waitFor('document.querySelector("#result-door-card [data-testid=changed-input]") !== null'), 'the Your call card drew');
    twoOf(await chrome.ev('Array.from(document.querySelectorAll("#result-door-card [data-testid=changed-input]")).map(function(e){ return e.textContent; })'));
    await noSpill(chrome, 'Result card');
    await boldRed(chrome, '#result-door-card', `am4-card-${width}`);

    await w.accept();
    await chrome.open(`http://127.0.0.1:${w.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden'));
    await chrome.ev('document.getElementById("tab-result").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=result-head] [data-testid=changed-input]") !== null'), 'the Result tab shows the lines after the Accept');
    twoOf(await chrome.ev('Array.from(document.querySelectorAll("[data-testid=result-head] [data-testid=changed-input]")).map(function(e){ return e.textContent; })'));
    await noSpill(chrome, 'Result tab');
    await boldRed(chrome, '[data-testid=result-head]', `am4-result-${width}`);
  });
}
