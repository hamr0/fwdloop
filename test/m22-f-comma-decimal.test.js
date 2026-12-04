// borrowed-from: bareloop src/pagedry.js@v0.66.0 (57c735ad) (F249 comma-decimal reading of the money dry read), tested through fwd's real page reading path
// M22 item 3 (fwd's page money reading brought to bareloop's at the tag): a money fact that signs `decimal: ","` is read in that form by the dry read: "1.057,65 €" is the canonical amount 1057.65, never 1.057.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPageRules } from '../src/pagerules.js';
import { dryReadMoney, moneyResultLines } from '../src/pagedry.js';

const PAGE = 'Flights\nPreis: 1.057,65 €\nPreis: 48,49 €\nPreis: 1 089,00 €\n';
const JOB = [{ n: 1, text: 'List the prices', rules: ['each price is under 2000 €'] }];

test('applyPageRules keeps a decimal-comma money fact and its result lines read the canonical amounts', () => {
  const map = { facts: [{ name: 'price', from: 'rule 1', shape: 'money', words: ['Preis:'], currency: ['€'], decimal: ',', reading: { op: 'lt', value: 2000 } }] };
  const kept = applyPageRules(PAGE, map, JOB);
  const k = kept.facts.find((f) => f.name === 'price');
  assert.ok(k, 'the fact is kept');
  assert.equal(k.decimal, ',');
  assert.deepEqual(moneyResultLines(PAGE, k).map((r) => r.value), ['1057.65', '48.49', '1089.00']);
});

test('with no label, a number before the sign is read in the comma form too ("48,49 €" is 48.49)', () => {
  const k = { line: 1, name: 'price', shape: 'money', from: '', words: [], currency: ['€'], decimal: ',' };
  assert.deepEqual(moneyResultLines('A 1.057,65 €\nB 48,49 €\n', k).map((r) => r.value), ['1057.65', '48.49']);
});

test('the dry read signs the decimal: every line of a decimal-comma page reads', async () => {
  const map = { facts: [{ name: 'price', from: 'rule 1', shape: 'money', words: ['Preis:'], currency: ['€'], decimal: ',', reading: { op: 'lt', value: 2000 } }] };
  const kept = applyPageRules(PAGE, map, JOB);
  const read = await dryReadMoney(PAGE, kept.facts);
  assert.equal(read.dropped.length, 0);
  assert.equal(read.reads.price, 3);
  assert.equal(read.results.price, 3);
});

test('a decimal-point page is read as before (no decimal signed): "1,234.50 EUR" is 1234.50', () => {
  const k = { line: 1, name: 'price', shape: 'money', from: '', words: [], currency: ['EUR'] };
  assert.deepEqual(moneyResultLines('Total 1,234.50 EUR', k).map((r) => r.value), ['1234.50']);
});
