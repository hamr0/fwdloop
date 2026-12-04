// M22 piece E (docs/wiki/the-module-ladder.md, M22 item E and amendment 2): fwd's own assertions beside the copied loop tests (test/m22-e-many-rules.test.js, test/m22-e-both-ways.test.js).
// A shape field carries several `~` rules; each rule keeps its own row (amendment 2); a one-rule field and an old signed plan read as before; the `final` rule of M20 am9g never feeds a field. $0, no provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRubric, checkStep } from 'bareguard';
import { CheckBlock } from '../src/checkblock.js';
import { buildShapes } from '../src/shapebuild.js';
import * as SR from '../src/shaperows.js';
import { rowResultsOf } from '../src/rowresults.js';
import { cardOfPlan } from '../src/checkrows.js';
import { parseMapAnswer } from '../src/pagemap.js';
import { applyPageRules } from '../src/pagerules.js';
import { parseSignedText } from '../src/signed-text.js';

const D = new URL('./fixtures/m22-e-many-rules/', import.meta.url);
const TEXT = readFileSync(new URL('prices.txt', D), 'utf8');
const SHAPE_RAW = JSON.parse(JSON.parse(readFileSync(new URL('shape-map.raw.json', D), 'utf8')).raw);
const PAGE_RAW = JSON.parse(readFileSync(new URL('page-map.raw.json', D), 'utf8')).raw;
const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const RULE1 = 'each price is in US dollars';
const RULE2 = 'each price is under 100 US dollars';
const LINES = [{ n: 1, text: 'List each plan with its monthly price.', rules: [RULE1, RULE2] }];

function draft(drops = []) {
  const kept = applyPageRules(TEXT, /** @type {any} */ (parseMapAnswer(PAGE_RAW)).mapping, LINES);
  const b = new CheckBlock({ texts: { prices: TEXT }, labels: ['prices'], asks: false, split: true });
  b.fromJob(LINES); b.setGuards(['changed-from-seed'], ['output/']); b.addLook(kept.facts, kept.dropped); b.reconcile();
  const left = b.shapeCandidates();
  const shapes = buildShapes({ lines: LINES, labels: ['prices'], suggestions: [SHAPE_RAW.shapes[0]], nameRules: NR, texts: { prices: TEXT }, relationOnly: left.filter((x) => /** @type {any} */ (x).relationOnly === true), candidates: left });
  b.setShape(shapes); b.reconcile();
  for (const d of drops) b.shapeDrops.rules.add(d);
  if (drops.length) b.reconcile();
  return { b, shapes };
}
const partOf = (/** @type {CheckBlock} */ b) => b.closeView().stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []).find((/** @type {any} */ p) => p.class === 'shape');
const fieldOf = (/** @type {any} */ part, n = 'monthly_price') => part?.fields.find((/** @type {any} */ f) => f.name === n);
const spec = { kind: 'number', required: true };
const reds = (/** @type {any[]} */ fields) => { /** @type {string[]} */ const out = []; SR.shapeShapeReds({ class: 'shape', fields }, 'p', (_c, path) => out.push(path)); return out; };

test('e: a field two rules carry signs `rules [1, 2]` and no `rule`; a one-rule field signs `rule` and no `rules`, as before', () => {
  const part = partOf(draft().b);
  assert.deepEqual(fieldOf(part).rules, [1, 2]);
  assert.equal(Object.hasOwn(fieldOf(part), 'rule'), false);
  assert.equal(Object.hasOwn(fieldOf(part, 'plan'), 'rules'), false);
  const one = SR.buildShapePart({ text: 'x', fields: [{ name: 'a', spec, rule: 1, by: 'you' }] });
  assert.equal(one.fields[0].rule, 1);
  assert.equal(Object.hasOwn(one.fields[0], 'rules'), false);
  const two = SR.buildShapePart({ text: 'x', fields: [{ name: 'a', spec, rules: [1, 2], by: 'you' }] });
  assert.deepEqual([two.fields[0].rules, Object.hasOwn(two.fields[0], 'rule')], [[1, 2], false]);
});

test('e: the validator takes `rules` of two or more whole numbers and refuses `rules [1]`, `rules` beside `rule`, and `rel` with `rules`', () => {
  assert.deepEqual(reds([{ name: 'a', spec, rules: [1, 2] }]), []);
  assert.deepEqual(reds([{ name: 'a', spec, rule: 1 }]), []);
  assert.deepEqual(reds([{ name: 'a', spec, rules: [1] }]), ['p.fields[0].rules']);
  assert.deepEqual(reds([{ name: 'a', spec, rule: 1, rules: [1, 2] }]), ['p.fields[0].rules']);
  assert.deepEqual(reds([{ name: 'a', spec, rules: [1, 2.5] }]), ['p.fields[0].rules']);
  assert.deepEqual(reds([{ name: 'a', spec, rel: true, rules: [1, 2] }]), ['p.fields[0].rel']);
});

test('j: the signed two-rule field still passes bareguard createRubric (the rules key is not part of the spec)', () => {
  const part = partOf(draft().b);
  assert.deepEqual(fieldOf(part).rules, [1, 2]);
  assert.deepEqual(reds(part.fields), []);
  assert.doesNotThrow(() => createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [SR.shapeItemCheck(part, 'p1-shape')] } } }));
});

test('g: a red item on a field two rules carry is owned by BOTH rule rows; a green list fails none', async () => {
  const { b } = draft();
  const close = b.closeView();
  const st = close.stages.find((/** @type {any} */ s) => (s.params?.parts ?? []).some((/** @type {any} */ p) => p.class === 'shape'));
  const part = partOf(b);
  const rubric = createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [SR.shapeItemCheck(part, 'p1-shape')] } } });
  const grade = async (/** @type {string[]} */ ps) => {
    const res = await checkStep(rubric, 's', { results: ps.map((p, i) => ({ plan: `p${i}`, monthly_price: p })) }, { inputs: {} });
    const rawGaps = (/** @type {any} */ (res).full?.gaps ?? res.gaps ?? []).filter((/** @type {any} */ g) => g.check === 'itemShape');
    return rowResultsOf(close.list, st.params, { verdict: res.verdict, rawGaps }).rows.filter((r) => r.result === 'failed').map((r) => r.key).sort();
  };
  assert.deepEqual(await grade(['12 US dollars a month', '120 US dollars a month']), ['L1.~1', 'L1.~2']);
  assert.deepEqual(await grade(['12 US dollars a month']), []);
});

test('h: dropping rule 2 leaves the field carrying rule 1; dropping both removes the field', () => {
  const f = fieldOf(partOf(draft(['1:2']).b));
  assert.deepEqual(SR.fieldRulesOf(f), [1]);
  assert.equal(f.rule, 1, 'one rule left: signed as `rule`, as a one-rule field is');
  assert.equal(fieldOf(partOf(draft(['1:1', '1:2']).b)), undefined);
});

test('am2: each rule that feeds the one field keeps its own row, naming its own words and no other rule\'s', () => {
  const rows = SR.shapeRowsOf(draft().b.closeView(), LINES).filter((r) => r.name === 'monthly_price');
  assert.deepEqual(rows.map((r) => [r.key, r.rule, r.by]), [['L1.~1', 1, 'you'], ['L1.~2', 2, 'you']]);
  assert.ok(rows[0].text.startsWith(`"${RULE1}" → `), rows[0].text);
  assert.ok(rows[1].text.startsWith(`"${RULE2}" → `), rows[1].text);
  assert.equal(rows[0].text.includes(RULE2), false);
  assert.equal(rows[1].text.includes(RULE1), false);
  assert.deepEqual(rows.map((r) => r.name), ['monthly_price', 'monthly_price']);
});

test('i: an old signed plan (fields carry `rule`, no `rules`) reads as before: fieldRulesOf gives [rule], one row per field keyed by its rule, text without quote or arrow', () => {
  const fx = new URL('./fixtures/m19-card/', import.meta.url);
  const declaration = JSON.parse(readFileSync(new URL('shape.declaration.json', fx), 'utf8'));
  const lines = /** @type {any} */ (parseSignedText(readFileSync(new URL('shape.prose.txt', fx), 'utf8'))).lines;
  const fields = declaration.steps.find((/** @type {any} */ s) => s.fromLine === 2).close.itemShape.fields;
  assert.deepEqual(fields.map((/** @type {any} */ f) => /** @type {any} */ (SR).fieldRulesOf?.(f)), [[1], [2], [3]]);
  const rows = cardOfPlan({ declaration, lines }).rows.filter((r) => r.line === 2 && /^L2\.~\d$/.test(r.key));
  assert.deepEqual(rows.map((r) => r.key), ['L2.~1', 'L2.~2', 'L2.~3']);
  for (const r of rows) assert.equal(/^"|→/.test(r.text), false, r.text);
});

test('checkrows: a field two rules carry gives each of its rules a field row on the card, never a count row', () => {
  const fx = new URL('./fixtures/m19-card/', import.meta.url);
  const declaration = JSON.parse(readFileSync(new URL('shape.declaration.json', fx), 'utf8'));
  const lines = /** @type {any} */ (parseSignedText(readFileSync(new URL('shape.prose.txt', fx), 'utf8'))).lines;
  const shape = declaration.steps.find((/** @type {any} */ s) => s.fromLine === 2).close.itemShape;
  shape.fields = [{ name: 'title', spec: shape.fields[0].spec, rules: [1, 2] }, shape.fields[2]];
  shape.maxItems = 5;
  const rows = cardOfPlan({ declaration, lines }).rows.filter((r) => r.line === 2 && (r.key === 'L2.~1' || r.key === 'L2.~2'));
  assert.deepEqual(rows.map((r) => r.key), ['L2.~1', 'L2.~2']);
  for (const r of rows) assert.ok(r.text.startsWith('"') && r.text.includes('title'), r.text);
  assert.equal(rows.some((r) => r.text === /** @type {any} */ (SR).shapeCountWords(shape)), false);
});

test('M20 am9g: the `final` (other-currency) rule never feeds a field, even when the AI points the field at a sibling rule', () => {
  const FLIGHTS = readFileSync(new URL('./fixtures/m16-block/flights-eur/flights-madrid-rome-eur.txt', import.meta.url), 'utf8');
  const lines = [{ n: 2, text: 'list 3 flights from Madrid to Rome', rules: ['under 150 US dollars', 'nonstop'] }];
  const b = new CheckBlock({ texts: { flights: FLIGHTS }, labels: ['flights'], asks: false });
  b.fromJob([{ n: 1, text: 'Read the flights page', rules: [] }, ...lines]);
  b.addLook([{ line: 2, name: 'price', shape: 'money', source: 'flights', words: ['From'], unit: ['euros'], currency: ['€'], forRule: 1, reading: { op: 'lt', value: 150 } }], []);
  b.reconcile();
  const cands = b.shapeCandidates();
  assert.equal(cands.some((c) => c.rule === 1), false);
  const sug = [{ line: 2, fields: [{ name: 'price', kind: 'number', required: true, bounds: { quantity: { unit: 'US dollars' }, lt: 150 }, fromRule: 2 }], extraFields: [], itemCountFrom: [] }];
  b.setShape(buildShapes({ lines, labels: ['flights'], suggestions: sug, texts: { flights: FLIGHTS }, candidates: cands }));
  const row = b.rows.find((r) => r.key === 'L2.~1');
  assert.equal(row?.state, 'not-checked');
  const parts = b.closeView().stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []).filter((/** @type {any} */ p) => p.class === 'shape');
  for (const f of parts.flatMap((/** @type {any} */ p) => p.fields)) assert.equal([f.rule, ...(f.rules ?? [])].includes(1), false, JSON.stringify(f));
});
