// borrowed-from: bareloop tests/money-shape.test.js@v0.67.0 (ee2bf367)
// M23 piece B (0843d610, d3eb28c4): the shape builder trims a unit form, and a required text field's "has some text" carries a rule only when the rule writes no number. $0, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildShapeLine } from '../src/shapebuild.js';

const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: ['missing', 'wrong-type', 'wrong-value'] };
const build = (/** @type {string} */ text, /** @type {string[]} */ rules, /** @type {any[]} */ fields, /** @type {Record<string, string>|null} */ texts = null) =>
  buildShapeLine({ line: { n: 1, text, rules }, labels: [], suggestion: { extraFields: [], itemCountFrom: [], countFromRule: null, fields }, nameRules: NR, texts });
const textField = (/** @type {string} */ name) => ({ name, kind: 'text', required: true, bounds: { minChars: 1 }, fromRule: 1 });
const carriers = (/** @type {any} */ r) => r.fields.filter((/** @type {any} */ x) => x.rules.includes(1)).map((/** @type {any} */ x) => x.name);

test('B1: a unit written with a leading space is trimmed, so the price field is kept with its quantity unit', () => {
  const price = { name: 'price', kind: 'number', required: true, bounds: { lt: 100, quantity: { unit: ' US dollars' } }, fromRule: 1 };
  const r = build('List the plans', ['each price is under 100 US dollars'], [price], { prices: 'Basic: 12 US dollars\nPro: 20 US dollars' });
  assert.deepEqual(carriers(r), ['price']);
  assert.equal(r.rows[0].state, 'built');
  assert.equal(r.fields[0].bounds.quantity.unit, 'US dollars');
});

test('B2 H1: a required text field named price does not carry "each price is under 100 US dollars": the rule stays Not checked', () => {
  const r = build('List the items', ['each price is under 100 US dollars'], [textField('price')]);
  assert.deepEqual(carriers(r), []);
  assert.equal(r.rows[0].state, 'not-checked');
});

test('B2 H2: a required text field minChars 1 still carries "each item has a title"', () => {
  const r = build('List the issues', ['each item has a title'], [textField('title')]);
  assert.deepEqual(carriers(r), ['title']);
  assert.equal(r.rows[0].state, 'built');
});

test('B2 H2b: the field name does not matter: heading carries "each item has a title" too', () => {
  const r = build('List the issues', ['each item has a title'], [textField('heading')]);
  assert.deepEqual(carriers(r), ['heading']);
  assert.equal(r.rows[0].state, 'built');
});

test('try 7: the price field carries "in US dollars and under 100 US dollars", the plan text field does not', () => {
  const plan = { name: 'plan', kind: 'text', required: true, bounds: { minChars: 1 }, fromRule: 1 };
  const price = { name: 'price', kind: 'number', required: true, bounds: { lt: 100, quantity: { unit: ' US dollars' } }, fromRule: 1 };
  const r = build('List the plans', ['each price is in US dollars and under 100 US dollars'], [plan, price], { prices: 'Basic: 12 US dollars\nPro: 20 US dollars' });
  assert.deepEqual(carriers(r), ['price']);
  assert.equal(r.rows[0].state, 'built');
});
