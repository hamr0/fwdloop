// borrowed-from: bareloop tests/m20-am9d-word-edges.test.js@v0.67.1 (f87fc10a) and tests/r10-pick.test.js@v0.67.1 (f87fc10a) -- the blocks ce5391a7, 523fe238, ac3389a3 and 5a10977e added; bodies as the tag has them, the imports point at fwd's files
// (countCheck, keepOrDrop, wordBoundNumbers in src/blockpick.js; rowsFromAnswer in src/checkpick.js). The tag's new WORDS rows are kept here as their own table, so fwd's test/m20-am9d-word-edges.test.js stays as it was.
// M24 piece A: more word-bound phrases read the right way; the words question shows the AI's reading only for a whole number above 0. $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countCheck, keepOrDrop, wordBoundNumbers } from '../src/blockpick.js';
import { rowsFromAnswer } from '../src/checkpick.js';

const WORDS = [
  ['above', 'minWords', 81],
  ['shorter than', 'maxWords', 79], ['no shorter than', 'minWords', 80], ['not shorter than', 'minWords', 80], ['not above', 'maxWords', 80],
];

for (const [word, rule, value] of WORDS) {
  test(`"${word} 80 words" reads ${rule} ${value}, and keep-or-drop takes that number`, () => {
    const text = `${word} 80 words`;
    assert.deepEqual(countCheck(text), { rule, value });
    assert.deepEqual(keepOrDrop(text, { rule, value }), { kept: true, check: { rule, value } });
  });
}

test('"80 words or longer" reads minWords 80 (the after side, like "or more")', () => {
  assert.deepEqual(countCheck('80 words or longer'), { rule: 'minWords', value: 80 });
  assert.deepEqual(keepOrDrop('80 words or longer', { rule: 'minWords', value: 80 }), { kept: true, check: { rule: 'minWords', value: 80 } });
});

// hamr ruling 2026-12-06: "not longer than / no longer than N" say at most N. The number was N by the default anyway; what only the table changes is that code READ a direction (said), so an AI pick the other way is kept beside it as aiOther.
for (const phrase of ['not longer than', 'no longer than']) {
  test(`"${phrase} 100 words" reads maxWords 100 from the table: an AI minWords pick is kept as aiOther`, () => {
    const text = `${phrase} 100 words`;
    assert.deepEqual(countCheck(text), { rule: 'maxWords', value: 100 });
    const [row] = /** @type {any[]} */ (rowsFromAnswer([{ line: 1, rule: 1, text }], { checks: [{ line: 1, guardrail: 1, rule: 'minWords', value: 100 }] }));
    assert.deepEqual(row.check, { rule: 'maxWords', value: 100 });
    assert.deepEqual(row.aiOther, { rule: 'minWords', value: 100 });
  });
}

test('rowsFromAnswer: the AI\'s other-way reading is kept (aiOther) only when its value is a whole number above 0; text, markup, 0, negative or fractional values carry none', () => {
  const rs = [{ line: 1, rule: 1, text: '500 words minimum' }];
  for (const value of ['xxxx"<b>', 0, -3, 2.5, null, undefined]) {
    const [row] = /** @type {any[]} */ (rowsFromAnswer(rs, { checks: [{ line: 1, guardrail: 1, rule: 'maxWords', value }] }));
    assert.deepEqual(row.check, { rule: 'minWords', value: 500 });
    assert.equal(row.aiOther, undefined, String(value));
  }
  assert.deepEqual(/** @type {any[]} */ (rowsFromAnswer(rs, { checks: [{ line: 1, guardrail: 1, rule: 'maxWords', value: 500 }] }))[0].aiOther, { rule: 'maxWords', value: 500 });
});

// fwd (M24 Done when / Must fail): the three signed draft cases, at 100, and the words bound each carries
for (const [text, rule, value] of [
  ['not shorter than 100 words', 'minWords', 100], ['no shorter than 100 words', 'minWords', 100], ['above 100 words', 'minWords', 101], ['100 words or longer', 'minWords', 100],
  ['shorter than 100 words', 'maxWords', 99],
]) {
  test(`M24: "${text}" carries ${rule} ${value} and no other words bound`, () => {
    assert.deepEqual(countCheck(text), { rule, value });
    assert.deepEqual(wordBoundNumbers(rule, text), [value]);
    assert.deepEqual(wordBoundNumbers(rule === 'minWords' ? 'maxWords' : 'minWords', text), []);
  });
}

// fwd: "not above N words" gave maxWords N by the default before too; what the row changes is that code READ the direction, so an AI minWords pick is kept beside it (as the tag's "not longer than" test above)
test('M24: "not above 100 words" is read (said), so an AI minWords pick is kept as aiOther', () => {
  const [row] = /** @type {any[]} */ (rowsFromAnswer([{ line: 1, rule: 1, text: 'not above 100 words' }], { checks: [{ line: 1, guardrail: 1, rule: 'minWords', value: 100 }] }));
  assert.deepEqual(row.check, { rule: 'maxWords', value: 100 });
  assert.deepEqual(row.aiOther, { rule: 'minWords', value: 100 });
});
