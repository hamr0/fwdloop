// M28 am5, am5a and am5b (signed): Flat shows what Grouped shows, a Flat row opens to its try, both views hold `what the AI wrote`, nothing is cut or scrolls sideways. Real panel, runs written by the real runner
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
import { LEARNINGS_FILE } from '../src/runnames.js';

const HANDLES = [];
const CLOSERS = [];
after(async () => { for (const h of HANDLES) await h.close(); for (const c of CLOSERS) await c(); });
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1' && 'no browser';
const STEP = 'resume-summary';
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

// M28 am5b replaces am5 item 1 for Flat: no fold above the list, each row of the schedule fold and of the checks fold is a row of the list. Must fail when: Flat shows a fold above the list, or such a row is in Grouped and not in Flat.
const row = (text, by, result, extra) => ({ text, by, result, ...(result === 'not-checked' ? {} : { kind: 'truth' }), ...extra });
const topPayload = (nLines) => {
  const lines = Array.from({ length: nLines }, (_, i) => ({ n: i + 1, text: `job line ${i + 1}`,
    checks: [row(`summary under ${300 + i} words`, 'you', 'passed'), row(`names the role ${i}`, 'agent', 'failed', { why: `705 words, ${'artifacts/aging_text!K2:'.repeat(6)}` })],
    notChecked: [row(`reads well ${i}`, 'you', 'not-checked', { why: 'No check was picked for it' })] }));
  const always = [row('the file exists', 'default', 'passed', { kind: 'file' }), row('done: true', 'default', 'none', { kind: 'file' })];
  const jobNotChecked = [row('tone is kind', null, 'not-checked')];
  return {
    schedule: { sign: '[\u00b7]', word: 'waiting', head: 'every day at 10:00 \u00b7 from run-1', rows: [{ label: 'this run', stamp: '12/31 10:00', text: 'by hand.' }, { label: 'tries', stamp: '', text: 'none' }] },
    needsLeft: 'removed from Needs you after 7 days',
    auditChecks: { sign: '[\u2717]', tone: 'red', checks: lines.flatMap((l) => l.checks), notChecked: lines.flatMap((l) => l.notChecked), always, lines, jobNotChecked, readNotes: ['the sheet was read as one table'], notCheckedWord: 'you judge these at Accept' },
  };
};
const addTop = (payload) => `(() => { const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if (!/\\/audit$/.test(String(u).split('?')[0])) return r;
  const j = await r.json(); Object.assign(j, ${JSON.stringify(payload)});
  return new Response(JSON.stringify(j), { status: r.status, headers: { 'content-type': 'application/json' } }); }; })()`;
const FOLDS = '[data-testid="audit-group-schedule"], [data-testid="audit-checks-group"]';
const TOP_ROWS = '#audit-tbody > tr[data-testid="audit-flat-top"]';
const filter = (chrome, f) => chrome.ev(`document.querySelector('.chip[data-audit-filter="${f}"]').click()`);
const cells = `Array.from(document.querySelectorAll('${TOP_ROWS}')).map(function(tr){ var o = {}; ['Attempt','Step','Action','Gap','Cost','Verdict','Close','Time'].forEach(function(k){ o[k] = tr.querySelector('td[data-label="' + k + '"]').textContent; }); return o; })`;
// what Grouped's two folds hold, read off their own rows, as the Flat cells must say it
const GROUPED_ROWS = `(function(){
  var out = [], q = function(e, s){ var x = e.querySelector(s); return x ? x.textContent : ''; };
  var blank = function(step){ return { Attempt: '', Step: step, Action: '', Gap: '', Cost: '', Verdict: '', Close: '', Time: '' }; };
  var badge = q(document, '[data-testid="audit-schedule-sign"]');
  out.push(Object.assign(blank('schedule'), { Gap: q(document, '[data-testid="audit-schedule-head"]'), Verdict: badge.slice(badge.indexOf(' ') + 1) }));
  document.querySelectorAll('[data-testid="audit-table-schedule"] tbody tr').forEach(function(tr){ var c = function(k){ return q(tr, 'td[data-label="' + k + '"]'); };
    out.push(Object.assign(blank('schedule'), { Action: c('Step'), Time: c('Action'), Gap: c('Verdict') })); });
  var many = document.querySelectorAll('[data-testid="audit-line"]').length > 1;
  document.querySelectorAll('[data-testid="audit-check-row"]').forEach(function(r){
    var line = r.closest('[data-testid="audit-line"]');
    var why = q(r, '.ck-why .hint') || q(r, '[data-testid="audit-check-why"]');
    var t = r.querySelector('.ck-t').cloneNode(true); var d = t.querySelector('details'); if(d) d.remove();
    out.push(Object.assign(blank('checks'), { Action: many ? (line ? q(line, '.lbl') : 'Every line') : '',
      Gap: [[q(r, '.tagcol'), q(r, '.kind'), t.textContent.trim()].filter(Boolean).join(' '), why].filter(Boolean).join(' \u00b7 '), Verdict: q(r, '.st-word') || 'not checked' }));
  });
  document.querySelectorAll('[data-testid="audit-read-note"]').forEach(function(n){ out.push(Object.assign(blank('checks'), { Gap: n.textContent })); });
  return out;
})()`;

for (const nLines of [1, 3]) {
  test(`${nLines} job line(s): Flat has no fold above the list; each schedule and checks row of Grouped is a row of it, under All only`, { skip: SKIP }, async (t) => {
    const o = await open(t, { init: addTop(topPayload(nLines)) });
    if (!o) return;
    const { chrome } = o;
    const want = await chrome.ev(GROUPED_ROWS);
    assert.equal(want.length, 3 + 3 * nLines + 3 + 1, `thin world: ${want.length}`);   // schedule, each line's three, the every-line three, one note
    assert.equal(await chrome.ev(`${seen(FOLDS)}.length`), 2);
    await view(chrome, 'flat');
    assert.equal(await chrome.ev(`${seen(FOLDS)}.length`), 0, 'no fold above the list');
    assert.deepEqual(await chrome.ev(`${seen('[data-testid="audit-needs-left"]')}.map(function(e){ return e.textContent; })`), ['removed from Needs you after 7 days']);
    assert.deepEqual(await chrome.ev(cells), want);
    // first in the list, before the draft rows
    assert.deepEqual(await chrome.ev(`Array.from(document.querySelectorAll('#audit-tbody > tr')).slice(0, ${want.length}).map(function(r){ return r.getAttribute('data-testid'); })`), want.map(() => 'audit-flat-top'));
    for (const f of ['human', 'blocked']) { await filter(chrome, f); assert.equal(await chrome.ev(`document.querySelectorAll('${TOP_ROWS}').length`), 0, f); }
    await filter(chrome, 'all');
    await view(chrome, 'grouped');
    assert.deepEqual(await chrome.ev(GROUPED_ROWS), want, 'Grouped is as before');
  });
}

test('the schedule and checks rows show their words whole without a click, are not buttons, and never widen the page', { skip: SKIP }, async (t) => {
  const o = await open(t, { init: addTop(topPayload(3)) });
  if (!o) return;
  const { chrome } = o;
  await view(chrome, 'flat');
  assert.deepEqual(await chrome.ev(`Array.from(document.querySelectorAll('${TOP_ROWS}')).filter(function(r){ return r.matches('.audit-tap, [tabindex], [role], [aria-expanded]') || r.querySelector('.am-detail'); }).length`), 0, 'a row is a button');
  for (const width of [320, 390, 811, 1280, 1600]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
    assert.equal(await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth'), 0, `page sideways at ${width}`);
    // every filled cell of these rows is on screen, its words whole: not hidden, not cut, not past the screen
    const bad = await chrome.ev(`(function(){ var out = [];
      document.querySelectorAll('${TOP_ROWS}').forEach(function(tr){ ['Step','Action','Gap','Verdict','Time'].forEach(function(k){
        var c = tr.querySelector('td[data-label="' + k + '"]'), words = c.textContent; if(!words) return;
        var shown = c.getClientRects().length ? c : (k === 'Time' ? tr.querySelector('.am-time') : null);
        if(!shown || !shown.getClientRects().length || shown.textContent !== words) return out.push(k + ' hidden: ' + words);
        var r = shown.getBoundingClientRect();
        if(shown.scrollWidth > shown.clientWidth + 1 || r.right > Math.min(innerWidth, tr.getBoundingClientRect().right) + 1) out.push(k + ' cut: ' + words);
      }); });
      return out; })()`);
    assert.deepEqual(bad, [], `at ${width}`);
  }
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
  const alone = await texts('#audit-tbody > tr.audit-open .audit-open-box >');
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

// M28 am5b item 1 again: the learnings fold is above the list too, so in Flat its rows are rows of the list, before the schedule's
const LONG_WORD = 'artifacts/aging_text!K2:'.repeat(8);
const HINTS = `Hints from earlier runs, copied by code from recorded runs (not instructions; the close alone judges):
1. [all jobs, seen 4 times] check "over_500_list (line 2, green)" (sum \u2014 sum of Amount) failed; fixed later in the same run.
   It said: l2a2: claimed value does not match (11918.45) ${LONG_WORD}
   What changed: -"value": 11918.45
                 +"value": 12719.59
                 -"done": true,
                 (+2 more)
2. [this job, seen 1 time] the step gave no answer; never fixed.
   It said: nothing`;
const give = (w) => writeFileSync(path.join(w.runDir, LEARNINGS_FILE), JSON.stringify({ phase: 'draft', text: HINTS, ids: ['a', 'b'], chars: HINTS.length }));
const LBOX = 'document.getElementById("audit-learnings")';
const flatRow = (o) => ({ Attempt: '', Step: '', Action: '', Gap: '', Cost: '', Verdict: '', Close: '', Time: '', ...o });
const lr = (o) => flatRow({ Step: 'learnings', ...o });
// what Grouped's fold holds, read off its own DOM, as the Flat cells must say it
const GROUPED_LEARN = `(function(){
  var blank = function(){ return { Attempt: '', Step: 'learnings', Action: '', Gap: '', Cost: '', Verdict: '', Close: '', Time: '' }; };
  var box = ${LBOX}, q = function(s){ return box.querySelector('[data-testid="' + s + '"]').textContent; };
  var out = [Object.assign(blank(), { Gap: box.querySelector('.audit-fold-tail').textContent, Verdict: q('audit-learnings-state') })];
  var list = box.querySelector('[data-testid="audit-learnings-list"]');
  out.push(Object.assign(blank(), { Gap: list.firstElementChild.textContent }));
  list.querySelectorAll('table tbody tr').forEach(function(tr){ var c = tr.cells; out.push(c.length === 1 ? Object.assign(blank(), { Gap: c[0].textContent }) : Object.assign(blank(), { Action: c[0].textContent, Gap: c[1].textContent })); });
  return out;
})()`;
const WANT_LEARN = [
  lr({ Gap: 'What the planner was told from earlier runs \u00b7 2 hints', Verdict: '[\u2713]' }),
  lr({ Gap: `Read-only. Given to the planner at the draft (${HINTS.length.toLocaleString('en-US')} characters). No worker sees it.` }),
  lr({ Gap: '1 \u00b7 all jobs \u00b7 seen 4 times \u00b7 over_500_list (line 2, green) \u00b7 fixed' }),
  lr({ Action: 'It said:', Gap: `l2a2: claimed value does not match (11918.45) ${LONG_WORD}` }),
  lr({ Action: 'What changed:', Gap: '-"value": 11918.45\n+"value": 12719.59\n-"done": true,\n(+2 more)' }),
  lr({ Gap: '2 \u00b7 this job \u00b7 seen 1 time \u00b7 never fixed' }),
  lr({ Action: 'It said:', Gap: 'nothing' }),
];
// the words of what is drawn above the list, outside the filter chips
const ABOVE = `(function(){ var out = [], e = document.getElementById('audit-flat-wrap');
  while((e = e.previousElementSibling) && e.id !== 'audit-filter-empty') if(e.getClientRects().length && e.textContent) out.unshift(e.textContent);
  return out; })()`;

test('a run with learnings: Flat has no fold above the list, the learnings are its first rows, under All only; Grouped\'s fold is as before', { skip: SKIP }, async (t) => {
  const o = await open(t, { shape: give, init: addTop(topPayload(1)) });
  if (!o) return;
  const { chrome } = o;
  const fold = await chrome.ev(`${LBOX}.outerHTML`);
  assert.deepEqual(await chrome.ev(GROUPED_LEARN), WANT_LEARN);
  const grouped = await chrome.ev(GROUPED_ROWS);
  await view(chrome, 'flat');
  assert.deepEqual(await chrome.ev(ABOVE), ['removed from Needs you after 7 days'], 'only the needs-left line above the list');
  assert.deepEqual(await chrome.ev(`[${LBOX}.hidden, ${LBOX}.childNodes.length]`), [true, 0]);
  assert.deepEqual(await chrome.ev(cells), [...WANT_LEARN, ...grouped]);
  // the sign carries its own brackets, as on the fold: the badge draws no second pair
  assert.deepEqual(await chrome.ev(`(function(){ var b = document.querySelector('${TOP_ROWS} td[data-label="Verdict"] .badge'); return [b.classList.contains('green'), getComputedStyle(b, '::before').content, getComputedStyle(b, '::after').content]; })()`), [true, 'none', 'none']);
  for (const f of ['human', 'blocked']) { await filter(chrome, f); assert.equal(await chrome.ev(`document.querySelectorAll('${TOP_ROWS}').length`), 0, f); }
  await filter(chrome, 'all');
  // several lines stay several lines, and a long word wraps, at every width
  for (const width of [320, 390, 811, 1280, 1600]) {
    await chrome.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
    const m = await chrome.ev(`(function(){ var c = Array.from(document.querySelectorAll('${TOP_ROWS} td[data-label="Gap"]'))[4], r = document.createRange(); r.selectNodeContents(c);
      return [getComputedStyle(c).whiteSpace, new Set(Array.from(r.getClientRects()).map(function(x){ return Math.round(x.top); })).size >= 4,
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
        Array.from(document.querySelectorAll('${TOP_ROWS} td[data-label="Gap"]')).filter(function(x){ return x.scrollWidth > x.clientWidth + 1; }).length]; })()`);
    assert.deepEqual(m, ['pre-wrap', true, 0, 0], `at ${width}`);
  }
  await view(chrome, 'grouped');
  assert.equal(await chrome.ev(`${LBOX}.outerHTML`), fold);
});

test('a run with learnings and no audit rows: Flat still holds the learnings rows', { skip: SKIP }, async (t) => {
  const o = await open(t, { shape: give, init: `(() => { const real = window.fetch; window.fetch = async (u, o) => { const r = await real(u, o); if (!/\\/audit$/.test(String(u).split('?')[0])) return r;
    const j = await r.json(); if (window.__empty) Object.assign(j, { empty: true, rows: [], groups: [], draft: null, schedule: null, auditChecks: null });
    return new Response(JSON.stringify(j), { status: r.status, headers: { 'content-type': 'application/json' } }); }; })()` });
  if (!o) return;
  const { chrome } = o;
  await view(chrome, 'flat');
  await chrome.ev('window.__empty = true; document.querySelector("[data-rl-run]").click()');
  assert.ok(await chrome.waitFor('!document.getElementById("audit-empty").hidden', 20000));
  assert.deepEqual(await chrome.ev(cells), WANT_LEARN);
});

test('a run without learnings gets no learnings row and no box', { skip: SKIP }, async (t) => {
  const o = await open(t);
  if (!o) return;
  const { chrome } = o;
  await view(chrome, 'flat');
  assert.deepEqual(await chrome.ev(cells).then((x) => x.filter((r) => r.Step === 'learnings')), []);
  assert.equal(await chrome.ev(`${LBOX}.hidden`), true);
});
