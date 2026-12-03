// M22 piece 3: bareloop v0.66.0 src/refusalwords.js:2711 lists 'reads-no-amount' among the word reasons that are read notes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isReadNote, splitReadNotes } from '../src/pagedropwords.js';

const LINE = 'line 2: "price labels before amount" — The page never shows an amount next to "EUR", so it was not used to write the price.';

test('a reads-no-amount drop of one word is a read note, not a Not checked item', () => {
  assert.equal(isReadNote(LINE), true);
  assert.deepEqual(splitReadNotes([LINE]), { notChecked: [], readNotes: [LINE] });
});
