// borrowed-from: bareloop tests/per-item-labels.test.js@v0.66.0 (57c735ad), imports pointed at fwd's files; the grader is fwd's own `checkCited` (the one reader the run uses), not bareloop's runStage. Fixtures in test/fixtures/m22-f-per-item/ (copied from the tag).
// M22 piece F (docs/wiki/the-module-ladder.md, M22 item F): a page that labels each item on its own line ("Basic plan:", "Pro plan:", "Team plan:") reads each plan's price by the money form on that item's quote,
// with no one label signed. A shared label ("From") or a lone labelled line is unchanged. Real applyPageRules, real dry read, real CheckBlock, real bareguard grading; only the page-word map (the AI's answer) is written here.
// Beside the copied tests: fwd's own typed assertions (the look fact's `itemLabels`, the signed sibling item fact, the row state with and without `itemLabels`) and M20 am9g (a label-less link never beats the other-currency verdict).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPageRules } from '../src/pagerules.js';
import { dryReadMoney } from '../src/pagedry.js';
import { lookFactOf } from '../src/pagelook.js';
import { CheckBlock } from '../src/checkblock.js';
import { checkCited, FACT_PART_FIELDS } from '../src/citedcheck.js';

const textOf = (/** @type {string} */ n) => readFileSync(new URL(`./fixtures/m22-f-per-item/${n}`, import.meta.url), 'utf8');
const jobOf = (/** @type {string} */ sign) => [{ n: 1, text: 'List the 3 plans with their prices', rules: [`each price is under ${sign}100`] }];
const JOB = jobOf('$');
const WORDS = ['Basic plan:', 'Pro plan:', 'Team plan:'];

/** the AI's page-word map -> the look fact -> the close's parts, through the real seams */
async function closeFor(/** @type {string} */ file, /** @type {string[]} */ words, /** @type {string} */ sign) {
  const text = textOf(file);
  const map = { facts: [{ name: 'price', from: 'rule 1', shape: 'money', words, currency: [sign], reading: { op: 'lt', value: 100 } }] };
  const kept = applyPageRules(text, map, jobOf(sign));
  const read = await dryReadMoney(text, kept.facts);
  const b = new CheckBlock({ texts: { Plans: text }, labels: ['Plans'], asks: false });
  b.fromJob(jobOf(sign));
  const look = read.facts.map((k) => lookFactOf(k, 'Plans'));
  b.addLook(look, []);
  const close = b.reconcile();
  return { kept, read, look, b, close };
}

async function grade(/** @type {string} */ file, /** @type {any} */ close, /** @type {any[]} */ results) {
  const part = close.parts.find((/** @type {any} */ p) => p.class === 'fact');
  assert.ok(part, 'the close has a fact part to check');
  // the part the run checks is the close's part cut to the fields a fact part owns (the close also carries its text and rule numbers)
  const own = Object.fromEntries(Object.entries(part).filter(([k]) => FACT_PART_FIELDS.includes(k)));
  return checkCited({ part: own, text: textOf(file), results });
}

for (const [file, sign] of [['plans-usd.txt', '$'], ['plans-eur.txt', '€']]) {
  test(`per-item labels (${sign}): the price rule is a truth fact with no anchor; the right answer is green, wrong ones red`, async () => {
    const { kept, b, close } = await closeFor(file, WORDS, sign);
    assert.equal(kept.facts.length, 1, 'the price fact is signed, not dropped for no label');
    assert.deepEqual(kept.facts[0].words, [], 'no one label is signed');
    const fact = close.parts.flatMap((/** @type {any} */ p) => p.facts ?? []).find((/** @type {any} */ f) => f.name === 'price');
    assert.ok(fact, 'the close carries the price fact');
    assert.equal(Object.hasOwn(fact, 'anchor'), false, 'no anchor key');
    assert.deepEqual(fact.rule, { op: 'lt', value: 100 });
    assert.equal(b.rows.find((r) => r.kind === 'rule' && r.line === 1)?.state, 'built', 'the price rule is checked');
    const f = (/** @type {number} */ n) => `${sign}${n}`;
    const q = (/** @type {string} */ name, /** @type {number} */ n) => `${name}: ${f(n)} a month`;
    // the worker writes the plain number as the value and copies the item's own line as the quote
    const good = [['Basic plan', 12], ['Pro plan', 29], ['Team plan', 79]].map(([nm, n]) => ({ quote: q(String(nm), Number(n)), values: { price: String(n) } }));
    assert.equal((await grade(file, close, good)).verdict, 'green');
    const big = [good[0], good[1], { quote: q('Team plan', 129), values: { price: '129' } }];
    const over = await grade(file.replace('.txt', '-over.txt'), close, big); // the same plan priced at 129 on the page itself
    assert.equal(over.verdict, 'red', 'a value over the limit');
    assert.match(over.gapLines.join('\n'), /result 3, fact "price"/);
    const wrong = [good[0], { quote: good[1].quote, values: { price: '12' } }, good[2]];
    assert.equal((await grade(file, close, wrong)).verdict, 'red', 'the value of another plan');
    const nosign = [good[0], good[1], { quote: 'Team plan: 79 a month', values: { price: '79' } }];
    assert.equal((await grade(file, close, nosign)).verdict, 'red', 'a quote with no currency sign');
    const euros = [good[0], good[1], { quote: 'Team plan: 79 euros a month', values: { price: '79' } }];
    assert.equal((await grade(file, close, euros)).verdict, 'red', 'a quote with words for a currency the page does not write');
  });
}

test('unchanged: a label that repeats on every item ("From") keeps its anchor', () => {
  const text = 'Flights\n\nMadrid to Rome From €89 round trip\n\nMadrid to Rome From €120 round trip\n';
  const r = applyPageRules(text, { facts: [{ name: 'price', from: 'rule 1', shape: 'money', words: ['From'], currency: ['€'] }] }, JOB);
  assert.deepEqual(r.facts[0].words, ['From']);
});

test('unchanged: one labelled line keeps its label', () => {
  const r = applyPageRules(textOf('plans-usd.txt'), { facts: [{ name: 'price', from: 'rule 1', shape: 'money', words: ['Basic plan:'], currency: ['$'] }] }, JOB);
  assert.deepEqual(r.facts[0].words, ['Basic plan:']);
});

// bareloop's self-review 2026-12-02 (fix ledger 1 and 2): a label-less money fact is made ONLY by the per-item loop, which keeps the item labels (`itemLabels`) and only when every price on the page sits on an item line.
test('a label-less money fact from the look alone (no item labels) is Not checked, never a check that reads every amount on the page', async () => {
  const text = textOf('total-and-fees.txt');
  const job = [{ n: 1, text: 'Give the flight price', rules: ['price is under $100'] }];
  const map = { facts: [{ name: 'price', from: 'rule 1', shape: 'money', words: [], currency: ['$'], reading: { op: 'lt', value: 100 } }] };
  const kept = applyPageRules(text, map, job);
  const read = await dryReadMoney(text, kept.facts);
  const b = new CheckBlock({ texts: { Page: text }, labels: ['Page'], asks: false });
  b.fromJob(job);
  b.addLook(read.facts.map((k) => lookFactOf(k, 'Page')), []);
  b.reconcile();
  assert.notEqual(b.rows.find((r) => r.kind === 'rule' && r.line === 1)?.state, 'built', 'the rule must not be checked by a fact that reads Baggage fee $30 as the price');
});

test('per-item labels: a price on a line with none of the labels stops the per-item reading (the label list stays as before)', () => {
  const map = { facts: [{ name: 'price', from: 'rule 1', shape: 'money', words: WORDS, currency: ['$'] }] };
  const kept = applyPageRules(textOf('plans-stray-amount.txt'), map, JOB);
  assert.equal(kept.facts[0]?.itemLabels, undefined, 'no per-item reading: the $5000 line is not a plan');
  assert.ok(kept.facts[0]?.words.length > 0, 'a label stays signed');
});

test('per-item labels: the fact keeps the item labels, and a quote with no item label (a bare "$12 a month") is red', async () => {
  const { kept, close } = await closeFor('plans-usd.txt', WORDS, '$');
  assert.deepEqual(kept.facts[0].itemLabels, WORDS);
  const bare = [{ quote: '$12 a month', values: { price: '12' } }, { quote: 'Pro plan: $29 a month', values: { price: '29' } }, { quote: 'Team plan: $79 a month', values: { price: '79' } }];
  assert.equal((await grade('plans-usd.txt', close, bare)).verdict, 'red');
});

// ---- fwd's own typed assertions (each fails on the pre-F tree: the dry read drops the label-less fact, the look fact drops `itemLabels`, the link is filtered out, the sibling fact is never written) ----
test('F map 0: the dry read reads a label-less money fact by its sign on each item line (bareloop ae6428e8, F249), and a label-less fact whose sign sits on no line is still dropped', async () => {
  const text = textOf('plans-usd.txt');
  const kept = applyPageRules(text, { facts: [{ name: 'price', from: 'rule 1', shape: 'money', words: WORDS, currency: ['$'], reading: { op: 'lt', value: 100 } }] }, JOB);
  assert.deepEqual(kept.facts[0].words, []);
  const read = await dryReadMoney(text, kept.facts);
  assert.equal(read.facts.length, 1);
  assert.deepEqual(read.dropped, []);
  assert.equal(read.reads.price, 3);
  const none = await dryReadMoney('Pricing\n\nBasic plan: 12 a month\n', [{ line: 1, name: 'price', shape: 'money', from: '', words: [], currency: ['$'] }]);
  assert.equal(none.facts.length, 0);
  assert.deepEqual(none.dropped.map((d) => d.reason), ['reads-no-result']);
});

test('F map 1: the look fact carries the item labels the kept fact has (lookFactOf), and only a kept fact that has them', async () => {
  const { kept, look } = await closeFor('plans-usd.txt', WORDS, '$');
  assert.deepEqual(look[0].itemLabels, WORDS);
  assert.deepEqual(look[0].itemLabels, kept.facts[0].itemLabels);
  assert.equal(Object.hasOwn(lookFactOf({ line: 1, name: 'price', shape: 'money', from: '', words: ['From'], currency: ['€'] }, 'Plans'), 'itemLabels'), false);
});

test('F map 2: the signed close holds the price fact with no anchor and ONE sibling "price item" phrase fact, any of the three labels with the edge punctuation stripped', async () => {
  const { close } = await closeFor('plans-usd.txt', WORDS, '$');
  const facts = close.parts.flatMap((/** @type {any} */ p) => p.facts ?? []);
  const item = facts.filter((/** @type {any} */ f) => f.name === 'price item');
  assert.equal(item.length, 1);
  assert.equal(item[0].shape, 'phrase');
  assert.deepEqual(item[0].anyOf, ['Basic plan', 'Pro plan', 'Team plan']);
  assert.equal(Object.hasOwn(item[0], 'anchor'), false);
  assert.equal(facts.filter((/** @type {any} */ f) => f.name === 'price').length, 1);
  assert.equal(facts.length, 2, 'no other fact is added');
});

test('F map 3: rule 1 is built only WITH item labels; the same label-less fact without them is not built and writes no fact', async () => {
  const text = textOf('plans-usd.txt');
  const make = (/** @type {any} */ extra) => {
    const b = new CheckBlock({ texts: { Plans: text }, labels: ['Plans'], asks: false });
    b.fromJob(JOB);
    b.addLook([{ line: 1, name: 'price', shape: 'money', source: 'Plans', words: [], currency: ['$'], forRule: 1, reading: { op: 'lt', value: 100 }, ...extra }], []);
    const close = b.reconcile();
    return { state: b.rows.find((r) => r.kind === 'rule' && r.line === 1)?.state, facts: close.parts.flatMap((/** @type {any} */ p) => p.facts ?? []) };
  };
  const with3 = make({ itemLabels: WORDS });
  assert.equal(with3.state, 'built');
  assert.equal(with3.facts.some((/** @type {any} */ f) => f.name === 'price'), true);
  const none = make({});
  assert.notEqual(none.state, 'built');
  assert.equal(none.facts.some((/** @type {any} */ f) => f.name === 'price'), false);
  const one = make({ itemLabels: ['Basic plan:'] });
  assert.notEqual(one.state, 'built', 'one item label is a lone label, not a per-item reading');
});

test('M20 am9g (euro flights fixture): a label-less link with item labels (words the page holds, so the sibling fact is legal) and a "$" bound on a euro page stays Not checked; the other-currency verdict wins', () => {
  const text = readFileSync(new URL('./fixtures/m16-block/flights-eur/flights-madrid-rome-eur.txt', import.meta.url), 'utf8');
  const b = new CheckBlock({ texts: { flights: text }, labels: ['flights'], asks: false });
  b.fromJob([{ n: 1, text: 'Read the flights page', rules: [] }, { n: 2, text: 'list 3 flights from Madrid to Rome', rules: ['under $150'] }]);
  b.addLook([{ line: 2, name: 'price', shape: 'money', source: 'flights', words: [], itemLabels: ['Iberia', 'Nonstop'], unit: ['euros'], currency: ['€'], forRule: 1, reading: { op: 'lt', value: 150 } }], []);
  const close = b.reconcile();
  const row = b.rows.find((r) => r.kind === 'rule' && r.line === 2);
  assert.notEqual(row?.state, 'built');
  assert.equal(close.parts.flatMap((/** @type {any} */ p) => p.facts ?? []).some((/** @type {any} */ f) => f.name === 'price' || f.name === 'price item'), false);
});
