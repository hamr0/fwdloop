// borrowed-from: bareloop tests/shape-many-rules.test.js@v0.66.0 (57c735ad) (030e0b57, 8838fa8c, 7212e3c0), imports pointed at fwd's files and fixtures (test/fixtures/m22-e-many-rules/, byte-identical to the tag's); the row words are checked by their typed parts (fwd's field words are the M21 owner's); the src guard also lists src/checkrows.js (fwd-only reader, M22 piece E map).
// One shape field may carry several `~` rules (spec .claude/scratch/spec-shape-field-many-rules.md, hamr 2026-12-02 "A, and fix").
// LIVE panel session smx61zusocao9 (new-shape3, run mx61wqtq family): the shape look gave ONE field `monthly_price {quantity {unit "US dollars"}, lt 100, fromRule 1}`; rule 1 grounds the unit, rule 2 grounds `lt 100`.
// Code checked every bound against the field's ONE rule, so `lt 100` was refused and rule 2 ended Not checked. The real replies and the real input are tests/fixtures/shape-many-rules/. $0, no provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRubric, checkStep } from 'bareguard';
import { CheckBlock } from '../src/checkblock.js';
import { buildShapes } from '../src/shapebuild.js';
import { shapeItemCheck, shapeRowsOf } from '../src/shaperows.js';
import { parseMapAnswer } from '../src/pagemap.js';
import { applyPageRules } from '../src/pagerules.js';

const D = new URL('./fixtures/m22-e-many-rules/', import.meta.url);
const TEXT = readFileSync(new URL('prices.txt', D), 'utf8');
const SHAPE_RAW = JSON.parse(JSON.parse(readFileSync(new URL('shape-map.raw.json', D), 'utf8')).raw);
const PAGE_RAW = JSON.parse(readFileSync(new URL('page-map.raw.json', D), 'utf8')).raw;
const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const LINES = [{ n: 1, text: 'List each plan with its monthly price.', rules: ['each price is in US dollars', 'each price is under 100 US dollars'] }];

/** the draft path's own pieces, in authorjob's order: look facts, rows, candidates, build (told every candidate), reconcile */
function draft(/** @type {any} */ suggestion, /** @type {((c: any[]) => any[])|null} */ pickCandidates = null) {
  const parsed = /** @type {any} */ (parseMapAnswer(PAGE_RAW));
  const kept = applyPageRules(TEXT, parsed.mapping, LINES);
  const b = new CheckBlock({ texts: { prices: TEXT }, labels: ['prices'], asks: false, split: true });
  b.fromJob(LINES); b.setGuards(['changed-from-seed'], ['output/']); b.addLook(kept.facts, kept.dropped); b.reconcile();
  const left = b.shapeCandidates();
  const shapes = buildShapes({ lines: LINES, labels: ['prices'], suggestions: [suggestion], nameRules: NR, texts: { prices: TEXT }, relationOnly: left.filter((x) => /** @type {any} */ (x).relationOnly === true), candidates: pickCandidates ? pickCandidates(left) : left });
  b.setShape(shapes);
  b.reconcile();
  return { b, left, shapes };
}
const rule = (/** @type {CheckBlock} */ b, /** @type {number} */ n) => b.rows.find((r) => r.kind === 'rule' && r.rule === n);
const items = (/** @type {string[]} */ ps) => ps.map((p, i) => ({ plan: `p${i}`, monthly_price: p }));
async function verdict(/** @type {any} */ part, /** @type {any[]} */ its) {
  const rubric = createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(part, 'p1-shape')] } } });
  return (await checkStep(rubric, 's', { results: its }, { inputs: {} })).verdict;
}
const shapePart = (/** @type {CheckBlock} */ b) => b.closeView().stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []).find((/** @type {any} */ p) => p.class === 'shape');

test('REAL smx61zusocao9: rule 1 (the unit) and rule 2 (under 100) are BOTH CHECKED by monthly_price, one field signing quantity "US dollars" and lt 100', async () => {
  const { b, left, shapes } = draft(SHAPE_RAW.shapes[0]);
  assert.deepEqual(left.map((x) => x.rule), [1, 2], 'both rules are asked of the shape look');
  const f = shapes.built[1].fields.find((/** @type {any} */ x) => x.name === 'monthly_price');
  assert.deepEqual(f.bounds, { quantity: { unit: 'US dollars' }, lt: 100 });
  assert.deepEqual(f.rules, [1, 2]);
  assert.deepEqual([1, 2].map((n) => [rule(b, n)?.state, rule(b, n)?.can?.how]), [['built', 'shape'], ['built', 'shape']]);
  const part = shapePart(b);
  assert.deepEqual(part.fields.find((/** @type {any} */ x) => x.name === 'monthly_price').rules, [1, 2]);
  const rows = shapeRowsOf(b.closeView(), LINES).filter((r) => r.name === 'monthly_price');
  assert.deepEqual(rows.map((r) => [r.key, r.rule]), [['L1.~1', 1], ['L1.~2', 2]], 'each carried rule has its own CHECKED row');
  for (const r of rows) assert.ok(r.text.includes(' \u2192 monthly_price') && r.text.includes('US dollars') && r.text.includes('under 100'), `each row shows the field with ALL its bounds, after its own rule's words: ${r.text}`);
  assert.equal(await verdict(part, items(['12 US dollars a month', '29 US dollars a month', '79 US dollars a month'])), 'green');
  assert.notEqual(await verdict(part, items(['12 US dollars a month', '120 US dollars a month'])), 'green', 'over the bound');
});

test('a bound grounded in no candidate rule is still refused (lt 50: no rule says 50)', () => {
  const sug = JSON.parse(JSON.stringify(SHAPE_RAW.shapes[0]));
  sug.fields[1].bounds = { quantity: { unit: 'US dollars' }, lt: 50 };
  const { shapes } = draft(sug);
  const f = shapes.built[1].fields.find((/** @type {any} */ x) => x.name === 'monthly_price');
  assert.deepEqual(f.bounds, { quantity: { unit: 'US dollars' } });
  assert.deepEqual(f.rules, [1, 2], 'rule 2 writes the field\'s unit, so the field carries it too (spec shape-rules-both-ways); its row says what the field checks');
  assert.equal(shapes.built[1].rows.find((/** @type {any} */ x) => x.rule === 2).state, 'built');
});

test('a rule that is no candidate (a built truth check took it) is never added to a field\'s set', () => {
  const { shapes } = draft(SHAPE_RAW.shapes[0], (c) => c.filter((x) => x.rule === 1));
  const f = shapes.built[1].fields.find((/** @type {any} */ x) => x.name === 'monthly_price');
  assert.deepEqual(f.bounds, { quantity: { unit: 'US dollars' } }, 'lt 100 is grounded only in rule 2, which is no candidate');
  assert.deepEqual(f.rules, [1]);
  assert.equal(shapes.built[1].rows.find((/** @type {any} */ x) => x.rule === 2).state, 'not-checked');
});

test('two fields grounding rule 2: BOTH carry it (a rule may feed several fields, spec shape-rules-both-ways)', () => {
  const sug = { line: 1, fields: [
    { name: 'price_a', kind: 'number', required: true, bounds: { quantity: { unit: 'US dollars' }, lt: 100 }, fromRule: 1 },
    { name: 'price_b', kind: 'number', required: true, bounds: { quantity: { unit: 'US dollars' }, lt: 100 }, fromRule: 2 },
  ], extraFields: [], relations: [], itemCountFrom: [], countFromRule: null };
  const { shapes } = draft(sug);
  assert.deepEqual(['price_a', 'price_b'].map((n) => shapes.built[1].fields.find((/** @type {any} */ x) => x.name === n).rules), [[1, 2], [1, 2]]);
  assert.equal(shapes.refused.some((x) => x.helper === 'rule'), false);
});

test('guard: no reader of a shape field\'s single `rule` is left (every reader goes through fieldRulesOf, src/shaperows.js)', () => {
  const src = (/** @type {string} */ f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  const hits = [];
  for (const f of ['shapebuild.js', 'shaperows.js', 'shaperesult.js', 'rowresults.js', 'checkblock.js', 'checkrows.js']) {
    src(f).split('\n').forEach((line, i) => { if (/\b(?:f|fld|field|def|part\.fields\[\d+\])\.rule\b/.test(line) && !/fieldRulesOf = /.test(line)) hits.push(`${f}:${i + 1}`); });
  }
  assert.deepEqual(hits, []);
  assert.ok(readdirSync(new URL('../src/', import.meta.url)).includes('shaperows.js'));
});
