// M27 item 7 (docs/wiki/the-module-ladder.md "M27 scope"): two or more counts, or two or more totals, on one job line keep their row numbers; one alone stays short. $0, pure renderer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderReportBody } from '../src/report.js';

const over = [{ column: 'Amount', cmp: 'gt', value: 500 }];
const under = [{ column: 'Amount', cmp: 'lt', value: 500 }];
const TABLES = { t: { header: ['Amount'], rows: [{ rowNumber: 2, cells: ['600'] }, { rowNumber: 3, cells: ['1,200.50'] }, { rowNumber: 4, cells: ['20'] }, { rowNumber: 5, cells: ['n/a'] }] } };
const rows = (id, where) => ({ id, rule: 'cells', table: 't', op: 'rows', claim: id, where });
const count = (id, where) => ({ id, rule: 'cells', table: 't', op: 'countIf', claim: id, where });
const total = (id, where) => ({ id, rule: 'cells', table: 't', op: 'sumIf', column: 'Amount', claim: id, where });
/** the Count / Total bullets of one line @param {any[]} checks @param {Record<string, number[]>} named */
const bullets = (checks, named) => renderReportBody([{ n: 1, kind: 'work', text: 'L', artifact: Object.fromEntries(Object.entries(named).map(([k, v]) => [k, { rows: v }])), checks }], TABLES)
  .split('\n').filter((l) => /^- (Count|Total)/.test(l));

test('one count and one total on a line stay short', () => {
  assert.deepEqual(bullets([rows('a', over), count('c', over), total('s', over)], { a: [2, 3] }), ['- Count: 2', '- Total: 1,800.50']);
});

test('two counts keep their row numbers; the one total beside them stays short', () => {
  assert.deepEqual(bullets([rows('a', over), count('c', over), total('s', over), rows('b', under), count('d', under)], { a: [2, 3], b: [] }),
    ['- Count of rows 2, 3: 2', '- Count of no rows: 0', '- Total: 1,800.50']);
});

test('two totals keep their row numbers, a total that is not computed among them', () => {
  assert.deepEqual(bullets([rows('a', over), total('s', over), rows('b', under), total('u', under)], { a: [2, 3], b: [5] }),
    ['- Total of rows 2, 3: 1,800.50', '- Total of rows 5: not computed (row 5 has no number in the column "Amount")']);
});
