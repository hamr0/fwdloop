// Shape jobs: the three relations (compare, requiredWhen, uniqueBy) through the real check block, the real signed close, the card, the worker's brief, the REAL bareguard grade of a step file, and the rows and views that read the reds.
// $0, no provider. The AI's answer is written in the live shape (F415); every word a person reads is the one table's (src/refusalwords.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CheckBlock } from '../src/checkblock.js';
import { REASON } from '../src/reasons.js';
import { buildShapes } from '../src/shapebuild.js';
import { listMatchesClose, shapeLineBrief, plainStepGap } from '../src/rubricstep.js';
import { shapeRowsOf, shapePartOf, shapeItemCheck } from '../src/shaperows.js';
import { rowResultsOf } from '../src/rowresults.js';
import { shapeResultModel, shapeMarkdown } from '../src/shaperesult.js';
import { createRubric, checkStep } from 'bareguard';

const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const NOTES = 'Drivers\n1. Ada - temporary\n2. Alan - permanent\n';
const LINES = [{ n: 1, text: 'List every driver with their fields', rules: ['the end reading is more than the start reading', 'if the contract is temporary, give the end date', 'each employee id appears only once'] }];
const f = (/** @type {any} */ o) => ({ required: true, bounds: {}, fromRule: null, ...o });
const SUGGEST = {
  line: 1,
  fields: [
    f({ name: 'start_reading', kind: 'number', fromRule: 1 }), f({ name: 'end_reading', kind: 'number', fromRule: 1 }),
    f({ name: 'contract', kind: 'oneOf', bounds: { values: ['permanent', 'temporary'] }, fromRule: 2 }), f({ name: 'end_date', kind: 'date', required: false, fromRule: 2 }),
    f({ name: 'employee_id', kind: 'text', fromRule: 3 }),
  ],
  extraFields: [], itemCountFrom: null,
  relations: [
    { fromRule: 1, kind: 'compare', field: 'end_reading', op: '>', to: 'start_reading' },
    { fromRule: 2, kind: 'requiredWhen', target: 'end_date', field: 'contract', in: ['temporary'] },
    { fromRule: 3, kind: 'uniqueBy', fields: ['employee_id'] },
  ],
};
function blockOf(suggest = SUGGEST) {
  const b = new CheckBlock({ texts: { Tracker: NOTES }, labels: ['Tracker'], asks: false, split: true });
  b.fromJob(LINES); b.setGuards(['changed-from-seed'], ['output/']); b.reconcile();
  b.setShape(buildShapes({ lines: LINES, labels: ['Tracker'], suggestions: [suggest], nameRules: NR }));
  return b;
}
const row = (/** @type {CheckBlock} */ b, /** @type {string} */ k) => b.rows.find((r) => r.key === k);
const closeOf = (/** @type {CheckBlock} */ b) => { const v = b.closeView(); return { stages: v.stages, list: v.list, picks: v.picks }; };
const partOf = (/** @type {CheckBlock} */ b) => shapePartOf(closeOf(b).stages[0].params);

test('a rule a relation carries is a built [you] rule row with no field of its own; the part signs the relations and the fields they name (no row of their own)', () => {
  const b = blockOf();
  assert.deepEqual(b.rows.filter((r) => r.kind === 'rule').map((r) => [r.key, r.by, r.state, r.can?.how]), [['L1.~1', 'you', 'built', 'shape'], ['L1.~2', 'you', 'built', 'shape'], ['L1.~3', 'you', 'built', 'shape']]);
  assert.deepEqual(b.rows.filter((r) => r.kind === 'shape').map((r) => r.key), [], 'a field only a relation names has no [agent] row');
  const part = partOf(b);
  assert.deepEqual(part.relations, [
    { rule: 1, kind: 'compare', field: 'end_reading', op: '>', to: 'start_reading' },
    { rule: 2, kind: 'requiredWhen', target: 'end_date', field: 'contract', in: ['temporary'] },
    { rule: 3, kind: 'uniqueBy', fields: ['employee_id'] },
  ]);
  assert.deepEqual(part.fields.map((/** @type {any} */ x) => [x.name, x.rel === true]), [['start_reading', true], ['end_reading', true], ['contract', true], ['end_date', true], ['employee_id', true]]);
  assert.deepEqual(part.rules, [1, 2, 3]);
  // the job-level guard and fence rows belong to stages this block does not build; every other row must match the close
  const close = closeOf(b);
  const lm = listMatchesClose({ ...close, list: close.list.filter((/** @type {any} */ x) => x.kind !== 'guard' && x.kind !== 'fence') });
  assert.equal(lm.ok, true, JSON.stringify(lm));
});

test('the signed rows say each rule in plain words, tagged [you], kind shape', () => {
  const b = blockOf();
  assert.deepEqual(shapeRowsOf({ stages: closeOf(b).stages }, LINES).map((r) => [r.key, r.by, r.text]), [['L1.~1', 'you', 'end reading is more than start reading'], ['L1.~2', 'you', 'if contract is temporary, end date is given'], ['L1.~3', 'you', 'no two items share employee id']]);
});

test('Drop works on a relation rule as on any shape rule, and Add back restores it exactly', () => {
  const b = blockOf();
  const before = JSON.stringify(closeOf(b));
  assert.deepEqual(b.rowChoice('L1.~2', 'drop'), { ok: true });
  assert.equal(row(b, 'L1.~2')?.reason, REASON.dropped);
  const part = partOf(b);
  assert.deepEqual(part.relations.map((/** @type {any} */ x) => x.kind), ['compare', 'uniqueBy'], 'the dropped rule\'s relation is not signed');
  assert.equal(part.fields.some((/** @type {any} */ x) => x.name === 'end_date'), false, 'nor the field only it named');
  assert.deepEqual(b.rowChoice('L1.~2', 'add'), { ok: true });
  assert.equal(JSON.stringify(closeOf(b)), before);
});

test('a relation whose field the person dropped is Not checked in plain words, and the rest stands', () => {
  const line = { n: 1, text: 'List the laps', rules: ['the finish lap is greater than the start lap'] };
  const b = new CheckBlock({ texts: { Tracker: NOTES }, labels: ['Tracker'], asks: false, split: true });
  b.fromJob([line]); b.setGuards(['changed-from-seed'], ['output/']); b.reconcile();
  b.setShape(buildShapes({ lines: [line], labels: ['Tracker'], suggestions: [{ line: 1, fields: [], extraFields: [f({ name: 'start_lap', kind: 'number', required: false }), f({ name: 'finish_lap', kind: 'number', required: false })], relations: [{ fromRule: 1, kind: 'compare', field: 'finish_lap', op: '>', to: 'start_lap' }] }], nameRules: NR }));
  assert.equal(row(b, 'L1.~1')?.state, 'built');
  b.rowChoice('L1.shape.start_lap', 'drop');
  assert.equal(row(b, 'L1.~1')?.state, 'not-checked');
  assert.match(String(row(b, 'L1.~1')?.reason), /needs/);
});

test('the worker is told each relation in the same words, and the code-built example item satisfies them (bareguard accepts it)', async () => {
  const b = blockOf();
  const part = partOf(b);
  const brief = shapeLineBrief(1, part);
  assert.match(brief, /Between the fields of ONE item, every item keeps these:/);
  assert.match(brief, /end reading is more than start reading/);
  assert.match(brief, /if contract is temporary, end date is given/);
  assert.match(brief, /no two items share employee id/);
  const example = JSON.parse(/One example item: (\{.*\})/.exec(brief)?.[1] ?? 'null');
  const rubric = createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(part, 'shape')] } } });
  const res = await checkStep(rubric, 's', { results: [example, { ...example, employee_id: 'other' }] }, { inputs: {} });
  assert.equal(res.full.gaps.some((/** @type {any} */ g) => g.check === 'itemShape'), false, JSON.stringify(res.full.gaps));
});

const ITEMS = [
  { start_reading: 10, end_reading: 20, contract: 'permanent', employee_id: 'e1' },
  { start_reading: 10, end_reading: 20, contract: 'temporary', end_date: '2026-01-01', employee_id: 'e2' },
  { start_reading: 10, end_reading: 20, contract: 'temporary', employee_id: 'e3' },
  { start_reading: 30, end_reading: 20, contract: 'permanent', employee_id: 'e2' },
];
/** the real bareguard grade of the signed part, then fwd's own row reader over the gaps */
async function grade(/** @type {any[]} */ results) {
  const b = blockOf();
  const close = closeOf(b);
  const st = close.stages[0];
  const part = shapePartOf(st.params);
  const rubric = createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(part, 'shape')] } } });
  const res = await checkStep(rubric, 's', { results }, { inputs: {} });
  const rawGaps = res.full.gaps.filter((/** @type {any} */ g) => g.check === 'itemShape');
  const gapLines = rawGaps.flatMap((/** @type {any} */ g) => plainStepGap(1, 'empty', g, st.params).split('\n'));
  return { verdict: res.verdict, gapLines, st, close, rows: rowResultsOf(close.list, st.params, { verdict: res.verdict, rawGaps }) };
}

test('a bad file reds exactly the three relations, in plain words; a good file is green', async () => {
  const bad = await grade(ITEMS);
  assert.equal(bad.verdict, 'red');
  assert.deepEqual([...bad.gapLines].filter((l) => /item \d/.test(l)).sort(), ['line 1: item 3: end date is missing (contract is temporary)', 'line 1: item 4 has the same employee id as item 2', 'line 1: item 4: end reading is not more than start reading']);
  assert.equal((await grade(ITEMS.slice(0, 2))).verdict, 'green');
});

test('each red lands on the rule row that carries its relation; the other rows pass', async () => {
  const bad = await grade(ITEMS);
  const by = Object.fromEntries(bad.rows.rows.map((r) => [r.key, r.result]));
  assert.deepEqual([by['L1.~1'], by['L1.~2'], by['L1.~3']], ['failed', 'failed', 'failed']);
  assert.deepEqual(bad.rows.unclaimed, []);
  const onlyDup = await grade([ITEMS[0], ITEMS[1], { ...ITEMS[0] }]);
  const by2 = Object.fromEntries(onlyDup.rows.rows.map((r) => [r.key, r.result]));
  assert.deepEqual([by2['L1.~1'], by2['L1.~2'], by2['L1.~3']], ['passed', 'passed', 'failed']);
  assert.match(String(onlyDup.rows.rows.find((r) => r.key === 'L1.~3')?.why), /item 3 has the same employee id as item 1/);
});

test('the Result tab and the report show the relation reds in the same words', async () => {
  const bad = await grade(ITEMS);
  const raw = bad.rows.items ?? [];
  const part = shapePartOf(bad.st.params);
  const m = shapeResultModel({ part, results: ITEMS, reds: raw, rules: LINES[0].rules });
  assert.deepEqual([...m.errors].sort(), ['item 3: end date is missing (contract is temporary)', 'item 4 has the same employee id as item 2', 'item 4: end reading is not more than start reading']);
  assert.match(shapeMarkdown(m), /### Failed[\s\S]*item 4 has the same employee id as item 2/);
});

test('am1: a shape part that keeps no relation gets the brief it gets today (no relation line)', () => {
  const b = blockOf({ ...SUGGEST, relations: [], fields: [f({ name: 'employee_id', kind: 'text', fromRule: 3 })] });
  const brief = shapeLineBrief(1, partOf(b));
  assert.doesNotMatch(brief, /ONE item/);
});
