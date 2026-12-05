// borrowed-from: bareloop tests/list-n-count.test.js@v0.67.0 (ee2bf367) (73eff9ba) -- bodies as the tag has them. Named ports: jobLineCount lives in fwd's src/blockpick.js (the tag's checkpick.js);
// the fact part is graded by fwd's checkCited (src/citedcheck.js; the tag's gradeStep is not in fwd); fwd's renderCard draws no words (the plan reader does), so the card words are asserted on the signed fact part's countSentence and on shapeDefaultWords. M23 piece G. $0, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRubric, checkStep } from 'bareguard';
import * as CP from '../src/blockpick.js';
import * as CB from '../src/checkblock.js';
import { buildShapes } from '../src/shapebuild.js';
import { shapeItemCheck } from '../src/shaperows.js';
import { checkCited, countSentence } from '../src/citedcheck.js';
import { REASON } from '../src/reasons.js';
import { shapeDefaultWords } from '../src/shaperows.js';

// read at call time, so a missing owner is one red test, not a failed import
const jobLineCount = (/** @type {any[]} */ ...a) => /** @type {any} */ (CP).jobLineCount(...a);

const HAZARDS = /** @type {[string, {min: number, max?: number}|null][]} */ ([
  ['List 3 flights under 200 dollars', { min: 1 }], ['List 3-day trips', null], ['List the top 10 hotels', { min: 1 }],
  ['List 3 to 5 stays', null], ['List 2 plans and 3 add-ons', null], ['List each plan', null],
  ['List every item, one entry each', null], ['one per ticket', null], ['List one plan', null], ['List two plans', { min: 1 }],
  ['List exactly 3 flights', { min: 3, max: 3 }], ['List at least 3 flights', { min: 3 }], ['List up to 5 stays', { min: 1, max: 5 }],
  ['List fewer than 4 stays', { min: 1, max: 3 }], ['List three flights', { min: 1 }],
]);
test('the hazard table: every line reads the count the frozen POC expected (bare number = at least 1, no maximum)', () => {
  for (const [line, want] of HAZARDS) assert.deepEqual(jobLineCount(line), want, line);
});

test('the lines of the real archived runs read as the POC hand-read them', () => {
  for (const line of ['List 3 flights from Boston to Chicago', 'Find the last 3 releases with their version and date', 'List 3 stays in Porto', 'lis 3 flights']) assert.deepEqual(jobLineCount(line), { min: 1 }, line);
  for (const line of ['List each plan with its monthly price.', 'List every order with its order id, order date, ship date, status and refund amount.', 'State whether the ticket is open or closed, as written']) assert.equal(jobLineCount(line), null, line);
});

// Named port: fwd's card draws no words in renderCard (the plan reader writes them). The fact road's words are countSentence (below, "at least 1 result"); the shape road's `[default]` row is shapeDefaultWords,
// which now says the tag's "at least N items" (the tag's countWords has no consumer in fwd and is not copied).
test('the shape road says the count in plain words: exactly N, at least N; a count with a maximum draws no [default] row', () => {
  assert.equal(shapeDefaultWords({ min: 3, max: 3 }), 'the answer lists exactly 3 items');
  assert.equal(shapeDefaultWords({ min: 1 }), 'the answer lists at least 1 item');
  assert.equal(shapeDefaultWords({ min: 3 }), 'the answer lists at least 3 items');
  assert.equal(shapeDefaultWords({ min: 1, max: 3 }), null);
});

// ---- a line with a fact part: the count is the fact part's `count` ----
const PAGE = 'Flights\nBoston Logan International Airport\nFrom $389 US dollars\nBoston Logan International Airport\nFrom $412 US dollars\nBoston Logan International Airport\nFrom $450 US dollars\n';
const QUOTE = 'Boston Logan International Airport\nFrom $389 US dollars';
function factBlock(/** @type {string} */ text) {
  const b = new CB.CheckBlock({ texts: { flights: PAGE }, labels: ['flights'], asks: false });
  b.fromJob([{ n: 1, text, rules: [] }]);
  b.addLook([{ line: 1, name: 'airport', shape: 'phrase', source: 'flights', words: ['Boston Logan International Airport'] }], []);
  // the AI suggests "exactly 3": it is not used
  b.applyDelta({ edits: [{ op: 'add', kind: 'count', line: 1, min: 3, max: 3 }] });
  const close = b.reconcile();
  return { b, close };
}
async function gradeFacts(/** @type {{close: any}} */ x, /** @type {number} */ n) {
  const { text: _t, class: _c, rules: _r, ...part } = x.close.parts.find((/** @type {any} */ p) => p.class === 'fact'); // the signed `close.cited` carries the part without the plan's text / class / rules
  return checkCited({ part, text: PAGE, results: Array.from({ length: n }, () => ({ quote: QUOTE, values: {} })) });
}

test('"List 3 flights" (a fact line): the signed count is at least 1, whatever the AI suggested; 2 results pass, 5 pass, 0 fail', async () => {
  const x = factBlock('List 3 flights');
  const part = x.close.parts.find((/** @type {any} */ p) => p.class === 'fact');
  assert.deepEqual(part.count, { min: 1 });
  const row = x.b.rows.find((r) => r.kind === 'count');
  assert.deepEqual([row?.by, row?.state, row?.min, row?.max], ['default', 'built', 1, undefined]);
  assert.equal(countSentence(part), 'fact \u00b7 results \u2014 at least 1 result, each quoted from "flights"');
  assert.equal((await gradeFacts(x, 2)).verdict, 'green');
  assert.equal((await gradeFacts(x, 5)).verdict, 'green');
  const none = await gradeFacts(x, 0);
  assert.equal(none.verdict, 'red');
  assert.match(none.gapLines.join('\n'), /at least 1/);
});

test('the AI\'s own count is refused whatever its numbers; a line that says no number has no count row', () => {
  const x = factBlock('List 3 flights');
  assert.equal(x.b.rows.filter((r) => r.kind === 'count').length, 1);
  const y = factBlock('List each flight');
  assert.equal(y.b.rows.filter((r) => r.kind === 'count').length, 0);
  assert.equal(y.close.parts.find((/** @type {any} */ p) => p.class === 'fact').count, undefined);
});

test('"exactly 3 flights" is 3 to 3: 2 results fail, 3 pass, 4 fail', async () => {
  const x = factBlock('List exactly 3 flights');
  assert.deepEqual(x.close.parts.find((/** @type {any} */ p) => p.class === 'fact').count, { min: 3, max: 3 });
  assert.equal((await gradeFacts(x, 2)).verdict, 'red');
  assert.equal((await gradeFacts(x, 3)).verdict, 'green');
  assert.equal((await gradeFacts(x, 4)).verdict, 'red');
});

// ---- a line with a shape part and no fact part: the count is the shape part's minItems / maxItems ----
const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const blurb = { name: 'blurb', kind: 'text', required: true, bounds: { maxWords: 59 }, fromRule: 1 };
function shapeBlock(/** @type {string} */ text, /** @type {string[]} */ rules = ['the blurb is under 60 words']) {
  const LN = [{ n: 1, text, rules }];
  const b = new CB.CheckBlock({ texts: { page: 'Plans' }, labels: ['page'], asks: false, split: true });
  b.fromJob(LN);
  b.setGuards(['changed-from-seed'], ['output/']);
  b.reconcile();
  b.setShape(buildShapes({ lines: LN, labels: ['page'], suggestions: [{ line: 1, fields: [blurb], extraFields: [], itemCountFrom: [] }], nameRules: NR }));
  const close = b.reconcile();
  return { b, close, part: close.parts.find((/** @type {any} */ p) => p.class === 'shape') };
}
const verdictOf = async (/** @type {any} */ part, /** @type {number} */ n) => {
  const rubric = createRubric({ schema: 1, goal: 'g', inputs: [], checkpoints: { 1: { gating: false, checks: [shapeItemCheck(part, 'p1')] } } });
  return (await checkStep(rubric, '1', { results: Array.from({ length: n }, () => ({ blurb: 'ok' })) }, { inputs: {} })).verdict;
};

test('"List 3 plans" (a shape-only line): minItems 1 and no maxItems; 0 results fail, 2 and 5 pass', async () => {
  const x = shapeBlock('List 3 plans');
  assert.deepEqual([x.part.minItems, Object.hasOwn(x.part, 'maxItems')], [1, false]);
  const row = x.b.rows.find((r) => r.kind === 'count');
  assert.deepEqual([row?.state, row?.reason], ['built', null], 'the count is no longer dropped as "needs a fact to count"');
  assert.equal(await verdictOf(x.part, 0), 'red');
  assert.equal(await verdictOf(x.part, 2), 'green');
  assert.equal(await verdictOf(x.part, 5), 'green');
});

test('a shape line whose `~` rule sets the count keeps that count; the line\'s own count says so and is Not checked', () => {
  const x = shapeBlock('List 3 plans', ['the blurb is under 60 words', 'exactly 4 list items']);
  assert.deepEqual([x.part.minItems, x.part.maxItems], [4, 4]);
  const row = x.b.rows.find((r) => r.kind === 'count');
  assert.deepEqual([row?.state, row?.reason], ['not-checked', REASON.itemCountByRule]);
});

test('a line with no results list at all: its count is Not checked, as before', () => {
  const b = new CB.CheckBlock({ texts: { page: 'Plans' }, labels: ['page'], asks: false });
  b.fromJob([{ n: 1, text: 'List 3 plans', rules: [] }]);
  b.reconcile();
  const row = b.rows.find((r) => r.kind === 'count');
  assert.deepEqual([row?.state, row?.reason], ['not-checked', REASON.countNeedsFact]);
});
