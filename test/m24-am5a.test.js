// M24 amendment 5a (docs/wiki/the-module-ladder.md, signed 2026-12-07): the done check's row says what happened.
// Where one try's result is shown with its note (the Result tab's line box, the Audit's try rows) the row reads "the step said it finished" / "the step said it did not finish" /
// "the step did not say whether it finished", no note in brackets. Where the check is a rule (plan card, readout, Job tab, the Audit grid) it stays "the step said it finished".
// Old saved runs read the same through amendment 5's closed table (one owner: src/donewords.js).
// Must fail when: a failed done row reads "the step said it finished"; a note in brackets follows a done row; the Audit grid's row text changes per try.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import * as DW from '../src/donewords.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HANDLES = [];
after(() => Promise.all(HANDLES.map((h) => h.close())));
const FLOW = '/api/runs/walk-m21-exp2';
const PAGE = readFileSync(path.join(HERE, '..', 'src', 'panel', 'index.html'), 'utf8');
const fnSrc = (name) => { const start = PAGE.indexOf(`function ${name}(`); assert.ok(start !== -1, name); let depth = 0; let i = PAGE.indexOf('{', start); for (; i < PAGE.length; i += 1) { if (PAGE[i] === '{') depth += 1; else if (PAGE[i] === '}') { depth -= 1; if (depth === 0) break; } } return PAGE.slice(start, i + 1); };
const escapeXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const ROW = { passed: 'the step said it finished', said: 'the step said it did not finish', none: 'the step did not say whether it finished' };
const done = (ok, result, over = {}) => ({ n: 2, text: 'the step said it finished', ok, result, source: 'every step', ...over });

async function oldWorld() {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-m24am5a-'));
  const root = path.join(base, 'root');
  mkdirSync(root, { recursive: true });
  cpSync(path.join(HERE, 'fixtures', 'm21-am13e', 'root', 'walk-m21-exp2'), path.join(root, 'walk-m21-exp2'), { recursive: true });
  mkdirSync(path.join(base, 'cfg'), { recursive: true });
  const h = remember(await createPanelServer({ port: 0, root, settings: { home: path.join(base, 'cfg'), env: {} } }));
  HANDLES.push(h);
  return { get: async (p) => (await fetch(`http://127.0.0.1:${h.port}${p}`)).json() };
}

test('item 1: doneRowOf is the one owner of the three row forms; every sentence an older run saved reads the same', () => {
  assert.equal(DW.doneRowOf(done(true, null)), ROW.passed);
  for (const r of ['it said it did not finish', 'it said done: false']) assert.equal(DW.doneRowOf(done(false, r)), ROW.said, r);
  for (const r of ['it gave no yes or no', 'no true/false done']) assert.equal(DW.doneRowOf(done(false, r)), ROW.none, r);
  assert.equal(DW.doneRowOf(done(true, null, { text: 'the model said done: true' })), ROW.passed, 'an old saved passed row');
});

test('item 1: not guessed. A reason outside the table, and a row that is not the done check, have no done row', () => {
  assert.equal(DW.doneRowOf(done(false, 'something else entirely')), null);
  assert.equal(DW.doneRowOf(done(false, 'it said done: false', { n: 3, source: 'line 2 ~' })), null);
  assert.equal(DW.doneRowOf({ n: 1, text: "the output exists and isn't empty", ok: false, result: 'is empty', source: 'every step' }), null);
});

test('item 1 + 3 (old saved run): the Result tab line box reads "the step said it did not finish", no bracket note; the passed row is unchanged', async () => {
  const w = await oldWorld();
  const result = await w.get(`${FLOW}/run-1/result`);
  assert.deepEqual(result.lines.find((l) => l.n === 2).checks, [{ ok: false, text: ROW.said, result: null }]);
  assert.deepEqual(result.lines.find((l) => l.n === 1).checks[1], { ok: true, text: ROW.passed, result: null });
  assert.equal(JSON.stringify(result).includes('(it said'), false);
});

test('item 1 (page): the line box draws "✗ the step said it did not finish" with no bracket', async () => {
  const w = await oldWorld();
  const line = (await w.get(`${FLOW}/run-1/result`)).lines.find((l) => l.n === 2);
  const { resultChecksList } = new Function('escapeXml', `var RESULT_NONE = "";\n${['resultField', 'resultChecksList'].map(fnSrc).join('\n')}\nreturn { resultChecksList };`)(escapeXml);
  const html = resultChecksList(line);
  assert.match(html, /<span class="rs-bad">✗<\/span> the step said it did not finish<\/div>/);
  assert.equal(html.includes('('), false);
});

test('item 1 (Audit try rows): a failed try\'s done check carries its row; the rule text is the same on every try (the grid\'s row text never changes per try)', async () => {
  const w = await oldWorld();
  const audit = await w.get(`${FLOW}/run-1/audit`);
  const tries = audit.groups.flatMap((g) => g.fold?.tries ?? []);
  const doneRows = tries.flatMap((t) => t.checks).filter((c) => c.n === 2);
  assert.ok(doneRows.length >= 2);
  assert.ok(doneRows.every((c) => c.text === ROW.passed), 'item 2: the rule text, every try');
  assert.ok(doneRows.some((c) => !c.ok && c.row === ROW.said), 'a failed try reads what happened');
  assert.ok(doneRows.filter((c) => c.ok).every((c) => c.row === ROW.passed));
});

test('item 1 (page, Audit try rows): a failed done check with no gap lines shows its row, not the rule', () => {
  const { gridTryOf } = new Function('escapeXml', `function tagWordOf(x){ return x; }\n${['gridGapLines', 'gridTryOf'].map(fnSrc).join('\n')}\nreturn { gridTryOf };`)(escapeXml);
  const t = gridTryOf({ n: 1, mark: '✗', verdict: 'red', gap: null, checks: [done(false, 'it said it did not finish', { row: ROW.said })] });
  assert.deepEqual(t.red.lines, [ROW.said]);
  assert.equal(t.cells['2'].question, ROW.passed, 'the grid\'s row text is the rule');
});

test('item 2: as a rule (Audit checks card, Always checked) the check stays "the step said it finished"', async () => {
  const w = await oldWorld();
  const always = (await w.get(`${FLOW}/run-1/audit`)).auditChecks.always;
  assert.equal(always[1].text, ROW.passed);
  assert.equal(always[1].result, 'failed');
});

test('hamr ruled A (Tickets grid line follows am5a Must-fail): the grid line for a failed done check reads its row, old sentences too, no bracket; other lines unchanged', async () => {
  const { checkCells } = await import('../src/panel/jobgrid.js');
  const steps = [{ emits: 's', goal: 'Do it' }];
  const lines = (checks) => checkCells({ diary: [{ kind: 'checks', step: 's', try: 1, checks }], steps, ended: true, red: true, skipped: false }).lines;
  const one = { n: 1, text: "the output exists and isn't empty", ok: true, result: '9 B', source: 'every step' };
  assert.deepEqual(lines([one, done(false, 'it said done: false', { text: 'the model said done: true' })]), [`step 1 Do it: ${ROW.said}`]);
  assert.deepEqual(lines([one, done(false, 'it gave no yes or no')]), [`step 1 Do it: ${ROW.none}`]);
  assert.deepEqual(lines([one, done(false, 'odd reason')]), ['step 1 Do it: the step said it finished (odd reason)'], 'outside the table: as stored');
  assert.deepEqual(lines([{ ...one, ok: false, result: 'is empty' }]), ["step 1 Do it: the output exists and isn't empty (is empty)"]);
  assert.deepEqual(lines([one, done(true, null)]), ['step 1 Do it: exists, done']);
});
