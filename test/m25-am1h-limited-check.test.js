// M25 am1h (docs/wiki/the-module-ladder.md, "M25 am1h"): a file check limited by `where` or `range` says to which rows, in the written result and (the range) on the plan card. A check of every row keeps its words.
// Same saved fixture as m25-am1d (the saved run of m25-walk-good: a `[you]` row-math check l1r1 and the `[default]` count l1d1, 4 data rows).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, cpSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRubric, runTableChecks, tableSha } from 'bareguard';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { wholeJobText, reportContextOf } from '../src/whole-job.js';
import { readArtifactResult } from '../src/runner.js';
import { sheetCheckSentence, bareguardChecks } from '../src/sheetchecks.js';
import { sheetLineBlocks } from '../src/sheetblock.js';
import { parseCsv, sheetTable } from '../src/csv.js';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'm25-am1d', 'run');
const RULE = 'on each row, Total is Amount times Qty';
const PAID = [{ column: 'Status', cmp: 'equals', value: 'paid' }];

/** the written body of a copy of the saved run; `extra` is put on the file check l1r1 in the plan and in the record @param {Record<string, unknown>} [extra] */
function written(extra = {}) {
  const runDir = mkdtempSync(join(tmpdir(), 'm25-am1h-'));
  cpSync(FIX, runDir, { recursive: true });
  const decl = JSON.parse(readFileSync(join(runDir, 'job', 'declaration.json'), 'utf8'));
  const lc = JSON.parse(readFileSync(join(runDir, 'line-checks.json'), 'utf8'));
  for (const c of [...decl.steps[0].close.sheet, ...lc.sheet.lines[0].checks]) if (c.id === 'l1r1') Object.assign(c, extra);
  writeFileSync(join(runDir, 'line-checks.json'), JSON.stringify(lc));
  const jobLines = [{ n: 1, text: 'Read the sheet and check all 4 rows', guardrail: RULE }, { n: 2, text: 'Write it out' }];
  const context = reportContextOf({ runDir, steps: decl.steps, jobLines, checkList: decl.checkList });
  const r = wholeJobText({ steps: decl.steps, askLines: new Map(), lastAskIndex: 1, readResult: (id) => readArtifactResult(runDir, id), context });
  assert.ok(r.ok, r.ok ? '' : r.red);
  return r.value.text;
}

/** the whole body, with `tail` as the file rule's words after `<rule>: ` @param {string} tail */
const body = (tail) => ['## 1. Read the sheet and check all 4 rows', `Rule: ${RULE}`, '', '### Checked by code', '- Count of Amount: 4', `- ${RULE}: ${tail} \u2713`].join('\n');

test('written result: a check of every row writes the same lines as before', () => {
  assert.equal(written(), body('checked on all 4 rows'));
  assert.equal(written({ where: [] }), body('checked on all 4 rows'), 'an empty where list is not a limit');
});

test('written result: a check limited by a condition', () => {
  assert.equal(written({ where: PAID }), body('checked only on rows where Status is "paid"'));
});

test('written result: a check limited by a range, and one row', () => {
  assert.equal(written({ range: { from: 2, to: 3 } }), body('checked only on rows 2 to 3'));
  assert.equal(written({ range: { from: 2, to: 2 } }), body('checked only on row 2'));
});

test('written result: a check limited by both', () => {
  assert.equal(written({ range: { from: 2, to: 9 }, where: PAID }), body('checked only on rows 2 to 9 where Status is "paid"'));
  assert.equal(written({ range: { from: 3, to: 3 }, where: PAID }), body('checked only on row 3 where Status is "paid"'));
});

const TABLE_OPS = [
  [{ op: 'noDuplicates', column: 'Id' }, 'no duplicate Id'],
  [{ op: 'noEmpty', column: 'Id' }, 'no empty Id'],
  [{ op: 'allNumbers', column: 'Amount' }, 'every Amount is a number'],
  [{ op: 'allDates', column: 'Due' }, 'every Due is a date'],
  [{ op: 'rowCount', n: 4 }, 'the sheet has 4 rows'],
  [{ op: 'noEmptyRows' }, 'no empty rows'],
  [{ op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total' }, 'Total is Amount times Qty on every row'], // M27 item 4: row math reads as words
];

test('plan card words: each file check op with a range, a condition, both, and none', () => {
  const range = { from: 2, to: 5 };
  const span = ' from row 2 to row 5';
  const cond = ' where Status is "paid"';
  for (const [fields, words] of TABLE_OPS) {
    const check = { id: 'x', rule: 'table', table: 'sheet', .../** @type {object} */ (fields) };
    assert.equal(sheetCheckSentence(check), words);
    assert.equal(sheetCheckSentence({ ...check, range }), `${words}${span}`);
    if (/** @type {any} */ (fields).op !== 'rowMath') continue; // bareguard takes `where` on rowMath only
    assert.equal(sheetCheckSentence({ ...check, where: PAID }), `${words}${cond}`);
    assert.equal(sheetCheckSentence({ ...check, range, where: PAID }), `${words}${span}${cond}`);
    assert.equal(sheetCheckSentence({ ...check, where: [] }), words);
  }
});

test('plan card: the file check row on the card shows the range', () => {
  const sheet = [{ id: 'l1r1', rule: 'table', table: 'sheet', op: 'noDuplicates', column: 'Id', range: { from: 2, to: 5 }, covers: [1] }];
  const [block] = sheetLineBlocks({ declaration: { steps: [{ fromLine: 1, close: { class: 'green', sheet } }] }, lines: [{ n: 1, rules: ['no Id twice'] }], csvRoles: ['sheet'] });
  assert.equal(block.checked[0].words, 'no duplicate Id from row 2 to row 5');
  assert.ok(block.checked[0].text.includes('no duplicate Id from row 2 to row 5'), block.checked[0].text);
});

// M27 item 5 replaces "a cells check keeps its words": every sheet check says its row range
test('a cells check with a range says it, before its condition', () => {
  const range = { from: 2, to: 5 };
  const c = (/** @type {object} */ f) => sheetCheckSentence({ id: 'x', rule: 'cells', table: 'sheet', claim: 'x', range, .../** @type {any} */ (f) });
  assert.equal(c({ op: 'count', column: 'Id' }), 'count of Id from row 2 to row 5');
  assert.equal(c({ op: 'sum', column: 'Amount' }), 'sum of Amount from row 2 to row 5');
  assert.equal(c({ op: 'rowCount' }), 'count of rows from row 2 to row 5');
  assert.equal(c({ op: 'countIf', where: PAID }), 'count of rows from row 2 to row 5 where Status is "paid"');
  assert.equal(c({ op: 'median', column: 'Amount' }), 'the median of Amount from row 2 to row 5');
});

// M27 item 6: a check that lets blank cells through says so in the written result too
test('written result: a check that allows blank cells says so, on all rows and on some', () => {
  assert.equal(written({ allowEmpty: true }), body('checked on all 4 rows (a blank Amount or Qty counts as 0)'));
  assert.equal(written({ allowEmpty: true, where: PAID }), body('checked only on rows where Status is "paid" (a blank Amount or Qty counts as 0)'));
});

test('real bareguard: wrong rows outside the limit leave the check green, and the line does not say "all"', () => {
  const table = sheetTable(parseCsv('Status,Amount,Qty,Total\npaid,2,3,6\npaid,5,2,10\nopen,4,4,99\n'));
  const green = (/** @type {Record<string, unknown>} */ extra) => {
    const check = { id: 'l1r1', rule: 'table', table: 'sheet', op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total', covers: [1], ...extra };
    const rubric = createRubric({ schema: 1, goal: 'sheet', inputs: [{ name: 'sheet', sha256: tableSha(table) }], checkpoints: { sheet: { gating: true, checks: bareguardChecks([check]) } }, maxReds: 3 });
    return runTableChecks(rubric, 'sheet', { sheet: table })[0].verdict;
  };
  assert.equal(green({}), 'red', 'the sheet has a wrong row');
  for (const [extra, tail] of /** @type {[Record<string, unknown>, string][]} */ ([[{ where: PAID }, 'rows where Status is "paid"'], [{ range: { from: 2, to: 3 } }, 'rows 2 to 3']])) {
    assert.equal(green(extra), 'green');
    assert.equal(written(extra), body(`checked only on ${tail}`));
  }
});
