// Shape jobs: the three relations between the fields of ONE item that bareguard 0.39 `itemShape` can check (compare, requiredWhen, uniqueBy), graduated from the F413-F415 POC.
// The AI only SUGGESTS a relation (src/shapelook.js); CODE admits its fields, guards it and signs it (src/shapebuild.js); the words are the one table's (src/refusalwords.js). $0, no model: real bareguard `createRubric` / `checkStep`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRubric, checkStep, rubricSha } from 'bareguard';
import { buildShapeLine } from '../src/shapebuild.js';
import { shapeLookPrompt, parseShapeAnswer, RELATIONS_TEXT } from '../src/shapelook.js';
import { RELATION_KINDS, COMPARE_OPS, COMPARE_KINDS, UNIQUE_MAX_FIELDS, WHEN_TRIGGER_KINDS } from '../src/shapemenu.js';
import { buildShapePart, shapeItemCheck, shapeShapeReds, shapeRelationText } from '../src/shaperows.js';
import { plainShapeItem, plainShapeGap } from '../src/shapewords.js';

const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: ['missing', 'wrong-type', 'wrong-value', 'compare-failed', 'compare-unlike', 'missing-when', 'duplicate-of'] };
const f = (/** @type {any} */ o) => ({ required: true, bounds: {}, fromRule: null, ...o });
const LINE = { n: 1, text: 'List every driver with their fields', rules: ['the end reading is more than the start reading', 'if the contract is temporary, give the end date', 'each employee id appears only once'] };
/** the AI's answer in the live shape (F415): the fields a relation names come as `fields` with their rule, which the field law refuses (no limit), and the relations beside them */
const ANSWER = {
  fields: [
    f({ name: 'start_reading', kind: 'number', fromRule: 1 }), f({ name: 'end_reading', kind: 'number', fromRule: 1 }),
    f({ name: 'contract', kind: 'oneOf', bounds: { values: ['permanent', 'temporary'] }, fromRule: 2 }), f({ name: 'end_date', kind: 'date', required: false, fromRule: 2 }),
    f({ name: 'employee_id', kind: 'text', fromRule: 3 }),
  ],
  extraFields: [],
  relations: [
    { fromRule: 1, kind: 'compare', field: 'end_reading', op: '>', to: 'start_reading' },
    { fromRule: 2, kind: 'requiredWhen', target: 'end_date', field: 'contract', in: ['temporary'] },
    { fromRule: 3, kind: 'uniqueBy', fields: ['employee_id'] },
  ],
};
const build = (/** @type {any} */ suggestion, line = LINE) => buildShapeLine({ line, labels: [], suggestion, nameRules: NR });
const GAP = (/** @type {string[]} */ items) => ({ check: 'itemShape', kind: 'item-shape', items });

test('the menu names the three relations from bareguard\'s own vocabulary, in one place', () => {
  assert.deepEqual([...RELATION_KINDS], ['compare', 'requiredWhen', 'uniqueBy']);
  assert.deepEqual([...COMPARE_OPS], ['=', '!=', '<', '<=', '>', '>=']);
  assert.deepEqual([...COMPARE_KINDS], ['number', 'money', 'date', 'time']);
  assert.equal(UNIQUE_MAX_FIELDS, 5);
  assert.deepEqual([...WHEN_TRIGGER_KINDS], ['text', 'oneOf']);
});

test('the look tells the AI the three forms, one example each, only when a ~ rule is left; the answer form carries "relations"', () => {
  const base = { jobLines: [{ n: 1, text: 'List the trips', rules: ['a'] }], lineNums: [1], texts: { Trips: 'x' } };
  const none = shapeLookPrompt(base);
  assert.doesNotMatch(none, /compare|requiredWhen|uniqueBy|relations/, 'no rule left: the prompt is the one it always was');
  const some = shapeLookPrompt({ ...base, left: [{ line: 1, rules: [1] }] });
  assert.ok(some.includes(RELATIONS_TEXT));
  for (const w of ['"kind":"compare"', '"kind":"requiredWhen"', '"kind":"uniqueBy"', 'the finish lap is greater than the start lap', 'if the type is express, give the courier', 'no seat is sold twice for one show', '"relations":[]']) assert.ok(some.includes(w), w);
  for (const op of COMPARE_OPS) assert.ok(RELATIONS_TEXT.includes(op), `op ${op} named from the vocabulary`);
  assert.equal(RELATIONS_TEXT.split('Example:').length - 1, 3, 'one example per form');
  assert.deepEqual(parseShapeAnswer(JSON.stringify({ shapes: [{ line: 1, fields: [], relations: [] }] })).ok, true);
  assert.equal(parseShapeAnswer(JSON.stringify({ shapes: [{ line: 1, relations: 'x' }] })).ok, false, 'relations is a list or absent');
});

test('each relation kind is built from a realistic AI answer; a field only a relation names is admitted for it (not required, no unearned bound, ungrounded oneOf is text, a requiredWhen target is text)', () => {
  const r = build(ANSWER);
  assert.equal(r.ok, true);
  assert.deepEqual(r.relations, [
    { rule: 1, kind: 'compare', field: 'end_reading', op: '>', to: 'start_reading' },
    { rule: 2, kind: 'requiredWhen', target: 'end_date', field: 'contract', in: ['temporary'] },
    { rule: 3, kind: 'uniqueBy', fields: ['employee_id'] },
  ]);
  const by = (/** @type {string} */ n) => r.fields.find((x) => x.name === n);
  assert.deepEqual([by('start_reading')?.kind, by('start_reading')?.required, by('start_reading')?.bounds, by('start_reading')?.rel], ['number', false, {}, true]);
  assert.deepEqual([by('contract')?.kind, by('contract')?.bounds], ['text', {}], 'the oneOf values "permanent" is not in the rule words: the field is text, the values are dropped');
  // a requiredWhen target is presence only: text, even when the AI said date (hamr 2026-12-01)
  assert.deepEqual([by('end_date')?.kind, by('end_date')?.required, by('end_date')?.rel], ['text', false, true]);
  assert.deepEqual(r.rows.map((x) => [x.state, x.name]), [['built', null], ['built', null], ['built', null]], 'each rule a relation carries is built, with no field of its own');
  assert.equal(r.fields.some((x) => x.by === 'you'), false, 'no ~ rule row owns a field here');
});

test('a oneOf trigger whose values ARE in the rule\'s words stays a oneOf and the trigger value must be one of them', () => {
  const line = { n: 1, text: 'List the orders', rules: ['if the status is refunded or open, give the refund amount'] };
  const ok = build({ fields: [f({ name: 'status', kind: 'oneOf', bounds: { values: ['refunded', 'open'] }, fromRule: 1 }), f({ name: 'refund_amount', kind: 'number', required: false, fromRule: 1 })], relations: [{ fromRule: 1, kind: 'requiredWhen', target: 'refund_amount', field: 'status', in: ['refunded'] }] }, line);
  assert.deepEqual(ok.relations.map((x) => x.kind), ['requiredWhen']);
  assert.deepEqual(ok.fields.find((x) => x.name === 'status')?.bounds.values, ['refunded', 'open']);
  const bad = build({ fields: [f({ name: 'status', kind: 'oneOf', bounds: { values: ['refunded', 'open'] }, fromRule: 1 }), f({ name: 'refund_amount', kind: 'number', required: false, fromRule: 1 })], relations: [{ fromRule: 1, kind: 'requiredWhen', target: 'refund_amount', field: 'status', in: ['closed'] }] }, line);
  assert.deepEqual(bad.relations, [], 'closed is not in the rule\'s words nor in the values');
});

test('the guard: self-compare, a text field, unlike kinds, a bad op, a trigger value not in the rule, target = trigger, a number trigger, 0 or 6 key fields and a rule not of the line are dropped, each with a plain reason', () => {
  const line = { n: 1, text: 'List the parts', rules: ['the cost is below the price', 'if the kind is custom, give the note', 'each part is listed once'] };
  const flds = [f({ name: 'cost', kind: 'number', fromRule: 1 }), f({ name: 'price', kind: 'number', fromRule: 1 }), f({ name: 'label', kind: 'text', fromRule: 1 }), f({ name: 'made', kind: 'date', fromRule: 1 }), f({ name: 'kind', kind: 'text', fromRule: 2 }), f({ name: 'note', kind: 'text', required: false, fromRule: 2 }), f({ name: 'qty', kind: 'number', fromRule: 2 }),
    f({ name: 'a', kind: 'text' }), f({ name: 'b', kind: 'text' }), f({ name: 'c', kind: 'text' }), f({ name: 'd', kind: 'text' }), f({ name: 'e', kind: 'text' }), f({ name: 'g', kind: 'text' })];
  /** @type {[string, any][]} */
  const cases = [
    ['compare itself', { fromRule: 1, kind: 'compare', field: 'cost', op: '<', to: 'cost' }],
    ['compare a text field', { fromRule: 1, kind: 'compare', field: 'cost', op: '<', to: 'label' }],
    ['compare a number with a date', { fromRule: 1, kind: 'compare', field: 'cost', op: '<', to: 'made' }],
    ['compare with an op bareguard does not have', { fromRule: 1, kind: 'compare', field: 'cost', op: '=>', to: 'price' }],
    ['a trigger value not in the rule', { fromRule: 2, kind: 'requiredWhen', target: 'note', field: 'kind', in: ['special'] }],
    ['target is the trigger', { fromRule: 2, kind: 'requiredWhen', target: 'kind', field: 'kind', in: ['custom'] }],
    ['a number trigger', { fromRule: 2, kind: 'requiredWhen', target: 'note', field: 'qty', in: ['custom'] }],
    ['no key field', { fromRule: 3, kind: 'uniqueBy', fields: [] }],
    ['six key fields', { fromRule: 3, kind: 'uniqueBy', fields: ['a', 'b', 'c', 'd', 'e', 'g'] }],
    ['a key field twice', { fromRule: 3, kind: 'uniqueBy', fields: ['a', 'a'] }],
    ['a rule that is not the line\'s', { fromRule: 9, kind: 'uniqueBy', fields: ['a'] }],
    ['a field the shape does not have', { fromRule: 3, kind: 'uniqueBy', fields: ['nope'] }],
    ['a relation kind that does not exist', { fromRule: 3, kind: 'sumBy', fields: ['a'] }],
  ];
  for (const [what, rel] of cases) {
    const r = build({ fields: flds, relations: [rel] }, line);
    assert.deepEqual(r.relations, [], what);
    assert.ok(r.refused.some((x) => x.helper === 'relation' && x.why.length > 8), `${what}: refused with a reason (${JSON.stringify(r.refused.map((x) => x.helper))})`);
  }
  const r = build({ fields: flds, relations: [cases[0][1]] }, line);
  assert.equal(r.rows[0].state, 'not-checked');
  assert.match(String(r.rows[0].reason), /could not be built/);
});

test('money with no currency or unit is bareguard\'s refusal: its relation drops and the rule stays Not checked', () => {
  const line = { n: 1, text: 'List the staff', rules: ['the bonus is less than the salary'] };
  const r = build({ fields: [f({ name: 'bonus', kind: 'money', fromRule: 1 }), f({ name: 'salary', kind: 'money', fromRule: 1 })], relations: [{ fromRule: 1, kind: 'compare', field: 'bonus', op: '<', to: 'salary' }] }, line);
  assert.deepEqual(r.relations, []);
  assert.equal(r.rows[0].state, 'not-checked');
  assert.equal(r.ok, false, 'a line with nothing built is no shape line');
});

test('two money fields that sign different currencies cannot be compared: dropped at build, never a failed draft', () => {
  const line = { n: 1, text: 'List the staff', rules: ['the bonus is less than the salary'] };
  const r = build({ fields: [f({ name: 'bonus', kind: 'money', bounds: { currency: '$' }, fromRule: 1 }), f({ name: 'salary', kind: 'money', bounds: { currency: '€' }, fromRule: 1 })], relations: [{ fromRule: 1, kind: 'compare', field: 'bonus', op: '<', to: 'salary' }] }, line);
  assert.deepEqual(r.relations, []);
});

test('a field the AI listed as an extra field is used by the relation and stays a normal [agent] field', () => {
  const line = { n: 1, text: 'List the laps', rules: ['the finish lap is greater than the start lap'] };
  const r = build({ fields: [], extraFields: [f({ name: 'start_lap', kind: 'number', required: false }), f({ name: 'finish_lap', kind: 'number', required: false })], relations: [{ fromRule: 1, kind: 'compare', field: 'finish_lap', op: '>', to: 'start_lap' }] }, line);
  assert.equal(r.relations.length, 1);
  assert.deepEqual(r.fields.filter((x) => x.by === 'agent').map((x) => [x.name, x.held, x.rel ?? false]), [['start_lap', false, false], ['finish_lap', false, false]], 'a field a kept relation names is on (not Suggested)');
});

test('no relations: a shape builds exactly as before (relations is the empty list)', () => {
  const r = build({ fields: [f({ name: 'title', kind: 'text', bounds: { minChars: 1 }, fromRule: 1 })] }, { n: 1, text: 'List', rules: ['each item has a title'] });
  assert.deepEqual(r.relations, []);
  assert.deepEqual(r.fields.map((x) => x.rel ?? false), [false]);
});

// ----- the signed part and the bareguard check

/** the part code signs from a built line: every field, and its relations */
function partOf(/** @type {any} */ built) {
  return buildShapePart({ text: 'the items of line 1', fields: built.fields.map((/** @type {any} */ x) => ({ name: x.name, spec: { kind: x.kind, ...(x.required ? { required: true } : {}), ...x.bounds }, rule: x.rule, by: x.by, ...(x.rel ? { rel: true } : {}) })), relations: built.relations });
}

test('the signed itemShape carries compare / uniqueBy / requiredWhen exactly as bareguard 0.39 expects, and createRubric accepts it', () => {
  const part = partOf(build(ANSWER));
  assert.deepEqual(part.relations.map((/** @type {any} */ x) => x.kind), ['compare', 'requiredWhen', 'uniqueBy']);
  const chk = shapeItemCheck(part, 'p1-shape');
  assert.deepEqual(chk.compare, [{ field: 'end_reading', op: '>', to: 'start_reading' }]);
  assert.deepEqual(chk.uniqueBy, [{ fields: ['employee_id'] }]);
  assert.deepEqual(chk.fields.end_date, { kind: 'text', requiredWhen: { field: 'contract', in: ['temporary'] } }, 'required only through requiredWhen; a target is presence only (text), whatever kind the AI proposed');
  assert.deepEqual(chk.fields.contract, { kind: 'text' });
  assert.ok(createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { shape: { gating: false, checks: [chk] } } }));
  /** @type {string[]} */ const reds = [];
  shapeShapeReds(part, 'part', (_c, _p, d) => reds.push(d));
  assert.deepEqual(reds, [], 'the part\'s own gate accepts it');
});

test('a shape with no relations keeps its old signed check and rubricSha, byte for byte (existing signed specs must not change)', () => {
  const part = buildShapePart({ text: 'x', fields: [{ name: 'title', spec: { kind: 'text', required: true, minChars: 1 }, rule: 1, by: 'you' }, { name: 'status', spec: { kind: 'oneOf', values: ['a', 'b'] }, rule: 2, by: 'you' }, { name: 'note', spec: { kind: 'text' }, rule: null, by: 'agent' }], itemCount: { min: 2 } });
  assert.equal('relations' in part, false);
  const chk = shapeItemCheck(part, 'p1-shape');
  assert.equal(JSON.stringify(chk), '{"id":"p1-shape","rule":"itemShape","field":"results","minItems":2,"fields":{"title":{"kind":"text","required":true,"minChars":1},"status":{"kind":"oneOf","values":["a","b"]},"note":{"kind":"text"}}}');
  assert.equal(rubricSha(createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { shape: { gating: false, checks: [chk] } } })), '836af8b47303f86ba3f37d2a0ba25fc95d2a11bdb73ec5491440d4535922a874');
});

test('a relation whose field the part does not hold is a red of the part, in words', () => {
  const part = partOf(build(ANSWER));
  part.relations[0].to = 'nowhere';
  /** @type {string[]} */ const reds = [];
  shapeShapeReds(part, 'part', (_c, _p, d) => reds.push(d));
  assert.ok(reds.length >= 1);
});

// ----- the words, through the real bareguard check path

test('the check rows read in plain words, one table (op words by kind)', () => {
  const part = partOf(build(ANSWER));
  const text = (/** @type {number} */ i) => shapeRelationText(part.relations[i], part.fields);
  assert.equal(text(0), 'end reading is more than start reading');
  assert.equal(text(1), 'if contract is temporary, end date is given');
  assert.equal(text(2), 'no two items share employee id');
  const kinds = [['number', '<', 'is less than'], ['number', '<=', 'is at most'], ['number', '>=', 'is at least'], ['number', '=', 'equals'], ['number', '!=', 'differs from'], ['date', '>', 'is after'], ['date', '<', 'is before'], ['date', '>=', 'is on or after'], ['date', '<=', 'is on or before'], ['time', '>', 'is after'], ['money', '>', 'is more than']];
  for (const [kind, op, words] of kinds) assert.equal(shapeRelationText({ rule: 1, kind: 'compare', field: 'b', op, to: 'a' }, [{ name: 'a', spec: { kind } }, { name: 'b', spec: { kind } }]), `b ${words} a`, `${kind} ${op}`);
  assert.equal(shapeRelationText({ rule: 1, kind: 'uniqueBy', fields: ['guest', 'room'] }, []), 'no two items share guest and room');
  assert.equal(shapeRelationText({ rule: 1, kind: 'requiredWhen', target: 'x', field: 't', in: ['a', 'b'] }, []), 'if t is a or b, x is given');
});

test('bareguard really reds each relation on a bad item, and the words read as the person expects (items numbered from 1)', async () => {
  const part = partOf(build(ANSWER));
  const rubric = createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(part, 'p1-shape')] } } });
  const items = [
    { start_reading: 10, end_reading: 20, contract: 'permanent', employee_id: 'e1' },
    { start_reading: 10, end_reading: 20, contract: 'temporary', end_date: '2026-01-01', employee_id: 'e2' },
    { start_reading: 10, end_reading: 20, contract: 'temporary', employee_id: 'e3' },
    { start_reading: 30, end_reading: 20, contract: 'permanent', employee_id: 'e2' },
  ];
  const r = await checkStep(rubric, 's', { results: items }, { inputs: {} });
  const gap = r.full.gaps.find((/** @type {any} */ g) => g.check === 'itemShape');
  assert.deepEqual([...gap.items].sort(), ['#2:end_date:missing-when:contract', '#3:duplicate-of:1:0', '#3:end_reading:compare-failed:>:start_reading']);
  const lines = plainShapeGap({ at: 'line 1', file: 'output/steps/1.json' }, gap, part).split('\n').sort();
  assert.deepEqual(lines, ['line 1: item 3: end date is missing (contract is temporary)', 'line 1: item 4 has the same employee id as item 2', 'line 1: item 4: end reading is not more than start reading']);
  const ok = await checkStep(rubric, 's', { results: items.slice(0, 2) }, { inputs: {} });
  assert.equal(ok.verdict, 'green');
});

test('every relation red has its sentence; a unit-mixed money pair says so; no part given reads in the same words without the signed values', () => {
  const part = { fields: [{ name: 'a', spec: { kind: 'money' } }, { name: 'b', spec: { kind: 'money' } }, { name: 'when', spec: { kind: 'date' } }, { name: 'since', spec: { kind: 'date' } }, { name: 'guest', spec: { kind: 'text' } }, { name: 'room', spec: { kind: 'text' } }], relations: [{ rule: 1, kind: 'compare', field: 'when', op: '>', to: 'since' }, { rule: 2, kind: 'uniqueBy', fields: ['guest', 'room'] }] };
  assert.equal(plainShapeItem('#3:when:compare-failed:>:since', part), 'item 4: when is not after since');
  assert.equal(plainShapeItem('#3:a:compare-unlike:<:b', part), 'item 4: a and b use different currencies');
  assert.equal(plainShapeItem('#3:a:compare-unlike', part), 'item 4: a is read in a different currency than the field it is compared with');
  assert.equal(plainShapeItem('#3:duplicate-of:1:0', part), 'item 4 has the same guest and room as item 2');
  assert.equal(plainShapeItem('#3:duplicate-of:1:0'), 'item 4 has the same values as item 2 in the fields that must differ');
  assert.equal(plainShapeItem('#2:end_date:missing-when:contract'), 'item 3: end date is missing (contract says it is needed)');
});
