// M28 am3 item 1 (docs/wiki/the-module-ladder.md "M28 am3"): a count or total check with no rows check of the same condition takes its rows from its own answer, so the written result has its number.
// The number is code's: the AI's own is never written. Fixture: a copy of the m25-am1d saved run with its checks swapped for row math.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { written } from './m25-written-fixture.mjs';

const where = [{ column: 'Qty', cmp: 'gt', value: 1 }]; // by hand: rows 2, 3, 5 (Qty 2, 3, 2)
const count = { id: 'n', rule: 'cells', table: 'sheet', claim: 'n', op: 'countIf', where, covers: [1] };
const total = { id: 'v', rule: 'cells', table: 'sheet', claim: 'v', op: 'sumIf', column: 'Total', where, covers: [1] };
const AI = 987654;

/** the written body of the saved run whose line holds only `checks`, the AI answering `boxes` @param {any[]} checks @param {Record<string, unknown>} boxes */
const body = (checks, boxes) => written((decl, lc) => {
  decl.steps[0].close.sheet = checks;
  Object.assign(lc.sheet.lines[0], { checks, claims: boxes, results: checks.map((c) => ({ id: c.id, ok: true })) });
}, 'count the rows where Qty is over 1', boxes);
const numbers = (text) => text.match(/^- (Count|Total).*$/gm) ?? [];

test('a count-only job writes its Count line, once, and never the AI\'s number', () => {
  const text = body([count], { n: { rows: [2, 3, 5], value: AI } });
  assert.deepEqual(numbers(text), ['- Count: 3']);
  assert.doesNotMatch(text, /987/);
});

test('a total-only job, and a count with a total, write their lines: Count first', () => {
  assert.deepEqual(numbers(body([total], { v: { rows: [2, 3, 5], value: AI } })), ['- Total: 248,80']);
  const both = body([total, count], { n: { rows: [2, 3, 5], value: AI }, v: { rows: [2, 3, 5], value: AI } });
  assert.deepEqual(numbers(both), ['- Count: 3', '- Total: 248,80']);
});

test('an answer that names no rows writes no line', () => {
  assert.deepEqual(numbers(body([count], { n: { value: AI } })), []);
});
