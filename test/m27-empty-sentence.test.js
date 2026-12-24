// M27 item 2 (docs/wiki/the-module-ladder.md "M27 scope"): the empty-row sentence names the sheet, one sentence per bad sheet. Fake data, $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { runStepRalph } from '../src/runner.js';
import { freezeAndRecord } from './freeze-fixture.mjs';
import { parseCsv, sheetTable } from '../src/csv.js';
import { tableSha } from 'bareguard';
import { closeSheet, tableCheckFailsOnInput } from '../src/sheetrun.js';
import { emptyRowsText } from '../src/refusalwords.js';

const ONE = 'Two tables detected in the sheet "feb": row 3 is empty. A sheet holds one table. Delete the empty row, or put the second table on its own sheet.';
const TWO = 'More than one table detected in the sheet "feb": rows 3 and 5 are empty. A sheet holds one table. Delete the empty rows, or put each table on its own sheet.';
const table = (csv) => sheetTable(parseCsv(csv));
const check = (role, id = 'l2d2') => ({ id, rule: 'table', table: role, op: 'noEmptyRows', covers: [], row: 'default' });

test('the signed sentences, one row and many rows, naming the sheet', () => {
  assert.equal(emptyRowsText([3], 'feb'), ONE);
  assert.equal(emptyRowsText([3, 5], 'feb'), TWO);
  assert.match(emptyRowsText([3, 5, 7], 'feb'), /rows 3, 5 and 7 are empty/);
});

test('the file check says it, naming the sheet it reads', () => {
  assert.equal(tableCheckFailsOnInput(check('feb'), { feb: table('Id\n1\n\n3\n') }).what, ONE);
  assert.equal(tableCheckFailsOnInput(check('feb'), { feb: table('Id\n1\n\n3\n\n5\n') }).what, TWO);
});

test('the close says it: two bad sheets give one sentence each, each naming its own sheet', async () => {
  const tables = { feb: table('Id\n1\n\n3\n'), mar: table('Id\n1\n\n3\n\n5\n') };
  const inputs = Object.entries(tables).map(([name, t]) => ({ name, sha256: tableSha(t) }));
  const got = await closeSheet([check('feb', 'l2d1'), check('mar', 'l2d2')], { done: true }, /** @type {any} */ ({ ok: true, tables, inputs }));
  const mar = TWO.replace('"feb"', '"mar"');
  assert.equal(got.verdict, 'red');
  assert.equal(got.red, `${ONE}; ${mar}`);
  assert.deepEqual(got.checks.map((c) => c.result), [ONE, mar]);
});

test('the look before a step (the resume look) says one sentence per bad sheet, with no AI call', async () => {
  const run = mkdtempSync(path.join(tmpdir(), 'fwdloop-m27-look-'));
  try {
    const sources = Object.entries({ feb: 'Id\n1\n\n3\n', mar: 'Id\n1\n\n3\n\n5\n' }).map(([id, csv]) => {
      const file = path.join(run, `${id}.csv`);
      writeFileSync(file, csv);
      return { id, path: file };
    });
    const step = { goal: 'x', primitives: [], reads: [], emits: 'figures', fromLine: 2, close: { class: 'green', sheet: [check('feb', 'l2d1'), check('mar', 'l2d2')] } };
    const frozen = await freezeAndRecord(run, sources, { tableRoles: ['feb', 'mar'] });
    assert.equal(frozen.ok, true, frozen.red);
    let calls = 0;
    const out = await runStepRalph({ step, primitivesMap: {}, readsMap: {}, businessDate: '2026-12-24', modelStep: async () => { calls += 1; return { ok: true, costUsd: 0.001, artifact: { done: true } }; },
      spent: { value: 0 }, capUsd: 1, ceilingUsd: 0.01, recordAudit: () => {}, runDir: run });
    assert.equal(calls, 0);
    assert.equal(out.red, `${ONE} ${TWO.replace('"feb"', '"mar"')}`);
  } finally { rmSync(run, { recursive: true, force: true }); }
});
