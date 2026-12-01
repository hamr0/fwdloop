// M21 am12 batch 9b (signed 2026-12-01): every person-facing sentence of the check-building files moves into an owner (src/refusalwords.js) with the SAME words.
// Red first: test/fixtures/m21-am12-9b-rows.json lists the 297 old file:line literals (HEAD a4374577); this file fails while any of them stands in its old file.
// Must fail when: a listed literal still stands in its file; a moved sentence changes by a byte; the 7 raw-checker files change.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { wordlist } from '../scripts/wordlist.mjs';
import * as W from '../src/refusalwords.js';
import { plainShapeItem, plainShapeGap, shapeItemOfPlain, measuredWords } from '../src/shapewords.js';
import { TIE_PICK_SAY } from '../src/pageask.js';
import { MAP_UNREADABLE } from '../src/pagemap.js';
import { plainWords } from '../src/checkwords.js';
import { checkAsks } from '../src/checkpick.js';
import { columnQuestion, columnTieQuestion } from '../src/sheetfind.js';
import { readingQuestion, HOW_TO_ANSWER, decidedWords, panelQuestionText } from '../src/pageask.js';
import { leftRuleLine, dropSentence } from '../src/pagedropwords.js';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const OLD = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm21-am12-9b-rows.json'), 'utf8'));

test('9b: no old literal stands in its file (every sentence lives in an owner)', () => {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    const standing = [];
    for (const file of [...new Set(OLD.map((r) => r.file))]) {
      const now = new Set(wordlist([file]).map((r) => r.text));
      for (const r of OLD.filter((o) => o.file === file)) if (now.has(r.text)) standing.push(`${r.file}:${r.line} ${JSON.stringify(r.text).slice(0, 70)}`);
    }
    assert.deepEqual(standing, [], `${standing.length} old literals stand`);
  } finally { process.chdir(cwd); }
});

// the old texts that are not an owner row word for word: each is composed in the owner (a table, a shared tail or a look kind), so it is asserted by its OUTPUT, byte for byte,
// through the real owner or door. Every other old text must be a row of src/refusalwords.js (the word list reads it there, same bytes).
const COMPOSED = new Set([
  'src/pageask.js\nThis question has a list to choose from: pick one of the columns, or Drop it. Nothing was saved.', 'src/pagelook.js\nthe call about the page failed: {}',
  "src/pagemap.js\nThe AI's answer about the page was not readable twice. Nothing was signed.", 'src/shapelook.js\nthe call about the shape of the answer failed: {}', 'src/shapelook.js\nabout the page',
  'src/shapelook.js\nabout the shape of the answer', 'src/sheetlook.js\nthe call about the sheet failed: {}', 'src/sheetlook.js\nabout the page', 'src/sheetlook.js\nabout the sheet',
  ...[56, 64, 67, 71, 73, 74, 75, 76, 77, 78, 79, 80, 81, 98, 99, 121, 137].flatMap((n) => OLD.filter((o) => o.file === 'src/shapewords.js' && o.line === n).map((o) => `${o.file}\n${o.text}`)),
]);

test('9b: every old sentence not composed is a row of the owner, byte for byte', () => {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    const own = new Set(wordlist(['src/refusalwords.js']).map((r) => r.text));
    const lost = OLD.filter((o) => !own.has(o.text) && !COMPOSED.has(`${o.file}\n${o.text}`)).map((o) => `${o.file}:${o.line} ${JSON.stringify(o.text).slice(0, 70)}`);
    assert.deepEqual(lost, []);
  } finally { process.chdir(cwd); }
});

test('9b: the composed shape item and gap sentences read byte for byte as before', () => {
  const at = 'item 2';
  const f = '"name"';
  const item = (reason) => plainShapeItem(`#1:name:${reason}`);
  assert.equal(plainShapeItem('#1:item-not-object'), 'item 2 is not an object with named fields');
  assert.equal(plainShapeItem('#1:unreadable'), 'item 2 could not be read');
  assert.equal(plainShapeItem('#1:unknown-field:x'), 'item 2 has a field "x" that the job does not ask for');
  assert.equal(item('too-long:chars:201>200'), `${at}: ${f} is too long (201 characters, at most 200)`);
  assert.equal(item('too-short:words:1<3'), `${at}: ${f} is too short (1 words, at least 3)`);
  assert.equal(item('count-over:5>4'), `${at}: ${f} has 5 entries, at most 4 are allowed`);
  assert.equal(item('count-under:1<2'), `${at}: ${f} has 1 entries, at least 2 are required`);
  assert.equal(item('too-many:99>50'), `${at}: ${f} has too many entries to check (99 against a limit of 50)`);
  assert.equal(plainShapeItem('#1:a.b:unknown-field:z'), `${at}: "a.b" has a field "z" that the job does not ask for`);
  const tails = {
    'missing': 'is missing', 'wrong-type': 'is not the kind of value the job asks for', 'not-one-of': 'is not one of the allowed values', 'wrong-value': 'does not have the value the job asks for',
    'under': 'is below the lowest value allowed', 'over': 'is above the highest value allowed', 'not-a-list': 'is not a list', 'unreadable': 'could not be read', 'duplicate': 'repeats an earlier entry',
    'bad-number': 'is not a number as written', 'bad-money': 'is not a money amount as written', 'bad-date': 'is not a date as written', 'bad-time': 'is not a time as written', 'bad-url': 'is not a web address as written',
  };
  for (const [reason, tail] of Object.entries(tails)) {
    assert.equal(item(reason), `${at}: ${f} ${tail}`);
    assert.equal(shapeItemOfPlain(`${at}: ${f} ${tail}`), `#1:name:${reason}`, `the reader inverts ${reason}`);
  }
  assert.equal(item('something-new'), `${at}: ${f} something-new`);
  assert.equal(shapeItemOfPlain('item 3 is not an object with named fields'), '#2:item-not-object');
  assert.equal(shapeItemOfPlain('item 3 could not be read'), '#2:unreadable');
  assert.equal(shapeItemOfPlain('item 3 has a field "q" that the job does not ask for'), '#2:unknown-field:q');
  assert.equal(shapeItemOfPlain(`${at}: ${f} has 5 entries, at most 4 are allowed`), '#1:name:count-over:5>4');
  assert.equal(shapeItemOfPlain(`${at}: ${f} has 1 entries, at least 2 are required`), '#1:name:count-under:1<2');
  const g = { at: 'line 4', file: 'out.json' };
  assert.equal(plainShapeGap(g, { kind: 'missing' }), 'line 4: out.json has no "results" list — give a list of items, one object per item');
  assert.equal(plainShapeGap(g, { kind: 'count-under', measured: 1, limit: 3 }), 'line 4: "results" lists 1 item(s), at least 3 are required');
  assert.equal(plainShapeGap(g, { kind: 'count-over', measured: 9, limit: 3 }), 'line 4: "results" lists 9 item(s), at most 3 are allowed');
  assert.equal(measuredWords(undefined), 'something else');
});

test('9b: the look words, the column tie and the signed tails read byte for byte as before', () => {
  assert.equal(TIE_PICK_SAY, 'This question has a list to choose from: pick one of the columns, or Drop it. Nothing was saved.');
  assert.equal(MAP_UNREADABLE, "The AI's answer about the page was not readable twice. Nothing was signed.");
  assert.equal(W.lookUnreadableText('sheet'), "The AI's answer about the sheet was not readable twice. Nothing was signed.");
  assert.equal(W.lookUnreadableText('shape'), "The AI's answer about the shape of the answer was not readable twice. Nothing was signed.");
  assert.equal(W.lookCallFailedText('page', 'boom'), 'the call about the page failed: boom');
  assert.equal(W.lookCallFailedText('sheet', 'boom'), 'the call about the sheet failed: boom');
  assert.equal(W.lookCallFailedText('shape', 'boom'), 'the call about the shape of the answer failed: boom');
});

test('9b: the check words, the Ask questions and the drop words read byte for byte as before, through the real readers', () => {
  const c = (rule, more = {}) => plainWords({ rule, ...more });
  assert.equal(c('nonEmpty'), 'the answer is not empty');
  assert.equal(c('maxWords', { value: 50 }), 'at most 50 words');
  assert.equal(c('minWords', { value: 5 }), 'at least 5 words');
  assert.equal(c('maxLines', { value: 3 }), 'at most 3 lines');
  assert.equal(c('listItems', { value: 4 }), 'exactly 4 list items');
  assert.equal(c('maxListItems', { value: 4 }), 'at most 4 list items');
  assert.equal(c('minListItems', { value: 2 }), 'at least 2 list items');
  assert.equal(c('sections', { names: ['A', 'B'] }), 'sections named A, B');
  assert.equal(c('sectionOrder', { names: ['A', 'B'] }), 'sections named A, B, in that order');
  assert.equal(c('sectionWords', { names: ['A'], wordsPerSection: 20 }), 'sections named A, each about 20 words');
  assert.equal(c('mustCarry', { phrases: ['x', 'y'] }), 'the answer carries x, y');
  assert.equal(c('blockLines', { size: 3, phrases: ['x'] }), 'blocks of 3 lines, each carrying x');
  assert.equal(c('other'), 'a other check');
  const [ask] = checkAsks([{ line: 2, rule: 1, text: 'short', check: { rule: 'maxWords', value: 50 }, why: null }]);
  assert.equal(ask.question, 'Line 2, guardrail "short": I propose at most 50 words. Answer "agree" to use it, or type your own words (your answer replaces that ~ rule on line 2), or answer "drop it" to leave it Not checked.');
  const [no] = checkAsks([{ line: 2, rule: 1, text: 'short', check: null, why: 'no entry' }]);
  assert.equal(no.question, 'Line 2, guardrail "short": I can\'t check this. Your own words, or Not checked? Type your own words (your answer replaces that ~ rule on line 2), or answer "drop it" to leave it Not checked.');
  assert.equal(HOW_TO_ANSWER(7, false), 'Type your own words (your answer replaces that ~ rule on line 7), or answer "drop it" to leave it Not checked.');
  assert.equal(readingQuestion(3, 'under 5', 'less than 5'), 'Your line 3 says "under 5". I read it as: less than 5. Agree? Answer "agree", or type your own reading (your answer replaces that ~ rule on line 3).');
  assert.equal(panelQuestionText({ question: readingQuestion(3, 'under 5', 'less than 5'), line: 3, source: 'look' }), 'Your line 3 says "under 5". I read it as: less than 5. Agree?');
  assert.equal(columnQuestion('Price', { column: 'Amount', numbers: 40, rows: 40 }, 4), "no column 'Price'; 'Amount' has numbers in 40 of 40 rows. Use it? Answer \"agree\", or type your own words (your answer becomes the agent's check on line 4).");
  assert.equal(columnTieQuestion('Price', ['A', 'B'], 4), "I found 2 columns matching 'Price': A, B. Choose one. (your answer replaces that ~ rule on line 4).");
  assert.equal(decidedWords({ choice: 'agree', words: 'w' }), 'agreed — w');
  assert.equal(decidedWords({ choice: 'rule', words: 'w' }), 'you wrote — w');
  assert.equal(decidedWords({ choice: 'drop' }), 'dropped — Not checked');
  assert.equal(leftRuleLine('looks tidy'), 'not checked · "looks tidy" — You chose to leave it Not checked, so you judge it at Accept.');
  assert.equal(dropSentence({ reason: 'not-on-page', word: 'x' }), '"x" is not written on the page.');
  assert.equal(dropSentence({ reason: 'sign-twice', word: 'x', other: 'unit' }), '"x" was listed twice, as a unit and as a currency; it is used once, as the unit.');
  assert.equal(dropSentence({ reason: 'lang-not-on-page', other: 'de' }), `the page shows no month name in ${'German'}, so the date is not checked.`);
  assert.equal(dropSentence({ reason: 'zzz', word: 'q' }), '"q" was left out.');
});
