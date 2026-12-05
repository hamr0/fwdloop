// F307: an Audit fold header never spills out of its box at any window width, including 900-1000 where the page is two columns and the
// Audit pane is only ~209-309px wide (the phone wrapping rules were viewport-only).
// Must fail when: a header's scrollWidth exceeds its clientWidth (red on HEAD before the fix: nowrap tail), or the page scrolls sideways.
// Header heights and whether the tail sits on its own line are NOT checked: both depend on the installed font (heights were recorded on one
// machine's font; CI red 2026-12-02 run 46932471476 at 320, 2 lines instead of 3, with spill and sideways scroll fine; the tail flipped under
// Carlito at 1280 and 390). The signed bar (M21 am13g) is spill and sideways scroll only.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { cpSync, mkdirSync } from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HANDLES = [];
const CLOSERS = [];
after(() => Promise.all([...HANDLES.map((h) => h.close()), ...CLOSERS.map((c) => c())]));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';

async function door() {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-f307-'));
  const root = path.join(base, 'root');
  cpSync(path.join(HERE, 'fixtures', 'm21-am13f', 'root'), root, { recursive: true });
  mkdirSync(path.join(base, 'cfg'), { recursive: true });
  const h = remember(await createPanelServer({ port: 0, root, settings: { home: path.join(base, 'cfg'), env: {} } }));
  HANDLES.push(h);
  return h;
}

for (const width of [900, 1000, 1100, 1279, 1280, 641, 700, 800, 899, 390, 320]) {
  test(`F307 at ${width}: no Audit fold header spills, the page does not scroll sideways`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const h = await door();
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelectorAll(".audit-group.audit-fold h4.audit-status-header").length === 4', 20000), 'four folds');
    const heads = JSON.parse(await chrome.ev(`JSON.stringify(Array.from(document.querySelectorAll(".audit-group.audit-fold h4.audit-status-header")).map(function(e){
      return { spill: e.scrollWidth - e.clientWidth };
    }))`));
    assert.ok(heads.every((x) => x.spill <= 1), `a header spills: ${JSON.stringify(heads.map((x) => x.spill))}`);
    assert.ok(await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, 'sideways scroll');
  });
}

// F307 redesign: whenever the Audit side is too narrow for the full try table, the Audit uses the phone layout (headers AND table) by one shared
// media list. The sweep loads the page once and changes only the viewport (setDeviceMetricsOverride re-lays the page out), every 10px from 320 to 1920,
// all folds open: nothing in the Audit scrolls sideways (page, #right-pane-body, any overflow auto/scroll box) and no fold header spills.
async function openAudit(chrome, width) {
  const h = await door();
  await chrome.open(`http://127.0.0.1:${h.port}/`, width);
  assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
  await chrome.ev('document.getElementById("tab-audit").click()');
  assert.ok(await chrome.waitFor('document.querySelectorAll(".audit-group.audit-fold h4.audit-status-header").length === 4', 20000), 'four folds');
  await chrome.ev('Array.from(document.querySelectorAll(".audit-group.audit-fold h4.audit-status-header")).forEach(function(h){ if(h.getAttribute("aria-expanded") !== "true") h.click(); })');
  assert.ok(await chrome.waitFor('document.querySelectorAll(".audit-group.audit-fold tr.audit-tap").length > 0', 20000), 'try rows');
}
const SPILLS = `JSON.stringify((function(){
  var out = [], pane = document.getElementById("panel-audit");
  function chk(e, why){ if(e.scrollWidth - e.clientWidth > 1) out.push(why + " " + (e.id || e.className || e.tagName) + " " + (e.scrollWidth - e.clientWidth)); }
  chk(document.documentElement, "page");
  for(var a = pane; a; a = a.parentElement) { var o = getComputedStyle(a).overflowX; if(o === "auto" || o === "scroll") chk(a, "ancestor"); }
  pane.querySelectorAll("*").forEach(function(e){ var o = getComputedStyle(e).overflowX; if(o === "auto" || o === "scroll") chk(e, "inner"); });
  document.querySelectorAll(".audit-group.audit-fold h4.audit-status-header").forEach(function(e){ chk(e, "header"); });
  pane.querySelectorAll("table").forEach(function(e){ if(e.getBoundingClientRect().right - pane.getBoundingClientRect().right > 1) out.push("table past the pane"); });
  return out;
})())`;

test('F307 sweep: every 10px from 320 to 1920 the Audit never scrolls sideways and no fold header spills', { skip: SKIP && 'no browser' }, async (t) => {
  const chrome = await launchChrome();
  if (!chrome) { t.skip('no chromium installed'); return; }
  CLOSERS.push(async () => chrome.close());
  await openAudit(chrome, 320);
  const bad = [];
  let n = 0;
  for (let w = 320; w <= 1920; w += 10) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 600 });
    await new Promise((r) => setTimeout(r, 60));
    const spills = JSON.parse(await chrome.ev(SPILLS));
    n += 1;
    if (spills.length) bad.push(`${w}: ${spills.join(', ')}`);
  }
  assert.equal(n, 161);
  assert.deepEqual(bad, [], `widths that spill sideways:\n${bad.join('\n')}`);
});

for (const width of [1000, 1280]) {
  test(`F307 at ${width}: a click on a try row opens it and its detail shows`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    await openAudit(chrome, width);
    await chrome.ev('document.querySelector(".audit-group.audit-fold tr.audit-tap").click()');
    const opened = await chrome.ev('(function(){ var tr = document.querySelector(".audit-group.audit-fold tr.audit-tap"); var d = tr.querySelector("td.am-detail"); return tr.classList.contains("open") && tr.getAttribute("aria-expanded") === "true" && getComputedStyle(d).display !== "none"; })()');
    assert.equal(opened, true, 'the row opens');
    const detail = await chrome.ev('document.querySelector(".audit-group.audit-fold tr.audit-tap td.am-detail").innerText');
    assert.match(detail, /result:[\s\S]*action:[\s\S]*close:[\s\S]*cost:[\s\S]*time:/, `the opened detail carries the row's own lines: ${JSON.stringify(detail)}`);
  });
}

// the switch point: the full try table (a real table) is in force just outside the one-line ranges (811-899 and 1441-1920), the one-line layout (display:block table, flex rows, hidden thead) inside them
for (const [width, full] of [[810, false], [850, true], [1000, false], [1440, false], [1500, true]]) {
  test(`F307 at ${width}: the ${full ? 'full table' : 'one-line'} layout is in force`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    await openAudit(chrome, width);
    const L = JSON.parse(await chrome.ev(`JSON.stringify((function(){ var g = document.querySelector(".audit-group.audit-fold table"), tr = g.querySelector("tr.audit-tap");
      return { table: getComputedStyle(g).display, row: getComputedStyle(tr).display, theadW: g.querySelector("thead").getBoundingClientRect().width }; })())`));
    if (full) { assert.equal(L.table, 'table', JSON.stringify(L)); assert.equal(L.row, 'table-row', JSON.stringify(L)); assert.ok(L.theadW > 100, `the table head shows: ${JSON.stringify(L)}`); }
    else { assert.equal(L.table, 'block', JSON.stringify(L)); assert.equal(L.row, 'flex', JSON.stringify(L)); assert.ok(L.theadW <= 1, `the table head is hidden: ${JSON.stringify(L)}`); }
  });
}
