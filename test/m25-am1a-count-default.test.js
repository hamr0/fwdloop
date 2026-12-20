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
  assert.deepEqual(r.checks.map((c) => [c.rule, c.op, c.row, c.covers]), [['table', 'rowMath', undefined, [1]], ['cells', 'rowCount', 'default', []], ['table', 'noEmptyRows', 'default', []]]);
  // M25 am1e item 1: a row count claim, no column
  const d = r.checks[1];
  assert.equal('column' in d, false);
  assert.equal(d.claim, d.id);
  assert.equal(d.table, 'sales');
});

test('(b) a file check that reads no column (table rowCount): the count has no column either (am1e)', async () => {
  const r = await build([COUNT]);
  assert.deepEqual(r.checks.map((c) => [c.rule, c.op, c.row, c.column]), [['table', 'rowCount', 'agent', undefined], ['cells', 'rowCount', 'default', undefined], ['table', 'noEmptyRows', 'default', undefined]]);
});

test('(c) a step with a cells check among its checks gets no default count (am1e: it still gets no empty rows)', async () => {
  const r = await build([MATH, OVER]);
  assert.equal(r.checks.some((c) => c.op === 'rowCount' && c.row === 'default'), false);
  assert.equal(r.checks.filter((c) => c.row === 'default').length, 1);
  assert.equal(r.checks.find((c) => c.row === 'default').op, 'noEmptyRows');
});

test('(d) the sheet block reads the default check as `default`, tagged [default]', async () => {
  const r = await build([MATH]);
  const decl = { steps: [{ fromLine: 2, reads: ['sales'], close: { class: 'green', sheet: r.checks } }] };
  const [b] = sheetLineBlocks({ declaration: decl, lines: [LINE], csvRoles: ['sales'] });
  assert.deepEqual(b.checked.map((e) => e.by), ['you', 'default', 'default']);
  assert.equal(b.codeBuilt, true);
});

// M25 am1 item 2: the validator no longer refuses a close.sheet made only of table checks (the M10b piece 3 refusal is gone); the step's answer is the default count (am1a), checked by bareguard
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSignedText } from '../src/signed-text.js';
import { validateDeclaration } from '../src/declaration.js';
import { WIRED_VERBS } from '../src/primitives.js';
import { loadCatalogue } from '../src/catalogue.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const parsed = parseSignedText(readFileSync(path.join(HERE, 'fixtures', 'm4d-am8.aging.signed.txt'), 'utf8'));
const cat = loadCatalogue();
test('(e) the validator does not refuse a step whose sheet checks are all table checks', () => {
  const d = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm4d-am8.aging.declaration.json'), 'utf8'));
  d.steps[1].reads = ['aging']; d.steps[2].reads = ['bucket_assignment'];
  d.steps[1].close = { class: 'green', sheet: [{ id: 'dups', rule: 'table', table: 'aging', op: 'noDuplicates', column: 'Invoice #', covers: [1] }] };
  const r = validateDeclaration(d, { arbiter: parsed.arbiter, lines: parsed.lines, catalogue: cat.primitives, wired: WIRED_VERBS, verbatimGoals: true, fitJobLine: true });
  assert.equal((r.reds ?? []).some((x) => x.includes('table check')), false, JSON.stringify(r.reds));
});

// M25 am1e item 1 removes the column pick of the M25 am1a self-review: the row count has no column, so a blank cell can never change what it checks
const BLANK = { sales: sheetTable(parseCsv('Item,Amount,Qty,Total\na,,2,0.00\nb,5.00,3,15.00\nc,4.00,1,4.00\n')) };
const buildBlank = (suggestions) => buildSheetLine({ line: LINE, tables: BLANK, suggestions });

test('(f) rowMath on Amount/Qty/Total with one blank Amount: the count has no column to move', async () => {
  const r = await buildBlank([{ ...MATH, allowEmpty: true }]);
  assert.equal('column' in r.checks.find((c) => c.row === 'default' && c.op === 'rowCount'), false);
});

test('(g) a file check reading a column that has a blank: the count is the same row count, no column', async () => {
  const r = await buildBlank([{ rule: 'table', table: 'sales', op: 'noDuplicates', column: 'Amount', covers: [1] }]);
  assert.deepEqual(r.checks.filter((c) => c.row === 'default').map((c) => [c.op, c.column]), [['rowCount', undefined], ['noEmptyRows', undefined]]);
});
