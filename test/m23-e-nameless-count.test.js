// borrowed-from: bareloop tests/unbuilt-nameless-count.test.js@v0.67.0 (ee2bf367)
// M23 piece E (cc141a6f): a suggested check with no words and no name reads without an empty `count ""`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CheckBlock } from '../src/checkblock.js';

const blockWith = (/** @type {any[]} */ rows) => Object.assign(Object.create(CheckBlock.prototype), { rows });
const hidden = (/** @type {any} */ over) => ({ line: 1, kind: 'count', hidden: true, reason: 'a result count needs a fact to count; this line has none', ...over });

test('no words and no name: the sentence names the kind and carries no empty quotes', () => {
  const [u] = blockWith([hidden({})]).unbuiltSuggestions();
  assert.equal(u.text, 'A suggested count check was not built: a result count needs a fact to count; this line has none');
  assert.doesNotMatch(u.text, /""/);
});

test('with words or a name the sentence is unchanged', () => {
  const [a] = blockWith([hidden({ kind: 'phrase', words: ['12 results'] })]).unbuiltSuggestions();
  assert.match(a.text, /^A suggested check was not built \(phrase "12 results"\): /);
  const [b] = blockWith([hidden({ name: 'nonstop' })]).unbuiltSuggestions();
  assert.match(b.text, /^A suggested check was not built \(count "nonstop"\): /);
});
