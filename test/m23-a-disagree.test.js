// borrowed-from: bareloop tests/r10-pick.test.js@v0.67.0 (ee2bf367) -- the blocks e70c5ddf, 60804e47 and e6d9bc14 added (rowsFromAnswer aiOther, the block's counted ask, Agree / Drop it / Revise carry); bodies as the tag has them, the imports point at fwd's files.
// Named ports: fwd's agreeing check ask keeps fwd's own words (proposeQuestionText, M21); the cap test and the stop-words test run through fwd's draft (src/drafter.js), where the tag's runs through its authorCloseForJob.
// M23 piece A: a words rule the AI read the other way is asked, counted toward the 3 asks. $0, no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rowsFromAnswer } from '../src/checkpick.js';
import { CheckBlock } from '../src/checkblock.js';
import { questionsOfBlock } from '../src/blockasks.js';
import { pickEdits } from '../src/blockdraft.js';
import { draft } from '../src/drafter.js';
import * as words from '../src/refusalwords.js';
import { HOW_TO_ANSWER } from '../src/pageask.js';
const { proposeQuestionText } = words;
// read at call time, so a missing owner is a red test, not a failed import
const wordsDisagreeQuestion = (/** @type {any[]} */ ...a) => /** @type {any} */ (words).wordsDisagreeQuestion(...a);
import { RATES, MODEL } from './drafter-fixture.mjs';
import { callOf, router } from './m16-drafter-fixture.mjs';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

test('rowsFromAnswer: a wrong-way AI words pick keeps code\'s reading as the check and the AI\'s as aiOther; an agreeing pick, a non-words pick and a rule code cannot read have none', () => {
  const rs = [{ line: 1, rule: 1, text: '500 words minimum' }, { line: 1, rule: 2, text: 'under 100 words' }, { line: 1, rule: 3, text: 'at least 50 words' }, { line: 1, rule: 4, text: 'exactly 3 bullets' }, { line: 1, rule: 5, text: 'between 100 and 200 words' }];
  const rows = /** @type {any[]} */ (rowsFromAnswer(rs, { checks: [
    { line: 1, guardrail: 1, rule: 'maxWords', value: 500 }, { line: 1, guardrail: 2, rule: 'minWords', value: 100 }, { line: 1, guardrail: 3, rule: 'minWords', value: 50 },
    { line: 1, guardrail: 4, rule: 'maxWords', value: 3 }, { line: 1, guardrail: 5, rule: 'minWords', value: 100 }] }));
  assert.deepEqual(rows[0].check, { rule: 'minWords', value: 500 });
  assert.deepEqual(rows[0].aiOther, { rule: 'maxWords', value: 500 });
  assert.deepEqual(rows[1].check, { rule: 'maxWords', value: 99 });
  assert.deepEqual(rows[1].aiOther, { rule: 'minWords', value: 100 });
  assert.equal(rows[2].aiOther, undefined, 'the AI agreed');
  assert.equal(rows[3].aiOther, undefined, 'not a words rule');
  assert.equal(rows[4].aiOther, undefined, 'code reads no single bound here');
});

/** a block with one `~` rule and the pick edit rowsFromAnswer would send for it */
function disagreeBlock(/** @type {string} */ text, /** @type {any} */ ai) {
  const row = /** @type {any} */ (rowsFromAnswer([{ line: 1, rule: 1, text }], { checks: [{ line: 1, guardrail: 1, ...ai }] })[0]);
  const b = new CheckBlock({ texts: { Changelog: 'x' }, labels: ['Changelog'] });
  b.fromJob([{ n: 1, text: 'Summarise', rule: text, rules: [text] }]);
  b.addLook([]);
  // fwd's own owner of the pick edit (src/blockdraft.js pickEdits) builds it, as the draft does
  b.applyDelta({ label: 'pre', pre: true, edits: pickEdits([row], new Set([1])) });
  b.reconcile();
  return b;
}

test('the block: a disagreeing words pick is one counted ask that says both readings; an agreeing pick keeps fwd\'s propose words and is not counted', () => {
  const [a, ...rest] = /** @type {any[]} */ (questionsOfBlock(disagreeBlock('500 words minimum', { rule: 'maxWords', value: 500 })));
  assert.equal(rest.length, 0);
  assert.deepEqual([a.ask, a.counted, a.check], ['check', true, { rule: 'minWords', value: 500 }]);
  assert.equal(a.question, 'Line 1, rule "500 words minimum": I read this as at least 500 words; the AI read it as at most 500 words.');
  assert.equal(a.question, wordsDisagreeQuestion(1, '500 words minimum', 'at least 500 words', 'at most 500 words'));
  const [g] = /** @type {any[]} */ (questionsOfBlock(disagreeBlock('500 words minimum', { rule: 'minWords', value: 500 })));
  assert.deepEqual([g.counted, g.question], [false, proposeQuestionText(1, '500 words minimum', 'at least 500 words', HOW_TO_ANSWER(1, true))]);
});

test('Agree on a disagreeing ask: the job line\'s rule becomes code\'s plain words (one in, one out); Drop it leaves the words; a Revise carry holds no aiOther', () => {
  const b = disagreeBlock('500 words minimum', { rule: 'maxWords', value: 500 });
  const [q] = questionsOfBlock(b);
  assert.deepEqual(b.applyAnswer(q.key, 'agree'), { ok: true });
  b.reconcile();
  assert.deepEqual(b.jobLinesView([{ n: 1, text: 'Summarise' }])[0].rules, ['at least 500 words']);
  assert.equal(b.open.length, 0);
  const d = disagreeBlock('500 words minimum', { rule: 'maxWords', value: 500 });
  assert.deepEqual(d.applyAnswer(questionsOfBlock(d)[0].key, 'drop'), { ok: true });
  assert.deepEqual(d.jobLinesView([{ n: 1, text: 'Summarise' }])[0].rules, ['500 words minimum']);
  const c = new CheckBlock({ texts: { Changelog: 'x' }, labels: ['Changelog'] });
  c.fromJob([{ n: 1, text: 'Summarise', rule: '500 words minimum', rules: ['500 words minimum'] }]);
  c.addLook([]);
  c.carry({ picks: [{ line: 1, rule: 1, check: { rule: 'minWords', value: 500 } }], left: [] });
  assert.equal(c.rows.some((/** @type {any} */ r) => r.aiOther), false);
});

test('rowsFromAnswer: a words rule with no direction phrase ("about 100 words") gets no aiOther, whatever the AI picked; the check is as before', () => {
  const rs = ['about 100 words', 'around 100 words', 'exactly 100 words', 'a short summary of 100 words', 'Min. 100 words'].map((text, i) => ({ line: 1, rule: i + 1, text }));
  const rows = /** @type {any[]} */ (rowsFromAnswer(rs, { checks: rs.map((r) => ({ line: 1, guardrail: r.rule, rule: 'minWords', value: 100 })) }));
  for (const r of rows) assert.equal(r.aiOther, undefined, r.text);
  assert.deepEqual(rows[0].check, { rule: 'maxWords', value: 100 });
});

// ---- through fwd's draft: the cap and the stop words (fwd's own tests; the tag's cap test runs its authorCloseForJob) ----------------------------------------------------
/** @param {import('node:test').TestContext} t @param {number} k a job step with k word rules, each "<i>00 words minimum" */
function proseWith(t, k) {
  const home = mkdtempSync(path.join(tmpdir(), 'fwdloop-m23a-'));
  mkdirSync(path.join(home, 'out'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const rules = Array.from({ length: k }, (_, i) => `${i + 1}00 words minimum`).join('; ');
  return `1. Write the first part\n   guardrail: ${rules}\n2. ask 1h: check it\n3. write it out\n\nArbiter guardrails (belong to no line; human-signed, tighten-only):\nguardrail: cap $0.5 per run\nguardrail: send at line 3 to file:${path.join(home, 'out')}\n`;
}
const wrong = (/** @type {number} */ k) => callOf('suggest_checks', { checks: Array.from({ length: k }, (_, i) => ({ line: 1, guardrail: i + 1, rule: 'maxWords', value: (i + 1) * 100 })) });
const run = (/** @type {any} */ provider, /** @type {string} */ proseText) => draft({ proseText, provider, rates: RATES, modelId: MODEL, checkList: true });

test('the cap: disagreeing words picks count toward the 3 asks, so four stop at $0 with the list and ask nothing; three are asked, each in the disagree words', async (t) => {
  const four = await run(router({ suggest_checks: wrong(4) }), proseWith(t, 4));
  assert.equal(four.stop, 'look-asks-too-many');
  assert.deepEqual(four.questions, []);
  const three = await run(router({ suggest_checks: wrong(3) }), proseWith(t, 3));
  assert.equal(three.stop, 'look-asks');
  assert.equal(three.questions.length, 3);
  for (const [i, q] of three.questions.entries()) assert.equal(q.question, wordsDisagreeQuestion(1, `${i + 1}00 words minimum`, `at least ${i + 1}00 words`, `at most ${i + 1}00 words`));
});

test('the stop words keep the disagree ask\'s own reading, never "I can\'t check this" (F322 B4b: drafter.js remapped every counted block ask)', async (t) => {
  const four = await run(router({ suggest_checks: wrong(4) }), proseWith(t, 4));
  assert.equal(four.stop, 'look-asks-too-many');
  const red = String(four.reds[0]);
  assert.doesNotMatch(red, /→ I can't check this/);
  for (let i = 1; i <= 4; i++) assert.ok(red.includes(`line 1 "${i}00 words minimum" → at least ${i}00 words`), `${i}00: ${red}`);
});
