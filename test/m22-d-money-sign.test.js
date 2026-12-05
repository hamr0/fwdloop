// M22 piece D (F312): bareloop v0.66.0 c238269a + 5edc39ee (a money field takes a sign or unit only when the input or the person's own rule writes it)
// and e228dcb1 (one owner for "this rule has a working check": match() decides a fact rule's per-fact legality, truthRefused deleted).
// The shape answers are small copies of the shape-map answers F312's paid run saved (deepseek-flash; pages: EIA gasoline prices, netcup.de hosting), trimmed to the one field.
// The check-block fixture is bareloop's own live capture (tests/fixtures/shape-scope/live-smx5r5ppjhqqt-prices.json@v0.66.0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildShapes } from '../src/shapebuild.js';
import { CheckBlock } from '../src/checkblock.js';

const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const lines = (/** @type {string} */ rule) => [{ n: 2, text: 'List every item with its price', rules: [rule] }];
const money = (/** @type {Record<string, any>} */ bounds) => [{ line: 2, fields: [{ name: 'price', kind: 'money', required: true, bounds, fromRule: 1 }], extraFields: [], itemCountFrom: [] }];
const price = (/** @type {string} */ rule, /** @type {Record<string, any>} */ bounds, /** @type {string|null} */ text) => {
  const r = buildShapes({ lines: lines(rule), labels: ['page'], suggestions: money(bounds), nameRules: NR, ...(text === null ? {} : { texts: { page: text } }) });
  return { shape: r.built[2], field: r.built[2]?.fields.find((f) => f.name === 'price') };
};

const EIA = 'Gasoline - All Grades\n4.405\n4.290\nRegular\n4.269\n';
const NETCUP = 'Root-Server bereits ab monatlich 10,99 € (inkl. 19% MwSt.)\nvServer 7,03 €\n';

test('a-02 style: the AI says "$", the input writes no sign -> a number read from text, no currency', () => {
  const { field } = price('each price is under 5', { currency: '$', lt: 5 }, EIA);
  assert.equal(field?.kind, 'number');
  assert.deepEqual(field?.bounds, { lt: 5, fromText: true });
});

test('b-01 style: the AI adds the unit "month", the input writes the sign "€" but no "month" -> the sign stays, the unit goes', () => {
  const { field } = price('each price is under 12', { currency: '€', unit: 'month', lt: 12, decimal: ',' }, NETCUP);
  assert.equal(field?.kind, 'money');
  assert.equal(field?.bounds.currency, '€');
  assert.equal(field?.bounds.unit, undefined);
});

test('a-01 style: the AI sends a money field with no currency at all -> a built number with lt 5, the rule row is built', () => {
  const { shape, field } = price('each price is under 5', { lt: 5 }, EIA);
  assert.equal(field?.kind, 'number');
  assert.deepEqual(field?.bounds, { lt: 5, fromText: true });
  assert.equal(shape?.rows[0].state, 'built');
});

test("the person's own rule writes \"$\" -> the sign stays although the input does not write it", () => {
  const { field } = price('each price is under $5', { currency: '$', lt: 5 }, EIA);
  assert.equal(field?.kind, 'money');
  assert.equal(field?.bounds.currency, '$');
});

test('the input writes "$" -> money "$" as before; no texts given -> nothing is changed', () => {
  assert.equal(price('each price is under 5', { currency: '$', lt: 5 }, 'Basic $4\nPro $9\n').field?.bounds.currency, '$');
  assert.equal(price('each price is under 5', { currency: '$', lt: 5 }, null).field?.kind, 'money');
});

// ---- e228dcb1: one owner for the legality of a fact rule's check
const fx = JSON.parse(readFileSync(new URL('./fixtures/m22-d/live-smx5r5ppjhqqt-prices.json', import.meta.url), 'utf8'));
const row = (/** @type {CheckBlock} */ b, /** @type {string} */ key) => b.rows.find((r) => r.key === key);
function liveBlock(/** @type {any[]} */ jobLines = fx.jobLines) {
  const facts = JSON.parse(fx.pageMapRaw).facts.map((/** @type {any} */ x) => ({ line: 1, name: x.name, shape: x.shape, source: 'prices', words: x.words, unit: x.unit, lang: x.lang }));
  const b = new CheckBlock({ texts: { prices: fx.prices }, labels: ['prices'], asks: false, split: true });
  b.fromJob(jobLines);
  b.setGuards(['changed-from-seed'], ['output/']);
  b.addLook(facts, []);
  b.setShape(buildShapes({ lines: jobLines, labels: ['prices'], suggestions: JSON.parse(fx.shapeMapRaw).shapes, nameRules: NR }));
  b.applyDelta({ label: 'author', edits: [fx.authorEdit] });
  return b;
}

test('LIVE smx5r5ppjhqqt: a rule whose fact check cannot be built takes its shape field in ONE reconcile', () => {
  const b = liveBlock();
  b.reconcile();
  const r = row(b, 'L1.~2');
  assert.equal(r?.state, 'built', 'the rule is checked');
  assert.equal(r?.can?.how, 'shape');
});

test('the refusal of a fact rule is decided in match(): can.ok is not a fact check before build runs', () => {
  const b = liveBlock();
  b.match();
  const r = row(b, 'L1.~2');
  assert.equal(r?.can?.ok === true && r.can.how === 'fact', false);
});

// M23 G: the AI's count edit (fx.countEdit) is refused now; the line's own count row is code's reading of its words, so the line says it ("List 3 plans")
test('count rows are decided before rule rows in match(), whatever the row order', () => {
  const b = liveBlock(fx.jobLines.map((/** @type {any} */ l) => ({ ...l, text: 'List 3 plans with their monthly price.' })));
  const count = b.rows.find((r) => r.kind === 'count');
  assert.ok(count);
  b.rows.splice(b.rows.indexOf(count), 1);
  b.rows.push(count);
  b.reconcile();
  assert.equal(row(b, 'L1.~2')?.can?.how, 'shape');
});

test('guard: truthRefused is nowhere in src/ or bin/', () => {
  const hits = [];
  for (const d of ['../src', '../bin']) for (const f of readdirSync(new URL(`${d}/`, import.meta.url), { recursive: true })) {
    if (/\.(js|mjs)$/.test(String(f)) || String(f) === 'fwdloop') { const u = new URL(`${d}/${f}`, import.meta.url); if (readFileSync(u, 'utf8').includes('truthRefused')) hits.push(u.pathname); }
  }
  assert.deepEqual(hits, []);
});
