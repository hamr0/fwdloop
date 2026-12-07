// M24 amendment 5 (docs/wiki/the-module-ladder.md, signed 2026-12-07): on the Result tab, the reason a run failed sits in its line's box, in plain words.
// Item 1 the note goes with its line; 2 its words ("Why it failed:"); 3 the done check's words everywhere, old saved runs too; 4 one owner (src/try-checks.js `checkWordsOf`).
// Old-run proof: the saved walk run test/fixtures/m21-am13e walk-m21-exp2 run-1 (a step that said done: false), untouched; read through the real panel routes.
// Must fail when: the note sits outside the box when its line is known; an old sentence shows anywhere on screen; a passed run shows a "Why it failed" note.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import {
  appendFileSync, cpSync, mkdirSync, readFileSync, writeFileSync,
} from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { world as m10World } from './m10-am4-world.mjs';
import * as TC from '../src/try-checks.js';
import { checkCells } from '../src/panel/jobgrid.js';
import { readChecks } from '../src/diary.js';

const { doneRecord, EVERY_STEP_TEXTS } = TC;
const checkWordsOf = (row) => TC.checkWordsOf(row);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const HANDLES = [];
after(() => Promise.all(HANDLES.map((h) => h.close())));
const OLD = ['the model said done: true', 'it said done: false', 'no true/false done', 'The check said'];

/** A fresh root holding a copy of the saved walk (never the fixture itself), and the panel on it. */
async function oldWorld() {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-m24am5-'));
  const root = path.join(base, 'root');
  mkdirSync(root, { recursive: true });
  cpSync(path.join(HERE, 'fixtures', 'm21-am13e', 'root', 'walk-m21-exp2'), path.join(root, 'walk-m21-exp2'), { recursive: true });
  mkdirSync(path.join(base, 'cfg'), { recursive: true });
  const h = remember(await createPanelServer({ port: 0, root, settings: { home: path.join(base, 'cfg'), env: {} } }));
  HANDLES.push(h);
  const get = async (p) => (await fetch(`http://127.0.0.1:${h.port}${p}`)).json();
  return { root, get, runDir: (id) => path.join(root, 'walk-m21-exp2', 'runs', id) };
}
const RUN = (w) => path.join(w.root, 'job2', 'runs', 'run-1');
const FLOW = '/api/runs/walk-m21-exp2';
const none = (value, label) => { const s = JSON.stringify(value); for (const w of OLD) assert.equal(s.includes(w), false, `${label}: "${w}" must not show`); };

// ---- item 3 / 4: the one owner ----
test('item 3: the done check is written in the new words: text, and the reason for each of its two ways to fail', () => {
  assert.equal(EVERY_STEP_TEXTS[1], 'the step said it finished');
  assert.deepEqual(doneRecord({ verdict: 'done' }, { done: true }), { n: 2, text: 'the step said it finished', ok: true, result: null, source: 'every step' });
  assert.equal(doneRecord({ verdict: 'not-done' }, { done: false }).result, 'it said it did not finish');
  assert.equal(doneRecord({ verdict: 'not-done' }, {}).result, 'it gave no yes or no');
});

test('item 4: checkWordsOf is the one reader of a stored row: n 2 on `every step` reads the new words whichever sentence a run saved; a value outside the table shows as stored', () => {
  const row = (result, over = {}) => ({ n: 2, text: 'the model said done: true', ok: false, result, source: 'every step', ...over });
  assert.deepEqual(checkWordsOf(row('it said done: false')), { text: 'the step said it finished', result: 'it said it did not finish' });
  assert.deepEqual(checkWordsOf(row('no true/false done')), { text: 'the step said it finished', result: 'it gave no yes or no' });
  assert.deepEqual(checkWordsOf(row('it said it did not finish')), { text: 'the step said it finished', result: 'it said it did not finish' });
  assert.deepEqual(checkWordsOf(row('it gave no yes or no')), { text: 'the step said it finished', result: 'it gave no yes or no' });
  assert.deepEqual(checkWordsOf(row(null, { ok: true })), { text: 'the step said it finished', result: null });
  // not guessed: a reason the table does not hold, and a row that is not the done check, read as stored
  assert.deepEqual(checkWordsOf(row('something else entirely')), { text: 'the step said it finished', result: 'something else entirely' });
  assert.deepEqual(checkWordsOf(row('it said done: false', { n: 3, source: 'line 2 ~' })), { text: 'the model said done: true', result: 'it said done: false' });
  assert.deepEqual(checkWordsOf({ n: 1, text: "the output exists and isn't empty", ok: true, result: '9 B', source: 'every step' }), { text: "the output exists and isn't empty", result: '9 B' });
});

test('item 3 (old saved run): the Result tab, the Audit card and fold, and the runs grid show the new words for a run saved with the old ones', async () => {
  const w = await oldWorld();
  // the saved run really holds the old sentences
  assert.match(readFileSync(path.join(w.runDir('run-1'), 'diary.jsonl'), 'utf8'), /the model said done: true[^]*it said done: false/);
  const result = await w.get(`${FLOW}/run-1/result`);
  const l2 = result.lines.find((l) => l.n === 2);
  assert.deepEqual(l2.checks, [{ ok: false, text: 'the step said it did not finish', result: null }]); // M24 am5a item 1
  assert.equal(result.lines.find((l) => l.n === 1).checks[1].text, 'the step said it finished');
  none(result, 'result');
  const audit = await w.get(`${FLOW}/run-1/audit`);
  const always = audit.auditChecks.always;
  assert.deepEqual(always.map((r) => [r.text, r.result, r.why ?? null]), [["the output exists and isn't empty", 'passed', null], ['the step said it finished', 'failed', 'it said it did not finish']]);
  const folded = audit.groups.flatMap((g) => g.fold?.tries ?? []).flatMap((t) => t.checks).filter((c) => c.n === 2);
  assert.ok(folded.length >= 2 && folded.every((c) => c.text === 'the step said it finished'), 'every try row reads the new text');
  assert.ok(folded.some((c) => c.result === 'it said it did not finish'));
  none(audit.groups, 'audit try rows');
  none(audit.auditChecks, 'audit checks card');
  const grid = await w.get(`${FLOW}/run-1/grid`);
  assert.ok(grid.groups.flatMap((g) => g.rows).some((r) => r.lines.some((x) => x.includes('the step said it finished (it said it did not finish)'))));
  none(grid, 'grid');
});

test('item 3 (jobgrid): checkCells words a failed done check through the owner', () => {
  const diary = [{ kind: 'checks', step: 's', try: 1, checks: [{ n: 1, text: "the output exists and isn't empty", ok: true, result: '9 B', source: 'every step' }, { n: 2, text: 'the model said done: true', ok: false, result: 'no true/false done', source: 'every step' }] }];
  const r = checkCells({ diary, steps: [{ emits: 's', goal: 'Do it' }], ended: true, red: true, skipped: false });
  assert.deepEqual(r.lines, ['step 1 Do it: the step said it finished (it gave no yes or no)']);
});

// ---- item 1 / 2: the note and its line ----
test('item 1 + 2 (old saved run): the failed run names its line (2) and the note starts "Why it failed:"', async () => {
  const w = await oldWorld();
  const g = (await w.get(`${FLOW}/run-1/result`)).gap;
  assert.equal(g.forLine, 2);
  assert.equal(g.head, 'Why it failed:');
  assert.equal(typeof g.line, 'string');
});

test('item 1: the line comes from the log\'s last blocked attempt; without a log red it comes from the last red audit row; a step no line owns names no line', async () => {
  const w = await m10World({ mode: 'red' });
  const base = (await w.get('/api/runs/job2/run-1/result')).body.gap;
  assert.equal(base.forLine, 3, 'log.red: the step that failed (line 3)');
  // the audit-row half: the log has no red text, so redWhyOf falls to the last red audit row
  const logFile = path.join(RUN(w), 'log.json');
  const log = JSON.parse(readFileSync(logFile, 'utf8'));
  const keepAttempts = log.attempts;
  delete log.red; log.attempts = [];
  writeFileSync(logFile, JSON.stringify(log));
  const viaAudit = (await w.get('/api/runs/job2/run-1/result')).body.gap;
  assert.equal(viaAudit.forLine, 3, 'audit row: that row\'s step maps to line 3');
  // a red audit row whose step no declared step emits: no line, the note stays under the boxes
  appendFileSync(path.join(RUN(w), 'audit.jsonl'), `${JSON.stringify({ step: 'nobody', attempt: 9, verdict: 'red', gap: 'a gap', usd: 0 })}\n`);
  const orphan = (await w.get('/api/runs/job2/run-1/result')).body.gap;
  assert.equal(orphan.forLine, null);
  assert.equal(orphan.head, 'Why it failed:');
  log.attempts = keepAttempts; writeFileSync(logFile, JSON.stringify(log));
});

test('Must fail: a passed run has no note at all', async () => {
  const w = await m10World({ mode: 'green' });
  const r = (await w.get('/api/runs/job2/run-1/result')).body;
  assert.equal(r.gap, null);
  assert.equal(JSON.stringify(r).includes('Why it failed'), false);
});

test('writer: a run written now saves the new words in its check record (no old sentence)', async () => {
  const w = await m10World({ mode: 'red' });
  const rows = readChecks(RUN(w));
  const done = rows.flatMap((r) => r.checks).filter((c) => c.n === 2);
  assert.ok(done.length > 0 && done.every((c) => c.text === 'the step said it finished'));
  none(rows, 'saved diary');
});
