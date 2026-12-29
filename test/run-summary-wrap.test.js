// The Run tab's Summary: a red that holds one long unbroken word (a network address in the `why:` row) wraps inside the box instead of running past a phone's edge.
// Must fail when: anything of the Run tab ends past the window edge at 1280, 390 or 320, or the word is cut. Real panel page in headless chromium (skips when none). $0.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { killChildrenAfter } from './m4e-world.mjs';
import { greenWorld, seedGreen } from './m9-trigger-world.mjs';

killChildrenAfter();
const CLOSERS = [];
after(async () => { for (const c of CLOSERS) await c(); });
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const RED = 'No answer from 2600:9000:2715:0:3d00:c8:4:9d02:443:2600:9000:2715:0:3d00:c8:4:9d02:443 after 3 tries';

for (const width of [1280, 390, 320]) {
  test(`run summary ${width}px: a long unbroken word in the why row wraps, whole, inside the window`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(() => chrome.close());
    const g = await greenWorld();
    const runDir = seedGreen(g.w, 'job2', 'seed-fail');
    const history = path.join(g.flowDir, 'history.jsonl');
    const rows = readFileSync(history, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    writeFileSync(history, rows.map((r) => `${JSON.stringify(r.runId === 'seed-fail' ? { ...r, outcome: 'red' } : r)}\n`).join(''));
    writeFileSync(path.join(runDir, 'log.json'), JSON.stringify({ red: RED, artifacts: {}, attempts: [] }));
    await chrome.open(`http://127.0.0.1:${g.w.h.port}/`, width);
    assert.ok(await chrome.waitFor('document.querySelectorAll(".rl-card").length > 0', 15000));
    await chrome.ev('Array.from(document.querySelectorAll(".rl-card")).filter(function(e){ return /seed-fail/.test(e.textContent); })[0].click()');
    const WHY = 'document.querySelector("[data-testid=summary-why] .sum-val")';
    assert.ok(await chrome.waitFor(`${WHY} && ${WHY}.textContent.indexOf("No answer from") === 0 && ${WHY}.offsetWidth > 0`, 15000), 'the why row is drawn');
    assert.equal(await chrome.ev(`${WHY}.textContent`), RED, 'the text is whole');
    // the box of every element, and of the drawn text itself (an unbroken word can run past its own span)
    const past = await chrome.ev(`(function(){
      var vw = document.documentElement.clientWidth, out = [], range = document.createRange();
      var right = function(e){ var r = e.getBoundingClientRect().right; range.selectNodeContents(e); return Math.max(r, range.getBoundingClientRect().right); };
      document.querySelectorAll("#panel-run, #panel-run *").forEach(function(e){ if(right(e) > vw + 0.5) out.push((e.getAttribute("data-testid") || e.className || e.tagName) + " " + Math.round(right(e)) + " in " + vw); });
      return out; })()`);
    assert.deepEqual(past, []);
    assert.equal(await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0, 'no sideways scroll');
  });
}
