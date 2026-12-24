// M25 am1e + am1f (docs/wiki/the-module-ladder.md): the file-only step's `$` count is bareguard 0.44.0's row count (no column), every sheet step also gets code's own `no empty rows`, a blank line between rows is an empty row,
// and the words of both. Fake data, fake model, $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { readArtifactsMapChecked, runStepRalph } from '../src/runner.js';
import { freezeAndRecord } from './freeze-fixture.mjs';
import { sheetRolesOf, tableChecksFailingOnInput, tableCheckFailsOnInput } from '../src/sheetrun.js';
import { CheckBlock } from '../src/checkblock.js';
import { buildSheetChecks, buildSheetLine } from '../src/sheetbuild.js';
import { sheetCheckSentence } from '../src/sheetchecks.js';
import { sheetCheckName } from '../src/sheetblock.js';
import { parseCsv, sheetTable } from '../src/csv.js';
import { emptyRowsText } from '../src/refusalwords.js';

const GOOD = 'Item,Amount,Qty,Total\na,10.00,2,20.00\nb,5.00,3,15.00\n';
const LINE = { n: 2, text: 'Write the totals, flag amounts over 5', guardrail: 'on each row, Total is Amount times Qty' };
const MATH = { rule: 'table', table: 'sales', op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total', covers: [1] };
const OVER = { rule: 'cells', table: 'sales', claim: 'x', op: 'rows', where: [{ column: 'Amount', cmp: 'gt', value: 5 }], covers: [] };
const ROW3 = 'Two tables detected in the sheet "sales": row 3 is empty. A sheet holds one table. Delete the empty row, or put the second table on its own sheet.';
const ROWS35 = 'More than one table detected in the sheet "sales": rows 3 and 5 are empty. A sheet holds one table. Delete the empty rows, or put each table on its own sheet.';

const sheet = (csv) => ({ sales: sheetTable(parseCsv(csv)) });

test('(a) the builder prepares the `$` count as a cells rowCount claim with no column, and a table noEmptyRows, both row default', async () => {
  const r = await buildSheetLine({ line: LINE, tables: sheet(GOOD), suggestions: [MATH] });
  assert.deepEqual(r.defaultRows.map((p) => p.check), [
    { id: 'l2d1', rule: 'cells', table: 'sales', claim: 'l2d1', op: 'rowCount', covers: [], row: 'default' },
    { id: 'l2d2', rule: 'table', table: 'sales', op: 'noEmptyRows', covers: [], row: 'default' },
  ]);
  assert.deepEqual(r.checks.map((c) => c.id), ['l2r1', 'l2d1', 'l2d2']);
});

test('(a2) a blank cell no longer matters for the count: the count has no column to pick', async () => {
  const r = await buildSheetLine({ line: LINE, tables: sheet('Item,Amount,Qty,Total\na,,2,0.00\nb,5.00,3,15.00\n'), suggestions: [{ ...MATH, allowEmpty: true }] });
  assert.equal('column' in r.checks.find((c) => c.id === 'l2d1'), false);
});

test('(b) a step with a cells check among its checks still gets no empty rows check (no count)', async () => {
  const r = await buildSheetLine({ line: LINE, tables: sheet(GOOD), suggestions: [MATH, OVER] });
  assert.equal(r.checks.some((c) => c.id === 'l2d1'), false);
  assert.equal(r.checks.some((c) => c.id === 'l2d2' && c.op === 'noEmptyRows'), true, 'no empty rows is carried whatever other checks stand');
});

async function block(suggestions) {
  const b = new CheckBlock({ texts: {}, labels: ['sales'], asks: true, split: true, cited: false });
  b.setSheetLines([2]);
  b.fromJob([{ n: 1, text: 'Read', rules: [] }, { n: 2, text: LINE.text, rules: [LINE.guardrail] }]);
  b.reconcile();
  b.setSheet(await buildSheetChecks({ lines: [LINE], tables: sheet(GOOD), suggestions: suggestions.map((s) => ({ line: 2, ...s })) }));
  return b;
}
const sheetChecks = (b) => b.reconcile().parts.find((p) => p.class === 'sheet').checks;

test('(c) after Drop the count follows the standing checks; no empty rows stays; neither is a droppable row', async () => {
  const b = await block([MATH, OVER]);
  assert.deepEqual(sheetChecks(b).map((c) => c.id), ['l2r1', 'l2a1', 'l2d2']);
  const key = b.rows.find((r) => r.kind === 'sheet').key;
  b.rowChoice(key, 'drop');
  assert.deepEqual(sheetChecks(b).map((c) => c.id), ['l2r1', 'l2d1', 'l2d2']);
  assert.equal(b.rows.some((r) => r.kind === 'sheet' && ['l2d1', 'l2d2'].includes(r.check?.id)), false, 'no row for a default check, so no Drop');
});

async function runWith(csv, claim, checks) {
  const step = { goal: 'x', primitives: [], reads: ['sales'], emits: 'figures', fromLine: 2, close: { class: 'green', sheet: checks } };
  const run = mkdtempSync(path.join(tmpdir(), 'fwdloop-m25am1e-'));
  try {
    const file = path.join(run, 'sales.csv');
    writeFileSync(file, csv);
    const frozen = await freezeAndRecord(run, [{ id: 'sales', path: file }], { tableRoles: sheetRolesOf([step]) });
    assert.equal(frozen.ok, true, frozen.red);
    const read = readArtifactsMapChecked(run, ['sales']);
    const rows = [];
    const out = await runStepRalph({ step, primitivesMap: {}, readsMap: read.ok ? read.map : {}, businessDate: '2026-12-11',
      modelStep: async () => ({ ok: true, costUsd: 0.001, artifact: { l2d1: { value: claim }, done: true } }),
      spent: { value: 0 }, capUsd: 1, ceilingUsd: 0.01, recordAudit: (r) => rows.push(r), runDir: run });
    return { out, rows };
  } finally { rmSync(run, { recursive: true, force: true }); }
}
const ID_SHEET = 'Id,Name\n,x\n2,y\n';
async function checksFor(csv) {
  const r = await buildSheetLine({ line: { n: 2, text: 'List the names', guardrail: 'no duplicate Id' }, tables: sheet(csv), suggestions: [{ rule: 'table', table: 'sales', op: 'noDuplicates', column: 'Name', covers: [1] }] });
  return r.checks;
}

test('(d) Id,Name / ,x / 2,y: a row count of 2 is green, 1 is red (a blank cell is not an empty row)', async () => {
  const checks = await checksFor(ID_SHEET);
  assert.equal((await runWith(ID_SHEET, 2, checks)).out.ok, true);
  const bad = await runWith(ID_SHEET, 1, checks);
  assert.equal(bad.out.ok, false);
  assert.match(bad.rows.at(-1).gap, /l2d1/);
});

test('(e) a `,,` row between rows is red and names that row, in words, never raw', async () => {
  const csv = 'Id,Name\n1,x\n,\n3,z\n';
  const r = await runWith(csv, 3, await checksFor(csv));
  assert.equal(r.out.ok, false);
  const gap = r.rows.at(-1).gap;
  assert.ok(gap.includes(ROW3), gap);
  assert.equal(/undefined|empty-rows|\["sheet:/.test(gap), false, gap);
});

test('(f) a blank line between rows is red and names the row it stands in (the real line number)', async () => {
  const csv = 'Id,Name\n1,x\n\n3,z\n';
  const r = await runWith(csv, 3, await checksFor(csv));
  assert.equal(r.out.ok, false);
  assert.ok(r.rows.at(-1).gap.includes(ROW3), r.rows.at(-1).gap);
});

test('(g) blank lines after the last row are not empty rows: green, and the count is 2', async () => {
  const csv = 'Id,Name\n1,x\n2,y\n\n\n';
  assert.equal((await runWith(csv, 2, await checksFor(csv))).out.ok, true);
});

test('(h) two empty rows read `rows 3 and 5 are empty`, naming the sheet', async () => {
  const csv = 'Id,Name\n1,x\n,\n3,z\n\n5,w\n';
  const r = await runWith(csv, 5, await checksFor(csv));
  assert.ok(r.rows.at(-1).gap.includes(ROWS35), r.rows.at(-1).gap);
});

test('(i) the one sheet table builder inserts blank rows for skipped lines without moving any other row number', () => {
  const t = sheetTable(parseCsv('Id,Name\n1,x\n\n\n4,z\n'));
  assert.deepEqual(t.rows.map((r) => r.rowNumber), [2, 3, 4, 5]);
  assert.deepEqual(t.rows.filter((r) => r.cells.every((c) => c === '')).map((r) => r.rowNumber), [3, 4]);
  assert.deepEqual(t.rows.filter((r) => r.cells.some((c) => c !== '')).map((r) => r.rowNumber), [2, 5]);
  assert.deepEqual(sheetTable(parseCsv('Id,Name\n1,x\n\n\n')).rows.map((r) => r.rowNumber), [2]);
});

test('(j) draft time: the same sentence, no raw tuple', async () => {
  const csv = 'Id,Name\n1,x\n\n3,z\n';
  const checks = await checksFor(csv);
  const reds = await tableChecksFailingOnInput({ steps: [{ fromLine: 2, close: { class: 'green', sheet: checks } }] }, sheet(csv));
  assert.equal(reds.length, 1);
  assert.ok(reds[0].includes(ROW3), reds[0]);
  assert.equal(/undefined|empty-rows|\["/.test(reds[0]), false, reds[0]);
});

test('(k) the words: count of rows, no empty rows, the old table row count keeps its words', () => {
  assert.equal(sheetCheckSentence({ rule: 'cells', op: 'rowCount', claim: 'l2d1' }), 'count of rows');
  assert.equal(sheetCheckSentence({ rule: 'table', op: 'noEmptyRows' }), 'no empty rows');
  assert.equal(sheetCheckSentence({ rule: 'table', op: 'rowCount', n: 4 }), 'the sheet has 4 rows');
  assert.equal(sheetCheckName({ rule: 'table', op: 'noEmptyRows' }), 'no empty rows');
  assert.equal(emptyRowsText([3], 'sales'), ROW3);
  assert.equal(emptyRowsText([3, 5, 7], 'sales'), ROWS35.replace('rows 3 and 5', 'rows 3, 5 and 7'));
});

test('(l) a plan signed before keeps its checks: the column count and no empty-rows check still grade as before, and nothing rewrites it', async () => {
  const old = [{ id: 'l1r1', rule: 'table', table: 'sales', op: 'noDuplicates', column: 'Name', covers: [1] }, { id: 'l2d1', rule: 'cells', table: 'sales', claim: 'l2d1', op: 'count', column: 'Name', covers: [], row: 'default' }];
  const snapshot = JSON.stringify(old);
  const r = await runWith('Id,Name\n1,x\n,\n3,z\n', 2, old);
  assert.equal(r.out.ok, true, JSON.stringify(r.out.red));
  assert.equal(JSON.stringify(old), snapshot);
});

const NOEMPTY = { id: 'noEmptyRows', rule: 'table', table: 'sales', op: 'noEmptyRows' };
const blankRows = (csv) => sheetTable(parseCsv(csv)).rows.filter((r) => r.cells.every((c) => c === '')).map((r) => r.rowNumber);

test('(m) a quoted cell with a line break is not a blank line: no blank row, the check is green', () => {
  const csv = 'a,b\n1,"x\ny"\n2,z\n';
  assert.deepEqual(blankRows(csv), []);
  assert.equal(tableCheckFailsOnInput(NOEMPTY, sheet(csv)), null);
});

test('(n) a real blank line after a multi-line row is exactly one blank row at its own line, and the check names it', () => {
  const csv = 'a,b\n1,"x\ny"\n\n2,z\n';
  assert.deepEqual(blankRows(csv), [4]);
  assert.deepEqual(sheetTable(parseCsv(csv)).rows.map((r) => r.rowNumber), [2, 4, 5]);
  assert.match(tableCheckFailsOnInput(NOEMPTY, sheet(csv)).what, /4/);
});

test('(o) a blank line before the header is not between data rows: no blank row', () => {
  const csv = '\na,b\n1,2\n';
  assert.deepEqual(blankRows(csv), []);
  assert.equal(tableCheckFailsOnInput(NOEMPTY, sheet(csv)), null);
});
