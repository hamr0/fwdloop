// M21 am13c (signed 2026-12-01): a step's actions in plain words. The step's top bar (Audit group row and Run tab card) ends `· <N> AI call(s) · <N> action(s)` after the try marks;
// the `tools: ` line is gone; the Rounds table's Action column reads one plain phrase per tool (one table in src/refusalwords.js, handed by the server) and its Path header reads `File`.
// Through the real panel doors on a saved run (resume-text: addressCells once and read 3 times in 2 model calls), then the real page at 1280, 390 and 320. $0.
// Must fail when: the group row and the card do not both end `· 2 AI calls · 4 actions`; any Audit or card text reads `addressCells`, `tools: ` or `model · `; the Action cells are not
// `read as a sheet` / `read a file`, or the header is not `File`; a human step or a step with no rows shows a count; a stored row changes; the page holds a phrase.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildWorld } from './m4d-am29-world.mjs';
import { appendTool } from '../src/diary.js';
import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HANDLES = [];
const CLOSERS = [];
after(() => Promise.all([...HANDLES.map((h) => h.close()), ...CLOSERS.map((c) => c())]));

/** The world's resume-text step has 2 model calls and no tool rows; add an addressCells and three reads (one denied): 2 calls, 4 actions. */
async function world() {
  const w = await buildWorld({ redo: true });
  const at = new Date().toISOString();
  appendTool(w.runDir, { step: 'resume-text', try: 1, round: 1, at, tool: 'read', path: 'inputs/c.md', decision: 'allow', rule: null });
  appendTool(w.runDir, { step: 'resume-text', try: 1, round: 2, at, tool: 'addressCells', path: 'inputs/sheet.csv', decision: 'allow', rule: null });
  appendTool(w.runDir, { step: 'resume-text', try: 1, round: 2, at, tool: 'read', path: 'inputs/a.md', decision: 'allow', rule: null });
  appendTool(w.runDir, { step: 'resume-text', try: 1, round: 2, at, tool: 'read', path: 'inputs/b.md', decision: 'deny', rule: 'fs.deny' });
  return w;
}
async function door(w) {
  const h = remember(await createPanelServer({ port: 0, root: w.root, settings: { home: w.home, env: {} } }));
  HANDLES.push(h);
  const get = async (p) => (await fetch(`http://127.0.0.1:${h.port}${p}`)).json();
  return { h, audit: await get('/api/runs/job2/run-1/audit'), detail: await get('/api/runs/job2/run-1') };
}

test('am13c: the server hands the counts and the plain action phrases; a human step and a step with no rows have no counts; stored rows are byte-identical', async () => {
  const w = await world();
  const before = readFileSync(path.join(w.runDir, 'audit.jsonl'), 'utf8');
  const diaryBefore = readFileSync(path.join(w.runDir, 'diary.jsonl'), 'utf8');
  const { audit, detail } = await door(w);
  const g = audit.groups.find((x) => x.step === 'resume-text');
  assert.equal(g.fold.countsText, '2 AI calls · 4 actions');
  assert.equal(detail.steps.find((s) => s.emits === 'resume-text').countsText, '2 AI calls · 4 actions');
  assert.equal(g.fold.rows.some((r) => r.action === 'read as a sheet'), true);
  assert.equal(g.fold.rows.some((r) => r.action === 'read a file'), true);
  assert.equal(g.fold.rows.some((r) => /^model · /.test(r.action)), false);
  assert.equal(JSON.stringify([audit, detail]).replace(/inputs\/sheet\.csv/g, '').includes('addressCells'), false, 'no raw tool name in the Audit or card data');
  assert.equal(JSON.stringify([audit, detail]).includes('tools: '), false);
  assert.equal(audit.groups.find((x) => x.step === 'resume-summary-approved').fold.countsText ?? null, null, 'a human step shows no count');
  assert.equal(audit.groups.find((x) => x.step === 'resume-summary-output').fold?.countsText ?? null, null, 'a step with no rows shows no count');
  assert.equal(readFileSync(path.join(w.runDir, 'audit.jsonl'), 'utf8'), before);
  assert.equal(readFileSync(path.join(w.runDir, 'diary.jsonl'), 'utf8'), diaryBefore);
});

test('am13c: the page source holds no action phrase and no `tools: ` words (the server owns them)', () => {
  const src = readFileSync(path.join(HERE, '..', 'src', 'panel', 'index.html'), 'utf8');
  for (const p of ['read as a sheet', 'read a file', 'searched a file', 'wrote a file', 'changed a file', 'read a Word file', 'set text aside']) assert.equal(src.includes(p), false, p);
  assert.equal(src.includes('"tools: "'), false);
  assert.equal(/AI calls\b|AI call["'`]/.test(src), false, 'no AI call string literal');
});

const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
for (const width of [1280, 390, 320]) {
  test(`am13c at ${width}: the real page ends the group row and the card with the counts and names each action plainly; nothing spills sideways`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const w = await world();
    const { h } = await door(w);
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=step-card-actions-0]")', 20000));
    const cards = await chrome.ev('Array.from(document.querySelectorAll("[data-testid^=step-card-actions-]")).map(function(e){return e.textContent;})');
    assert.match(cards[0], /try 1 ✓\s*·\s*2 AI calls · 4 actions$/);
    assert.equal(cards.slice(3).some((c) => /AI call/.test(c)), false, 'the human step and the send step show no count');
    const runText = await chrome.ev('Array.from(document.querySelectorAll("[data-testid^=step-card-]")).map(function(e){return e.textContent;}).join(" ")');
    assert.equal(/addressCells|tools: |model · /.test(runText), false, 'the step cards read no raw tool word');
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=audit-fold-body-resume-text]")', 20000));
    const hdr = await chrome.ev('document.querySelector("#audit-group-resume-text h4").textContent');
    assert.match(hdr, /try 1 ✓\s*·\s*2 AI calls · 4 actions/);
    assert.equal(/AI call/.test(await chrome.ev('document.querySelector("#audit-group-resume-summary-approved h4").textContent')), false);
    await chrome.ev('Array.prototype.forEach.call(document.querySelectorAll("#audit-group-resume-text details[data-fxrounds]"), function(d){ d.open = true; })');
    assert.ok(await chrome.waitFor('document.querySelector("#audit-group-resume-text .rounds-table tbody tr")', 20000));
    const heads = await chrome.ev('Array.from(document.querySelectorAll("#audit-group-resume-text .rounds-table th")).map(function(e){return e.textContent;})');
    assert.deepEqual(heads, ['Round', 'Try', 'Action', 'File', 'Decision', 'Time']);
    const acts = await chrome.ev('Array.from(document.querySelectorAll("#audit-group-resume-text .rounds-table tbody tr")).map(function(r){return r.children[2].textContent;})');
    assert.ok(acts.includes('read as a sheet') && acts.includes('read a file') && acts.includes('model call'), acts.join('|'));
    const text = await chrome.ev('document.getElementById("panel-audit").innerText');
    assert.equal(/addressCells|tools: |model · /.test(text), false, 'the Audit reads no raw tool word');
    const spill = await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    assert.ok(spill <= 0, `sideways scroll ${spill}`);
  });
}
