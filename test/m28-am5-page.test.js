// M28 am5 and am5a (signed): Flat shows what Grouped shows, a Flat row opens to its try, both views hold `what the AI wrote`, nothing is cut or scrolls sideways. Real panel, runs written by the real runner
// (fake provider, $0). Must fail when: a block or a try detail shows in Grouped but not in Flat; the AI's text is shortened or shown under another try; the Flat list is cut; the page scrolls sideways.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { buildWorld } from './m4d-am29-world.mjs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { appendTool } from '../src/diary.js';

const HANDLES = [];
const CLOSERS = [];
after(async () => { for (const h of HANDLES) await h.close(); for (const c of CLOSERS) await c(); });
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1' && 'no browser';
const STEP = 'resume-summary';
// the schedule, the Needs-you line and the checks block, added to the server's answer: this world has none, and all three are blocks of the Audit
const ADD_TOP = `(() => { const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if (!/\\/audit$/.test(String(u).split('?')[0])) return r;
  const j = await r.json(); j.schedule = { sign: '[\\u00b7]', word: 'off', head: 'Every day', rows: [{ label: 'set', stamp: '01/01 10:00', text: 'by you' }] }; j.needsLeft = 'Removed by you.';
  j.auditChecks = { sign: '\\u2713', tone: 'green', checks: [], notChecked: [], always: [{ text: 'the file exists', tag: '$', result: 'passed' }], lines: [] };
  return new Response(JSON.stringify(j), { status: r.status, headers: { 'content-type': 'application/json' } }); }; })()`;

async function open(t, { width = 1280, world = { redo: true, redoFails: true }, shape, init } = {}) {
  const chrome = await launchChrome();
  if (!chrome) { t.skip('no chromium installed'); return null; }
  CLOSERS.push(async () => chrome.close());
  const w = await buildWorld(world);
  if (shape) shape(w);
  const h = remember(await createPanelServer({ port: 0, root: w.root, settings: { home: w.home, env: {} } }));
  HANDLES.push(h);
  if (init) { await chrome.send('Page.enable'); await chrome.send('Page.addScriptToEvaluateOnNewDocument', { source: init }); }
  await chrome.open(`http://127.0.0.1:${h.port}/`, width);
  assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000), 'the page opened the newest run');
  await chrome.ev('document.getElementById("tab-audit").click()');
  assert.ok(await chrome.waitFor(`document.querySelector("#audit-tbody tr") && document.querySelector("[data-testid=audit-fold-body-${STEP}]")`, 20000));
  return { chrome, w };
}
const view = (chrome, v) => chrome.ev(`document.querySelector('.chip[data-view="${v}"]').click()`);
const seen = (sel) => `Array.from(document.querySelectorAll('${sel}')).filter(function(e){ return e.getClientRects().length > 0; })`;
const TOP = '[data-testid="audit-group-schedule"], [data-testid="audit-needs-left"], [data-testid="audit-checks-group"]';

// every fact drawn about a try under `root`, as one line each
const FACTS = `window.__facts = function(sel){
  var root = document.querySelector(sel), out = [];
  var n = function(s){ return String(s).replace(/\\s+/g, ' ').trim(); };
  var stepOf = function(el){ var w = el.closest('[data-testid^="audit-grid-"], [data-testid^="audit-fold-body-"]'); return (w ? w.getAttribute('data-testid') : '').replace(/^audit-(grid|fold-body)-/, '').replace(/-open-.*$/, ''); };
  var each = function(q, f){ Array.prototype.forEach.call(root.querySelectorAll(q), f); };
  each('table.grid', function(t){
    var heads = Array.from(t.tHead.rows[0].cells).slice(1).map(function(c){ return n(c.textContent); });
    Array.from(t.tBodies[0].rows).forEach(function(r){
      if(r.classList.contains('step-sub')) return;
      var q = n(r.cells[0].textContent);
      Array.from(r.cells).slice(1).forEach(function(c, i){ if(/^told /.test(q) && c.querySelector('.none')) return; out.push([stepOf(t), heads[i], q, n(c.textContent)].join(' | ')); });
    });
  });
  each('.fx-row', function(e){ out.push([stepOf(e), 'err', n(e.textContent)].join(' | ')); });
  each('.audit-judged', function(e){ out.push([stepOf(e), 'judged', n(e.textContent)].join(' | ')); });
  each('table.rounds-table tbody tr', function(r){ out.push([stepOf(r), 'round', Array.from(r.cells).map(function(c){ return n(c.textContent); }).join(' / ')].join(' | ')); });
  each('[data-testid="audit-said"]', function(e){ var tr = e.closest('[data-fxtry]'); out.push([stepOf(e), 'said', tr ? tr.getAttribute('data-fxtry') : '', e.querySelector('.rf-body').textContent].join(' | ')); });
  each('[data-testid="audit-try-line"]', function(e){ out.push([stepOf(e), 'try', n(e.textContent)].join(' | ')); });
  return Array.from(new Set(out));
}`;
// open every fold and button under `sel` (a few rounds: opening one draws more)
const EXPAND = (sel) => `(async () => { var root = document.querySelector('${sel}');
  for (var i = 0; i < 4; i += 1) {
    root.querySelectorAll('h4[role="button"][aria-expanded="false"], [data-fxrow][aria-expanded="false"], [data-hint][aria-expanded="false"], [data-memo][aria-expanded="false"]').forEach(function(b){ if(b.getAttribute('aria-expanded') === 'false') b.click(); });
    root.querySelectorAll('details:not([open])').forEach(function(d){ d.open = true; });
    await new Promise(function(r){ setTimeout(r, 50); });
  }
})()`;
const ROWS = '#audit-tbody > tr.audit-tap';
const openAll = `Array.from(document.querySelectorAll('${ROWS}')).forEach(function(r){ r.click(); })`;

test('every block that is not a step card is the same, and visible, in Grouped and in Flat', { skip: SKIP }, async (t) => {
  const o = await open(t, { init: ADD_TOP });
  if (!o) return;
  const { chrome } = o;
  const inGrouped = await chrome.ev(`${seen(TOP)}.map(function(e){ return e.getAttribute('data-testid') + ': ' + e.textContent; })`);
  assert.equal(inGrouped.length, 3, `the three blocks are there: ${inGrouped}`);
  // anything else that is put among the step cards is a block Flat does not get
  assert.deepEqual(await chrome.ev(`Array.from(document.getElementById('audit-groups').children).map(function(e){ return e.getAttribute('data-testid'); }).filter(function(id){ return !/^audit-group-(?!schedule)|^audit-stop-divider/.test(id); })`), []);
  await view(chrome, 'flat');
  assert.deepEqual(await chrome.ev(`${seen(TOP)}.map(function(e){ return e.getAttribute('data-testid') + ': ' + e.textContent; })`), inGrouped);
});

test('opened Flat rows show every try detail Grouped shows', { skip: SKIP }, async (t) => {
  const o = await open(t);
  if (!o) return;
  const { chrome } = o;
  await chrome.ev(FACTS);
  await chrome.ev(EXPAND('#audit-groups'));
  const grouped = await chrome.ev('window.__facts("#audit-groups")');
  assert.ok(grouped.some((x) => x.includes('| said |')) && grouped.some((x) => x.includes('| round |')) && grouped.some((x) => x.includes('| try |')), `thin world: ${grouped.length}`);
  await view(chrome, 'flat');
  await chrome.ev(openAll);
  await chrome.ev(EXPAND('#audit-tbody'));
  const flat = new Set(await chrome.ev('window.__facts("#audit-tbody")'));
  assert.deepEqual(grouped.filter((x) => !flat.has(x)), []);
});

test('what the AI wrote is each try\'s own text, whole', { skip: SKIP }, async (t) => {
  const o = await open(t);
  if (!o) return;
  const { chrome, w } = o;
  const texts = JSON.parse(readFileSync(path.join(w.runDir, 'log.json'), 'utf8')).attempts.filter((a) => a.step === STEP).map((a) => a.modelOutput.text);
  const got = await chrome.ev(`Array.from(document.querySelectorAll('[data-testid="audit-grid-${STEP}"] [data-fxtry] [data-testid="audit-said"]')).map(function(d){ return [d.querySelector('summary').textContent, d.open, d.querySelector('pre').textContent]; })`);
  assert.deepEqual(got, texts.map((x) => ['what the AI wrote', false, x]));
});

test('a saved text whose row is of no try of the fold still shows in Grouped, as in Flat', { skip: SKIP }, async (t) => {
  // no saved run has such a row: the server's answer is changed on the way to the page
  const o = await open(t, { init: `(() => { const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if (!/\\/audit$/.test(String(u).split('?')[0])) return r;
    const j = await r.json(); const first = j.groups.find((x) => x.step === '${STEP}').rows.find((x) => x.said), n = first.attempt; delete first.foldTry;
    j.rows.forEach((x) => { if (x.step === '${STEP}' && x.said && x.attempt === n) delete x.foldTry; });
    return new Response(JSON.stringify(j), { status: r.status, headers: { 'content-type': 'application/json' } }); }; })()` });
  if (!o) return;
  const { chrome } = o;
  const texts = (root) => chrome.ev(`Array.from(document.querySelectorAll('${root} [data-testid="audit-said"] pre')).map(function(e){ return e.textContent; }).sort()`);
  const grouped = await texts(`[data-testid="audit-fold-body-${STEP}"]`);
  await view(chrome, 'flat');
  await chrome.ev(openAll);
  const flat = await texts(`#audit-tbody [data-testid^="audit-fold-body-${STEP}-open-"]`);
  const alone = await texts('#audit-tbody > tr.audit-open .audit-open-box > [data-testid="audit-said"]');
  assert.equal(alone.length, 1);
  assert.deepEqual(grouped, [...flat, ...alone].sort());
});

test('a Flat row opens by click, Enter and Space, stays open when the page repaints, and a click inside does not close it', { skip: SKIP }, async (t) => {
  const o = await open(t);
  if (!o) return;
  const { chrome } = o;
  await view(chrome, 'flat');
  const row = (i) => `document.querySelectorAll('${ROWS}')[${i}]`;
  const shown = () => chrome.ev(`${seen('#audit-tbody > tr.audit-open')}.length`);
  const key = (i, k) => chrome.ev(`${row(i)}.dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', bubbles: true }))`);
  await chrome.ev(`${row(0)}.click()`);
  assert.equal(await shown(), 1);
  await chrome.ev(`document.querySelector('#audit-tbody > tr.audit-open summary').click()`);
  assert.equal(await shown(), 1, 'a click inside keeps it open');
  await chrome.ev(`${row(0)}.click()`);
  assert.equal(await shown(), 0);
  await key(0, 'Enter');
  await key(1, ' ');
  assert.equal(await shown(), 2);
  await key(1, ' ');
  assert.equal(await shown(), 1);
  // the filter chip repaints the list, as the poll of a working run does
  await chrome.ev(`document.querySelector('.chip[data-audit-filter="all"]').click()`);
  assert.equal(await shown(), 1, 'still open after a repaint');
  assert.deepEqual(await chrome.ev(`[${row(0)}.classList.contains('open'), ${row(0)}.getAttribute('aria-expanded'), ${row(1)}.classList.contains('open')]`), [true, 'true', false]);
  // another filter: the same row, not the row now at its place
  const first = await chrome.ev(`${row(0)}.textContent`);
  await chrome.ev(`document.querySelector('.chip[data-audit-filter="human"]').click()`);
  assert.equal(await chrome.ev(`Array.from(document.querySelectorAll('${ROWS}.open')).filter(function(r){ return r.textContent !== ${JSON.stringify(first)}; }).length`), 0);
});

for (const [name, working, words] of [['an ended run', false, 'not recorded'], ['a working run', true, 'saved when the run pauses or ends']]) {
  test(`${name} with no saved text: the fold says ${words}`, { skip: SKIP }, async (t) => {
    const o = await open(t, {
      world: {},
      shape: (w) => {
        rmSync(path.join(w.runDir, 'log.json'));
        if (working) { writeFileSync(path.join(w.root, 'job2', 'history.jsonl'), ''); rmSync(path.join(w.runDir, 'pids.jsonl')); }
      },
    });
    if (!o) return;
    const got = await o.chrome.ev(`Array.from(document.querySelectorAll('[data-testid="audit-grid-${STEP}"] [data-testid="audit-said"] .rf-body')).map(function(e){ return e.textContent; })`);
    assert.deepEqual(got, [words, words]);
  });
}

test('no sideways scroll and no short box at any width, with every row open; the column names stay in view', { skip: SKIP }, async (t) => {
  const o = await open(t, {
    shape: (w) => {
      for (let i = 0; i < 25; i += 1) appendTool(w.runDir, { step: STEP, try: 1, round: 1, at: new Date().toISOString(), tool: 'read', path: `inputs/a-very-long-folder-name-that-could-push-the-table-wider-than-a-phone/file-${i}.md`, decision: 'allow', rule: null });
      // a gap with one long word and no space, as a saved run has (a cite of a long cell address)
      const audit = path.join(w.runDir, 'audit.jsonl');
      writeFileSync(audit, readFileSync(audit, 'utf8').replace(/"gap":"705 words/, `"gap":"${'artifacts/aging_text!K2:'.repeat(12)} 705 words`));
    },
  });
  if (!o) return;
  const { chrome } = o;
  await view(chrome, 'flat');
  await chrome.ev(openAll);
  await chrome.ev(EXPAND('#audit-tbody'));
  const bad = [];
  for (const width of [320, 340, 390, 480, 700, 810, 811, 840, 860, 899, 900, 1000, 1280, 1440, 1441, 1600, 1920]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width, height: 700, deviceScaleFactor: 1, mobile: false });
    const m = await chrome.ev(`(function(){
      var doc = document.documentElement, wrap = document.getElementById('audit-flat-wrap'), pane = wrap.closest('.pane-body'), table = wrap.querySelector('table'), out = [];
      if(doc.scrollWidth > doc.clientWidth + 1) out.push('page sideways +' + (doc.scrollWidth - doc.clientWidth));
      if(getComputedStyle(pane).overflowX !== 'visible' && pane.scrollWidth > pane.clientWidth + 1) out.push('pane sideways +' + (pane.scrollWidth - pane.clientWidth));
      if(getComputedStyle(wrap).maxHeight !== 'none') out.push('the list has a short box');
      if(table.getBoundingClientRect().right > Math.min(innerWidth, pane.getBoundingClientRect().right) + 1) out.push('table past the pane');
      Array.prototype.forEach.call(table.querySelectorAll('.audit-open-box'), function(x){ if(x.scrollWidth > x.clientWidth + 1) out.push('opened row wider than its box'); });
      if(getComputedStyle(table.tHead).position !== 'absolute'){
        var rows = Array.from(table.tBodies[0].rows).filter(function(r){ return r.getClientRects().length; });
        rows[Math.floor(rows.length / 2)].scrollIntoView({ block: 'center' });
        var th = table.tHead.rows[0].cells[0], h = th.getBoundingClientRect(), top = document.elementFromPoint(h.left + h.width / 2, h.top + h.height / 2);
        if(!(h.top >= 0 && h.bottom <= innerHeight && top && th.contains(top))) out.push('column names lost at ' + Math.round(h.top));
        pane.scrollTop = 0; window.scrollTo(0, 0);
      }
      return Array.from(new Set(out));
    })()`);
    if (m.length) bad.push(`${width}: ${m.join(', ')}`);
  }
  assert.deepEqual(bad, []);
});

test('a run with no diary (no step fold): a row of the Grouped table and of Flat opens to what the AI wrote', { skip: SKIP }, async (t) => {
  const chrome = await launchChrome();
  if (!chrome) { t.skip('no chromium installed'); return; }
  CLOSERS.push(async () => chrome.close());
  const w = await buildWorld();
  rmSync(path.join(w.runDir, 'diary.jsonl'));
  const h = remember(await createPanelServer({ port: 0, root: w.root, settings: { home: w.home, env: {} } }));
  HANDLES.push(h);
  await chrome.open(`http://127.0.0.1:${h.port}/`, 1280);
  assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
  await chrome.ev('document.getElementById("tab-audit").click()');
  assert.ok(await chrome.waitFor(`document.querySelector("#audit-tbody tr") && document.querySelector("[data-testid=audit-table-grouped-jd-text]")`, 20000));
  const texts = (sel) => chrome.ev(`${seen(sel)}.map(function(e){ return e.querySelector('pre').textContent; })`);
  // a step with one try opens its one row with the group, and that shows what it opens to
  await chrome.ev('document.querySelector("#audit-group-jd-text h4").click()');
  await chrome.ev('document.querySelector("#audit-group-jd-text details[data-testid=audit-said]").open = true');
  assert.deepEqual(await texts('#audit-group-jd-text [data-testid="audit-said"]'), ['jd']);
  await view(chrome, 'flat');
  await chrome.ev(openAll);
  await chrome.ev(EXPAND('#audit-tbody'));
  assert.deepEqual((await texts('#audit-tbody [data-testid="audit-said"]')).filter((x) => x === 'jd'), ['jd']);
});

// the Flat table's own rules must not reach the tables inside an opened row: they are drawn as in Grouped
test('the tables inside an opened Flat row are laid out as the same tables in Grouped', { skip: SKIP }, async (t) => {
  const o = await open(t);
  if (!o) return;
  const { chrome } = o;
  const styles = (root) => chrome.ev(`(function(){ var out = {};
    ['table.grid', 'table.grid thead', 'table.grid th', 'table.grid tbody', 'table.grid tr', 'table.grid td', 'table.rounds-table', 'table.rounds-table thead', 'table.rounds-table th', 'table.rounds-table tr', 'table.rounds-table td'].forEach(function(q){
      var e = document.querySelector('${root} ' + q); if(!e) return;
      var s = getComputedStyle(e);
      out[q] = [s.display, s.position, s.whiteSpace, s.overflow, s.flexWrap, s.borderBottomStyle, s.paddingTop + ' ' + s.paddingLeft];
    });
    return out; })()`);
  const bad = [];
  for (const width of [1600, 1280, 860, 390]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await view(chrome, 'grouped');
    await chrome.ev(EXPAND('#audit-groups'));
    const grouped = await styles(`[data-testid=audit-fold-body-${STEP}]`);
    await view(chrome, 'flat');
    await chrome.ev(`Array.from(document.querySelectorAll('${ROWS}:not(.open)')).forEach(function(r){ r.click(); })`);
    await chrome.ev(EXPAND('#audit-tbody'));
    const flat = await styles(`[data-testid^=audit-fold-body-${STEP}-open-]`);
    assert.equal(Object.keys(grouped).length, 11, Object.keys(grouped).join());
    for (const k of Object.keys(grouped)) if (JSON.stringify(grouped[k]) !== JSON.stringify(flat[k])) bad.push(`${width} ${k}: ${grouped[k]} | ${flat[k]}`);
  }
  assert.deepEqual(bad, []);
});
