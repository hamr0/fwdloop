// M22 piece H (F310): the Result tab's shape field names share one column as wide as the longest name (`--sf-k`), and Not checked text wraps inside its box.
// Copied from bareloop v0.66.0 (loop commit edd27932); real headless chromium on the page test/m19-s8-result-page.test.js drives. $0. Each test names the break that turns it red.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { readFileSync } from 'node:fs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { world } from './m10-am4-world.mjs';
import { buildShapePart } from '../src/shaperows.js';
import { shapeResultModel } from '../src/shaperesult.js';

const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const PAGE = readFileSync(new URL('../src/panel/index.html', import.meta.url), 'utf8');

const NAMES = ['title', 'p', 'price_in_euros_per_night', 'a_field_name_of_forty_characters_long_x'];
const fields = NAMES.map((name, k) => ({ name, spec: k === 0 ? { kind: 'text', required: true, minChars: 1 } : { kind: 'text', maxChars: 9 }, rule: 1, by: 'you' }));
const ok = Object.fromEntries(NAMES.map((n) => [n, 'abc']));
const bad = { ...ok, title: 'Second', p: 'x'.repeat(30) };
const model = shapeResultModel({ part: buildShapePart({ text: 't', fields }), results: [ok, bad], reds: ['#1:p:too-long:chars:30>9'], rules: ['each field is under 10 characters'] });
const LINES = [{ n: 1, text: 'List the items', rules: [], kind: 'shape', passed: false, shape: model, notChecked: ['x'.repeat(90) + ' whether each one is true'] }];

async function open(w, width) {
  const chrome = await launchChrome();
  if (!chrome) return null;
  CLOSERS.push(async () => chrome.close());
  await chrome.send('Page.enable');
  await chrome.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(function(){ var f = window.fetch; var lines = ${JSON.stringify(LINES)};
      window.fetch = function(u){ var s = String(u);
        if(/\\/api\\/runs\\/[^/]+\\/[^/]+\\/result$/.test(s)) return f.apply(this, arguments).then(function(r){ return r.json().then(function(d){ d.lines = lines; return new Response(JSON.stringify(d), {status: 200, headers: {"content-type": "application/json"}}); }); });
        return f.apply(this, arguments); }; })()`,
  });
  await chrome.open(`http://127.0.0.1:${w.port}/`, width);
  assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden'), 'the page opened the newest run');
  await chrome.ev('document.getElementById("tab-result").click()');
  assert.ok(await chrome.waitFor('document.querySelectorAll("[data-testid=shape-item]").length > 1'), 'the Result tab drew the fold');
  await chrome.ev('Array.from(document.querySelectorAll("[data-testid=shape-item]")).forEach(function(d){ d.open = true; })');
  return chrome;
}

const rects = 'Array.from(document.querySelectorAll("#result-body .sf-fl > div")).map(function(d){ var k = d.querySelector(".k").getBoundingClientRect(), v = d.querySelector(".v").getBoundingClientRect(); return {kw: Math.round(k.width * 10) / 10, vl: Math.round(v.left * 10) / 10}; })';

for (const width of [1280, 390, 320]) {
  test(`browser ${width}: every field name of every item shares one column (the values start at one x), the column is --sf-k wide, no spill, no sideways scroll`, { skip: SKIP && 'no browser' }, async (t) => {
    const w = await world();
    const chrome = await open(w, width);
    if (!chrome) { t.skip('no chromium installed'); return; }
    const longest = Math.max(...NAMES.map((n) => n.length)) + 1;
    assert.equal(await chrome.ev('document.querySelector("[data-testid=shape-fold]").style.getPropertyValue("--sf-k")'), `${longest}ch`, 'the fold carries the longest field name + 1 ch');
    const rs = await chrome.ev(rects);
    assert.equal(rs.length, NAMES.length * 2, 'two items, every field');
    assert.equal(new Set(rs.map((r) => r.vl)).size, 1, 'the values start at one x: the names share one column');
    assert.equal(new Set(rs.map((r) => r.kw)).size, 1);
    const flW = await chrome.ev('document.querySelector("#result-body .sf-fl").getBoundingClientRect().width');
    assert.ok(rs[0].kw > 84, `the column is wider than the old 84px (${rs[0].kw})`);
    assert.ok(rs[0].kw <= flW * 0.45 + 1, 'and never past 45% of the row');
    assert.equal(await chrome.ev('document.documentElement.scrollWidth <= window.innerWidth'), true, 'no horizontal page scroll');
    assert.equal(await chrome.ev('Array.from(document.querySelectorAll("#result-body .job-card, #result-body .sf-list, #result-body .sf-item, #result-body .sf-fl, #result-body .sf-fl > div, #result-body .k, #result-body .v, #result-body .ro-value")).filter(function(e){ var p = e.parentElement.getBoundingClientRect(); return e.getBoundingClientRect().right > p.right + 1; }).length'), 0, 'no box spills its parent');
    // the Not checked text (a 90-character unbroken token) wraps inside its box
    assert.equal(await chrome.ev('(function(){ var n = document.querySelector("[data-testid=result-line-notchecked]"); return n.scrollWidth <= n.clientWidth; })()'), true, 'the Not checked text wraps');
  });
}

test('browser 1280: a name that fits stays on ONE line (the column is as wide as the longest name, up to 45% of the row)', { skip: SKIP && 'no browser' }, async (t) => {
  const w = await world();
  const chrome = await open(w, 1280);
  if (!chrome) { t.skip('no chromium installed'); return; }
  assert.equal(await chrome.ev('Array.from(document.querySelectorAll("#result-body .sf-fl .k")).filter(function(k){ var g = document.createRange(); g.selectNodeContents(k); return k.textContent.length <= 24 && g.getClientRects().length > 1; }).length'), 0, 'no name that fits 45% of the row breaks across lines (the 39-character one is capped and wraps, never clipped)');
});

test('page source: the .k column is min(--sf-k, 45%), the name wraps (never clipped), .ro-value may shrink and wraps; no @container', () => {
  assert.match(PAGE, /\.sf-fl \.k\{flex:0 0 min\(var\(--sf-k,12ch\),45%\);color:var\(--text-dim\);overflow-wrap:anywhere;\}/);
  assert.match(PAGE, /\.ro-value\{[^}]*min-width:0;[^}]*overflow-wrap:anywhere;/);
  assert.doesNotMatch(PAGE, /@container/);
});
