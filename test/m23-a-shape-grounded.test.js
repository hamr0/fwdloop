// borrowed-from: bareloop tests/shape-build.test.js@v0.67.0 (ee2bf367) -- the boundGrounded block abf94a95 added; body unedited. M23 piece A. $0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundGrounded } from '../src/shapebuild.js';

// a words bound is grounded only in the direction the rule's own words say (wordBoundNumbers, one owner); "under N" sent as N and "at most N" sent as N-1 stay, lawOfWords signs them
for (const [text, key, v, ok] of [
  ['under 100 words', 'minWords', 100, false],
  ['not under 100 words, more than 3 sources', 'minWords', 3, false],
  ['not under 100 words, more than 3 sources', 'minWords', 100, true],
  ['at most 100 words', 'maxWords', 101, false],
  ['under 100 words', 'maxWords', 100, true],
  ['the summary is more than 5 words', 'minWords', 6, true],
  ['the summary is more than 5 words', 'maxWords', 5, false],
  ['under 100 words, with more than 3 sources', 'minWords', 100, false],
  ['no more than 100 words, over 3 sources', 'minWords', 100, false],
  ['not under 100 words', 'maxWords', 100, false],
]) {
  test(`boundGrounded: "${text}" + ${key} ${v} is ${ok ? 'grounded' : 'not grounded'}`, () => {
    assert.equal(boundGrounded(key, v, text), ok);
  });
}
