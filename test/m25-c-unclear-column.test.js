// M25 C: a column whose number cells are all unclear (`1,250`, `1.250`: one mark, three digits after it, no other clue) is not a number column: not offered, not totalled. A column of plain no-mark numbers stays dot style. $0, no model.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { columnNumbers, findColumn } from '../src/sheetfind.js';
import { sheetTotalLines } from '../src/sheetclaims.js';

const colTable = (cells) => ({ t: { header: ['Amount'], rows: cells.map((c, i) => ({ rowNumber: i + 2, cells: [c] })) } });
const totalOf = (cells) => sheetTotalLines(
  [{ id: 'rows', rule: 'cells', table: 't', op: 'rows', claim: 'r' }, { id: 'total', rule: 'cells', table: 't', op: 'sumIf', claim: 'v', column: 'Amount' }],
  { r: { rows: cells.map((_, i) => i + 2) } }, colTable(cells)).find((l) => l.startsWith('Total'));
const sheetCsv = (cells) => `Item;Amount\n${cells.map((c, i) => `r${i};${c}`).join('\n')}\n`;

test('M25 C: a column of only unclear numbers is not a number column', () => {
  for (const cells of [['1,250', '2,500', '3,000'], ['1.250', '2.500'], ['1,250', '1.250', '2,500']]) {
    assert.deepEqual(columnNumbers(cells), { style: null, values: cells.map(() => null) }, cells.join(' '));
  }
});
test('M25 C: an unclear-only column is not offered and not totalled', () => {
  assert.equal(findColumn(sheetCsv(['1,250', '1.250', '2,500']), 'Price').kind, 'none');
  assert.match(totalOf(['1,250', '1.250', '2,500']), /not computed/);
});
test('M25 C: plain no-mark numbers stay dot style; a clear cell still decides for the unclear ones', () => {
  assert.deepEqual(columnNumbers(['640', '12', '3']), { style: 'dot', values: [640, 12, 3] });
  assert.deepEqual(columnNumbers(['12,50', '1.250']), { style: 'comma', values: [12.5, 1250] });
  assert.deepEqual(columnNumbers(['8.50', '1,250']), { style: 'dot', values: [8.5, 1250] });
  assert.equal(findColumn(sheetCsv(['640', '12', '3']), 'Price').kind, 'ask');
});
