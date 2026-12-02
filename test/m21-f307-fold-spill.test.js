// F307: an Audit fold header never spills out of its box at any window width, including 900-1000 where the page is two columns and the
// Audit pane is only ~209-309px wide (the phone wrapping rules were viewport-only). The headers that fit today (1280, 390, 320) stay as they are.
// Must fail when: a header's scrollWidth exceeds its clientWidth at 900/1000/1100 (red on HEAD before the fix: nowrap tail), the page scrolls sideways,
// or a header at 1280/390/320 changes its height or whether its tail sits on its own line.
// Heights were recorded on this machine's default font; a different font moves a line by a pixel or two, so heights are compared with a 2px
// tolerance per line count and the font-independent signal (the tail's top offset, 0 = same line) is compared exactly as 0 / not 0.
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

// per width: [header height, tail on its own line (true) or beside the name (false)] for the 4 folds of aging-live-1 run-1, recorded before the fix
const SAME = {
  // 1280 now takes the phone layout too (the full try table does not fit the 635px pane): was [[20,false],[20,false],[78,false],[19.5,false]] before the F307 redesign
  1280: [[41.5, true], [20, false], [82, true], [82, true]],
  390: [[58, true], [40, true], [112, true], [94, true]],
  320: [[58, true], [60, true], [112, true], [94, true]],
};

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
  test(`F307 at ${width}: no Audit fold header spills, the page does not scroll sideways${SAME[width] ? ', the headers look as they did' : ''}`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const h = await door();
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelectorAll(".audit-group.audit-fold h4.audit-status-header").length === 4', 20000), 'four folds');
    const heads = JSON.parse(await chrome.ev(`JSON.stringify(Array.from(document.querySelectorAll(".audit-group.audit-fold h4.audit-status-header")).map(function(e){
      var t = e.querySelector(".audit-fold-tail"), n = e.querySelector(".audit-fold-name");
      return { spill: e.scrollWidth - e.clientWidth, height: e.getBoundingClientRect().height, tailTop: t ? t.getBoundingClientRect().top - e.getBoundingClientRect().top : 0, nameW: n ? n.getBoundingClientRect().width : 0 };
    }))`));
    assert.ok(heads.every((x) => x.spill <= 1), `a header spills: ${JSON.stringify(heads.map((x) => x.spill))}`);
    assert.ok(await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth') <= 0, 'sideways scroll');
    if (SAME[width]) {
      heads.forEach((x, i) => {
        const [height, own] = SAME[width][i];
        assert.ok(Math.abs(x.height - height) <= 2, `fold ${i} height ${x.height}, was ${height}`);
        assert.equal(x.tailTop > 1, own, `fold ${i}: tail on its own line`);
      });
    }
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
