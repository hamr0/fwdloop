// M24 amendment 2 item 1 (docs/wiki/the-module-ladder.md): a `;`-separated CSV is read as columns, the separator read once from the header line
// (more `;` than `,` outside quotes means `;`, else `,`). Sheets from F333b (sheets a, b, c); the `,` files are every tracked repo CSV of F334
// (rescan), their parse snapshotted before the change in fixtures/m24-b-separator/comma-before.json.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { tableSha } from 'bareguard';
import { parseCsv, sheetTable } from '../src/csv.js';
import { findColumn } from '../src/sheetfind.js';

const fixture = (n) => readFileSync(new URL(`./fixtures/m24-b-separator/${n}`, import.meta.url), 'utf8');

test('a ; sheet with dot numbers reads two columns and its Amount is offered', () => {
  const text = fixture('semi-dot.csv');
  const { header, rows } = parseCsv(text);
  assert.deepEqual(header, ['Item', 'Amount']);
  assert.deepEqual(rows.map((r) => r.raw), [['Tea', '12.50'], ['Rent', '1234.50'], ['Milk', '8.00']]);
  assert.equal(rows[1].byName.Amount, '1234.50');
  assert.deepEqual(findColumn(text, 'Price'), { kind: 'ask', column: 'Amount', numbers: 3, rows: 3 });
});

test('on a ; sheet a quoted , stays in its cell', () => {
  const { header, rows } = parseCsv(fixture('semi-quoted.csv'));
  assert.deepEqual(header, ['Item', 'Note', 'Amount']);
  assert.deepEqual(rows.map((r) => r.raw), [['Tea', 'a, b', '12.50'], ['Rent', 'x,y', '1234.50'], ['Milk', 'plain', '8.00']]);
});

test('every , file reads byte-identical to before (header, rows, tableSha)', () => {
  const before = JSON.parse(fixture('comma-before.json'));
  const files = Object.keys(before);
  assert.ok(files.length >= 14, `expected the 13 tracked CSVs plus comma-dot.csv, got ${files.length}`);
  for (const f of files) {
    const sheet = parseCsv(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
    let sha; try { sha = tableSha(sheetTable(sheet)); } catch (e) { sha = `error: ${/** @type {Error} */ (e).message}`; }
    const now = { header: sheet.header, rows: sheet.rows.map((r) => ({ rowNumber: r.rowNumber, raw: r.raw })), tableSha: sha };
    assert.equal(JSON.stringify(now), JSON.stringify(before[f]), f);
  }
});
