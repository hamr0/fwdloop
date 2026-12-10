// M25 E: on a decimal-comma column every number check is built with bareguard `decimals` for exactly the columns it reads as numbers; a dot column gets nothing; a `decimals` the AI sends is dropped.
// $0: the real close path (closeSheet) on real sheetTable(parseCsv(..)) tables. Setups from F342b (.claude/scratch/v0.68.0/f342b.harness.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { tableSha } from 'bareguard';
import { parseCsv, sheetTable } from '../src/csv.js';
import { closeSheet } from '../src/sheetrun.js';
import { withDecimals, sheetCheckReds } from '../src/sheetchecks.js';
import { buildSheetLine } from '../src/sheetbuild.js';

const DOT = 'Item;Amount;Qty;Total\nA;12.50;2.00;25.00\nB;8.00;3.00;24.00\nC;"1,234.50";1.00;"1,234.50"\n';
const COMMA = 'Item;Amount;Qty;Total\nA;12,50;2,00;25,00\nB;8,00;3,00;24,00\nC;1.234,50;1,00;1.234,50\n';
const tableOf = (csv) => sheetTable(parseCsv(csv));
const sheet = (csv) => { const t = tableOf(csv); return { ok: true, tables: { t }, inputs: [{ name: 't', sha256: tableSha(t) }] }; };
const mk = (o) => ({ id: 'c', rule: 'cells', table: 't', claim: 'ans', ...o });
const dec = (...cols) => ({ decimals: cols.map((column) => ({ column, decimal: ',' })) });
const run = async (c, art, csv) => (await closeSheet([c], art, sheet(csv))).verdict;

const CASES = {
  lookup: [mk({ op: 'lookup', column: 'Amount', keyColumn: 'Item', keyValue: 'B', valueKind: 'number' }), { ans: { value: 8 } }],
  uniqueCount: [mk({ op: 'uniqueCount', column: 'Amount', valueKind: 'number' }), { ans: { value: 3 } }],
  band: [mk({ op: 'band', column: 'Amount', bands: [{ name: 'low', lt: 10 }, { name: 'high', gte: 10 }] }), { ans: { bands: { 2: 'high', 3: 'low', 4: 'high' } } }],
  'rows by a number key': [mk({ op: 'rows', keyColumn: 'Amount', valueKind: 'number', where: [{ column: 'Item', cmp: 'notEmpty' }] }), { ans: { keys: [12.5, 8, 1234.5] } }],
  rowMath: [{ id: 'c', rule: 'table', table: 't', op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total' }, { note: 'x' }],
};
for (const [name, [c, art]] of Object.entries(CASES)) {
  test(`M25 E: a right answer for ${name} on a decimal-comma column is green`, async () => {
    assert.equal(await run(c, art, COMMA), 'green');
  });
}

test('M25 E: a found check on a decimal-comma column is built, not refused', () => {
  const c = mk({ op: 'found', column: 'Amount', needle: '12,50', valueKind: 'number' });
  assert.deepEqual(sheetCheckReds([c], 1, { t: tableOf(COMMA) }), []);
});

test('M25 E: sum, sumIf and countIf on a comma column are green as today', async () => {
  const where = [{ column: 'Amount', cmp: 'gt', value: 10 }];
  const checks = [
    { id: 'c_rows', rule: 'cells', table: 't', op: 'rows', claim: 'r', where },
    { id: 'c_count', rule: 'cells', table: 't', op: 'countIf', claim: 'n', where },
    { id: 'c_total', rule: 'cells', table: 't', op: 'sumIf', claim: 'v', column: 'Amount', where },
    { id: 'c_sum', rule: 'cells', table: 't', op: 'sum', claim: 's', column: 'Amount' },
  ];
  const art = { r: { rows: [2, 4] }, n: { value: 2 }, v: { value: 1247 }, s: { value: 1255 }, done: true };
  assert.equal((await closeSheet(checks, art, sheet(COMMA))).verdict, 'green');
});

test('M25 E: a dot column check keeps its bytes and carries no decimals; a decimals the AI sends is dropped and the right sum is green', async () => {
  const t = { t: tableOf(DOT) };
  for (const [c] of Object.values(CASES)) assert.deepEqual(withDecimals([c], t)[0], c);
  const sum = mk({ op: 'sum', column: 'Amount' });
  const sent = { ...sum, ...dec('Amount') };
  assert.equal(Object.hasOwn(withDecimals([sent], t)[0], 'decimals'), false);
  assert.equal(await run(sent, { ans: { value: 1255 } }, DOT), 'green');
});

test('M25 E: the build drops a decimals the AI sends (the signed check never carries it)', async () => {
  const AGING = { aging: tableOf(readFileSync(new URL('./fixtures/m10b-sheets/aging.csv', import.meta.url), 'utf8')) };
  const line = { n: 2, text: 'Flag amounts over 500', guardrail: 'flag amounts over 500' };
  const over = { rule: 'cells', table: 'aging', claim: 'over', op: 'rows', where: [{ column: 'Amount', cmp: 'gt', value: 500 }], covers: [1], ...dec('Amount') };
  const r = await buildSheetLine({ line, tables: AGING, suggestions: [over] });
  const built = [...r.ruleRows, ...r.agentRows].map((x) => x.check).filter((c) => c.op === 'rows');
  assert.ok(built.length > 0, JSON.stringify(r.refused));
  for (const c of built) assert.equal(Object.hasOwn(c, 'decimals'), false);
});
