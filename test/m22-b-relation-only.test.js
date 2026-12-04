// Relation-only rules (hamr 2026-12-01: "if these shapes come in bypass these rules, otherwise apply"): a ~ rule with a negating word ("after", "no", ...) never gets a field or a bound of its own
// (the old NEGATING_RE stance stays), but a rule a kept relation (compare / uniqueBy / requiredWhen) carries is checked by that relation.
// The REAL shape-map answer of the live draft (panel session smx4wbk7mwnm8) is tests/fixtures/m22-b-relation-only/shape-map.raw.json. $0, no provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CheckBlock } from '../src/checkblock.js';
import { buildShapes } from '../src/shapebuild.js';

import { createRubric } from 'bareguard';
import { shapeItemCheck, shapePartOf } from '../src/shaperows.js';

const D = new URL('./fixtures/m22-b-relation-only/', import.meta.url);
const TEXT = readFileSync(new URL('orders.txt', D), 'utf8');
const RAW = JSON.parse(readFileSync(new URL('shape-map.raw.json', D), 'utf8')).raw;
const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const LINES = [{ n: 1, text: 'List every order with its order id, order date, ship date, status and refund amount.', rules: ['the ship date is after the order date', 'no order is listed twice', 'if the status is refunded, give the refund amount'] }];

/** the draft path's own pieces, in authorjob's order: rows, candidates, build (told which candidates are relation-only), reconcile */
function draft(/** @type {any} */ suggestion, lines = LINES) {
  const b = new CheckBlock({ texts: { Orders: TEXT }, labels: ['Orders'], asks: false, split: true });
  b.fromJob(lines); b.setGuards(['changed-from-seed'], ['output/']); b.reconcile();
  const left = b.shapeCandidates();
  b.setShape(buildShapes({ lines, labels: ['Orders'], suggestions: [suggestion], nameRules: NR, relationOnly: left.filter((x) => /** @type {any} */ (x).relationOnly === true) }));
  b.reconcile();
  return { b, left };
}
const rule = (/** @type {CheckBlock} */ b, /** @type {number} */ n) => b.rows.find((r) => r.kind === 'rule' && r.rule === n);

test('REAL live shape-map: the three rules end CHECKED as shape rows with the three relations signed, and the rubric is accepted', () => {
  const { b, left } = draft(JSON.parse(RAW).shapes[0]);
  assert.deepEqual(left.map((x) => x.rule), [1, 2, 3], 'every rule is asked of the shape look');
  assert.deepEqual(left.map((x) => /** @type {any} */ (x).relationOnly === true), [true, true, false], 'the two negating rules are relation-only');
  assert.deepEqual([1, 2, 3].map((n) => [rule(b, n)?.state, rule(b, n)?.can?.how]), [['built', 'shape'], ['built', 'shape'], ['built', 'shape']]);
  const close = b.closeView();
  const part = close.stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []).find((/** @type {any} */ p) => p.class === 'shape');
  assert.deepEqual(part.relations, [
    { rule: 1, kind: 'compare', field: 'ship_date', op: '>', to: 'order_date' },
    { rule: 2, kind: 'uniqueBy', fields: ['order_id'] },
    { rule: 3, kind: 'requiredWhen', target: 'refund_amount', field: 'status', in: ['refunded'] },
  ]);
  const amount = part.fields.find((/** @type {any} */ x) => x.name === 'refund_amount');
  assert.equal(amount.spec.kind, 'text', 'a requiredWhen target needs presence only');
  // the signed step builds into a rubric bareguard accepts
  assert.doesNotThrow(() => createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(shapePartOf(close.stages[0].params), 'shape')] } } }));
});

test('a negating rule the AI maps to a FIELD bound stays Not checked ("no nonstop" must not become nonstop = false)', () => {
  const lines = [{ n: 1, text: 'List every order', rules: ['no order is shipped late', 'each order has an id'] }];
  const { b, left } = draft({ line: 1, fields: [
    { name: 'shipped_late', kind: 'boolean', required: true, bounds: { equals: false }, fromRule: 1 },
    { name: 'order_id', kind: 'text', required: true, bounds: { minChars: 1 }, fromRule: 2 },
  ], extraFields: [], relations: [] }, lines);
  assert.equal(/** @type {any} */ (left[0]).relationOnly, true);
  assert.equal(b.takesShape(/** @type {any} */ (rule(b, 1))), null);
  assert.equal(rule(b, 1)?.state, 'not-checked');
  assert.equal(rule(b, 2)?.can?.how, 'shape', 'the plain rule keeps its field');
  const part = b.closeView().stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []).find((/** @type {any} */ p) => p.class === 'shape');
  assert.equal(part.fields.some((/** @type {any} */ x) => x.name === 'shipped_late'), false);
});

test('a negating rule with no relation stays Not checked', () => {
  const { b } = draft({ line: 1, fields: [{ name: 'order_id', kind: 'text', required: true, bounds: { minChars: 1 }, fromRule: 3 }], extraFields: [], relations: [] });
  assert.equal(rule(b, 1)?.state, 'not-checked');
  assert.equal(rule(b, 2)?.state, 'not-checked');
});

test('money with no currency: as a requiredWhen target it signs as text presence; as a compare field it still drops the compare', () => {
  const lines = [{ n: 1, text: 'List every order', rules: ['if the status is refunded, give the refund amount', 'the refund is more than the fee'] }];
  const money = (/** @type {string} */ name) => ({ name, kind: 'money', required: false, bounds: {}, fromRule: null });
  const { b } = draft({ line: 1, fields: [{ name: 'status', kind: 'text', required: true, bounds: { minChars: 1 }, fromRule: null }], extraFields: [money('refund'), money('fee')], relations: [
    { fromRule: 1, kind: 'requiredWhen', target: 'refund', field: 'status', in: ['refunded'] },
    { fromRule: 2, kind: 'compare', field: 'refund', op: '>', to: 'fee' },
  ] }, lines);
  assert.equal(rule(b, 1)?.state, 'built');
  assert.equal(rule(b, 2)?.state, 'not-checked', 'a compare keeps the kind rules');
  const part = b.closeView().stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []).find((/** @type {any} */ p) => p.class === 'shape');
  assert.deepEqual(part.relations.map((/** @type {any} */ x) => x.kind), ['requiredWhen']);
  assert.equal(part.fields.find((/** @type {any} */ x) => x.name === 'refund').spec.kind, 'text');
});
