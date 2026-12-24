// M25 am1g (docs/wiki/the-module-ladder.md): before a sheet step calls the AI, code runs the step's `no empty rows` check on the run's frozen sheet; a fail is red at $0 with the
// empty-row sentence only. Since M27 item 1 a run start stops such a sheet, so this look is what a resumed run meets; these tests set up a run frozen as before. Fake data, fake provider counting calls, $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { readArtifactsMapChecked, runStepRalph } from '../src/runner.js';
import { freezeAsBefore } from './freeze-fixture.mjs';
import { sheetRolesOf } from '../src/sheetrun.js';
import { buildSheetLine } from '../src/sheetbuild.js';
import { parseCsv, sheetTable } from '../src/csv.js';
import { emptyRowsText } from '../src/refusalwords.js';

async function checksFor(csv) {
  const r = await buildSheetLine({ line: { n: 2, text: 'List the names', guardrail: 'no duplicate Id' }, tables: { sales: sheetTable(parseCsv(csv)) }, suggestions: [{ rule: 'table', table: 'sales', op: 'noDuplicates', column: 'Name', covers: [1] }] });
  return r.checks;
}

async function runWith(csv, claim, checks) {
  const step = { goal: 'x', primitives: [], reads: ['sales'], emits: 'figures', fromLine: 2, close: { class: 'green', sheet: checks } };
  const run = mkdtempSync(path.join(tmpdir(), 'fwdloop-m25am1g-'));
  try {
    const file = path.join(run, 'sales.csv');
    writeFileSync(file, csv);
    const frozen = await freezeAsBefore(run, [{ id: 'sales', path: file }], { tableRoles: sheetRolesOf([step]) });
    assert.equal(frozen.ok, true, frozen.red);
    const read = readArtifactsMapChecked(run, ['sales']);
    const rows = [];
    const spent = { value: 0 };
    let calls = 0;
    const out = await runStepRalph({ step, primitivesMap: {}, readsMap: read.ok ? read.map : {}, businessDate: '2026-12-12',
      modelStep: async () => { calls += 1; return { ok: true, costUsd: 0.001, artifact: { l2d1: { value: claim }, done: true } }; },
      spent, capUsd: 1, ceilingUsd: 0.01, recordAudit: (r) => rows.push(r), runDir: run });
    return { out, rows, calls, spent };
  } finally { rmSync(run, { recursive: true, force: true }); }
}

const SENTENCE = emptyRowsText([3], 'sales');
const sumUsd = (rows) => rows.reduce((t, r) => t + (r.usd ?? 0), 0);

for (const [name, csv] of [['(a) a blank line between rows', 'Id,Name\n1,x\n\n3,z\n'], ['(b) a `,,` row between rows', 'Id,Name\n1,x\n,\n3,z\n']]) {
  test(`${name}: no AI call, red is exactly the sentence, one $0 audit row, books balance`, async () => {
    const r = await runWith(csv, 3, await checksFor(csv));
    assert.equal(r.calls, 0);
    assert.equal(r.out.ok, false);
    assert.equal(r.out.outcome, 'red');
    assert.equal(r.out.red, SENTENCE);
    assert.equal(r.rows.length, 1);
    assert.equal(r.rows[0].verdict, 'red');
    assert.equal(r.rows[0].gap, SENTENCE);
    assert.equal(r.rows[0].usd, 0);
    assert.equal(sumUsd(r.rows), r.spent.value);
  });
}

test('(c) a sheet with no empty row runs as today: the provider is called, green', async () => {
  const csv = 'Id,Name\n1,x\n2,y\n';
  const r = await runWith(csv, 2, await checksFor(csv));
  assert.equal(r.calls, 1);
  assert.equal(r.out.ok, true);
});

test('(d) a plan without no empty rows (signed before am1e) on a blank-line sheet: the look before a step leaves it alone (a resumed run; a run start stops it, M27)', async () => {
  const csv = 'Id,Name\n1,x\n\n3,z\n';
  const old = (await checksFor(csv)).filter((c) => c.op !== 'noEmptyRows');
  assert.equal(old.some((c) => c.op === 'noEmptyRows'), false);
  const r = await runWith(csv, 3, old);
  assert.ok(r.calls >= 1);
});

test('(e) the red and the gap name no other check beside the sentence', async () => {
  const csv = 'Id,Name\n1,x\n\n3,z\n';
  const r = await runWith(csv, 99, await checksFor(csv));
  for (const text of [r.out.red, r.rows[0].gap]) assert.equal(/l2[a-z]\d/.test(text), false, text);
});
