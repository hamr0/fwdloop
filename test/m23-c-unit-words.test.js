// borrowed-from: bareloop tests/unit-words.test.js@v0.67.0 (ee2bf367) (M23 piece C: 69140dba; lookFactOf is in fwd src/pagelook.js, the fixture is test/fixtures/unit-words/prices-period.txt)
// The job's own unit words win (hamr 2026-12-04; poc/unit-words UNITWORDS-1 and -2, $0 replay). Live: run mx8lt6p8 (session smx8lqsrwfjbj), rule "each price is under 100 US dollars a month":
// the look listed currency "US dollars" and unit "a month"; "a month" read no amount (the number sits before "US dollars") and was dropped, then "Pro plan:" was dropped as another value
// of "Basic plan:". When the person's own rule writes the unit WITH the words after it and the page writes that phrase right after its numbers, the phrase is ONE form.
// Real applyPageRules, real dry read, real lookFactOf; only the AI's page-word map is written here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { applyPageRules } from '../src/pagerules.js';
import { dryReadMoney } from '../src/pagedry.js';
import { lookFactOf } from '../src/pagelook.js';

const LIVE_PAGE = readFileSync(new URL('./fixtures/unit-words/prices-period.txt', import.meta.url), 'utf8');
const MONTHLY = 'Basic plan: 12 US dollars a month\nPro plan: 29 US dollars a month\n';
const PLANS = ['Basic plan', 'Pro plan'];

/** the page-word map -> the look fact the run would show, through the real seams */
async function lookOf(/** @type {string} */ rule, /** @type {string} */ text, /** @type {any} */ fact, contested = false) {
  const job = [{ n: 1, text: 'List the prices', rules: [rule] }];
  const map = { facts: [{ name: 'price', from: 'line 1 rule 1', shape: 'money', ...fact }], ...(contested ? { cannot: [{ from: 'line 1 rule 1', what: 'the page does not show it' }] } : {}) };
  const kept = applyPageRules(text, map, job);
  const read = await dryReadMoney(text, kept.facts);
  assert.equal(read.facts.length, 1);
  const l = lookFactOf(read.facts[0], 'Page');
  return { words: l.words, unit: l.unit, currency: l.currency, itemLabels: l.itemLabels };
}
const LIVE_FACT = { words: PLANS, currency: ['US dollars'], unit: ['a month'] };

test('the fixture is the live walk page (sha256 pinned)', () => {
  assert.equal(createHash('sha256').update(LIVE_PAGE).digest('hex'), '27c29bdf51f546f9601b6b7ae81721b9dd56563400c4de967beb79f2ac8d7924');
});

test('live case: "US dollars a month" is ONE form, so both plans are read per item (not "Basic plan:" alone)', async () => {
  const l = await lookOf('each price is under 100 US dollars a month', LIVE_PAGE, LIVE_FACT, true);
  assert.deepEqual(l.unit, ['US dollars a month']);
  assert.equal(l.currency, undefined);
  assert.deepEqual(l.words, []);
  assert.deepEqual(l.itemLabels, ['Basic plan:', 'Pro plan:']);
});

test('H1 the rule writes no period: unchanged (currency and unit stay as listed)', async () => {
  const l = await lookOf('each price is under 100 US dollars', MONTHLY, LIVE_FACT);
  assert.deepEqual(l, { words: [], unit: ['US dollars'], currency: undefined, itemLabels: ['Basic plan:', 'Pro plan:'] });
});

test('H2 "per hour" in the rule, the page writes "/hr": unchanged', async () => {
  const l = await lookOf('each price is under 50 dollars per hour', 'Tutor: $45/hr\nCoach: $30/hr\n', { words: ['Tutor', 'Coach'], currency: ['$'], unit: ['per hour'] });
  assert.deepEqual(l, { words: [], unit: undefined, currency: ['$'], itemLabels: ['Tutor:', 'Coach:'] });
});

test('H3 the rule writes "a month", the page writes "per month": unchanged', async () => {
  const l = await lookOf('each price is under 100 a month', 'Basic: 12 US dollars per month\nPro: 29 US dollars per month\n', { words: ['Basic', 'Pro'], currency: ['US dollars'], unit: ['a month'] });
  assert.deepEqual(l, { words: [], unit: ['US dollars'], currency: undefined, itemLabels: ['Basic:', 'Pro:'] });
});

test('H4 a sign filed as currency is never extended ("$12 a month")', async () => {
  const l = await lookOf('each price is under 100 US dollars a month', 'Basic plan: $12 a month\nPro plan: $29 a month\n', { words: PLANS, currency: ['$'], unit: ['a month'] });
  assert.deepEqual(l, { words: [], unit: ['a month'], currency: ['$'], itemLabels: ['Basic plan:', 'Pro plan:'] });
});

test('H5 the page has only monthly lines: the only change is unit "US dollars" -> "US dollars a month"', async () => {
  const l = await lookOf('each price is under 100 US dollars a month', MONTHLY, LIVE_FACT, true);
  assert.deepEqual(l, { words: [], unit: ['US dollars a month'], currency: undefined, itemLabels: ['Basic plan:', 'Pro plan:'] });
});

test('H6 "€ a night": ONE form, no currency left', async () => {
  const l = await lookOf('each rate is under 150 € a night', 'Hotel A: 120 € a night\nHotel B: 95 € a night\n', { words: ['Hotel A', 'Hotel B'], currency: ['€'], unit: ['a night'] });
  assert.deepEqual(l, { words: [], unit: ['€ a night'], currency: undefined, itemLabels: ['Hotel A:', 'Hotel B:'] });
});

test('H7 the rule goes on after the period ("a month in total"): the form shrinks to the longest phrase the page writes', async () => {
  const l = await lookOf('each price is under 100 US dollars a month in total', LIVE_PAGE, LIVE_FACT, true);
  assert.deepEqual(l.unit, ['US dollars a month']);
  assert.deepEqual(l.itemLabels, ['Basic plan:', 'Pro plan:']);
});

test('H8 every page line is monthly (the yearly one too): no crash, the unit is the phrase, the labels are the ones the unit-only form gave', async () => {
  const text = LIVE_PAGE.replace('99 US dollars a year', '99 US dollars a month');
  const l = await lookOf('each price is under 100 US dollars a month', text, LIVE_FACT, true);
  assert.deepEqual(l.unit, ['US dollars a month']);
  assert.deepEqual(l.words, ['Basic plan:']);
  assert.equal(l.itemLabels, undefined);
});
