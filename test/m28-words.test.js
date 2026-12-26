// M28 item 5 (docs/wiki/the-module-ladder.md "M28 scope"): the clearer words of a sheet check, and the written result's "(within 100)". Words copied from bareloop v0.70.0. $0, pure.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, sheetTable } from '../src/csv.js';
import { sheetCheckSentence } from '../src/sheetchecks.js';
import { buildSheetChecks } from '../src/sheetbuild.js';
import { emptyRowSentences, tableCheckFailsOnInput } from '../src/sheetrun.js';
import { renderReportBody } from '../src/report.js';

const table = (csv) => sheetTable(parseCsv(csv));
const DATES = [{ column: 'Due', format: 'YYYY-MM-DD' }];

test('a count of different values says blank cells are not counted', () => {
  assert.equal(sheetCheckSentence({ rule: 'cells', op: 'uniqueCount', column: 'Name' }), 'count of different Name values (blank cells are not counted)');
});

test('days since a date says which way below 0 runs, also for one date cell', () => {
  assert.equal(sheetCheckSentence({ rule: 'cells', op: 'daysSince', column: 'Due', asOf: '2026-01-10', dateFormats: DATES }), 'days since Due as of 2026-01-10 (below 0 when Due is later)');
  assert.match(sheetCheckSentence({ rule: 'cells', op: 'daysSince', cell: { column: 'Due', row: 2 }, asOf: '2026-01-10', dateFormats: DATES }), / as of 2026-01-10 \(below 0 when Due is later\)$/);
});

/** the reason the sum of `Amount` over these cells is refused with @param {string[]} cells */
async function unclearReason(cells) {
  const tables = { t: table(`Amount\n${cells.map((c) => `"${c}"`).join('\n')}\n`) };
  const r = await buildSheetChecks({ lines: [{ n: 1, text: 'add up Amount', guardrail: 'total the Amount' }], tables, suggestions: [{ line: 1, rule: 'cells', table: 't', claim: 's', op: 'sum', column: 'Amount', covers: [1] }] });
  return Object.values(r.notChecked)[0];
}

test('an unclear number names its own two readings', async () => {
  assert.equal(await unclearReason(['12,500', '7']), `The Amount column has numbers like "12,500" that could mean 12500 or 12.5, so code can't check it as numbers. Write them without the mark (12500) or with decimals (12,500.00 or 12.500,00), then draft again.`);
});

test('a number that reads only one way says the mark is not told', async () => {
  assert.equal(await unclearReason(['1,250,000']), `The Amount column has numbers like "1,250,000" that don't say which mark is the decimal, so code can't check it as numbers. Write them without thousands marks or with two decimals (1,250.00 or 1.250,00), then draft again.`);
});

test('a column that writes decimals in two ways shows one of each', async () => {
  assert.equal(await unclearReason(['3.50', '4,75', '5']), `The Amount column writes decimals in two ways, like "3.50" and "4,75", so code can't check it as numbers. Write them all one way, then draft again.`);
});

test('more than 20 bad rows: the first 20 are named, then how many more', () => {
  const blanks = table(`A,B\n1,2\n${',\n'.repeat(100000)}3,4\n`);
  const first = Array.from({ length: 20 }, (_, i) => i + 3).join(', ');
  assert.deepEqual(emptyRowSentences(['t'], { t: blanks }), [`More than one table detected in the sheet "t": rows ${first} and 99,980 more are empty. A sheet holds one table. Delete the empty rows, or put each table on its own sheet.`]);
});

test("a rule's failing rows are cut at 20 too", () => {
  const t = table(`Amount\n${'x\n'.repeat(120)}`);
  const got = tableCheckFailsOnInput({ id: 'a', rule: 'table', table: 't', op: 'allNumbers', column: 'Amount' }, { t });
  assert.deepEqual(got.rows, [...Array.from({ length: 20 }, (_, i) => i + 2), '100 more']);
});

test("the written result says a row-math check's allowed difference", () => {
  const t = table('Qty,Price,Total\n1,2,2\n');
  const check = { id: 'm', rule: 'table', table: 't', op: 'rowMath', result: 'Total', a: 'Qty', fn: 'mul', b: 'Price', tolerance: 100, covers: [1] };
  const lines = [{ n: 1, kind: 'work', text: 'L', rules: ['totals add up'], artifact: {}, checks: [check], okIds: new Set(['m']) }];
  assert.match(renderReportBody(lines, { t }), /^- totals add up: checked on all 1 rows \(within 100\) ✓$/m);
  const both = [{ ...lines[0], checks: [{ ...check, allowEmpty: true }] }];
  assert.match(renderReportBody(both, { t }), /checked on all 1 rows \(within 100; a blank Qty or Price counts as 0\) ✓/);
  const only = [{ ...lines[0], checks: [{ ...check, range: { from: 2, to: 2 } }] }];
  assert.match(renderReportBody(only, { t }), /checked only on row 2 \(within 100\) ✓/);
});
