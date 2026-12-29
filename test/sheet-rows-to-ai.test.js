// The two doors that hand a CSV's rows to a model (the `addressCells` tool, and a step's own read of a frozen CSV) leave out `blankBefore`: it is the sheet builder's own
// bookkeeping (src/csv.js `sheetTable`) and means nothing to the model. Everything else is `parseCsv`'s row, and the empty-row check still sees the blank line. $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { resolvePrimitives } from '../src/primitives.js';
import { loadCatalogue } from '../src/catalogue.js';
import { readArtifactsMapChecked } from '../src/runner.js';
import { frozenTable, emptyRowSentences } from '../src/sheetrun.js';
import { readRunInputs } from '../src/runfile.js';
import { parseCsv } from '../src/csv.js';
import { freezeAndRecord } from './freeze-fixture.mjs';

const CSV = 'Id,Name\n1,x\n\n3,z\n';
/** what `parseCsv` reads, without the one field @returns {{kind: 'cells', header: string[], rows: object[]}} */
const expected = () => { const { header, rows } = parseCsv(CSV); return { kind: 'cells', header, rows: rows.map(({ blankBefore: _b, ...r }) => r) }; };

async function world() {
  const work = mkdtempSync(path.join(tmpdir(), 'fwd-rows-to-ai-'));
  const src = path.join(work, 'sales.csv');
  writeFileSync(src, CSV);
  const run = path.join(work, 'run');
  mkdirSync(run);
  const r = await freezeAndRecord(run, [{ id: 'sales', path: src }]);
  assert.equal(r.ok, true, JSON.stringify(r));
  return { work, run, frozen: path.join(run, 'inputs', path.basename(readRunInputs(run).entries[0].frozen)) };
}

test('addressCells answers parseCsv\'s rows without blankBefore', async () => {
  const w = await world();
  try {
    const { tools } = resolvePrimitives(loadCatalogue().primitives, ['addressCells'], { runDir: w.run, inputs: [{ id: 'sales', frozen: w.frozen }] });
    const got = await tools.addressCells.execute({ role: 'sales' });
    assert.equal(JSON.stringify(got).includes('blankBefore'), false);
    assert.deepEqual(got, expected());
  } finally { rmSync(w.work, { recursive: true, force: true }); }
});

test('a step\'s own read of a frozen CSV has no blankBefore either', async () => {
  const w = await world();
  try {
    const got = readArtifactsMapChecked(w.run, ['sales']);
    assert.equal(got.ok, true, JSON.stringify(got));
    assert.equal(JSON.stringify(got.map).includes('blankBefore'), false);
    assert.deepEqual(got.map.sales, expected());
  } finally { rmSync(w.work, { recursive: true, force: true }); }
});

test('the sheet the checks read still holds the blank line as an empty row', async () => {
  const w = await world();
  try {
    const table = frozenTable(w.run, 'sales.csv');
    assert.deepEqual(table.rows.map((r) => r.rowNumber), [2, 3, 4]);
    assert.equal(emptyRowSentences(['sales'], { sales: table }).length, 1);
  } finally { rmSync(w.work, { recursive: true, force: true }); }
});
