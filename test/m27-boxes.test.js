// M27 item 3 (docs/wiki/the-module-ladder.md "M27 scope"): the AI step is told what each sheet answer box holds, one plain line per box, in the words of the plan card plus what the card leaves out. Never the answer. $0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rubricVocabulary } from 'bareguard';
import { sheetBrief, sheetAnswerProps } from '../src/sheetclaims.js';
import { sheetCheckSentence } from '../src/sheetchecks.js';
import { sheetOfferRules, sheetSuggestProp } from '../src/sheetoffer.js';
import { parseCsv, sheetTable } from '../src/csv.js';

const ISO = [{ column: 'Due', format: 'YYYY-MM-DD' }];
const OVER = [{ column: 'Amount', cmp: 'gt', value: 500 }];
const cells = (/** @type {Record<string, unknown>} */ f) => ({ id: f.claim, rule: 'cells', table: 'feb', ...f });

test('one line per box: rows, code\'s row count, and a sum and count that share the rows box', () => {
  const brief = sheetBrief([
    cells({ claim: 'l2r1', op: 'rows', where: OVER }),
    cells({ claim: 'l2r2', op: 'countIf', where: OVER }),
    cells({ claim: 'l2r3', op: 'sumIf', column: 'Amount', where: OVER }),
    cells({ claim: 'l2d1', op: 'rowCount' }),
    { id: 't', rule: 'table', table: 'feb', op: 'noEmptyRows' },
  ]);
  assert.deepEqual(brief.boxes, ['l2r1: rows where Amount > 500', 'l2d1: how many data rows the sheet "feb" has, not counting the header.']);
  assert.deepEqual(Object.keys(brief.fields), ['l2r1', 'l2d1']);
  assert.deepEqual(Object.keys(brief), ['answer', 'fields', 'boxes', 'codeAdds']);
});

test('a ranged row count and two checks that share one box', () => {
  assert.deepEqual(sheetBrief([cells({ claim: 'n', op: 'rowCount', range: { from: 2, to: 3 } })]).boxes, ['n: count of rows from row 2 to row 3']);
  const two = sheetBrief([cells({ claim: 'x', op: 'sum', column: 'Amount' }), cells({ claim: 'x', op: 'sum', column: 'Tax' }), cells({ id: 'again', claim: 'x', op: 'sum', column: 'Amount' })]);
  assert.deepEqual(two.boxes, ['x: sum of Amount; sum of Tax']);
});

test('the line also says what the card leaves out: band limits, how days are counted, how a date is written, that a count skips blank cells', () => {
  const bands = [{ name: 'Current', lte: 0 }, { name: '1-30', gte: 1, lte: 30 }, { name: 'mid', gt: 30, lt: 60 }, { name: 'late', gte: 60 }, { name: 'far', gt: 90 }, { name: 'near', lt: 5 }, { name: 'half', gt: 2, lte: 4 }];
  const ask = (/** @type {Record<string, unknown>} */ f) => sheetCheckSentence(cells(f), { answer: true });
  assert.equal(ask({ claim: 'b', op: 'band', column: 'Due', asOf: '2026-10-31', dateFormats: ISO, bands }),
    'band on Due as of 2026-10-31: Current (0 or less), 1-30 (1 to 30), mid (over 30 and under 60), late (60 or more), far (over 90), near (under 5), half (over 2 and 4 or less) (the numbers are days from Due to 2026-10-31, below 0 when Due is later)');
  assert.equal(ask({ claim: 'b', op: 'band', column: 'Amount', bands: [{ name: 'big', gt: 5 }] }), 'band on Amount: big (over 5)');
  assert.equal(ask({ claim: 'c', op: 'count', column: 'Id' }), 'count of Id (blank cells are not counted)');
  assert.equal(ask({ claim: 'e', op: 'earliest', column: 'Due', dateFormats: ISO }), 'the earliest Due, written as the sheet writes it');
  assert.equal(ask({ claim: 'l', op: 'latest', column: 'Due', dateFormats: ISO }), 'the latest Due, written as the sheet writes it');
  assert.equal(ask({ claim: 'k', op: 'lookup', column: 'Due', keyColumn: 'Id', keyValue: 'a', valueKind: 'date', dateFormats: ISO }), 'Due on the row where Id is "a", written as the sheet writes it');
  assert.equal(ask({ claim: 'd', op: 'daysSince', cell: { column: 'Due', row: 2 }, asOf: '2026-10-31', dateFormats: ISO }), 'days since the Due on row 2 as of 2026-10-31 (below 0 when Due is later)'); // M28 item 5
  // the card keeps the short words
  assert.equal(sheetCheckSentence(cells({ claim: 'c', op: 'count', column: 'Id' })), 'count of Id');
});

test('every box the answer asks for has a line, for every cells op bareguard has', () => {
  const ops = /** @type {any} */ (rubricVocabulary).rules.cells.ops;
  const checks = Object.entries(ops).map(([op, d]) => ({ ...(/** @type {any} */ (d)).example.check, id: `c_${op}`, claim: `c_${op}`, table: 'feb' }));
  const boxes = sheetBrief(checks).boxes;
  const want = Object.keys(sheetAnswerProps(checks).properties);
  assert.ok(want.length > 10);
  assert.deepEqual(boxes.map((l) => l.split(':')[0]), want);
  for (const l of boxes) assert.doesNotMatch(l, /^c_\w+: (cells |a check that)/, l);
});

test('the drafter is told the step learns the shape of the answer and, in plain words, what it holds', () => {
  const table = sheetTable(parseCsv('Id,Amount\n1,2\n'));
  const said = `${JSON.stringify(sheetSuggestProp({ feb: table }, [1]))}\n${sheetOfferRules(['feb'], [1]).join('\n')}`;
  assert.ok(said.includes('the step is told the shape of the answer and, in plain words, what it holds'));
  assert.equal(said.split('the step is told the shape of the answer and, in plain words, what it holds').length, 3, 'both sentences');
  assert.doesNotMatch(said, /never the check/);
});
