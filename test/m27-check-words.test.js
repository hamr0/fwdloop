// M27 items 4, 5, 6 (docs/wiki/the-module-ladder.md "M27 scope"): the words of a sheet check on the plan card and everywhere it is shown. $0, no model.
// borrowed-from: bareloop tests/sheet-rowmath-words.test.js@8325b66c (the guard tests: a new bareguard op, row-math fn or allowEmpty op fails here)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rubricVocabulary } from 'bareguard';
import { sheetCheckSentence, sheetCheckRows } from '../src/sheetchecks.js';
import { sheetCheckName } from '../src/sheetblock.js';

const V = /** @type {any} */ (rubricVocabulary).rules;
const math = (/** @type {Record<string, unknown>} */ more = {}) => ({ rule: 'table', table: 's', op: 'rowMath', fn: 'mul', a: 'Qty', b: 'Price', result: 'Total', ...more });
const PAID = [{ column: 'Status', cmp: 'equals', value: 'paid' }];
const ISO = [{ column: 'Day', format: 'YYYY-MM-DD' }];
const R = ' from row 2 to row 3';
const W = ' where Status is "paid"';

test("the AI's row count is named so; its sentence stays, and the table row count keeps its name", () => {
  assert.equal(sheetCheckName({ rule: 'cells', op: 'rowCount' }), "AI's row count");
  assert.equal(sheetCheckSentence({ rule: 'cells', op: 'rowCount', claim: 'l2d1' }), 'count of rows');
  assert.equal(sheetCheckName({ rule: 'table', op: 'rowCount', n: 8 }), 'row count');
});

test('row math reads as a sentence, each fn, with its row range, condition and allowed difference', () => {
  assert.equal(sheetCheckSentence(math({ fn: 'add' })), 'Total is Qty plus Price on every row');
  assert.equal(sheetCheckSentence(math({ fn: 'sub' })), 'Total is Qty minus Price on every row');
  assert.equal(sheetCheckSentence(math()), 'Total is Qty times Price on every row');
  assert.equal(sheetCheckSentence(math({ fn: 'div' })), 'Total is Qty divided by Price on every row');
  assert.equal(sheetCheckSentence(math({ fn: 'pct' })), 'Total is Qty as a percent of Price on every row');
  assert.equal(sheetCheckSentence(math({ b: { const: 2 } })), 'Total is Qty times 2 on every row');
  assert.equal(sheetCheckSentence(math({ range: { from: 2, to: 9 }, where: PAID, tolerance: 0.01 })), `Total is Qty times Price on every row from row 2 to row 9${W} (within 0.01)`);
});

test('every row-math fn bareguard signs has words: a new one fails here', () => {
  const fns = V.table.fields.fn.enum;
  assert.ok(fns.length >= 5);
  for (const fn of fns) assert.doesNotMatch(sheetCheckSentence(math({ fn })), /rowMath|undefined|table/, fn);
});

/** op, its fields, the card words before the range, the words after it */
const CELL_OPS = /** @type {[string, Record<string, unknown>, string, string][]} */ ([
  ['count', { column: 'Price' }, 'count of Price', ''],
  ['countEmpty', { column: 'Price' }, 'count of blank Price cells', ''],
  ['countIf', { where: PAID }, 'count of rows', W],
  ['sum', { column: 'Price' }, 'sum of Price', ''],
  ['sumIf', { column: 'Price', where: PAID }, 'sum of Price', W],
  ['average', { column: 'Price' }, 'average of Price', ''],
  ['averageIf', { column: 'Price', where: PAID }, 'average of Price', W],
  ['median', { column: 'Price', where: PAID }, 'the median of Price', W],
  ['min', { column: 'Price', where: PAID }, 'the smallest Price', W],
  ['max', { column: 'Price', where: PAID }, 'the largest Price', W],
  ['found', { column: 'Item', needle: 'SARL' }, 'whether any Item cell is exactly "SARL"', ''],
  ['lookup', { column: 'Day', keyColumn: 'K', keyValue: 'V', valueKind: 'date', dateFormats: ISO }, 'Day on the row where K is "V"', ''],
  ['rows', { where: PAID }, 'rows', W],
  ['topN', { column: 'Price', n: 3, where: PAID }, 'rows with the 3 largest Price', W],
  ['uniqueCount', { column: 'Item' }, 'count of different Item values', ' (blank cells are not counted)'], // M28 item 5
  ['duplicates', { column: 'Item' }, 'Item values that appear more than once', ''],
  ['groupTotals', { column: 'Price', groupColumn: 'G', where: PAID }, 'total of Price for each G', W],
  ['percentOfTotal', { column: 'Price', where: PAID }, 'percent of the Price total', ` that is in rows${W}`],
  ['band', { column: 'Price', bands: [{ name: 'big', gt: 5 }], where: PAID }, 'band on Price: big', W],
  ['daysSince', { column: 'Day', asOf: '2026-10-31', dateFormats: ISO, where: PAID }, 'days since Day as of 2026-10-31', `${W} (below 0 when Day is later)`], // M28 item 5
  ['earliest', { column: 'Day', dateFormats: ISO }, 'the earliest Day', ''],
  ['latest', { column: 'Day', dateFormats: ISO }, 'the latest Day', ''],
  ['rowCount', {}, 'count of rows', ''],
]);

test('every cells op with a range has words and says its range once, before its condition: a new op fails here', () => {
  const ops = V.cells.ops;
  assert.deepEqual(CELL_OPS.map(([op]) => op).sort(), Object.keys(ops).filter((o) => ops[o].allows.includes('range')).sort());
  assert.deepEqual(Object.keys(ops).filter((o) => !ops[o].allows.includes('range')), ['daysBetween']);
  for (const [op, fields, words, after] of CELL_OPS) {
    const check = { rule: 'cells', table: 's', claim: 'c', op, ...fields };
    assert.equal(sheetCheckSentence(check), `${words}${after}`, op);
    assert.equal(sheetCheckSentence({ ...check, range: { from: 2, to: 3 } }), `${words}${R}${after}`, op);
  }
});

test('the other card words: top one, smallest, a number needle, days between two cells', () => {
  const c = (/** @type {Record<string, unknown>} */ f) => sheetCheckSentence({ rule: 'cells', table: 's', claim: 'c', ...f });
  assert.equal(c({ op: 'topN', column: 'Price', n: 1 }), 'row with the largest Price');
  assert.equal(c({ op: 'topN', column: 'Price', n: 1, order: 'asc', ties: 'all' }), 'row with the smallest Price (every row tied for last place included)');
  assert.equal(c({ op: 'found', column: 'Id', needle: '12', valueKind: 'number' }), 'whether any Id cell is exactly 12');
  assert.equal(c({ op: 'daysBetween', from: { column: 'Due', row: 2 }, to: { column: 'Due', row: 3 } }), 'days from the Due on row 2 to the Due on row 3');
});

test('a check with no sentence of its own still says its range and its condition', () => {
  const range = { from: 2, to: 3 };
  assert.equal(sheetCheckSentence({ rule: 'cells', op: 'nosuch', column: 'Price', range, where: PAID }), `cells nosuch on Price${R}${W}`);
  assert.equal(sheetCheckSentence(math({ fn: 'nosuch', range })), `table rowMath${R}`);
});

/** every op bareguard lets carry allowEmpty: the check, and what the card says after its words */
const ALLOWS_BLANK = /** @type {[string, string, Record<string, unknown>, string][]} */ ([
  ['cells', 'band', { claim: 'c', column: 'Due', asOf: '2026-10-31', dateFormats: ISO, bands: [{ name: 'soon', gt: 5 }] }, ' (rows with a blank Due are left out)'],
  ['cells', 'daysSince', { claim: 'c', column: 'Due', asOf: '2026-10-31', dateFormats: ISO }, ' (rows with a blank Due are left out)'],
  ['table', 'allNumbers', { column: 'Amount' }, ' (blank cells are allowed)'],
  ['table', 'allDates', { column: 'Day', dateFormats: ISO }, ' (blank cells are allowed)'],
  ['table', 'rowMath', { fn: 'mul', a: 'Qty', b: 'Price', result: 'Total' }, ' (a blank Qty or Price counts as 0)'],
]);

test('every op that lets blank cells through says so on the card: a new one fails here', () => {
  const takes = ['cells', 'table'].flatMap((rule) => Object.entries(V[rule].ops).filter(([, d]) => /** @type {any} */ (d).allows.includes('allowEmpty')).map(([op]) => `${rule} ${op}`));
  assert.deepEqual(takes.sort(), ALLOWS_BLANK.map(([rule, op]) => `${rule} ${op}`).sort());
  for (const [rule, op, fields, said] of ALLOWS_BLANK) {
    const off = { rule, table: 's', op, ...fields };
    assert.equal(sheetCheckSentence({ ...off, allowEmpty: true }), `${sheetCheckSentence(off)}${said}`, op);
    assert.equal(sheetCheckSentence({ ...off, allowEmpty: false }), sheetCheckSentence(off), op);
  }
});

test('row math: the blank words sit with the allowed difference, one column for a constant', () => {
  assert.equal(sheetCheckSentence(math({ allowEmpty: true, tolerance: 0, b: { const: 2 } })), 'Total is Qty times 2 on every row (within 0; a blank Qty counts as 0)');
});

test('a list of checks reads one row each, the list position never reaching the sentence', () => {
  assert.deepEqual(sheetCheckRows([math(), { rule: 'cells', table: 's', claim: 'c', op: 'count', column: 'Price' }]), ['Total is Qty times Price on every row', 'count of Price']);
});
