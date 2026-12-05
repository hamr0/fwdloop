// borrowed-from: bareloop tests/link-one-owner.test.js@v0.67.0 (ee2bf367)
// M23 piece D (74a2eb10): "Look fact -> link" has ONE owner (src/checkblock.js linkOfLookFact). Two hand-built copies once existed: addLook's `carried` kept `itemLabels`, editReading's link did not,
// so after the AI's reading edit a label-less per-item money link was filtered out and the line signed NO check. Guard (text) plus the real chain (applyPageRules -> dry read -> look -> CheckBlock -> reading edit).
// Port: lookFactOf is in fwd's src/pagelook.js (the tag has it in src/inputlook.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { applyPageRules } from '../src/pagerules.js';
import { dryReadMoney } from '../src/pagedry.js';
import { lookFactOf } from '../src/pagelook.js';
import { CheckBlock } from '../src/checkblock.js';

/** the source lines of every file in src/ and bin/ that copy a look fact's words into a link (`words: [...(`) outside linkOfLookFact */
function handBuilt() {
  const hits = [];
  for (const dir of ['../src', '../bin']) {
    for (const f of readdirSync(new URL(`${dir}/`, import.meta.url), { recursive: true }).filter((x) => x.endsWith('.js') || x.endsWith('.mjs'))) {
      let inOwner = false;
      readFileSync(new URL(`${dir}/${f}`, import.meta.url), 'utf8').split('\n').forEach((l, i) => {
        if (/^function linkOfLookFact\(/.test(l)) inOwner = true;
        else if (inOwner && /^}/.test(l)) inOwner = false;
        if (!inOwner && l.includes('words: [...(')) hits.push(`${dir}/${f}:${i + 1}`);
      });
    }
  }
  return hits;
}

test('guard: no file of src/ or bin/ builds a link from a look fact except linkOfLookFact', () => {
  assert.deepEqual(handBuilt(), []);
});

test('guard: both sites (addLook, editReading) call the owner', () => {
  const src = readFileSync(new URL('../src/checkblock.js', import.meta.url), 'utf8');
  assert.equal(src.match(/linkOfLookFact\(/g)?.length, 3, 'the definition and its two callers');
});

const PAGE = 'Basic plan: 12 US dollars a month\nPro plan: 29 US dollars a month\n';
const JOB = [{ n: 1, text: 'List the plans', rules: ['each price is under 100 US dollars'] }];

test('after the AI\'s reading edit the per-item money link keeps its item labels: the line signs its money check', async () => {
  // the rule is contested (the look also lists it under `cannot`), so only the reading edit makes the link
  const map = { facts: [{ name: 'monthly plan prices', from: 'line 1 rule 1', shape: 'money', words: ['Basic plan', 'Pro plan'], currency: ['US dollars'] }], cannot: [{ from: 'line 1 rule 1', what: 'x' }] };
  const kept = applyPageRules(PAGE, map, JOB);
  const read = await dryReadMoney(PAGE, kept.facts);
  const b = new CheckBlock({ texts: { Plans: PAGE }, labels: ['Plans'], asks: false });
  b.fromJob(JOB);
  b.addLook(read.facts.map((k) => lookFactOf(k, 'Plans')), []);
  b.applyDelta({ edits: [{ op: 'reading', line: 1, rules: [1], fact: 'monthly plan prices', reading: { op: 'lt', value: 100 } }] });
  const close = b.reconcile();
  const facts = close.parts.flatMap((/** @type {any} */ p) => p.facts ?? []);
  const money = facts.find((/** @type {any} */ f) => f.name === 'monthly plan prices');
  assert.ok(money, 'the money fact is signed');
  assert.deepEqual(money.rule, { op: 'lt', value: 100 });
  assert.equal(Object.hasOwn(money, 'anchor'), false, 'per item: no one label');
  assert.ok(facts.some((/** @type {any} */ f) => f.name === 'monthly plan prices item'), 'the item labels are signed too');
});
