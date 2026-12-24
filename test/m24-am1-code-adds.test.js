// M24 amendment 1 ($0, no model): a sumIf / countIf sheet check is graded as bareguard's own `rows` check of the same condition; the worker names rows only and is told the tag's
// `codeAdds` sentence; code adds. Item 9 (1)-(6) of docs/wiki/the-module-ladder.md "M24 amendment 1".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tableSha } from 'bareguard';
import { parseCsv, sheetTable } from '../src/csv.js';
import { closeSheet } from '../src/sheetrun.js';
import { sheetAnswerProps, sheetBrief } from '../src/sheetclaims.js';
import * as claims from '../src/sheetclaims.js';

const gradedChecks = (c) => claims.gradedChecks(c);
import { sheetLineBlocks } from '../src/sheetblock.js';

// the tag's sentence (bareloop src/rubricstep.js:201 at v0.67.1, fe2a38a9), pinned here as a literal: CI has no sibling checkout
const TAG_SENTENCE = 'Do not write a total or a count for the rows you name, and do not add up their amounts yourself: code adds them up from the rows you name, because amounts can be in different currencies or number styles and adding them by hand can mix them. Write only the rows and their values.';

const WHERE = [{ column: 'Amount', cmp: 'gt', value: 500 }];
// the real signed shape (test/fixtures/m21-am13e walk-m21-exp2): one claim per check, same where
const CHECKS = () => [
  { id: 'l2r1', rule: 'cells', table: 'exp', op: 'countIf', claim: 'l2r1', where: WHERE, covers: [1] },
  { id: 'l2a1', rule: 'cells', table: 'exp', op: 'sumIf', claim: 'l2a1', column: 'Amount', where: WHERE, row: 'agent' },
  { id: 'l2a2', rule: 'cells', table: 'exp', op: 'rows', claim: 'l2a2', where: WHERE, row: 'agent' },
];
const CSV = 'Date,Amount\n2026-01-01,600\n2026-01-02,100\n2026-01-03,"1,200.50"\n2026-01-04,40\n';
const RIGHT = [2, 4]; // CSV rows 2 and 4 hold 600 and 1,200.50
const sheetOf = () => {
  const table = sheetTable(parseCsv(CSV));
  return { ok: true, tables: { exp: table }, inputs: [{ name: 'exp', sha256: tableSha(table) }] };
};
const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

test('(1) the worker is told the tag\'s sentence byte for byte under codeAdds, and is given no count box and no total box', () => {
  const props = sheetAnswerProps(CHECKS());
  assert.deepEqual(Object.keys(props.properties), ['l2a2'], 'only the rows box');
  const brief = sheetBrief(CHECKS());
  assert.equal(brief.codeAdds, TAG_SENTENCE);
  assert.deepEqual(Object.keys(brief.fields), ['l2a2']);
  assert.deepEqual(Object.keys(brief).sort(), ['answer', 'boxes', 'codeAdds', 'fields']); // M27 item 3 adds `boxes`
  const alone = [CHECKS()[0]]; // a countIf with no rows check keeps its own claim and gets its own rows box
  assert.deepEqual(Object.keys(sheetAnswerProps(alone).properties), ['l2r1']);
  assert.deepEqual(Object.keys(sheetBrief(alone).fields), ['l2r1']);
  assert.ok(JSON.stringify(sheetBrief(alone).fields).includes('rows') && !JSON.stringify(sheetBrief(alone).fields).includes('"value"'));
});

test('(1) a step with no sumIf or countIf is told no sentence, and its brief has no codeAdds (answer, fields and, M27 item 3, boxes)', () => {
  const plain = [CHECKS()[2], { id: 'avg', rule: 'cells', table: 'exp', op: 'average', claim: 'avg', column: 'Amount' }];
  const brief = sheetBrief(plain);
  assert.deepEqual(Object.keys(brief), ['answer', 'fields', 'boxes']);
  assert.deepEqual(Object.keys(brief.fields), ['l2a2', 'avg']);
  assert.ok(!JSON.stringify(brief).includes('code adds them up'));
  assert.deepEqual(Object.keys(sheetAnswerProps(plain).properties), ['l2a2', 'avg'], 'an average keeps the AI\'s own box');
});

test('(2) rows right and a wrong AI count and total (boxes the worker is no longer asked for) is green', async () => {
  const closed = await closeSheet(CHECKS(), { l2a2: { rows: RIGHT }, l2r1: { value: 99 }, l2a1: { value: 123456 } }, sheetOf());
  assert.equal(closed.verdict, 'green', closed.red);
  const closed2 = await closeSheet(CHECKS(), { l2a2: { rows: RIGHT } }, sheetOf());
  assert.equal(closed2.verdict, 'green', closed2.red);
});

test('(3) a wrong row is red naming it; a missing rows box is red', async () => {
  const extra = await closeSheet(CHECKS(), { l2a2: { rows: [2, 3, 4] } }, sheetOf());
  assert.equal(extra.verdict, 'red');
  assert.match(extra.red, /\b3\b/);
  const dropped = await closeSheet(CHECKS(), { l2a2: { rows: [2] } }, sheetOf());
  assert.equal(dropped.verdict, 'red');
  assert.match(dropped.red, /\b4\b/);
  assert.equal((await closeSheet(CHECKS(), { l2r1: { value: 2 } }, sheetOf())).verdict, 'red');
  assert.equal((await closeSheet(CHECKS(), { l2a2: { rows: ['2', '4'] } }, sheetOf())).verdict, 'red');
});

test('(4) the graded checks hold no sumIf or countIf and the signed plan is unchanged (same sha256)', () => {
  const signed = CHECKS();
  const before = sha(signed);
  const graded = gradedChecks(signed);
  assert.ok(graded.every((c) => c.op !== 'sumIf' && c.op !== 'countIf'));
  assert.deepEqual(graded.map((c) => c.id), ['l2a2'], 'the one shared rows check, not added twice');
  assert.equal(sha(signed), before);
  const alone = gradedChecks([CHECKS()[1]]);
  assert.deepEqual(alone.map((c) => c.op), ['rows'], 'a sumIf with no rows check becomes its own rows check');
  assert.equal(sha(signed), before);
  const real = JSON.parse(readFileSync(new URL('./fixtures/m21-am13e/root/walk-m21-exp2/signed/declaration.json', import.meta.url), 'utf8'));
  const sheets = real.steps.map((s) => s?.close?.sheet).filter(Array.isArray).flat();
  assert.ok(sheets.some((c) => c.op === 'sumIf' || c.op === 'countIf'));
  const text = JSON.stringify(real);
  assert.ok(gradedChecks(sheets).every((c) => c.op !== 'sumIf' && c.op !== 'countIf'));
  assert.equal(JSON.stringify(real), text);
});

test('(5) the read sites take their checks from src/sheetclaims.js and nowhere else', () => {
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  assert.match(src('sheetrun.js'), /checks: gradedChecks\(checks, sheet\.tables\)/);
  assert.ok(!/checks: bareguardChecks\(checks\)/.test(src('sheetrun.js')), 'closeSheet no longer hands the signed checks to bareguard as signed');
  assert.match(src('sheetrun.js'), /import \{[^}]*gradedChecks[^}]*\} from '\.\/sheetclaims\.js'/);
  assert.match(src('sheetblock.js'), /import \{ sharedChecks \} from '\.\/sheetclaims\.js'/);
  assert.match(src('sheetclaims.js'), /for \(const c of gradedChecks\(/g);
  assert.equal(src('sheetclaims.js').match(/for \(const c of gradedChecks\(/g).length, 2, 'sheetClaims and sheetAnswerProps both read through gradedChecks');
  assert.match(src('sheetclaims.js'), /^\/\/ borrowed-from: bareloop src\/sheetclaims\.js@v0\.67\.1 \(f87fc10a\)/m);
  // behaviour: closeSheet's Checked rows keep one row per signed check
  return closeSheet(CHECKS(), { l2a2: { rows: RIGHT } }, sheetOf()).then((c) => {
    assert.deepEqual(c.checks.map((r) => r.id), ['l2r1', 'l2a1', 'l2a2']);
    assert.ok(c.checks.every((r) => r.ok));
    assert.match(c.checks[0].result, /2 rows/);
    assert.match(c.checks[1].result, /2 rows/);
    assert.ok(!/1200|123456/.test(JSON.stringify(c.checks.map((r) => r.result))));
  });
});

test('(5) sheetLineBlocks reads a countIf\'s found words from the shared rows box, not the AI\'s number', () => {
  const declaration = { steps: [{ fromLine: 2, close: { class: 'green', sheet: CHECKS() } }] };
  const record = { lines: [{ n: 2, try: 1, claims: { l2a2: { rows: RIGHT }, l2r1: { value: 77 } }, results: CHECKS().map((c) => ({ id: c.id, ok: true })) }] };
  const [b] = sheetLineBlocks({ declaration, lines: [{ n: 2, rules: ['Amount over 500'] }], csvRoles: ['exp'], record });
  const count = b.checked.find((c) => c.id === 'l2r1');
  assert.match(count.found, /2 rows$/);
  assert.ok(!count.found.includes('77'));
});

test('(6) a red sumIf or countIf row shows bareguard\'s gap words under its own check\'s name, never the shared rows check\'s', async () => {
  const closed = await closeSheet(CHECKS(), { l2a2: { rows: [2, 3, 4] } }, sheetOf());
  assert.equal(closed.verdict, 'red');
  const by = Object.fromEntries(closed.checks.map((r) => [r.id, r]));
  for (const id of ['l2r1', 'l2a1']) {
    assert.equal(by[id].ok, false, id);
    assert.match(by[id].result, /\b3\b/, id);
    const others = ['l2a2', 'l2r1', 'l2a1'].filter((x) => x !== id);
    assert.ok(others.every((x) => !by[id].result.includes(x)), `${id}: ${by[id].result}`); // each gap carries its own check's id (as the rows row does), never another's
  }
  // the Checked list strips the row's own id (sheetLineBlocks): the words read `count — claim ...`, no id at all
  const declaration = { steps: [{ fromLine: 2, close: { class: 'green', sheet: CHECKS() } }] };
  const record = { lines: [{ n: 2, try: 1, claims: {}, results: closed.sheetRecord.checks.map((c) => ({ id: c.id, ok: c.ok, result: c.result })) }] };
  const [b] = sheetLineBlocks({ declaration, lines: [{ n: 2, rules: ['Amount over 500'] }], csvRoles: ['exp'], record });
  for (const id of ['l2r1', 'l2a1']) {
    const found = b.checked.find((c) => c.id === id).found;
    assert.ok(!/l2[ar]\d/.test(found), found);
    assert.match(found, /^(count|sum) — claim /);
  }
  // the same gap words as the rows row of the condition
  assert.equal(by.l2r1.result, by.l2a2.result.replaceAll('l2a2', 'l2r1'));
});

test('(6b) a row with two gaps (a missing row and a row that does not qualify) shows no internal id anywhere in the Checked words, for a countIf, a sumIf and a plain rows row; the gap words are otherwise the same', async () => {
  // row 2 (600) is dropped, row 3 (100) does not qualify and is added: two gaps in one claim
  const closed = await closeSheet(CHECKS(), { l2a2: { rows: [3, 4] } }, sheetOf());
  assert.equal(closed.verdict, 'red');
  const declaration = { steps: [{ fromLine: 2, close: { class: 'green', sheet: CHECKS() } }] };
  const record = { lines: [{ n: 2, try: 1, claims: {}, results: closed.sheetRecord.checks.map((c) => ({ id: c.id, ok: c.ok, result: c.result })) }] };
  const [b] = sheetLineBlocks({ declaration, lines: [{ n: 2, rules: ['Amount over 500'] }], csvRoles: ['exp'], record });
  const words = {};
  for (const c of b.checked) {
    assert.ok(!/l\d+[ar]\d+: /.test(c.found), `an id leaks: ${c.found}`);
    assert.match(c.found, /;/, `${c.id} has two gaps: ${c.found}`);
    words[c.id] = c.found.slice(c.found.indexOf(' — ') + 3);
  }
  // the same gap words under every row's name, none changed but the ids
  assert.equal(words.l2r1, words.l2a2);
  assert.equal(words.l2a1, words.l2a2);
  assert.match(words.l2a2, /^claim omits rows: 2; claim names rows that do not qualify: 3$/);
});
