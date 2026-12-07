// M24 amendment 5 (signed 2026-12-07), the page half: on the Result tab a failed run's note sits INSIDE the box of the job line whose step failed, right under "The checks",
// starts "Why it failed:", and never spills sideways at 1280, 390 or 320. $0: job2 run for real in process (test/m10-am4-world.mjs), the real panel, headless chromium.
// Must fail when: the note sits outside the box when its line is known; "The check said" shows; a passed run shows a "Why it failed" note.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { world } from './m10-am4-world.mjs';

const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';

async function open(w, width) {
  const chrome = await launchChrome();
  if (!chrome) return null;
  CLOSERS.push(async () => chrome.close());
  await chrome.send('Page.enable');
  await chrome.open(`http://127.0.0.1:${w.port}/`, width);
  assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden'), 'the page opened the newest run');
  await chrome.ev('document.getElementById("tab-result").click()');
  assert.ok(await chrome.waitFor('document.querySelectorAll("[data-testid=result-line]").length > 0'), 'the Result tab drew the line boxes');
  return chrome;
}

for (const width of [1280, 390, 320]) {
  test(`browser ${width}: the note is inside line 3's box, under "The checks", starts "Why it failed:", no sideways spill`, { skip: SKIP && 'no browser' }, async (t) => {
    const w = await world({ mode: 'red' });
    const chrome = await open(w, width);
    if (!chrome) { t.skip('no chromium installed'); return; }
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=result-gap]").length'), 1);
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=result-line] [data-testid=result-gap]").length'), 1, 'the note is inside a line box');
    assert.equal(await chrome.ev('document.querySelector("[data-testid=result-line] [data-testid=result-gap]").closest("[data-testid=result-line]").querySelector("h4").textContent'), 'Line 3', 'the box of the failed line');
    assert.match(await chrome.ev('document.querySelector("[data-testid=result-gap]").textContent'), /^Why it failed: \S/);
    const text = await chrome.ev('document.getElementById("result-body").textContent');
    assert.equal(text.includes('The check said'), false);
    assert.equal(text.includes('the model said done: true'), false);
    // under "The checks": the note follows the check list in the box
    assert.equal(await chrome.ev('(function(){ var g = document.querySelector("[data-testid=result-gap]"); var c = g.closest("[data-testid=result-line]").querySelector("[data-testid=result-checklist]"); return !!(c.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING); })()'), true);
    // measured: the note and its box fit the page; nothing spills sideways
    const m = await chrome.ev('(function(){ var g = document.querySelector("[data-testid=result-gap]").getBoundingClientRect(); var b = document.querySelector("[data-testid=result-gap]").closest("[data-testid=result-line]").getBoundingClientRect(); var d = document.documentElement; return { noteRight: Math.round(g.right), boxRight: Math.round(b.right), boxLeft: Math.round(b.left), noteLeft: Math.round(g.left), sw: d.scrollWidth, cw: d.clientWidth }; })()');
    console.log(`# width ${width}: ${JSON.stringify(m)}`);
    assert.ok(m.noteRight <= m.boxRight + 1 && m.noteLeft >= m.boxLeft - 1, 'the note stays inside its box');
    assert.ok(m.sw <= m.cw, 'no horizontal scroll');
  });
}

test('Must fail: a passed run draws no "Why it failed" note and no result-gap', { skip: SKIP && 'no browser' }, async (t) => {
  const w = await world({ mode: 'green' });
  const chrome = await open(w, 1280);
  if (!chrome) { t.skip('no chromium installed'); return; }
  assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=result-gap]").length'), 0);
  assert.equal((await chrome.ev('document.getElementById("result-body").textContent')).includes('Why it failed'), false);
});
