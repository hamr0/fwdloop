// M28 items 1-2 (docs/wiki/the-module-ladder.md "M28 scope"), in a real browser: after a press that asks, the question, the row and both buttons are on the screen without scrolling by hand (1280, 390, 320), the card
// keeps what was typed, and the answer goes on. Real panel on port 0, $0 test providers, a long row. $0, no key.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { writeFileSync } from 'node:fs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { killChildrenAfter, until } from './m4e-world.mjs';
import { childGone } from './m19-s9-world.mjs';
import { SHEET, sheetWorld } from './m28-world.mjs';

killChildrenAfter();
const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const LONG = `Total,${'w'.repeat(150)} ${'x '.repeat(80)},32`;

const SET = (id, value) => `(function(){ var e = document.getElementById(${JSON.stringify(id)}); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event("input", {bubbles: true})); })()`;
const PRESS = (id) => `document.getElementById(${JSON.stringify(id)}).click()`;
const OPEN = '(function(){ var b = document.getElementById("chat-question"); return !b.hidden && document.getElementById("chat-q-agree").textContent === "Yes, leave it out"; })()';
const MEASURE = `(function(){
  var vw = document.documentElement.clientWidth, vh = window.innerHeight;
  var seen = function(id){ var r = document.getElementById(id).getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= -1 && r.bottom <= vh + 1 && r.left >= -1 && r.right <= vw + 1; };
  var box = document.getElementById("chat-question"), text = document.getElementById("chat-q-text");
  return {box: seen("chat-question"), yes: seen("chat-q-agree"), no: seen("chat-q-drop"), words: [document.getElementById("chat-q-agree").textContent, document.getElementById("chat-q-drop").textContent], text: text.textContent,
    spill: document.documentElement.scrollWidth - vw, boxSpill: box.scrollWidth - box.clientWidth,
    name: document.getElementById("jf-name").value, inputs: document.getElementById("jf-inputs").value, typing: !document.getElementById("chat-q-answer").hidden || !document.getElementById("chat-q-send").hidden};
})()`;

for (const width of [1280, 390, 320]) {
  test(`browser at ${width}: Draft, Revise, Sign & run and Run each show the question on screen; the card keeps its values`, { skip: SKIP && 'no browser' }, async (t) => {
    const w = await sheetWorld();
    writeFileSync(w.sheet, SHEET.replace('Total,,32', LONG));
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    await chrome.open(`http://127.0.0.1:${w.h.port}/`, width);
    assert.ok(await chrome.modelListed(), 'the Model box lists a model');
    const card = w.sheetCard();
    for (const [id, v] of [['jf-name', card.flowName], ['jf-job', card.job], ['jf-cap-money', card.capUsd], ['jf-dest-folder', card.destination], ['jf-inputs', card.inputs]]) await chrome.ev(SET(id, v));

    /** the box is open: measure it, say what is on screen @param {string} what */
    const check = async (what) => {
      assert.ok(await chrome.waitFor(OPEN, 20000), `${what}: the question shows`);
      const m = await chrome.ev(MEASURE);
      assert.ok(m.box && m.yes && m.no, `${what}: on screen ${JSON.stringify(m)}`);
      assert.deepEqual(m.words, ['Yes, leave it out', 'No, count it']);
      assert.match(m.text, /^About sheet "resume": Is the last row a total\?\nTotal, w+ /);
      assert.ok(m.text.length < 280, `${what}: the row is clipped (${m.text.length})`);
      assert.equal(m.typing, false, `${what}: no text box`);
      assert.ok(m.spill <= 0 && m.boxSpill <= 0, `${what}: no spill ${JSON.stringify(m)}`);
      assert.equal(m.name, card.flowName, `${what}: typed values stay`);
      assert.equal(m.inputs, card.inputs);
    };
    const main = async (label) => { assert.ok(await chrome.waitFor(`(function(){ var b = document.getElementById("chat-main-btn"); return !b.disabled && b.textContent === ${JSON.stringify(label)}; })()`, 40000), `the button reads ${label}: ${await chrome.ev('document.getElementById("chat-main-btn").textContent')}`); await chrome.ev(PRESS('chat-main-btn')); };
    const hidden = () => chrome.waitFor('document.getElementById("chat-question").hidden');
    const scrollTop = () => chrome.ev('window.scrollTo(0, 0); document.querySelectorAll("*").forEach(function(e){ if(e.scrollTop) e.scrollTop = 0; })');

    // wait for the money line under Cap $: if it lands just after the question opens it moves the question 2 px down (F361)
    assert.ok(await chrome.waitFor('document.getElementById("jf-cap-note").textContent !== ""', 20000), 'the money line under Cap $ shows');
    await main('Draft');
    await check('Draft');
    await scrollTop();
    await chrome.ev(PRESS('chat-q-agree'));
    assert.ok(await hidden(), 'the answer closes the box');

    // Revise (the plan is green): asks again
    assert.ok(await chrome.waitFor('!document.getElementById("chat-revise-btn").hidden', 60000), 'a green plan');
    // the plan reads green a moment before the draft process exits; a Revise in that gap is refused as `draft-live`
    await childGone(w, (await w.get('/api/author/live')).json().draft.draftId);
    await chrome.ev(PRESS('chat-revise-btn'));
    await scrollTop();
    await main('Draft');
    await check('Revise');
    await chrome.ev(PRESS('chat-q-drop'));
    assert.ok(await hidden());

    // Sign & run: the revise's answer serves until the file changes
    assert.ok(await chrome.waitFor('!document.getElementById("chat-revise-btn").hidden && document.getElementById("chat-main-btn").textContent === "Sign & run"', 60000), await chrome.ev('document.getElementById("chat-main-btn").textContent'));
    writeFileSync(w.sheet, SHEET.replace('Total,,32', LONG.replace(',32', ',33')));
    await scrollTop();
    await main('Sign & run');
    await check('Sign & run');
    await chrome.ev(PRESS('chat-q-agree'));
    assert.ok(await hidden());
    assert.ok(await chrome.waitFor('(function(){ var b = document.getElementById("chat-main-btn"); return !b.disabled && /^Sign [0-9a-f]{8} & run/.test(b.textContent); })()', 40000));
    await chrome.ev(PRESS('chat-main-btn'));
    assert.ok(await chrome.waitFor('document.getElementById("chat-question").hidden'), 'the second click uses the answer just given');
    await until(async () => (await w.get('/api/runs/job2/run-1')).status === 200, 60000);

    // Run a signed job (the Reuse card): asks
    // the Chat card lets go of the started run first: ask for the Reuse card until it opens
    await until(async () => { await chrome.ev(`window.fwdloopRunAgain({flow: "job2", runId: "run-1"})`); return chrome.waitFor('!document.getElementById("jf-run").hidden', 1000); }, 60000);
    await scrollTop();
    assert.ok(await chrome.waitFor('(function(){ var b = document.getElementById("chat-main-btn"); return !b.disabled && /^Run/.test(b.textContent); })()', 60000), await chrome.ev('document.getElementById("chat-main-btn").textContent'));
    const startsBefore = w.starts().length;
    await chrome.ev(PRESS('chat-main-btn'));
    assert.ok(await chrome.waitFor(OPEN, 20000), 'Reuse asks');
    const m = await chrome.ev(MEASURE);
    assert.ok(m.box && m.yes && m.no && m.spill <= 0, JSON.stringify(m));
    assert.equal(w.starts().length, startsBefore, 'nothing started');
    await chrome.ev(PRESS('chat-q-drop'));
    await until(() => w.starts().length > startsBefore, 20000);
  });
}
