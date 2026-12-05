// borrowed-from: bareloop tests/audit-action-words.test.js@v0.67.0 (ee2bf367) (a0ac918d) -- the claim, in fwd's table: the read tool's action word is `read`, because the same tool also lists folders. M23 piece H. $0.
// Named port: the tag's test reads the word off a whole Audit; fwd's table is `actionWords` (src/refusalwords.js, M21 am13c item 3), so it is asked there, and the Audit's own tests (test/m21-am13c-actions.test.js, test/m4d-am29-audit.test.js) read the same word.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { actionWords } from '../src/refusalwords.js';

test('the read tool reads as "read" (it also lists folders); every other action word is as it was', () => {
  assert.equal(actionWords('read'), 'read');
  assert.equal(actionWords('grep'), 'searched a file');
  assert.equal(actionWords('write'), 'wrote a file');
  assert.equal(actionWords('readDocx'), 'read a Word file');
  assert.equal(actionWords('addressCells'), 'read as a sheet');
  assert.equal(actionWords('barebrowse_goto'), 'barebrowse_goto');
});
