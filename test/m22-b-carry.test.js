// M22 piece B, the carriers: a relation the block built reaches the signed close (close.itemShape.relations), passes the declaration door, and the run's closer reds the planted item in plain words. $0, no provider.
// Fail-first: before the port close.itemShape dropped the relations, so the signed close checked nothing a relation says.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CheckBlock } from '../src/checkblock.js';
import { buildShapes } from '../src/shapebuild.js';
import { assembleFromBlock } from '../src/blockassemble.js';
import { checkListReds } from '../src/checklistsign.js';
import { closeByClass } from '../src/closers.js';
import { parseSignedText } from '../src/signed-text.js';
import { loadCatalogue } from '../src/catalogue.js';
import { WIRED_VERBS } from '../src/primitives.js';
import { validateDeclaration } from '../src/declaration.js';

const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const LINES = [{ n: 1, text: 'List every order', rules: ['the ship date is later than the order date', 'no order is listed twice'] }];
const f = (/** @type {any} */ o) => ({ required: false, bounds: {}, fromRule: null, ...o });
const SUG = { line: 1, fields: [], extraFields: [f({ name: 'order_id', kind: 'text' }), f({ name: 'order_date', kind: 'date' }), f({ name: 'ship_date', kind: 'date' })], relations: [{ fromRule: 1, kind: 'compare', field: 'ship_date', op: '>', to: 'order_date' }, { fromRule: 2, kind: 'uniqueBy', fields: ['order_id'] }] };
function assembled() {
  const b = new CheckBlock({ texts: { page: 'x' }, labels: ['page'], asks: false, split: true });
  b.fromJob(LINES); b.setGuards(['changed-from-seed'], ['output/']); b.reconcile();
  const left = b.shapeCandidates();
  b.setShape(buildShapes({ lines: LINES, labels: ['page'], suggestions: [SUG], nameRules: NR, relationOnly: left.filter((x) => /** @type {any} */ (x).relationOnly === true) }));
  b.reconcile();
  const decl = { steps: [{ goal: 'List every order', primitives: [], reads: ['page'], emits: 'a', fromLine: 1, close: { class: 'hitl' } }], guardrailClasses: {} };
  return assembleFromBlock({ declaration: decl, block: b, lines: [{ n: 1, guardrail: 'the ship date is later than the order date; no order is listed twice' }], lineSet: new Set([1]) });
}

test('the signed close carries the relations; the signed rows are the rule rows', () => {
  const out = assembled();
  const close = out.declaration.steps[0].close;
  assert.deepEqual(close.itemShape.relations.map((/** @type {any} */ r) => [r.rule, r.kind]), [[1, 'compare'], [2, 'uniqueBy']]);
  assert.deepEqual(checkListReds(out.declaration), []);
});

test('the run closer reds a planted item, in plain words that name the fields; a good list is green', async () => {
  const close = assembled().declaration.steps[0].close;
  const run = (/** @type {any[]} */ results) => closeByClass({ fromLine: 1, close }, { done: true, blocker: null, results }, { reads: {}, businessDate: '2026-12-03' });
  const bad = await run([{ order_id: 'a', order_date: '2026-11-05', ship_date: '2026-11-01' }, { order_id: 'a', order_date: '2026-11-01', ship_date: '2026-11-02' }]);
  assert.equal(bad.verdict, 'red');
  assert.deepEqual([...(bad.reds ?? [])].sort(), ['line 1: item 1: ship date is not after order date', 'line 1: item 2 has the same order id as item 1']);
  assert.equal((await run([{ order_id: 'a', order_date: '2026-11-01', ship_date: '2026-11-02' }])).verdict, 'green');
});

const signed = parseSignedText(`1. List my research items,\n   guardrail: each item has a tag,\n2. ask 30m: check it with me,\n   guardrail: nothing goes out before I accept\n3. and once I accept, write it out.\n\nArbiter guardrails (belong to no line; human-signed, tighten-only):\nguardrail: cap $0.25 per run\nguardrail: send at line 3 to file:poc/m0/out\nguardrail: source notes = page:https://example.com/notes\n`);
const cat = loadCatalogue();
test('the declaration door accepts relations in close.itemShape', () => {
  const close = assembled().declaration.steps[0].close;
  const door = (/** @type {any} */ c) => validateDeclaration({
    steps: [
      { goal: /** @type {any} */ (signed).lines[0].text, primitives: [], reads: ['notes'], emits: 'items', fromLine: 1, close: c },
      { goal: /** @type {any} */ (signed).lines[1].text, primitives: [], reads: ['items'], emits: 'accepted', fromLine: 2, close: { class: 'hitl' } },
      { goal: /** @type {any} */ (signed).lines[2].text, primitives: ['write'], reads: ['accepted'], emits: 'sent', fromLine: 3, close: { class: 'hitl' } },
    ],
    guardrailClasses: { 1: c.class, 2: 'hitl' }, unjudgeable: {}, refused: [], inputFacts: {},
  }, { arbiter: /** @type {any} */ (signed).arbiter, lines: /** @type {any} */ (signed).lines, catalogue: /** @type {any} */ (cat).primitives, wired: WIRED_VERBS, verbatimGoals: false, fitJobLine: true });
  const ok = door({ class: 'softgreen', itemShape: { ...close.itemShape, relations: [{ rule: 1, kind: 'compare', field: 'ship_date', op: '>', to: 'order_date' }] } });
  assert.deepEqual(ok.ok ? [] : ok.reds, []);
  const bad = door({ class: 'softgreen', itemShape: { ...close.itemShape, relations: [{ rule: 1, kind: 'compare', field: 'ship_date', op: '>', to: 'nowhere' }] } });
  assert.match(String(bad.ok ? '' : bad.reds.join('|')), /relation names nowhere/);
});
