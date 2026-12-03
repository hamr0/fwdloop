// borrowed-from: bareloop tests/shape-rules-both-ways.test.js@v0.66.0 (57c735ad) (807a3b9f, 7212e3c0, 71986174, dfa769ea, c102f2a4), imports pointed at fwd's files and fixtures (test/fixtures/m22-e-both-ways/, byte-identical to the tag's).
// Shape fields and `~` rules link both ways (spec .claude/scratch/spec-shape-rules-both-ways.md, hamr 2026-12-02 "go").
// LIVE panel session smx66u9tuq0mt (job new-shape4, run mx66wori): the shape look pointed `monthly_price {quantity "US dollars", lt 100}` at rule 2 only;
// rule 1 ("each price is in US dollars") grounds that same unit but got no credit and stayed Not checked. The real replies and the real input are tests/fixtures/shape-rules-both-ways/. $0, no provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CheckBlock } from '../src/checkblock.js';
import { buildShapes } from '../src/shapebuild.js';
import { shapeRowsOf } from '../src/shaperows.js';
import { parseMapAnswer } from '../src/pagemap.js';
import { applyPageRules } from '../src/pagerules.js';

const D = new URL('./fixtures/m22-e-both-ways/', import.meta.url);
const TEXT = readFileSync(new URL('prices.txt', D), 'utf8');
const SHAPE_RAW = JSON.parse(JSON.parse(readFileSync(new URL('shape-map.raw.json', D), 'utf8')).raw);
const PAGE_RAW = JSON.parse(readFileSync(new URL('page-map.raw.json', D), 'utf8')).raw;
const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const LINES = [{ n: 1, text: 'List each plan with its monthly price.', rules: ['each price is in US dollars', 'each price is under 100 US dollars'] }];

/** the draft path's own pieces, in authorjob's order: look facts, rows, candidates, build (told every candidate), reconcile */
function draft(/** @type {any} */ suggestion, /** @type {any[]} */ lines = LINES, text = TEXT, pageRaw = PAGE_RAW) {
  const kept = applyPageRules(text, /** @type {any} */ (parseMapAnswer(pageRaw)).mapping, lines);
  const b = new CheckBlock({ texts: { prices: text }, labels: ['prices'], asks: false, split: true });
  b.fromJob(lines); b.setGuards(['changed-from-seed'], ['output/']); b.addLook(kept.facts, kept.dropped); b.reconcile();
  const left = b.shapeCandidates();
  const shapes = buildShapes({ lines, labels: ['prices'], suggestions: [suggestion], nameRules: NR, texts: { prices: text }, relationOnly: left.filter((x) => /** @type {any} */ (x).relationOnly === true), candidates: left });
  b.setShape(shapes);
  b.reconcile();
  return { b, left, shapes };
}
const rule = (/** @type {CheckBlock} */ b, /** @type {number} */ n) => b.rows.find((r) => r.kind === 'rule' && r.rule === n);

test('REAL smx66u9tuq0mt (new-shape4): ~1 AND ~2 are both CHECKED, both on monthly_price; the field carries rules [1, 2]', () => {
  const { b, shapes } = draft(SHAPE_RAW.shapes[0]);
  const f = shapes.built[1].fields.find((/** @type {any} */ x) => x.name === 'monthly_price');
  assert.deepEqual(f.rules, [1, 2]);
  assert.deepEqual([1, 2].map((n) => [rule(b, n)?.state, rule(b, n)?.can?.how]), [['built', 'shape'], ['built', 'shape']]);
  const rows = shapeRowsOf(b.closeView(), LINES).filter((r) => r.name === 'monthly_price');
  assert.deepEqual(rows.map((r) => r.key), ['L1.~1', 'L1.~2']);
});

const MPLENS = [{ n: 1, text: 'Give each camera with its sensor and lens.', rules: ['12 MP and 33 mm'] }];
const MPTEXT = 'Camera A: 12 MP, 33 mm\nCamera B: 12 MP, 33 mm\n';
const MPPAGE = JSON.stringify({ facts: [], cannot: [] });
const MPSUG = { line: 1, fields: [
  { name: 'megapixels', kind: 'number', required: true, bounds: { quantity: { unit: 'MP' }, eq: 12 }, fromRule: 1 },
  { name: 'lens_mm', kind: 'number', required: true, bounds: { quantity: { unit: 'mm' } }, fromRule: 1 },
], extraFields: [], relations: [], itemCountFrom: [], countFromRule: null };

test('one rule ("12 MP and 33 mm") with two AI fields pointing at it: BOTH fields stand, ONE row ~1 names both, dropping ~1 removes both', () => {
  const { b, shapes } = draft(MPSUG, MPLENS, MPTEXT, MPPAGE);
  const fs = shapes.built[1].fields.filter((/** @type {any} */ x) => x.by === 'you');
  assert.deepEqual(fs.map((/** @type {any} */ x) => [x.name, x.rules]), [['megapixels', [1]], ['lens_mm', [1]]]);
  const rows = shapeRowsOf(b.closeView(), MPLENS);
  assert.deepEqual(rows.map((r) => r.key), ['L1.~1'], 'one row per rule, no duplicate key');
  assert.ok(rows[0].text.includes('megapixels') && rows[0].text.includes('lens_mm'), rows[0].text);
  b.shapeDrops.rules.add('1:1'); b.reconcile();
  assert.equal(rule(b, 1)?.state === 'built', false, 'a dropped rule is not checked');
  const left = b.closeView().stages.flatMap((/** @type {any} */ st) => st.params?.parts ?? []).filter((/** @type {any} */ p) => p.class === 'shape').flatMap((/** @type {any} */ p) => p.fields.map((/** @type {any} */ f) => f.name));
  assert.deepEqual(left.filter((n) => n === 'megapixels' || n === 'lens_mm'), [], 'dropping the rule takes it out of BOTH fields');
});

test('a rule sharing no bound words with a field is NOT carried by it', () => {
  const lines = [{ n: 1, text: 'List each plan with its monthly price.', rules: ['each price is in US dollars', 'each plan name is short'] }];
  const sug = JSON.parse(JSON.stringify(SHAPE_RAW.shapes[0]));
  sug.fields[1].fromRule = 1; sug.fields[1].bounds = { quantity: { unit: 'US dollars' } };
  const { shapes } = draft(sug, lines, TEXT, MPPAGE);
  const f = shapes.built[1].fields.find((/** @type {any} */ x) => x.name === 'monthly_price');
  assert.equal(f.rules.includes(2), false);
});

test('REAL new-shape4: a field two rules carry shows each rule row with its own words in quotes, an arrow, then the field text; a one-rule field is unchanged', () => {
  const { b } = draft(SHAPE_RAW.shapes[0]);
  const rows = shapeRowsOf(b.closeView(), LINES).filter((r) => r.name === 'monthly_price');
  const field = 'monthly_price · a number followed by US dollars, under 100';
  assert.deepEqual(rows.map((r) => r.text), [`"each price is in US dollars" → ${field}`, `"each price is under 100 US dollars" → ${field}`]);
  assert.notEqual(rows[0].text, rows[1].text);
  const one = draft(MPSUG, MPLENS, MPTEXT, MPPAGE);
  const r1 = shapeRowsOf(one.b.closeView(), MPLENS);
  assert.equal(r1[0].text.includes('→'), false, r1[0].text);
  assert.ok(r1[0].text.startsWith('megapixels · '), r1[0].text);
});
