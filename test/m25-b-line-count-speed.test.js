// M25 B: jobLineCount (src/blockpick.js) reads a long job line in linear time. A person types the line with no length cap; a quadratic reader stalled the panel ("1.1.1.1." x 50,000 took seconds). $0, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jobLineCount } from '../src/blockpick.js';

const BOUND_MS = 1200; // the linear form takes a few ms; the quadratic one took seconds

/** @type {[string, string, number][]} */
const SHAPES = [
  ['dotted numbers', '1.1.1.1.', 50_000],
  ['comma numbers', '1,1,1,1,', 50_000],
  ['spaced numbers', '1 1 1 1 ', 120_000],
  ['between', 'between 1 ', 240_000],
  ['number words', 'one two ', 120_000],
  ['money signs', '$ 1 ', 120_000],
];

for (const [name, unit, size] of SHAPES) {
  test(`M25 B: jobLineCount stays fast on a long line of ${name}`, () => {
    const line = unit.repeat(Math.ceil(size / unit.length));
    const t0 = performance.now();
    jobLineCount(line);
    const ms = performance.now() - t0;
    assert.ok(ms < BOUND_MS, `${name}: ${line.length} chars took ${Math.round(ms)} ms (bound ${BOUND_MS})`);
  });
}

test('M25 B: jobLineCount gives the same answers on normal lines', () => {
  assert.deepEqual(jobLineCount('List 3 flights'), { min: 1 });
  assert.equal(jobLineCount('3 to 5 flights'), null);
  assert.equal(jobLineCount('between 3 and 5 flights'), null);
  assert.equal(jobLineCount('1.2-3 flights'), null);
  assert.deepEqual(jobLineCount('exactly 4 flights'), { min: 4, max: 4 });
  assert.deepEqual(jobLineCount('at least 4 flights'), { min: 4 });
  assert.deepEqual(jobLineCount('three stays'), { min: 1 });
  assert.equal(jobLineCount('flights under $ 200'), null);
  assert.equal(jobLineCount('flights under €200'), null);
  assert.equal(jobLineCount('2 plans and 3 add-ons'), null);
  assert.equal(jobLineCount('3-day trip'), null);
});
