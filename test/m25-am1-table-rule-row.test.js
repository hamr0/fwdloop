// M25 am1 (docs/wiki/the-module-ladder.md "M25 am1") item 1: a table check the AI's `covers` ties to a `~` rule is that rule's row ([you]), by the same rule a cells check uses
// (the first check holding a rule wins). A table check covering no rule stays its own [agent] row (M17 am7). Fake data, $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSheetLine } from '../src/sheetbuild.js';
import { parseCsv, sheetTable } from '../src/csv.js';

const CSV = 'Item,Amount,Qty,Total\na,10.00,2,20.00\nb,5.00,3,15.00\n';
const TABLES = { sales: sheetTable(parseCsv(CSV)) };
const LINE = { n: 2, text: 'Write the totals', guardrail: 'on each row, Total is Amount times Qty' };
const MATH = { rule: 'table', table: 'sales', op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total', covers: [1] };
const COUNT = { rule: 'table', table: 'sales', op: 'rowCount', n: 2, covers: [] };
const build = (suggestions) => buildSheetLine({ line: LINE, tables: TABLES, suggestions });

test('(a) a table check that covers a rule is that rule\'s row, not an [agent] row', async () => {
  const r = await build([MATH]);
  assert.deepEqual(r.ruleRows.map((x) => [x.check.rule, x.check.covers, x.check.row]), [['table', [1], undefined]]);
  assert.deepEqual(r.agentRows, []);
  assert.deepEqual(r.rows.map((x) => [x.rule, x.state]), [[1, 'built']]);
  assert.equal(r.rows[0].id, r.ruleRows[0].check.id);
});

test('(b) a table check covering no rule stays its own [agent] row and covers nothing', async () => {
  const r = await build([COUNT]);
  assert.deepEqual(r.ruleRows, []);
  assert.deepEqual(r.agentRows.map((x) => [x.check.rule, x.check.row, x.check.covers]), [['table', 'agent', []]]);
  assert.deepEqual(r.rows.map((x) => x.state), ['not-checked']);
});

test('(c) the first check holding a rule wins: a second table check on the same rule is an [agent] row', async () => {
  const r = await build([MATH, { ...COUNT, covers: [1] }]);
  assert.deepEqual(r.ruleRows.map((x) => x.check.op), ['rowMath']);
  assert.deepEqual(r.agentRows.map((x) => [x.check.op, x.check.covers]), [['rowCount', []]]);
});
