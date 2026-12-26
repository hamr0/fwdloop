// M25 am1c item 1 (docs/wiki/the-module-ladder.md "M25 am1c"): a sheet check that reads a column as numbers (the item E list, `numberReadColumns`) is refused at draft time when
// fwd's one number reader (`columnNumbers`) says the column is no number column (only unclear cells like `1,250`, or both styles mixed). A clear dot or comma column builds as before;
// a text check on an unclear column still builds. Fixtures test/fixtures/m25-am1c ($0, fake provider).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { draft } from '../src/drafter.js';
import { buildSheetLine } from '../src/sheetbuild.js';
import { parseCsv, sheetTable } from '../src/csv.js';
import { RATES, MODEL, fakeProvider, toolReply, textReply } from './drafter-fixture.mjs';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'm25-am1c');
const csv = (name) => path.join(FIX, `${name}.csv`);
const tablesOf = (name) => ({ sheet: sheetTable(parseCsv(readFileSync(csv(name), 'utf8'))) });
const RULE = 'each Amount is over 1000';
const LINE = { n: 1, text: 'Read the sheet and check all 3 rows', rules: [RULE] };
const COUNT = { rule: 'cells', table: 'sheet', op: 'countIf', where: [{ column: 'Amount', cmp: 'gt', value: 1000 }], covers: [1] };
const NUMS = { rule: 'table', table: 'sheet', op: 'allNumbers', column: 'Amount', covers: [] };
const TEXT = { rule: 'table', table: 'sheet', op: 'noDuplicates', column: 'Item', covers: [1] };
const sentence = (cell) => `The Amount column has numbers like "${cell}" that could mean 1250 or 1.25, so code can't check it as numbers. Write them without the mark (1250) or with decimals (1,250.00 or 1.250,00), then draft again.`;

test('(a) the builder: an unclear Amount column: no check reads Amount as numbers, the rule is Not checked with the signed sentence', async () => {
  const r = await buildSheetLine({ line: LINE, tables: tablesOf('unclear'), suggestions: [COUNT, NUMS] });
  assert.deepEqual(r.checks, []);
  assert.deepEqual(r.refused.map((x) => x.why), [sentence('1,250'), sentence('1,250')]);
  assert.deepEqual(r.rows.map((x) => [x.state, x.reason]), [['not-checked', sentence('1,250')]]);
});

test('(c) the builder: a clear dot column and a clear comma column build the count check as before', async () => {
  for (const name of ['dot', 'comma']) {
    const r = await buildSheetLine({ line: LINE, tables: tablesOf(name), suggestions: [COUNT] });
    assert.deepEqual(r.refused, [], name);
    assert.deepEqual(r.ruleRows.map((x) => x.check.op), ['countIf'], name);
  }
});

test('(d) the builder: a column that mixes styles is refused with the same sentence and a cell of the column', async () => {
  const r = await buildSheetLine({ line: LINE, tables: tablesOf('mixed'), suggestions: [COUNT] });
  assert.deepEqual(r.ruleRows, []);
  assert.deepEqual(r.refused.map((x) => x.why), [`The Amount column writes decimals in two ways, like "8.50" and "12,50", so code can't check it as numbers. Write them all one way, then draft again.`]); // M28 item 5
  // clear cells of both styles and no unclear one (M28 item 5): one cell of each style is shown
  const both = { sheet: sheetTable(parseCsv('Item,Amount\nA,"12,50"\nB,8.50\n')) };
  const r2 = await buildSheetLine({ line: LINE, tables: both, suggestions: [COUNT] });
  assert.deepEqual(r2.refused.map((x) => x.why), [`The Amount column writes decimals in two ways, like "12,50" and "8.50", so code can't check it as numbers. Write them all one way, then draft again.`]);
});

test('(e) the builder: a text check on the unclear sheet still builds', async () => {
  const r = await buildSheetLine({ line: LINE, tables: tablesOf('unclear'), suggestions: [TEXT] });
  assert.deepEqual(r.refused, []);
  assert.deepEqual(r.ruleRows.map((x) => x.check.op), ['noDuplicates']);
});

const prose = (file) => `1. Read the sheet and check all 3 rows
   guardrail: ${RULE}
2. Write it out

Arbiter guardrails (belong to no line; human-signed, tighten-only):
guardrail: cap $0.25 per run
guardrail: send at line 2 to file:poc/m0/out
guardrail: source sheet = file:${file}
`;
const decl = (sheet) => ({
  steps: [
    { primitives: ['read'], reads: ['sheet'], emits: 'checked', fromLine: 1, close: { class: 'green', sheet } },
    { primitives: ['write'], reads: ['checked'], emits: 'report', fromLine: 2, close: { class: 'hitl' } },
  ],
  guardrailClasses: { 1: 'green' }, unjudgeable: {}, refused: [],
});
const reply = (text) => ({ ...textReply(text), usage: { inputTokens: 1000, outputTokens: 200 } });
const run = (name, sheet) => draft({ proseText: prose(csv(name)), provider: fakeProvider([reply(JSON.stringify({ facts: [] })), toolReply(decl(sheet))]), rates: RATES, modelId: MODEL });

test('(b) through the real drafter: the unclear sheet builds no check that reads Amount as numbers and the rule is in Not checked with the sentence', async () => {
  const r = await run('unclear', [COUNT, NUMS]);
  const all = JSON.stringify(r.declaration?.steps?.[0]?.close?.sheet ?? []);
  assert.equal(all.includes('"Amount"'), false, all);
  assert.ok(r.notChecked.some((t) => t.startsWith('line 1:') && t.includes(sentence('1,250'))), JSON.stringify(r.notChecked));
});

test('(b2) through the real drafter: the comma sheet builds the count check', async () => {
  const r = await run('comma', [COUNT]);
  assert.equal(r.ok, true, JSON.stringify(r.reds));
  assert.deepEqual(r.declaration.steps[0].close.sheet.map((c) => c.op), ['countIf', 'noEmptyRows']);
});
