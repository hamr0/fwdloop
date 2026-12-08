// M25 am1a (docs/wiki/the-module-ladder.md "M25 am1a") item 1: a step whose only sheet checks are table (file) checks gets code's own `$` [default] count check on one column the first file check reads.
// It cannot be dropped (it is no [agent] row), and the AI answers it through the normal claim box. Fake data, $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSheetLine } from '../src/sheetbuild.js';
import { sheetLineBlocks } from '../src/sheetblock.js';
import { parseCsv, sheetTable } from '../src/csv.js';

const TABLES = { sales: sheetTable(parseCsv('Item,Amount,Qty,Total\na,10.00,2,20.00\nb,5.00,3,15.00\n')) };
const LINE = { n: 2, text: 'Write the totals, at least 1 row', guardrail: 'on each row, Total is Amount times Qty' };
const MATH = { rule: 'table', table: 'sales', op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total', covers: [1] };
const COUNT = { rule: 'table', table: 'sales', op: 'rowCount', n: 2, covers: [] };
const OVER = { rule: 'cells', table: 'sales', claim: 'x', op: 'rows', where: [{ column: 'Amount', cmp: 'gt', value: 1 }], covers: [] };
const build = (suggestions) => buildSheetLine({ line: LINE, tables: TABLES, suggestions });

test('(a) only a file check: code adds one `$` default count check on a column the first file check reads, covering no rule, and it is no [agent] row (so no Drop)', async () => {
  const r = await build([MATH]);
  assert.deepEqual(r.ruleRows.map((x) => x.check.op), ['rowMath']);
  assert.deepEqual(r.agentRows, []);
  assert.deepEqual(r.checks.map((c) => [c.rule, c.op, c.row, c.covers]), [['table', 'rowMath', undefined, [1]], ['cells', 'count', 'default', []]]);
  const d = r.checks[1];
  assert.equal(d.column, 'Amount');
  assert.equal(d.claim, d.id);
  assert.equal(d.table, 'sales');
});

test('(b) a file check that reads no column (rowCount): the count is on the first column of the sheet', async () => {
  const r = await build([COUNT]);
  assert.deepEqual(r.checks.map((c) => [c.op, c.row, c.column]), [['rowCount', 'agent', undefined], ['count', 'default', 'Item']]);
});

test('(c) a step with a cells check among its checks gets no default count', async () => {
  const r = await build([MATH, OVER]);
  assert.equal(r.checks.some((c) => c.row === 'default'), false);
});

test('(d) the sheet block reads the default check as `default`, tagged [default]', async () => {
  const r = await build([MATH]);
  const decl = { steps: [{ fromLine: 2, reads: ['sales'], close: { class: 'green', sheet: r.checks } }] };
  const [b] = sheetLineBlocks({ declaration: decl, lines: [LINE], csvRoles: ['sales'] });
  assert.deepEqual(b.checked.map((e) => e.by), ['you', 'default']);
  assert.equal(b.codeBuilt, true);
});
