// borrowed-from: bareloop tests/m20-am9d-word-edges.test.js@v0.67.0 (ee2bf367) -- the blocks ffe87081, ab96edef, abf94a95, cb491bb8, 60804e47, e6d9bc14 added; bodies unedited, only the import points at fwd's src/blockpick.js (the tag's checkpick.js reader)
// M23 piece A: word bounds read the right way ("under 100 words" at most 99, "500 words minimum" at least). $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as pick from '../src/blockpick.js';

const { countCheck, keepOrDrop } = pick;
const wordBoundNumbers = (/** @type {any[]} */ ...a) => /** @type {any} */ (pick).wordBoundNumbers(...a); // read at call time, so a missing export is one red test, not a failed import

// fwd repro: the direction comes from the phrase right in front of the words number, never from another "more than" / "over" elsewhere in the line.
for (const [text, rule, value] of [
  ['under 100 words, with more than 3 sources', 'maxWords', 99],
  ['no more than 100 words, over 3 sources', 'maxWords', 100],
  ['not under 100 words', 'minWords', 100],
  ['not fewer than 100 words', 'minWords', 100],
  ['not less than 100 words', 'minWords', 100],
  ['at least 3 sources and under 100 words', 'maxWords', 99],
  ['more than 100 words', 'minWords', 101],
  ['under 100 words', 'maxWords', 99],
]) {
  test(`"${text}" reads ${rule} ${value}`, () => {
    assert.deepEqual(countCheck(text), { rule, value });
  });
}

// a suggestion's DIRECTION is read by the one reader (wordsCheck) the rule's own check uses, never by its number alone: 'under 100 words' + minWords 100 is a wrong-way check that used to be kept.
for (const [text, rule, value, kept] of [
  ['under 100 words', 'minWords', 100, false],
  ['under 100 words', 'maxWords', 99, true],
  ['not under 100 words', 'maxWords', 100, false],
  ['not under 100 words', 'minWords', 100, true],
  ['under 100 words, with more than 3 sources', 'minWords', 100, false],
  ['under 100 words, with more than 3 sources', 'maxWords', 99, true],
  ['more than 100 words', 'minWords', 101, true],
  ['more than 100 words', 'maxWords', 100, false],
]) {
  test(`keep-or-drop on "${text}" with ${rule} ${value} is ${kept ? 'kept' : 'dropped'}`, () => {
    assert.equal(keepOrDrop(text, { rule, value }).kept, kept);
  });
}

test('a wrong-way suggestion is dropped with a reason that says which way the guardrail asks', () => {
  const r = /** @type {any} */ (keepOrDrop('under 100 words', { rule: 'minWords', value: 100 }));
  assert.equal(r.kept, false);
  assert.match(r.why, /wrong way/);
  assert.match(r.why, /at most 99 words/);
});

// "no less than N words" and "N words or more / above / over" read as at least N
for (const text of ['no less than 100 words', '100 words or more', '100 words or above', '100 words or over']) {
  test(`"${text}" reads minWords 100`, () => {
    assert.deepEqual(countCheck(text), { rule: 'minWords', value: 100 });
    assert.equal(keepOrDrop(text, { rule: 'minWords', value: 100 }).kept, true);
  });
}

// the words-direction table reads a phrase AFTER the number too ("500 words minimum"), only when it ends its clause
const AFTER_CASES = [
  ['500 words minimum', [], [500], { rule: 'minWords', value: 500 }],
  ['500 words at least', [], [500], { rule: 'minWords', value: 500 }],
  ['Write 500 words minimum.', [], [500], { rule: 'minWords', value: 500 }],
  ['500 words min', [], [500], { rule: 'minWords', value: 500 }],
  ['1,000 words minimum', [], [1000], { rule: 'minWords', value: 1000 }],
  ['under 100 words or more concise', [99], [], { rule: 'maxWords', value: 99 }],
  ['under 1,000 words or more concise', [999], [], { rule: 'maxWords', value: 999 }],
  ['100 words or more sources', [100], [], { rule: 'maxWords', value: 100 }],
  ['at most 3 bullets, 100 words minimum', [], [100], null],
];
for (const [text, max, min, count] of AFTER_CASES) {
  test(`"${text}" reads max ${JSON.stringify(max)}, min ${JSON.stringify(min)}`, () => {
    assert.deepEqual(wordBoundNumbers('maxWords', text), max);
    assert.deepEqual(wordBoundNumbers('minWords', text), min);
    assert.deepEqual(countCheck(text), count);
  });
}

// ---- punctuation between the direction phrase and "N words" (self-review 2026-12-05) ----------------------------------------------------------------------
for (const [text, rule] of [
  ['minimum: 100 words', 'minWords'], ['100 words, minimum', 'minWords'], ['100 words (minimum)', 'minWords'], ['100 words - minimum', 'minWords'], ['100 words; minimum', 'minWords'],
  ['max: 100 words', 'maxWords'], ['Takes 5 min. 100 words max', 'maxWords'], ['Keep it min. 100 words max', 'maxWords'], ['100 words (max)', 'maxWords'], ['100 words, maximum', 'maxWords'], ['No minimum. 100 words max', 'maxWords'],
]) {
  test(`"${text}" reads ${rule} 100`, () => assert.deepEqual(countCheck(text), { rule, value: 100 }));
}
test('Min. 100 words reads no direction', () => assert.deepEqual(countCheck('Min. 100 words'), { rule: 'maxWords', value: 100 }));
for (const text of ['100 words, at least 3 sources', '100 words; minimum 3 bullets']) {
  test(`"${text}": the minimum is about the other count, not the words number`, () => assert.notEqual(countCheck(text)?.rule, 'minWords'));
}
