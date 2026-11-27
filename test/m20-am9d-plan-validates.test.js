// M20 am9d risk check ($0, the real draft path): a plan whose check is maxWords N-1 for "under N words" passes every draft-time validator (declaration validation, the check-list gate,
// the block's own gate). The m14-walk-5 job keeps its `~ under 80 words`; the pick is the new reading (79), as the model's suggestion or code's own proposal would give it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { draft } from '../src/drafter.js';
import { countCheck } from '../src/blockpick.js';
import { RATES, MODEL } from './drafter-fixture.mjs';
import { callOf, router, walkProse } from './m16-drafter-fixture.mjs';

const NONE = callOf('submit_edits', { edits: [] });
const decl = () => ({
  steps: [
    { primitives: ['read'], reads: [], emits: 's1', fromLine: 1, close: { class: 'hitl' } },
    { primitives: [], reads: ['s1'], emits: 'a2', fromLine: 2, close: { class: 'hitl' } },
    { primitives: ['read'], reads: [], emits: 's3', fromLine: 3, close: { class: 'green' } },
    { primitives: [], reads: ['s3'], emits: 'a4', fromLine: 4, close: { class: 'hitl' } },
    { primitives: ['read'], reads: [], emits: 's5', fromLine: 5, close: { class: 'softgreen', shape: { maxWords: 80 } } },
    { primitives: [], reads: ['s5'], emits: 'a6', fromLine: 6, close: { class: 'hitl' } },
    { primitives: ['write'], reads: ['a6'], emits: 'sent', fromLine: 7, close: { class: 'hitl' } },
  ],
  guardrailClasses: { 3: 'green', 5: 'softgreen' }, unjudgeable: {}, refused: [],
});
const handlers = { suggest_extra_checks: callOf('suggest_extra_checks', { extra: [] }), submit_edits: NONE, emit_declaration: callOf('emit_declaration', decl()) };
// the job as signed in m14-walk-5, but line 3's rule already the person's agreed words (as the real flow settles them)
const prose = (t) => walkProse(t, (s) => s.replace('guardrail: exactly 3 bullets', 'guardrail: exactly 3 list items'));

for (const [label, value] of [['the new reading, N-1', 79], ['an old pick, N', 80]]) {
  test(`m14-walk-5 "under 80 words" with a check of maxWords ${value} (${label}) drafts green`, async (t) => {
    const picks = [{ line: 3, rule: 1, check: { rule: 'listItems', value: 3 } }, { line: 5, rule: 1, check: { rule: 'maxWords', value } }];
    const r = await draft({ proseText: prose(t), provider: router(handlers), rates: RATES, modelId: MODEL, checkList: true, offerQuestions: false, checkPicks: picks });
    assert.equal(r.ok, true, JSON.stringify(r.reds));
    const s5 = r.declaration.steps.find((s) => s.fromLine === 5);
    assert.deepEqual(s5.close, { class: 'softgreen', shape: { picked: [{ rule: 'maxWords', value }] } });
  });
}

test('code\'s own reading of the job\'s rule is the 79 the plan above carried', () => {
  assert.deepEqual(countCheck('under 80 words'), { rule: 'maxWords', value: 79 });
});
