// M23 am3: a money field whose sign the input does not write is read by the unit the input writes. $0, no model. hamr's saved m23-money answers (test/fixtures/m23-am3/money-answers.json) go through the real builder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRubric, checkStep } from 'bareguard';
import { buildShapes } from '../src/shapebuild.js';
import { shapeItemCheck } from '../src/shaperows.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/m23-am3/money-answers.json', import.meta.url), 'utf8'));
const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: ['missing', 'wrong-type', 'wrong-value'] };
const shapes = JSON.parse(fx.shapeMapRaw).shapes;
const lineText = /** @type {string} */ (fx.job.split('\n')[0]).replace(/^1\.\s*/, '');
const build = (/** @type {string} */ rule, /** @type {string} */ prices, /** @type {any} */ sugg = shapes) => {
  const lines = [{ n: 1, text: lineText, rules: [rule] }];
  return buildShapes({ lines, labels: [], suggestions: sugg, nameRules: NR, texts: { prices } });
};
const priceOf = (/** @type {any} */ r) => r.built[1]?.fields.find((/** @type {any} */ f) => f.name === 'price');
async function verdict(/** @type {any} */ r, /** @type {string} */ value) {
  const part = { fields: r.built[1].fields.map((/** @type {any} */ f) => ({ name: f.name, spec: { kind: f.kind, ...(f.required ? { required: true } : {}), ...f.bounds } })) };
  const rubric = createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(part, 'p1-shape')] } } });
  return (await checkStep(rubric, 's', { results: [{ plan: 'x', price: value }] }, { inputs: {} })).verdict;
}
const RULE = 'each price is in US dollars a month';

test('hamr m23-money answers: the "$" the input never writes is dropped and the rule is checked by the unit "US dollars a month"', () => {
  const r = build(RULE, fx.prices);
  assert.deepEqual(r.refused, []);
  assert.equal(priceOf(r).kind, 'number');
  assert.deepEqual(priceOf(r).bounds, { quantity: { unit: 'US dollars a month' } });
  assert.equal(r.built[1].rows[0].state, 'built');
});

test('a "99 US dollars a year" item fails the "US dollars a month" check; the month items pass', async () => {
  const r = build(RULE, fx.prices);
  assert.equal(await verdict(r, '12 US dollars a month'), 'green');
  assert.equal(await verdict(r, '29 US dollars a month'), 'green');
  assert.notEqual(await verdict(r, '99 US dollars a year'), 'green');
});

test('the unit is only a phrase the rule writes: "each price is in US dollars" gives "US dollars", and a rule that writes no start of the input words gives none', () => {
  assert.deepEqual(priceOf(build('each price is in US dollars', fx.prices)).bounds, { quantity: { unit: 'US dollars' } });
  const none = build('each price is in euros', fx.prices);
  assert.equal(priceOf(none), undefined);
  assert.match(JSON.stringify(none.refused), /no limit from your rule/);
});

test('an input with no unit word is still refused', () => {
  const r = build(RULE, 'Basic plan: 12\nPro plan: 29\n');
  assert.equal(priceOf(r), undefined);
  assert.match(JSON.stringify(r.refused), /no limit from your rule/);
});

test('an input that writes "$" keeps money with "$"', () => {
  const sugg = [{ line: 1, fields: [{ name: 'price', kind: 'money', required: true, bounds: { currency: '$', lt: 100 }, fromRule: 1 }], extraFields: [], itemCountFrom: [], countFromRule: null }];
  const r = build('each price is under $100', 'Basic plan: $12 a month\nPro plan: $29 a month\n', sugg);
  assert.equal(priceOf(r).kind, 'money');
  assert.deepEqual(priceOf(r).bounds, { lt: 100, currency: '$' });
});
