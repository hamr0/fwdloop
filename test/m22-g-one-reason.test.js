// M22 piece G (F309): a Not checked row gives ONE reason. Copied from bareloop v0.66.0 (loop commit 26010bf2); each test names the break that turns it red.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as pw from '../src/pagedropwords.js';
import { dropRows, dropLine, dropSentence, isReadNote } from '../src/pagedropwords.js';
import { lineRules } from '../src/pagebits.js';
import { applyPageWords } from '../src/pagelook.js';
import { renderLookReport } from '../src/inputlook.js';
import { CheckBlock } from '../src/checkblock.js';

const JOB = [{ n: 1, text: 'Read the page', rules: [] }, { n: 2, text: 'list flights', rule: 'nonstop', rules: ['nonstop'] }];
const WORD = { line: 2, rule: 1, fact: 'Stops', word: 'StaticText', reason: 'n2' };
const WHOLE = { line: 2, rule: 1, fact: 'Stops', reason: 'no-label' };

test('dropRows: a whole-fact drop is ONE row with ONE sentence; the words it lost are a row of notes (red: they were glued into one row)', () => {
  const rows = dropRows([WORD, WHOLE]);
  assert.equal(rows.length, 2);
  const whole = rows.find((r) => r.full);
  assert.deepEqual(whole?.sentences, ['No word on this page reads "Stops" safely.']);
  const notes = rows.find((r) => !r.full);
  assert.equal(notes?.sentences.length, 1);
  assert.match(String(notes?.sentences[0]), /StaticText/);
});

test('lookWhyOf: the whole-fact row says its first sentence only, a row of notes says them all', () => {
  assert.equal(pw.lookWhyOf({ full: true, sentences: ['one.', 'two.'] }), 'one.');
  assert.equal(pw.lookWhyOf({ full: false, sentences: ['one.', 'two.'] }), 'one. two.');
  assert.equal(pw.lookWhyOf({ full: true, sentences: [] }), '');
});

test('dropLine: the whole-fact line is the rule as written plus the ONE reason; the notes line says the notes (red: one line said both)', () => {
  const [a, b] = dropRows([WORD, WHOLE]);
  const lines = [a, b].map((r) => dropLine(r, JOB, lineRules));
  const whole = lines.find((l) => /No word on this page/.test(l));
  assert.equal(whole, 'line 2: "nonstop" — No word on this page reads "Stops" safely.');
  const note = lines.find((l) => /StaticText/.test(l));
  assert.ok(note && !/No word on this page/.test(note), note);
  assert.equal(isReadNote(String(note), []), true, 'the notes line is a reading note, not Not checked');
  assert.equal(isReadNote(String(whole), []), false, 'the whole-fact line stays Not checked');
});

test('a row that already had ONE reason is unchanged', () => {
  const rows = dropRows([{ line: 2, fact: 'Stops', reason: 'no-label' }]);
  assert.equal(rows.length, 1);
  assert.equal(dropLine(rows[0], JOB, lineRules), 'line 2: "Stops" — No word on this page reads "Stops" safely.');
  assert.equal(dropSentence({ line: 1, fact: 'f', reason: 'zzz-unknown', word: 'w' }), '"w" was left out.');
});

test('renderLookReport: NOT CHECKED carries the one reason, LEFT OUT carries the notes (red: NOT CHECKED said both)', () => {
  const out = renderLookReport({ facts: [], dropped: [WORD, WHOLE], prose: [], notFound: [] });
  assert.match(out, /NOT CHECKED \(rule 1\): "Stops" - No word on this page reads "Stops" safely\.$/m);
  assert.match(out, /LEFT OUT of "Stops" \(the rest is still checked\): .*StaticText/);
  assert.doesNotMatch(out, /NOT CHECKED[^\n]*StaticText/);
});

test('the check block: a dropped rule row says its ONE reason (red: it said the notes then the reason)', () => {
  const b = new CheckBlock({ texts: { p: 'Flights\nNonstop 120 euros\n' }, labels: ['p'], asks: false });
  b.fromJob(JOB);
  b.addLook([], [WORD, WHOLE]);
  b.reconcile();
  const row = b.rows.find((r) => r.kind === 'rule' && r.rule === 1);
  assert.equal(row?.state, 'not-checked');
  assert.equal(row?.reason, 'No word on this page reads "Stops" safely.');
});

const TEXT = 'Nonstop\n$120\nNonstop\n1 stop\n';
const MAP = (/** @type {string} */ second) => ({ facts: [{ name: 'stops', from: 'line 2 rule 1', shape: 'phrase', words: ['Nonstop'] }, { name: second, from: 'line 2', shape: 'phrase', words: ['Nonstop'] }] });

test('S1: two facts of ONE name say "was listed twice; it is checked once", of the dropped fact, never "X would read the same value as X" (red: it did)', () => {
  const r = applyPageWords(TEXT, MAP('stops'), JOB);
  const lines = dropRows(r.dropped).map((row) => dropLine(row, JOB, lineRules));
  assert.deepEqual(lines, ['line 2: "stops" — "stops" was listed twice; it is checked once.']);
  assert.equal(isReadNote(lines[0], ['stops']), true, 'a note while the kept fact is signed');
  assert.equal(isReadNote(lines[0], []), false, 'not a note when the kept fact is not signed');
});

test('S1: a differently named copy keeps the sentence it always had, tied to the dropped fact', () => {
  const r = applyPageWords(TEXT, MAP('nonstop'), JOB);
  const lines = dropRows(r.dropped).map((row) => dropLine(row, JOB, lineRules));
  assert.deepEqual(lines, ['line 2: "nonstop" — "nonstop" would read the same value as "stops". The page gives no second label for it.']);
  assert.equal(isReadNote(lines[0], ['stops']), true);
});
