// M22 piece 3 (F311): fwd's page money reading brought to bareloop v0.66.0's (src/pagerules.js@v0.66.0, 57c735ad). $0, no model.
// Each test is a page the saved drafts never hit (they are all Google Flights pages); RED on the old file, green on the copy.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPageRules } from '../src/pagerules.js';

const jobLines = (rules) => [{ n: 1, text: 'read the page', rules: [] }, { n: 2, text: 'list 3 prices', rules }];
const money = (extra) => ({ facts: [{ name: 'price', from: 'line 2 rule 1', shape: 'money', words: ['Price:'], currency: [], unit: [], ...extra }] });
const said = (d) => d.map((x) => `${x.fact}|${x.word ?? '(fact)'}|${x.reason}`);

test('a money fact the page writes no sign or unit for, with a plain number after the label, is a number fact on that label', () => {
  const r = applyPageRules('Plans\nPrice: 49.99\nPrice: 59.00\n', money({}), jobLines(['under 100']));
  assert.deepEqual(r.facts.map((f) => [f.shape, f.words, f.currency, f.unit]), [['number', ['Price:'], undefined, undefined]]);
  assert.deepEqual(r.dropped, []);
});

test('a sign the AI listed but the page and the rule do not write is not invented: dropped not-on-page, the number stays a number fact', () => {
  const r = applyPageRules('Plans\nPrice: 49.99\nPrice: 59.00\n', money({ currency: ['$'] }), jobLines(['under 100']));
  assert.deepEqual(r.facts.map((f) => [f.shape, f.currency]), [['number', undefined]]);
  assert.deepEqual(said(r.dropped), ['price|$|not-on-page']);
});

test('a number the page writes with a sign before it is not a plain number: no fact, nothing invented', () => {
  const r = applyPageRules('Plans\nPrice: $49.99\nPrice: $59.00\n', money({}), jobLines(['under 100']));
  assert.deepEqual(r.facts, []);
  assert.deepEqual(said(r.dropped), ['price|(fact)|no-label']);
});

test('a form that reads no amount ("ohne MwSt." alone on its line) is dropped as reads-no-amount and the form that reads stays', () => {
  const r = applyPageRules('Preise\nPreis: 29,99 EUR\nohne MwSt.\n', money({ words: ['Preis:'], unit: ['ohne MwSt.', 'EUR'] }), jobLines(['under 100 euros']));
  assert.deepEqual(r.facts.map((f) => f.unit), [['EUR']]);
  assert.deepEqual(said(r.dropped), ['price|ohne MwSt.|reads-no-amount']);
});

test('a sign the page writes spaced after the number ("29,99 €") is filed as a unit, and the comma-decimal page signs decimal ","', () => {
  const r = applyPageRules('Preise\nPreis: 29,99 €\nPreis: 1.057,65 €\n', money({ words: ['Preis:'], currency: ['€'] }), jobLines(['under 100 euros']));
  assert.deepEqual(r.facts.map((f) => [f.unit, f.currency, f.decimal]), [[['€'], undefined, ',']]);
});

test('labels that each sit on their own result line and read different values are item labels: the fact keeps no label, the labels ride as itemLabels', () => {
  const r = applyPageRules('Plans\nBasic plan: $9\nPro plan: $29\nTeam plan: $99\n', money({ words: ['Basic plan:', 'Pro plan:', 'Team plan:'], currency: ['$'] }), jobLines(['under $50']));
  assert.deepEqual(r.facts.map((f) => [f.words, f.currency, f.itemLabels]), [[[], ['$'], ['Basic plan:', 'Pro plan:', 'Team plan:']]]);
  assert.deepEqual(r.dropped, []);
});

test('one shared label read twice is not item labels (the same value on one label keeps R1 as before)', () => {
  const r = applyPageRules('Plans\nPrice: $9\nPrice: $29\n', money({ currency: ['$'] }), jobLines(['under $50']));
  assert.equal(r.facts[0].itemLabels, undefined);
  assert.deepEqual(r.facts[0].words, ['Price:']);
});

test('a date fact with a language the page writes is kept with its lang; a language the page does not write is dropped lang-not-on-page', () => {
  const page = 'Posted: 12 March 2026\nPosted: 3 April 2026\n';
  const date = (lang) => ({ facts: [{ name: 'posted', from: 'line 2', shape: 'date', words: ['Posted:'], lang }] });
  const kept = applyPageRules(page, date('en'), jobLines(['after March 2026']));
  assert.deepEqual(kept.facts.map((f) => [f.shape, f.words, f.lang]), [['date', ['Posted:'], 'en']]);
  const refused = applyPageRules(page, date('fr'), jobLines(['after March 2026']));
  assert.deepEqual(refused.facts, []);
  assert.deepEqual(said(refused.dropped), ['posted|(fact)|lang-not-on-page']);
});

test('a currency the person\'s own rule writes ("under $100") is kept although the page writes none', () => {
  const r = applyPageRules('Plans\nPrice: 49.99\nPrice: 59.00\n', money({ currency: ['$'] }), jobLines(['under $100']));
  assert.deepEqual(r.facts.map((f) => [f.shape, f.words, f.currency]), [['money', ['Price:'], ['$']]]);
  assert.deepEqual(r.dropped, []);
});
