// M25 D: bareguard 0.43's whole-field gap `too-many-entries` reads in plain words, word for word as bareloop v0.68.0 (41e48d8a): one owner, src/refusalwords.js. $0, no model.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainShapeGap } from '../src/shapewords.js';
import * as rw from '../src/refusalwords.js';

test('M25 D: a too-many-entries gap reads the tag\'s sentence, not the raw code', () => {
  const g = { at: 'line 2', file: 'out.json' };
  assert.equal(plainShapeGap(g, { kind: 'too-many-entries', measured: 1000001, limit: 1000000 }), 'line 2: "results" holds too many list entries to check (1000001 against a limit of 1000000)');
  assert.equal(rw.gapTooManyEntriesText('line 2', '"results"', 5, 3), 'line 2: "results" holds too many list entries to check (5 against a limit of 3)');
});
