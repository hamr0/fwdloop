// M22 piece B, the map's assertions (typed fields only) and amendment 1 (a shape step is also told its kept relations, bareloop v0.66.0 `relationBriefOf`). $0, no provider.
// Fail-first: each assertion below fails on the code before the port (no relations in the build, the part, the check or the brief).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRubric, checkStep } from 'bareguard';
import { CheckBlock } from '../src/checkblock.js';
import { buildShapes, buildShapeLine } from '../src/shapebuild.js';
import { buildShapePart, shapeItemCheck } from '../src/shaperows.js';
import { shapeLineBrief, shapeBriefOf } from '../src/rubricstep.js';
import { rowResultsOf } from '../src/rowresults.js';
import { RELATION_FIELD_DROPPED_WHY } from '../src/refusalwords.js';

const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const f = (/** @type {any} */ o) => ({ required: true, bounds: {}, fromRule: null, ...o });
const LINE = { n: 1, text: 'List the orders', rules: ['the ship date is later than the order date', 'no order is listed twice'] };
const SUG = {
  line: 1,
  fields: [f({ name: 'order_id', kind: 'text', fromRule: 2 }), f({ name: 'order_date', kind: 'date', fromRule: 1 }), f({ name: 'ship_date', kind: 'date', fromRule: 1 })],
  extraFields: [],
  relations: [{ fromRule: 1, kind: 'compare', field: 'ship_date', op: '>', to: 'order_date' }, { fromRule: 2, kind: 'uniqueBy', fields: ['order_id'] }],
};
const blockWith = (/** @type {any} */ sug, relationOnlyOn = true) => {
  const b = new CheckBlock({ texts: { Orders: 'x' }, labels: ['Orders'], asks: false, split: true });
  b.fromJob([LINE]); b.setGuards(['changed-from-seed'], ['output/']); b.reconcile();
  const left = b.shapeCandidates();
  b.setShape(buildShapes({ lines: [LINE], labels: ['Orders'], suggestions: [sug], nameRules: NR, ...(relationOnlyOn ? { relationOnly: left.filter((x) => /** @type {any} */ (x).relationOnly === true) } : {}) }));
  b.reconcile();
  return { b, left };
};
const partOf = (/** @type {CheckBlock} */ b) => b.closeView().stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []).find((/** @type {any} */ p) => p.class === 'shape');

test('a) a compare suggestion builds one relation with typed rule/kind/op/field/to; an unknown op or field builds none and the rule is not-checked', () => {
  const ok = buildShapeLine({ line: LINE, labels: [], suggestion: SUG, nameRules: NR });
  assert.deepEqual(ok.relations[0], { rule: 1, kind: 'compare', field: 'ship_date', op: '>', to: 'order_date' });
  for (const rel of [{ ...SUG.relations[0], op: '=>' }, { ...SUG.relations[0], to: 'nope' }]) {
    const r = buildShapeLine({ line: { ...LINE, rules: [LINE.rules[0]] }, labels: [], suggestion: { ...SUG, relations: [rel] }, nameRules: NR });
    assert.deepEqual(r.relations, []);
    assert.equal(r.rows[0].state, 'not-checked');
  }
});

test('c) a negating rule is a relation-only candidate; takesShape is null without a kept relation and {name:""} with one; a dropped relation field gives its reason words', () => {
  const { b, left } = blockWith(SUG);
  assert.deepEqual(left.map((x) => /** @type {any} */ (x).relationOnly === true), [false, true], 'rule 2 ("no order ...") is relation-only');
  const rule = (/** @type {CheckBlock} */ bb, /** @type {number} */ n) => /** @type {any} */ (bb.rows.find((r) => r.kind === 'rule' && r.rule === n));
  assert.deepEqual(b.takesShape(rule(b, 2)), { name: '' });
  const none = blockWith({ ...SUG, relations: [] }).b;
  assert.equal(none.takesShape(rule(none, 2)), null);
  // a field the AI listed as an extra field has a row of its own: dropping it takes back the rule whose relation names it
  const extra = blockWith({ ...SUG, fields: [], extraFields: [f({ name: 'order_id', kind: 'text', required: false }), f({ name: 'order_date', kind: 'date', required: false }), f({ name: 'ship_date', kind: 'date', required: false })] }).b;
  assert.equal(rule(extra, 1).state, 'built');
  extra.rowChoice('L1.shape.order_date', 'drop');
  assert.equal(rule(extra, 1).state, 'not-checked');
  assert.equal(rule(extra, 1).reason, RELATION_FIELD_DROPPED_WHY);
  assert.equal(rule(extra, 2).state, 'built', 'the other relation stands');
});

test('d) a negating rule given a plain field with no relation is NOT built: no field, no bound, no count', () => {
  const sug = { line: 1, fields: [f({ name: 'listed_twice', kind: 'boolean', bounds: { equals: false }, fromRule: 2 }), f({ name: 'order_date', kind: 'date', fromRule: 1 })], extraFields: [], relations: [] };
  const { b } = blockWith(sug);
  const part = partOf(b);
  assert.equal(part?.fields.some((/** @type {any} */ x) => x.name === 'listed_twice') ?? false, false);
  assert.equal(/** @type {any} */ (b.rows.find((r) => r.kind === 'rule' && r.rule === 2)).state, 'not-checked');
});

test('e) an item red is owned by the rule row of its relation, not a field row', () => {
  const { b } = blockWith(SUG);
  const close = b.closeView();
  const st = close.stages[0];
  const r = rowResultsOf(close.list, st.params, { verdict: 'red', rawGaps: [{ check: 'itemShape', kind: 'item-shape', items: ['#1:ship_date:compare-failed:>:order_date', '#2:duplicate-of:0:0'] }] });
  const by = Object.fromEntries(r.rows.map((x) => [x.key, x.result]));
  assert.equal(by['L1.~1'], 'failed');
  assert.equal(by['L1.~2'], 'failed');
  assert.deepEqual(r.unclaimed, []);
});

test('f) the signed part carries the relations to bareguard, which reds the planted item; with the relation line deleted the same item passes', async () => {
  const part = partOf(blockWith(SUG).b);
  const check = async (/** @type {any} */ p, /** @type {any[]} */ items) => checkStep(createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(p, 'shape')] } } }), 's', { results: items }, { inputs: {} });
  const planted = [{ order_id: 'a', order_date: '2026-11-05', ship_date: '2026-11-01' }];
  const red = await check(part, planted);
  assert.equal(red.verdict, 'red');
  assert.match(red.full.gaps.flatMap((/** @type {any} */ g) => g.items ?? []).join(' '), /compare-failed/);
  const without = await check({ ...part, relations: part.relations.filter((/** @type {any} */ r) => r.kind !== 'compare') }, planted);
  assert.equal(without.verdict, 'green');
});

test('am1) the brief tells each kept relation under one heading; no relation: the brief is byte for byte the one it was', () => {
  const part = partOf(blockWith(SUG).b);
  const brief = shapeLineBrief(1, part);
  assert.ok(brief.includes('  Between the fields of ONE item, every item keeps these:\n    - ship date is after order date\n    - no two items share order id\n'));
  assert.ok(shapeBriefOf(part, { facts: [{ name: 'price' }] }).includes('  Between the fields of ONE item, every item keeps these:'));
  const plain = buildShapePart({ text: 'x', fields: [{ name: 'title', spec: { kind: 'text', required: true, minChars: 1 }, rule: 1, by: 'you' }, { name: 'status', spec: { kind: 'oneOf', values: ['a', 'b'] }, rule: 2, by: 'you' }], itemCount: { min: 2 } });
  assert.equal(shapeLineBrief(1, plain), 'Job line 1 is a LIST line. Call emit_artifact exactly once with this step\'s result: {"results": [{...}, {...}]} — no "text", no "cites". One object per item: at least 2 items.\n  Every item has these fields, named exactly as written (a field marked optional may be left out when it does not apply):\n    - title: not empty\n    - status: one of: a, b (optional)\n  One example item: {"title":"Example text","status":"a"}\n  Write each value as plain text or a plain number or yes/no (true or false) as the field says, never as a sentence about the value.');
  assert.deepEqual(shapeBriefOf(plain, { facts: [{ name: 'price' }] }), ['  Each result ALSO carries these fields (named exactly as written; a field marked optional may be left out when it does not apply):', '    - title: not empty', '    - status: one of: a, b (optional)', '  One example result: {"quote":"<words copied from the page>","values":{"price":"<as the quote writes it>"},"title":"Example text","status":"a"}']);
});
