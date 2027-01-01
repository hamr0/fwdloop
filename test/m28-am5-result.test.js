// M28 am5 item 5 (signed): when the Result tab shows the AI's answer beside a line's checks, both come from the same try, the last one. Must fail when: a failed redo shows the older answer that passed beside the new fail.
// $0: runs written by the real runner with a fake provider, and a hand-built run folder for a list-of-items line.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';

import { buildWorld, CAT } from './m4d-am29-world.mjs';
import { getRunResult } from '../src/panel/data.js';
import { buildResult } from '../src/panel/result.js';
import { buildShapePart } from '../src/shaperows.js';
import { appendChecks } from '../src/diary.js';
import { runFolder, ARBITER } from './m19-s8-result-inputs.mjs';

const summary = (w) => getRunResult({ root: w.root, flow: 'job2', runId: 'run-1', catalogue: CAT }).lines.find((l) => l.n === 3);
const logOf = (w) => JSON.parse(readFileSync(path.join(w.runDir, 'log.json'), 'utf8'));
const tries = (w) => logOf(w).attempts.filter((a) => a.step === 'resume-summary');

test('a redo that fails: the answer and the checks are the last try\'s, never the older pass', async () => {
  const w = await buildWorld({ redo: true, redoFails: true });
  assert.notEqual(w.result.outcome, 'complete');
  const l = summary(w);
  assert.ok(l.checks.some((c) => c.mark !== '✓'), JSON.stringify(l.checks).slice(0, 300));
  assert.equal(l.answer, tries(w).at(-1).modelOutput.text);
  assert.notEqual(l.answer, tries(w)[1].modelOutput.text, 'try 2 passed, and its text is still in the artifact');
});

test('the last try failed and its text was not saved: no older answer is shown', async () => {
  const w = await buildWorld({ redo: true, redoFails: true });
  const log = logOf(w);
  const last = log.attempts.filter((a) => a.step === 'resume-summary').at(-1);
  writeFileSync(path.join(w.runDir, 'log.json'), JSON.stringify({ ...log, attempts: log.attempts.filter((a) => JSON.stringify(a) !== JSON.stringify(last) || a.attempt !== last.attempt) }));
  assert.equal(tries(w).some((a) => a.attempt === last.attempt), false);
  assert.equal(summary(w).answer, undefined);
});

test('the last try failed and the log holds only our error sentence for it: it is not shown as the answer', async () => {
  const w = await buildWorld({ redo: true, redoFails: true });
  const log = logOf(w);
  const last = log.attempts.findLastIndex((a) => a.step === 'resume-summary');
  log.attempts[last] = { ...log.attempts[last], modelOutput: 'truncated: 16000 tokens, no tool call' };
  writeFileSync(path.join(w.runDir, 'log.json'), JSON.stringify(log));
  assert.equal(summary(w).answer, undefined);
});

test('a line that showed no answer before (the step\'s artifact is not there, or holds no text) shows none', async () => {
  const w = await buildWorld({ redo: true, redoFails: true });
  const art = path.join(w.runDir, 'artifacts', 'resume-summary.json');
  assert.ok(tries(w).at(-1).modelOutput.text, 'the failed last try has saved text');
  writeFileSync(art, JSON.stringify({ text: '' }));
  assert.equal(summary(w).answer, undefined);
  writeFileSync(art, JSON.stringify({ results: [] }));
  assert.equal(summary(w).answer, undefined);
  unlinkSync(art);
  assert.equal(summary(w).answer, undefined);
});

test('a run whose last try passed shows the delivered text, as before', async () => {
  const w = await buildWorld({ redo: true });
  assert.equal(summary(w).answer, JSON.parse(readFileSync(path.join(w.runDir, 'artifacts', 'resume-summary.json'), 'utf8')).text);
});

// a list-of-items line: try 1 delivered, try 2 failed its checks
const FIELDS = [{ name: 'title', spec: { kind: 'text', required: true, minChars: 1 }, rule: 1, by: 'you' }];
const shape = (attempts, arbiter = ARBITER, lastGap = 'bad') => {
  const part = buildShapePart({ text: 'the items', fields: FIELDS });
  const { root, runDir } = runFolder({ s1: { results: [{ title: 'old' }] } }, null);
  for (const [n, ok] of [[1, true], [2, false]]) appendChecks(runDir, { step: 's1', try: n, at: '2026-12-01T00:00:00Z', lastRound: n, checks: [{ n: 3, text: 'items', ok, result: null, source: 'x' }], output: null });
  const row = (n, verdict, gap) => ({ step: 's1', attempt: n, class: 'green', verdict, gap, model: 'm', tokens: {} });
  const declaration = { steps: [{ fromLine: 1, goal: 'List', emits: 's1', close: { class: 'green', itemShape: { fields: part.fields } } }] };
  return buildResult({
    flow: 'job', runId: 'run-1', runDir, root, flowRead: { declaration, lines: [{ n: 1, text: 'List', guardrail: 'g' }] }, arbiter, historyRow: { outcome: 'red' },
    auditRows: [row(1, 'green', null), row(2, 'red', lastGap)], logJson: { attempts }, notChecked: [], readNotes: [], setupRows: [], door: null,
  }).lines[0];
};
const entry = (n, verdict, gap, title) => ({ step: 's1', attempt: n, class: 'green', verdict, gap, modelOutput: { results: [{ title }], done: true } });
const titles = (l) => l.shape === null ? null : l.shape.rows.map((r) => r.cells[0].text ?? r.cells[0].value);

test('a list-of-items line: the items are the failed last try\'s, not the delivered file\'s; with that try not saved, none', () => {
  assert.match(JSON.stringify(shape([entry(1, 'green', null, 'old'), entry(2, 'red', 'bad', 'newest')]).shape), /newest/);
  assert.doesNotMatch(JSON.stringify(shape([entry(1, 'green', null, 'old'), entry(2, 'red', 'bad', 'newest')]).shape), /"old"/);
  assert.equal(shape([entry(1, 'red', 'x', 'older red')]).shape, null);
});

// a job that reads a web page: its card has no checks list (M10 am9), and item 5 holds for it all the same
const PAGE_ARBITER = { ...ARBITER, sources: [{ role: 'listing', kind: 'page', path: 'https://example.invalid/x' }] };

test('a page job: a redo that fails shows the failed try\'s items with their reds, and still no checks list', () => {
  const gap = 'line 1: item 1: "title" is too long (30 characters, at most 9)';
  const row = { step: 's1', attempt: 2, class: 'green', verdict: 'red', gap, modelOutput: { results: [{ title: 'newest' }], done: true } };
  const l = shape([entry(1, 'green', null, 'old'), row], PAGE_ARBITER, gap);
  assert.deepEqual(titles(l), ['newest']);
  assert.equal(l.shape.rows[0].cells[0].mark, 'r');
  assert.equal(l.shape.errors.length, 1);
  assert.match(l.shape.errors[0], /^item 1: title is too long/);
  assert.deepEqual(l.checks, []);
});
