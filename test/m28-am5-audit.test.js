// M28 am5 and am5a: the Audit payload carries each try's saved text (`row.said`) and which fold and try a row opens to. Runs are written by the real runner (fake provider, $0).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { buildWorld, CAT } from './m4d-am29-world.mjs';
import { getRunAudit } from '../src/panel/data.js';
import { isAskRow } from '../src/books.js';

const audit = (w) => getRunAudit({ root: w.root, flow: 'job2', runId: 'run-1', catalogue: CAT });
const STEP = 'resume-summary';
const modelRows = (a) => a.rows.filter((r) => r.step === STEP && !isAskRow(r));

test('each model try row carries its own saved text, and the ask and send rows none', async () => {
  const w = await buildWorld({ redo: true, redoFails: true });
  const a = audit(w);
  const rows = modelRows(a);
  assert.ok(rows.length >= 3, `several tries: ${rows.length}`);
  const log = JSON.parse(readFileSync(path.join(w.runDir, 'log.json'), 'utf8')).attempts.filter((t) => t.step === STEP);
  assert.deepEqual(rows.map((r) => r.said.text), log.map((t) => t.modelOutput.text));
  assert.ok(a.rows.filter((r) => isAskRow(r) || r.step === `${STEP}-output`).every((r) => r.said === undefined));
  for (const r of rows) {
    const g = a.groups[r.foldGroup];
    assert.equal(g.step, STEP);
    assert.equal(g.fold.tries[r.foldTry].n, r.attempt);
  }
});

test('no log of a try: an ended run says not recorded, a run working now says it is saved at the pause or end', async () => {
  const w = await buildWorld();
  rmSync(path.join(w.runDir, 'log.json'));
  assert.deepEqual(modelRows(audit(w)).map((r) => r.said), [{ missing: true }, { missing: true }]);
  writeFileSync(path.join(w.root, 'job2', 'history.jsonl'), '');   // no end row and no pid row: fresh books read as running
  rmSync(path.join(w.runDir, 'pids.jsonl'), { force: true });
  assert.deepEqual(modelRows(audit(w)).map((r) => r.said), [{ working: true }, { working: true }]);
});
