// M20 am9d: "under / fewer than / below / less than N words" is at most N-1, "more than / over N words" is at least N+1; "at most / no more than / up to / at least / no fewer than N" stay N.
// Both paths end the same: code's own reader (countCheck) and the AI suggestion's keep-or-drop. $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countCheck, keepOrDrop } from '../src/blockpick.js';
import { SUGGEST_SYSTEM } from '../src/checkpick.js';
import { closeSoftgreen } from '../src/closers.js';

const WORDS = [
  ['under', 'maxWords', 79], ['fewer than', 'maxWords', 79], ['below', 'maxWords', 79], ['less than', 'maxWords', 79],
  ['more than', 'minWords', 81], ['over', 'minWords', 81], ['longer than', 'minWords', 81], ['no longer than', 'maxWords', 80], ['not longer than', 'maxWords', 80],
  ['at most', 'maxWords', 80], ['no more than', 'maxWords', 80], ['up to', 'maxWords', 80], ['at least', 'minWords', 80], ['no fewer than', 'minWords', 80],
];

for (const [word, rule, value] of WORDS) {
  test(`"${word} 80 words" reads ${rule} ${value}, and keep-or-drop takes that number`, () => {
    const text = `${word} 80 words`;
    assert.deepEqual(countCheck(text), { rule, value });
    assert.deepEqual(keepOrDrop(text, { rule, value }), { kept: true, check: { rule, value } });
  });
}

test('keep-or-drop takes N-1 / N+1 for the strict words (and not N), nothing else', () => {
  assert.equal(keepOrDrop('at most 80 words', { rule: 'maxWords', value: 79 }).kept, false);
  assert.equal(keepOrDrop('at least 80 words', { rule: 'minWords', value: 81 }).kept, false);
  assert.equal(keepOrDrop('under 80 words', { rule: 'minWords', value: 81 }).kept, false, 'under gives no N+1');
  assert.equal(keepOrDrop('more than 80 words', { rule: 'maxWords', value: 79 }).kept, false, 'more than gives no N-1');
  assert.equal(keepOrDrop('under 80 words', { rule: 'maxWords', value: 78 }).kept, false);
  assert.equal(keepOrDrop('under 80 words', { rule: 'maxWords', value: 80 }).kept, false, "the rule's own edge is not a bound it allows");
  assert.equal(keepOrDrop('over 80 words', { rule: 'minWords', value: 80 }).kept, false);
});

test('an 80-word answer reds under "under 80 words" and passes "at most 80 words"', async () => {
  const text = Array.from({ length: 80 }, () => 'word').join(' ');
  const under = await closeSoftgreen({ text }, { picked: [countCheck('under 80 words')] });
  const atMost = await closeSoftgreen({ text }, { picked: [countCheck('at most 80 words')] });
  assert.equal(under.verdict, 'red');
  assert.equal(atMost.verdict, 'green');
});

test('the suggestion prompt says the same reading', () => {
  assert.match(SUGGEST_SYSTEM, /under \/ fewer than \/ below \/ less than N words': use maxWords N-1/);
  assert.match(SUGGEST_SYSTEM, /more than \/ over N words': use minWords N\+1/);
});
