// M25 am1 item 2 + am1a: a step whose only sheet checks are file (`table`) checks runs through the real close (`runStepRalph` -> `closeSheet`, the run's frozen sheet and recorded tableSha). Code's own `$` count check
// (src/sheetbuild.js) is what the step answers, so the happened check (the answer is non-empty) keeps no exception. Green only when the count is right and every Total is right; a wrong Total is red naming the row; a wrong
// count is red. The checks are built by the real builder from the AI's suggestion. Fake model, $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { readArtifactsMapChecked, runStepRalph } from '../src/runner.js';
import { freezeAndRecord } from './freeze-fixture.mjs';
import { sheetRolesOf } from '../src/sheetrun.js';
import { buildSheetLine } from '../src/sheetbuild.js';
import { parseCsv, sheetTable } from '../src/csv.js';

const GOOD = 'Item,Amount,Qty,Total\na,10.00,2,20.00\nb,5.00,3,15.00\n';
const WRONG_TOTAL = 'Item,Amount,Qty,Total\na,10.00,2,20.00\nb,5.00,3,16.00\n';
const LINE = { n: 2, text: 'Write the totals', guardrail: 'on each row, Total is Amount times Qty' };
const MATH = { rule: 'table', table: 'sales', op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total', covers: [1] };

async function runWith(csv, answer) {
  const built = await buildSheetLine({ line: LINE, tables: { sales: sheetTable(parseCsv(GOOD)) }, suggestions: [MATH] });
  const countCheck = built.checks.find((c) => c.row === 'default');
  assert.ok(countCheck, 'the builder added the default count');
  const step = { goal: 'Write the totals', primitives: [], reads: ['sales'], emits: 'figures', fromLine: 2, close: { class: 'green', sheet: built.checks } };
  const run = mkdtempSync(path.join(tmpdir(), 'fwdloop-m25am1-'));
  const file = path.join(run, 'sales.csv');
  writeFileSync(file, csv);
  const frozen = await freezeAndRecord(run, [{ id: 'sales', path: file }], { tableRoles: sheetRolesOf([step]) });
  assert.equal(frozen.ok, true, frozen.red);
  const read = readArtifactsMapChecked(run, ['sales']);
  const rows = []; const spent = { value: 0 };
  const out = await runStepRalph({
    step, primitivesMap: {}, readsMap: read.ok ? read.map : {}, businessDate: '2026-12-08',
    modelStep: async () => ({ ok: true, costUsd: 0.001, artifact: { [countCheck.claim]: { value: answer }, done: true } }),
    spent, capUsd: 1, ceilingUsd: 0.01, recordAudit: (r) => rows.push(r), runDir: run,
  });
  return { run, out, rows };
}

test('only a file check: the right count and every Total right is green', async () => {
  const r = await runWith(GOOD, 2);
  try {
    assert.equal(r.out.ok, true, r.out.red);
    assert.equal(r.rows.at(-1).verdict, 'green');
  } finally { rmSync(r.run, { recursive: true, force: true }); }
});

test('only a file check: one wrong Total is red and the red names that row (sheet row 3, the header is row 1)', async () => {
  const r = await runWith(WRONG_TOTAL, 2);
  try {
    assert.equal(r.out.ok, false);
    assert.equal(r.rows.at(-1).verdict, 'red');
    assert.match(r.rows.at(-1).gap, /rows where the result is wrong: 3\b/, r.rows.at(-1).gap);
  } finally { rmSync(r.run, { recursive: true, force: true }); }
});

test('only a file check: a wrong count is red even when every Total is right', async () => {
  const r = await runWith(GOOD, 3);
  try {
    assert.equal(r.out.ok, false);
    assert.equal(r.rows.at(-1).verdict, 'red');
  } finally { rmSync(r.run, { recursive: true, force: true }); }
});
