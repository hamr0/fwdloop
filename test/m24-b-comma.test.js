// M24 amendment 4 (docs/wiki/the-module-ladder.md): the decimal-comma half of B comes back with bareguard 0.43.0. One number reader for finding and totalling a column (item 3),
// bareguard told `decimals` "," on a comma column and nothing on a dot column (item 4), the named limit O2 (item 5). $0: fake answers through closeSheet, no provider.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRubric, rubricSha, tableSha } from 'bareguard';
import { parseCsv, sheetTable } from '../src/csv.js';
import { findColumn } from '../src/sheetfind.js';
import { gradedChecks, sheetTotalLines } from '../src/sheetclaims.js';
import { sheetCheckReds } from '../src/sheetchecks.js';
import { closeSheet, tableChecksFailingOnInput } from '../src/sheetrun.js';

const COMMA = 'Item;Amount\nTea;12,50\nRent;1.234,50\nMilk;8,00\n';
const DOT = 'Item,Amount\nTea,12.50\nRent,"1,234.50"\nMilk,8.00\n';
const tableOf = (text) => sheetTable(parseCsv(text));
const colTable = (cells) => ({ t: { header: ['Amount'], rows: cells.map((c, i) => ({ rowNumber: i + 2, cells: [c] })) } });
const sheetCsv = (cells) => `Item;Amount\n${cells.map((c, i) => `r${i};${c}`).join('\n')}\n`;

const where = [{ column: 'Amount', cmp: 'gt', value: 10 }];
const CHECKS = [
  { id: 'c_rows', rule: 'cells', table: 'money', op: 'rows', claim: 'r', where },
  { id: 'c_count', rule: 'cells', table: 'money', op: 'countIf', claim: 'n', where },
  { id: 'c_total', rule: 'cells', table: 'money', op: 'sumIf', claim: 'v', column: 'Amount', where },
];
const HONEST = { r: { rows: [2, 3] }, n: { value: 2 }, v: { value: 1247 }, done: true };
const sheetOf = (text) => { const t = tableOf(text); return { ok: true, tables: { money: t }, inputs: [{ name: 'money', sha256: tableSha(t) }] }; };
const totalOf = (cells, rows = cells.map((_, i) => i + 2)) => sheetTotalLines(
  [{ id: 'rows', rule: 'cells', table: 't', op: 'rows', claim: 'r' }, { id: 'total', rule: 'cells', table: 't', op: 'sumIf', claim: 'v', column: 'Amount' }],
  { r: { rows } }, colTable(cells)).find((l) => l.startsWith('Total'));

test('item 3: a ; decimal-comma Amount column is offered', () => {
  assert.deepEqual(findColumn(COMMA, 'Price'), { kind: 'ask', column: 'Amount', numbers: 3, rows: 3 });
});
test('item 3: its Total line is in the comma style', () => {
  assert.equal(totalOf(['12,50', '1.234,50', '8,00'], [2, 3]), 'Total of rows 2, 3: 1.247,00 (computed by code from the rows named)');
});
test('item 3: a column mixing both styles is not offered and not totalled', () => {
  const text = sheetCsv(['12,50', '8.50', '3.25']);
  assert.equal(findColumn(text, 'Price').kind, 'none');
  assert.match(totalOf(['12,50', '8.50', '3.25']), /^Total of rows 2, 3, 4: not computed \(row 2 has no number in the column "Amount"\)/);
});
test('item 3: $, €, 1,2,3, 1e3, 0x10 and .5 are no numbers: never offered, never summed', () => {
  for (const c of ['$10', '€10', '1,2,3', '1e3', '0x10', '.5']) {
    assert.equal(findColumn(sheetCsv([c, c, c]), 'Price').kind, 'none', `offered ${c}`);
    assert.match(totalOf([c]), /^Total of rows 2: not computed \(row 2 has no number in the column "Amount"\)/, c);
  }
});
test('item 3: 12,50 is not a number in a dot column', () => {
  assert.match(totalOf(['8.50', '12,50', '3.25']), /not computed \(row 2 has no number/);
  assert.equal(findColumn('Item,Amount\na,8.50\nb,"12,50"\nc,3.25\n', 'Price').kind, 'none');
});

test('item 4: an honest answer on the comma sheet greens through closeSheet, its checks carry decimals ","', async () => {
  const sheet = sheetOf(COMMA);
  const graded = gradedChecks(CHECKS, sheet.tables);
  assert.ok(graded.length > 0 && graded.every((c) => JSON.stringify(c.decimals) === JSON.stringify([{ column: 'Amount', decimal: ',' }])), JSON.stringify(graded));
  const res = await closeSheet(CHECKS, HONEST, sheet);
  assert.equal(res.verdict, 'green', res.red);
});
test('item 4: a dot column\'s checks carry no decimals and the rubricSha is the one signed before', () => {
  const sheet = sheetOf(DOT);
  const graded = gradedChecks(CHECKS, sheet.tables);
  assert.ok(graded.every((c) => !('decimals' in c)));
  assert.equal(rubricSha({ schema: 1, goal: 'sheet', inputs: sheet.inputs, checkpoints: { sheet: { gating: true, checks: graded } }, maxReds: 3 }), '444d41d12a1510b79043941b9913486bbda3ff8f97c472c9c26f487f47475d7c');
  createRubric({ schema: 1, goal: 'sheet', inputs: sheet.inputs, checkpoints: { sheet: { gating: true, checks: graded } }, maxReds: 3 });
});
test('item 4: a wrong rows list is red on the comma sheet, and never "unreadable"', async () => {
  const sheet = sheetOf(COMMA);
  for (const answer of [{ ...HONEST, r: { rows: [2] } }, { ...HONEST, r: { rows: [2, 3, 4] } }, { ...HONEST, r: { rows: [3] } }]) {
    const res = await closeSheet(CHECKS, answer, sheet);
    assert.equal(res.verdict, 'red', JSON.stringify(answer));
    assert.doesNotMatch(JSON.stringify(res), /unreadable/i, JSON.stringify(answer));
  }
});
test('item 4: draft-time allNumbers on the comma column is not red (sheet check reds and table checks at draft)', async () => {
  const t = tableOf(COMMA);
  const check = { id: 't_nums', rule: 'table', table: 'money', op: 'allNumbers', column: 'Amount' };
  assert.deepEqual(sheetCheckReds([check], 1, { money: t }), []);
  const step = { goal: 'g', primitives: [], reads: ['money'], emits: 'figures', fromLine: 1, close: { class: 'green', sheet: [check] } };
  assert.deepEqual(await tableChecksFailingOnInput({ steps: [step] }, { money: t }), []);
});

test('item 5, O2: a column whose cells are all like 12,500 reads as thousands (named limit)', () => {
  assert.equal(totalOf(['12,500', '8,000']), 'Total of rows 2, 3: 20,500 (computed by code from the rows named)');
});

test('named port: the COMMA_NUMBER literal in src/sheetfind.js is the page money reader\'s NUM_COMMA, character for character', async () => {
  const { NUM_COMMA } = await import('../src/pagerules.js');
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/sheetfind.js', import.meta.url), 'utf8');
  const m = /const COMMA_NUMBER = \/\^\[\+-\]\?\(\?:(.*)\)\$\/;/.exec(src);
  assert.ok(m, 'COMMA_NUMBER literal not found');
  assert.equal(m[1].replaceAll('\\/', '/'), NUM_COMMA.replaceAll('\\\\', '\\'));
});
