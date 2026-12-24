// M25 am1b (docs/wiki/the-module-ladder.md "M25 am1b"): a file (`table`) check that a `~` rule holds and that already fails on the sheet the draft was made with stops the draft,
// naming the line, the rule and each failing row. It is never moved to Not checked, and the draft never ends green without it. A file check no rule holds (covers []) that fails is refused as today.
// Fake provider, the walk's two sheets copied to test/fixtures/m25-am1b ($0; `;` CSV, decimal comma).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { draft } from '../src/drafter.js';
import { buildSheetLine, buildSheetChecks } from '../src/sheetbuild.js';
import { parseCsv, sheetTable } from '../src/csv.js';
import { emptyRowsText } from '../src/refusalwords.js';
import { RATES, MODEL, fakeProvider, toolReply, textReply } from './drafter-fixture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WRONG_CSV = path.join(HERE, 'fixtures', 'm25-am1b', 'rowmath-wrong.csv');
const FIXED_CSV = path.join(HERE, 'fixtures', 'm25-am1b', 'rowmath-comma.csv');
const tablesOf = (file) => ({ sales: sheetTable(parseCsv(readFileSync(file, 'utf8'))) });
const RULE = 'Total is Amount times Qty';
const LINE = { n: 1, text: 'Read the sheet and check all 4 rows', rules: [RULE] };
const MATH = { rule: 'table', table: 'sales', op: 'rowMath', fn: 'mul', a: 'Amount', b: 'Qty', result: 'Total', covers: [1] };
const SENTENCE = `Row 3 breaks your rule "${RULE}" (line 1). Fix row 3 in the sheet and draft again.`;

test('(a1) the builder: a file check your rule holds that fails on the sheet is listed as a failing rule with its rows', async () => {
  const r = await buildSheetChecks({ lines: [LINE], tables: tablesOf(WRONG_CSV), suggestions: [{ ...MATH, line: 1 }] });
  assert.deepEqual(r.ruleFails.map((f) => [f.line, f.rule, f.text, f.table, f.what]), [[1, 1, RULE, 'sales', 'rows where the result is wrong: 3']]);
});

test('(b1) the builder: the fixed sheet builds the check as the rule\'s own row and lists no failing rule', async () => {
  const r = await buildSheetChecks({ lines: [LINE], tables: tablesOf(FIXED_CSV), suggestions: [{ ...MATH, line: 1 }] });
  assert.deepEqual(r.ruleFails, []);
  assert.deepEqual(r.built[1].ruleRows.map((x) => [x.check.op, x.check.covers, x.check.row]), [['rowMath', [1], undefined]]);
  assert.deepEqual(r.built[1].rows.map((x) => x.state), ['built']);
});

test('(c) a failing file check that covers no rule is refused as today: dropped with the table-check sentence, no failing rule', async () => {
  const r = await buildSheetLine({ line: LINE, tables: tablesOf(WRONG_CSV), suggestions: [{ ...MATH, covers: [] }] });
  assert.deepEqual(r.ruleRows, []);
  assert.deepEqual(r.agentRows, []);
  assert.deepEqual(r.refused.map((x) => [x.helper, x.why]), [['runTableChecks', 'The table check already fails on the sheet.']]);
  assert.deepEqual(r.ruleFails, []);
});

const prose = (csv) => `1. Read the sheet and check all 4 rows
   guardrail: ${RULE}
2. Write it out

Arbiter guardrails (belong to no line; human-signed, tighten-only):
guardrail: cap $0.25 per run
guardrail: send at line 2 to file:poc/m0/out
guardrail: source sales = file:${csv}
`;
const decl = (sheet) => ({
  steps: [
    { primitives: ['read'], reads: ['sales'], emits: 'checked', fromLine: 1, close: { class: 'green', sheet } },
    { primitives: ['write'], reads: ['checked'], emits: 'report', fromLine: 2, close: { class: 'hitl' } },
  ],
  guardrailClasses: { 1: 'green' }, unjudgeable: {}, refused: [],
});
const reply = (text) => ({ ...textReply(text), usage: { inputTokens: 1000, outputTokens: 200 } });
const run = (csv, sheet) => draft({ proseText: prose(csv), provider: fakeProvider([reply(JSON.stringify({ facts: [] })), toolReply(decl(sheet))]), rates: RATES, modelId: MODEL });

test('(a2, d) through the real drafter: the wrong sheet and the rule: the draft is refused at once, naming line 1, the rule and row 3; no further try', async () => {
  const r = await run(WRONG_CSV, [MATH]);
  assert.equal(r.ok, false);
  assert.equal(r.declaration, null);
  assert.deepEqual(r.reds, [SENTENCE]);
  assert.equal(r.stop, 'sheet-rule-fails');
  assert.equal(r.log.filter((e) => String(e.kind).startsWith('row-edit')).length, 1);
  assert.equal(r.log.some((e) => e.kind === 'first'), false);
});

test('(b2, d) through the real drafter: the fixed sheet drafts, and the rule is the [you] row, not in Not checked', async () => {
  const r = await run(FIXED_CSV, [MATH]);
  assert.equal(r.ok, true, JSON.stringify(r.reds));
  assert.deepEqual(r.notChecked.filter((t) => t.startsWith('line 1:')), []);
  const tbl = r.declaration.steps[0].close.sheet.find((c) => c.rule === 'table');
  assert.deepEqual([tbl.op, tbl.row, tbl.covers], ['rowMath', undefined, [1]]);
});

test('(c2, d) through the real drafter: a failing file check that covers no rule is still dropped as today (the draft is not stopped for it)', async () => {
  const r = await run(WRONG_CSV, [{ ...MATH, covers: [] }]);
  assert.notEqual(r.stop, 'sheet-rule-fails');
  assert.equal(r.reds.includes(SENTENCE), false);
});

// M25 am1f (hamr's walk 2026-12-11): an empty middle row also fails the rule's rowMath; the empty-row sentence is the only one the draft shows.
const EMPTY_CSV = path.join(HERE, 'fixtures', 'm25-am1f', 'empty-middle.csv');
test('(e, d) through the real drafter: a sheet with an empty row stops the draft with the empty-row sentence only, not the rule sentence', async () => {
  const r = await run(EMPTY_CSV, [MATH]);
  assert.equal(r.ok, false);
  assert.equal(r.stop, 'pre-flight'); // M27 item 1: looked at before the first AI call
  assert.equal(r.box, 'inputs');
  assert.deepEqual(r.reds, [emptyRowsText([3], 'sales')]);
  assert.equal(r.reds.join('\n').includes('breaks your rule'), false);
});

test('(f, d) through the real drafter: no empty row and a wrong Total still gives the rule sentence', async () => {
  const r = await run(WRONG_CSV, [MATH]);
  assert.deepEqual(r.reds, [SENTENCE]);
});

test('(g, d) through the real drafter: an empty row stops the draft even when the rule itself passes on the sheet', async () => {
  const DUP = { rule: 'table', table: 'sales', op: 'noDuplicates', column: 'Item', covers: [1] };
  const r = await run(EMPTY_CSV, [DUP]);
  assert.equal(r.ok, false, 'drafted green');
  assert.deepEqual(r.reds, [emptyRowsText([3], 'sales')]);
});
