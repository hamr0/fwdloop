// M25 am1a self-review fix: the `$` [default] count is decided on the checks that STAND (after Drop / Add back), not only at build time. A line with a `[you]` file check plus one `[agent]` cells check builds no count;
// Drop on the agent row leaves a file-only step, which then gets the count (id l<n>d1, row 'default'); Add back takes it away again. Fake data, $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { readArtifactsMapChecked, runStepRalph } from '../src/runner.js';
import { freezeAndRecord } from './freeze-fixture.mjs';
import { sheetRolesOf } from '../src/sheetrun.js';
import { CheckBlock } from '../src/checkblock.js';
import { buildSheetChecks } from '../src/sheetbuild.js';
import { parseCsv, sheetTable } from '../src/csv.js';

const GOOD = 'Item,Amount,Qty,Total\na,10.00,2,20.00\nb,5.00,3,15.00\n';
const T = { sales: sheetTable(parseCsv(GOOD)) };
const LINE = { n: 2, text: 'Write the totals, flag amounts over 5', guardrail: 'on each row, Total is Amount times Qty' };
const MATH = { rule: 'table', table: 'sales', op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total', covers: [1] };
const OVER = { rule: 'cells', table: 'sales', claim: 'x', op: 'rows', where: [{ column: 'Amount', cmp: 'gt', value: 5 }], covers: [] };

async function block(suggestions) {
  const b = new CheckBlock({ texts: {}, labels: ['sales'], asks: true, split: true, cited: false });
  b.setSheetLines([2]);
  b.fromJob([{ n: 1, text: 'Read', rules: [] }, { n: 2, text: LINE.text, rules: [LINE.guardrail] }]);
  b.reconcile();
  b.setSheet(await buildSheetChecks({ lines: [LINE], tables: T, suggestions: suggestions.map((s) => ({ line: 2, ...s })) }));
  return b;
}
const sheetChecks = (b) => b.reconcile().parts.find((p) => p.class === 'sheet').checks;
const agentRow = (b) => b.rows.find((r) => r.kind === 'sheet');

test('(a) Drop on the only [agent] cells check leaves a file-only step: the part carries the l2d1 count', async () => {
  const b = await block([MATH, OVER]);
  assert.equal(sheetChecks(b).some((c) => c.id === 'l2d1'), false, 'with the cells check standing there is no count');
  b.rowChoice(agentRow(b).key, 'drop');
  const d = sheetChecks(b).find((c) => c.id === 'l2d1');
  assert.ok(d, 'the count is added');
  // M25 am1e item 1: the count is a row count claim with no column (was a column count on 'Amount')
  assert.deepEqual([d.rule, d.op, d.row, d.covers, d.column], ['cells', 'rowCount', 'default', [], undefined]);
});

test('(b) Add back of the agent row takes the count away again', async () => {
  const b = await block([MATH, OVER]);
  const key = agentRow(b).key;
  b.rowChoice(key, 'drop');
  b.rowChoice(key, 'add');
  assert.equal(sheetChecks(b).some((c) => c.id === 'l2d1'), false);
});

test('(c) a file-only build keeps its count, as before', async () => {
  const b = await block([MATH]);
  assert.deepEqual(sheetChecks(b).map((c) => c.id), ['l2r1', 'l2d1', 'l2d2'], 'M25 am1e: plus no empty rows');
});

test('(d) the dropped plan runs through runStepRalph green with a right count', async () => {
  const b = await block([MATH, OVER]);
  b.rowChoice(agentRow(b).key, 'drop');
  const checks = sheetChecks(b);
  const count = checks.find((c) => c.id === 'l2d1');
  const step = { goal: LINE.text, primitives: [], reads: ['sales'], emits: 'figures', fromLine: 2, close: { class: 'green', sheet: checks } };
  const run = mkdtempSync(path.join(tmpdir(), 'fwdloop-m25am1a-drop-'));
  try {
    const file = path.join(run, 'sales.csv'); writeFileSync(file, GOOD);
    const frozen = await freezeAndRecord(run, [{ id: 'sales', path: file }], { tableRoles: sheetRolesOf([step]) });
    assert.equal(frozen.ok, true, frozen.red);
    const read = readArtifactsMapChecked(run, ['sales']);
    const out = await runStepRalph({ step, primitivesMap: {}, readsMap: read.ok ? read.map : {}, businessDate: '2026-12-08',
      modelStep: async () => ({ ok: true, costUsd: 0.001, artifact: { [count.claim]: { value: 2 }, done: true } }),
      spent: { value: 0 }, capUsd: 1, ceilingUsd: 0.01, recordAudit: () => {}, runDir: run });
    assert.equal(out.ok, true, JSON.stringify(out.red));
  } finally { rmSync(run, { recursive: true, force: true }); }
});
