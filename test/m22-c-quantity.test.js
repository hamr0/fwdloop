// borrowed-from: bareloop tests/shape-quantity.test.js@v0.66.0 (57c735ad) (b29d7011, e1072715, bc40aacf), imports pointed at fwd's files and fixture (test/fixtures/m22-d/live-smx5r5ppjhqqt-prices.json, byte-identical to the tag's); the last five tests are fwd's own (M22 piece C map assertions, the shaperows words owner, and M20 am9g's other-currency verdict on fwd's euro flights fixture)
// bareguard 0.41 `quantity` wired into shape fields (bareloop spec, Amendment 2026-12-02).
// LIVE session smx5r5ppjhqqt (job walk-shapes, run mx5r6zvm): the page writes "12 US dollars a month"; the shape look gave a money field with currency "$" (a sign the input never writes),
// code rightly dropped it, and "in US dollars" had no way to be checked. A unit written in WORDS is now a number with `quantity: {unit}`; the decimal mark is code's pick (pageDecimal), never the AI's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRubric, checkStep } from 'bareguard';
import { buildShapes } from '../src/shapebuild.js';
import { shapeFieldSentence, shapeExampleItem, shapeItemCheck } from '../src/shaperows.js';
import { shapeLookPrompt } from '../src/shapelook.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/m22-d/live-smx5r5ppjhqqt-prices.json', import.meta.url), 'utf8'));
const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const plan = { name: 'plan', kind: 'text', required: true, bounds: {}, fromRule: null };
const price = (/** @type {any} */ over) => ({ name: 'price', kind: 'number', required: true, bounds: {}, fromRule: 2, ...over });
const build = (/** @type {any[]} */ fields, /** @type {any} */ o = {}) => buildShapes({ lines: o.lines ?? fx.jobLines, labels: ['prices'], suggestions: [{ line: 1, fields, extraFields: [], itemCountFrom: [], countFromRule: null }], nameRules: NR, texts: o.texts ?? { prices: fx.prices } });
const fieldOf = (/** @type {any} */ r, /** @type {string} */ n) => r.built[1]?.fields.find((/** @type {any} */ f) => f.name === n);
/** the real bareguard verdict of the built fields on some items */
async function verdict(/** @type {any} */ r, /** @type {any[]} */ items) {
  const part = { fields: r.built[1].fields.map((/** @type {any} */ f) => ({ name: f.name, spec: { kind: f.kind, ...(f.required ? { required: true } : {}), ...f.bounds } })) };
  const rubric = createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(part, 'p1-shape')] } } });
  return (await checkStep(rubric, 's', { results: items }, { inputs: {} })).verdict;
}

test('LIVE smx5r5ppjhqqt: "under 100 US dollars" is a number with quantity "US dollars" and lt 100, no "$" invented', async () => {
  const r = build([plan, price({ bounds: { quantity: { unit: 'US dollars' }, lt: 100 } })]);
  const f = fieldOf(r, 'price');
  assert.equal(f.kind, 'number');
  assert.deepEqual(f.bounds, { quantity: { unit: 'US dollars' }, lt: 100 });
  assert.equal(r.built[1].rows.find((/** @type {any} */ x) => x.rule === 2).state, 'built');
  const items = (/** @type {string[]} */ ps) => ps.map((p, i) => ({ plan: `p${i}`, price: p }));
  assert.equal(await verdict(r, items(['12 US dollars a month', '29 US dollars a month', '79 US dollars a month'])), 'green');
  assert.notEqual(await verdict(r, items(['12 US dollars a month', '120 US dollars a month'])), 'green', 'over the bound');
  assert.notEqual(await verdict(r, items(['50 GB'])), 'green', 'the "50 GB" line is not read as a price: its unit differs');
});

test('LIVE smx5r5ppjhqqt: "each price is in US dollars" (no number bound) is a required quantity field: the unit must be there for every item', async () => {
  const lines = [{ n: 1, text: fx.jobLines[0].text, rules: ['each price is in US dollars'] }];
  const r = build([plan, price({ fromRule: 1, bounds: { quantity: { unit: 'US dollars' } } })], { lines });
  const f = fieldOf(r, 'price');
  assert.deepEqual(f.bounds, { quantity: { unit: 'US dollars' } });
  assert.equal(f.required, true);
  assert.equal(r.built[1].rows[0].state, 'built', 'the rule is checked by its unit alone (R1: the unit words are in the rule\'s own text)');
  assert.equal(await verdict(r, [{ plan: 'a', price: '12 US dollars a month' }]), 'green');
  assert.notEqual(await verdict(r, [{ plan: 'a', price: '12 euros a month' }]), 'green');
  assert.notEqual(await verdict(r, [{ plan: 'a', price: '50 GB' }]), 'green');
});

test('a unit the input does not write is dropped, never invented: the field falls back to a number read from text', () => {
  const r = build([plan, price({ bounds: { quantity: { unit: 'euros' }, lt: 100 } })]);
  assert.deepEqual(fieldOf(r, 'price').bounds, { fromText: true, lt: 100 });
});

test('a sign the input never writes stays dropped (no sign is invented); a rule with no other bound then stays Not checked', () => {
  const lines = [{ n: 1, text: fx.jobLines[0].text, rules: ['each price is in US dollars'] }];
  const r = build([plan, { name: 'price', kind: 'money', required: true, bounds: { currency: '$' }, fromRule: 1 }], { lines });
  assert.equal(fieldOf(r, 'price'), undefined);
});

test('a sign the input writes stays a money field, as before', () => {
  const r = build([plan, { name: 'price', kind: 'money', required: true, bounds: { currency: '$', lt: 100 }, fromRule: 2 }], { texts: { prices: 'Basic plan: $12\nPro plan: $29\n' } });
  assert.deepEqual(fieldOf(r, 'price').bounds, { currency: '$', lt: 100 });
  assert.equal(fieldOf(r, 'price').kind, 'money');
});

test('a money field whose unit is words the input writes becomes a number with quantity (the first written form)', () => {
  const r = build([plan, { name: 'price', kind: 'money', required: true, bounds: { currency: '$', unit: ['US dollars', 'a month'], lt: 100 }, fromRule: 2 }]);
  const f = fieldOf(r, 'price');
  assert.equal(f.kind, 'number');
  assert.deepEqual(f.bounds, { quantity: { unit: 'US dollars' }, lt: 100 });
});

test('the decimal mark is code\'s pick (pageDecimal), not the AI\'s: "15,1 kWh/100 km" with "," reads 15.1', async () => {
  const text = 'Car A: 15,1 kWh/100 km\nCar B: 17,25 kWh/100 km\n';
  const lines = [{ n: 1, text: 'List the cars', rules: ['each consumption is under 16 kWh/100 km'] }];
  const sugg = (/** @type {string} */ mark) => [{ name: 'car', kind: 'text', required: true, bounds: {}, fromRule: null }, { name: 'use', kind: 'number', required: true, bounds: { quantity: { unit: 'kWh/100 km', decimal: mark }, lt: 16 }, fromRule: 1 }];
  for (const aiMark of ['.', ',']) {
    const r = build(sugg(aiMark), { lines, texts: { prices: text } });
    assert.deepEqual(fieldOf(r, 'use').bounds, { quantity: { unit: 'kWh/100 km', decimal: ',' }, lt: 16 }, `the AI said ${aiMark}`);
    assert.equal(await verdict(r, [{ car: 'A', use: '15,1 kWh/100 km' }]), 'green');
    assert.notEqual(await verdict(r, [{ car: 'B', use: '17,25 kWh/100 km' }]), 'green');
  }
  const dot = build(sugg(','), { lines, texts: { prices: 'Car A: 15.10 kWh/100 km\nCar B: 17.25 kWh/100 km\n' } });
  assert.deepEqual(fieldOf(dot, 'use').bounds, { quantity: { unit: 'kWh/100 km' }, lt: 16 }, 'a clear dot page signs no decimal, whatever the AI said');
});

test('the card words and the example item say the unit (one table: refusalwords)', () => {
  const spec = { kind: 'number', required: true, quantity: { unit: 'US dollars' }, lt: 100 };
  assert.equal(shapeFieldSentence(spec), 'a number followed by US dollars, under 100');
  assert.deepEqual(shapeExampleItem([{ name: 'price', spec }]), { price: '99 US dollars' });
});

test('the shape look is told about quantity only when a rule left for shape names a unit the inputs write after a number', () => {
  const o = { jobLines: [{ n: 1, text: fx.jobLines[0].text, rules: ['each price is in US dollars'] }], lineNums: [1], texts: { prices: fx.prices }, left: [{ line: 1, rules: [1] }] };
  assert.match(shapeLookPrompt(o), /quantity \{"unit"/);
  assert.equal(shapeLookPrompt({ ...o, left: [] }).includes('copied exactly as the input writes it'), false, 'no rule left: no sentence');
  const none = { ...o, jobLines: [{ n: 1, text: 'List the notes', rules: ['each note has a title'] }], texts: { prices: fx.prices } };
  assert.equal(shapeLookPrompt({ ...none, left: [{ line: 1, rules: [1] }] }).includes('copied exactly as the input writes it'), false, 'a rule naming no unit: no sentence');
});

test('guard: one decimal-mark reader (pageDecimal) and one "is it written" test (isWritten); no second detector in the shape builder', () => {
  const src = (/** @type {string} */ f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  assert.match(src('pagerules.js'), /export function pageDecimal/);
  assert.match(src('shapebuild.js'), /pageDecimal\(/);
  const defs = [];
  for (const f of readdirSync(new URL('../src/', import.meta.url))) if (/\.js$/.test(f) && /function pageDecimal|const pageDecimal/.test(src(f))) defs.push(f);
  assert.deepEqual(defs, ['pagerules.js']);
  assert.equal(/,\\d\{2\}\$|\\\.\\d\{2\}\$/.test(src('shapebuild.js')), false, 'no comma-or-dot two-digit decimal test in shapebuild.js');
});

test('road order: a rule that has a built truth (page fact) check gets no quantity field (a rule is never checked by both)', async () => {
  const { CheckBlock } = await import('../src/checkblock.js');
  const page = 'Basic plan: $12 a month\nPro plan: $29 a month\nTeam plan: $79 a month\n';
  const lines = [{ n: 1, text: 'List each plan with its monthly price.', rules: ['each price is under $100'] }];
  const facts = [{ line: 1, name: 'plan price', shape: 'money', source: 'prices', words: ['Basic plan:', 'Pro plan:', 'Team plan:'], currency: ['$'] }];
  const b = new CheckBlock({ texts: { prices: page }, labels: ['prices'], asks: false, split: true });
  b.fromJob(lines);
  b.setGuards(['changed-from-seed'], ['output/']);
  b.addLook(facts, []);
  b.applyDelta({ label: 'author', edits: [{ op: 'reading', line: 1, rules: [1], fact: 'plan price', reading: { op: 'lt', value: 100 } }] });
  b.reconcile();
  const row = b.rows.find((r) => r.key === 'L1.~1');
  assert.equal(row?.can?.how, 'fact', 'the truth check took the rule');
  const stages = b.closeView().stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []);
  assert.equal(stages.some((/** @type {any} */ p) => p.class === 'shape' && p.fields.some((/** @type {any} */ f) => f.spec.quantity)), false);
});

// ---- fwd's own tests (M22 piece C map assertions) ----

test('fwd: the unit sentence is one named function of the words owner (typed code shape-field-words/quantity); the regex escape is exported there once', async () => {
  const w = await import('../src/refusalwords.js');
  assert.equal(w.quantityWordsText('US dollars'), 'a number followed by US dollars');
  assert.equal(w.quantityWordsText(['US dollars', 'USD']), 'a number followed by US dollars or USD');
  assert.equal(w.escapeRe('kWh/100 km (a.b)'), 'kWh/100 km \\(a\\.b\\)');
  assert.equal(new RegExp(w.escapeRe('a.b')).test('axb'), false);
});

test('fwd: a unit list on the field is said in full and the example item writes the first unit', () => {
  const spec = { kind: 'number', required: true, quantity: { unit: ['US dollars', 'USD'], decimal: ',' }, gt: 1 };
  assert.match(shapeFieldSentence(spec), /^a number followed by US dollars or USD/);
  assert.deepEqual(shapeExampleItem([{ name: 'p', spec }]), { p: '2 US dollars' });
});

test('fwd: the quantity sentence of the look is the tag\'s final text (bc40aacf): a unit is copied as written, never turned into a sign', async () => {
  const { QUANTITY_TEXT } = await import('../src/shapelook.js');
  assert.match(QUANTITY_TEXT, /^A number the input writes with a unit or currency in words or letters \(kg, cm, US dollars, kWh\/100 km\): kind number, bounds quantity \{"unit": the unit copied exactly as the input writes it, spaces and all\}\. Never change a written unit into a sign or another spelling:/);
  assert.match(QUANTITY_TEXT, /Use kind money only when the input itself writes a sign \(\$, €, £\) next to the number\. Example: the rule "each course is in furlongs"/);
});

test('fwd: the sentence is told for a rule that writes its unit after a number in the rule itself, and not for a rule with no unit word', () => {
  const o = (/** @type {string} */ rule) => ({ jobLines: [{ n: 1, text: 'List the courses', rules: [rule] }], lineNums: [1], texts: { c: 'Course A\nCourse B\n' }, left: [{ line: 1, rules: [1] }] });
  assert.match(shapeLookPrompt(o('each course is under 5 furlongs')), /quantity \{"unit"/);
  assert.equal(shapeLookPrompt(o('each course has a name')).includes('copied exactly as the input writes it'), false);
});

test('fwd: no other reader of a quantity spec keeps its own copy of the unit words (one owner: shapeFieldSentence)', () => {
  for (const f of readdirSync(new URL('../src/', import.meta.url))) {
    if (!/\.js$/.test(f) || f === 'refusalwords.js') continue;
    assert.equal(/a number followed by/.test(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')), false, f);
  }
});

test('M20 am9g (euro flights fixture): "under 150 US dollars" on a euro page stays Not checked by the truth check, and a quantity field the AI sends for it does not take the rule', async () => {
  const { CheckBlock } = await import('../src/checkblock.js');
  const TEXT = readFileSync(new URL('./fixtures/m16-block/flights-eur/flights-madrid-rome-eur.txt', import.meta.url), 'utf8');
  const rules = ['under 150 US dollars', 'nonstop'];
  const lines = [{ n: 2, text: 'list 3 flights from Madrid to Rome', rules }];
  const b = new CheckBlock({ texts: { flights: TEXT }, labels: ['flights'], asks: false });
  b.fromJob([{ n: 1, text: 'Read the flights page', rules: [] }, ...lines]);
  b.addLook([{ line: 2, name: 'price', shape: 'money', source: 'flights', words: ['From'], unit: ['euros'], currency: ['€'], forRule: 1, reading: { op: 'lt', value: 150 } }], []);
  b.reconcile();
  const sug = [{ line: 2, fields: [{ name: 'price', kind: 'number', required: true, bounds: { quantity: { unit: 'US dollars' }, lt: 150 }, fromRule: 1 }], extraFields: [], itemCountFrom: [] }];
  b.setShape(buildShapes({ lines, labels: ['flights'], suggestions: sug, texts: { flights: TEXT } }));
  const row = b.rows.find((r) => r.key === 'L2.~1');
  assert.equal(row?.state, 'not-checked');
  assert.notEqual(row?.can?.how, 'shape');
  assert.equal(b.shapeCandidates().some((c) => c.rule === 1), false);
  const parts = b.closeView().stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []);
  assert.equal(parts.some((/** @type {any} */ p) => p.class === 'shape' && p.fields.some((/** @type {any} */ f) => f.spec.quantity)), false);
});
