// M21 item 13: one helper each, every copy calling it. One guard per helper; an allow-list entry carries its reason.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const walk = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? walk(p) : (/\.js$|^fwdloop$/.test(n) ? [p] : []); });
const SRC = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'bin'))].map((f) => ({ rel: f.slice(ROOT.length + 1), lines: readFileSync(f, 'utf8').split('\n') }));
/** every `file:line` whose line matches `re`, minus the allow-listed files @param {RegExp} re @param {Map<string,string>} allow */
const find = (re, allow = new Map()) => SRC.filter((f) => !allow.has(f.rel)).flatMap((f) => f.lines.flatMap((l, i) => (re.test(l) ? [`${f.rel}:${i + 1}`] : [])));

test('13a guard: the plain-object predicate is written once (src/isrec.js)', () => {
  const allow = new Map([['src/isrec.js', 'the one owner']]);
  // the predicate spelled out: `typeof x === 'object' && !Array.isArray(x)` on the same name, and any local definition under another name
  assert.deepEqual(find(/typeof ([\w.?]+) === 'object' && !Array\.isArray\(\1\)/, allow), []);
  assert.deepEqual(find(/\b(?:const (?:isObj|isObject|isRec|isPlainObject) = (?!isRec\()|function (?:isObj|isObject|isRec|isPlainObject)\b)/, allow), []);
});

import { plural } from '../src/plural.js';
test('13b: plural is "n noun", the form of the three named copies it replaced', () => {
  assert.equal(plural(0, 'round', 'rounds'), '0 rounds');
  assert.equal(plural(1, 'round', 'rounds'), '1 round');
  assert.equal(plural(2, 'try', 'tries'), '2 tries');
});

test('13b guard: no "n noun + s" written by hand beside a count (the allow-list says why each stays)', () => {
  const allow = new Map([
    ['src/learn.js', 'bareloop-borrowed file whose import closure is pinned to learn.js + redact.js (test/m8-learn-b1.test.js)'],
    ['src/shapelook.js', 'the plural is of the rules, the count is not printed beside the noun (would change the sentence)'],
    ['src/launcher.js', 'line 208: `panel` + `s` with no count printed (would change the sentence)'],
  ]);
  assert.deepEqual(find(/\$\{[\w.?]+\} \$\{[\w.?]+ === 1 \? '\w+' : '\w+'\}|\$\{([\w.?]+)\} [\w ]+\$\{\1 === 1 \? '' : 's'\}/, allow), []);
  assert.deepEqual(find(/\b(?:const|let) plural = /, new Map([['src/plural.js', 'the one owner']])), []);
});

import { sameMonth } from '../src/monthly.js';
test('13c: sameMonth takes a Date, a millisecond count or an ISO string on either side; an unreadable one is not the same month', () => {
  const a = new Date(2026, 10, 3, 12);
  assert.equal(sameMonth(a, new Date(2026, 10, 29)), true);
  assert.equal(sameMonth(a.getTime(), new Date(2026, 10, 29).toISOString()), true);
  assert.equal(sameMonth(a, new Date(2026, 11, 1)), false);
  assert.equal(sameMonth(a, new Date(2025, 10, 3)), false);
  assert.equal(sameMonth(NaN, a), false);
});

test('13c guard: only src/monthly.js compares year and month', () => {
  assert.deepEqual(find(/getFullYear\(\) (===|\*)/, new Map([['src/monthly.js', 'the one owner']])), []);
});

import { askDeadlineState } from '../src/ask.js';
test('13d: askDeadlineState is strict at the edge (AT the deadline is still open) and names its third outcome', () => {
  const e = '2026-11-29T10:00:00.000Z';
  const ms = Date.parse(e);
  assert.equal(askDeadlineState(e, ms - 1), 'open');
  assert.equal(askDeadlineState(e, ms), 'open'); // identical timestamps: not past
  assert.equal(askDeadlineState(e, ms + 1), 'past');
  assert.equal(askDeadlineState(e, e), 'open'); // an ISO clock reads the same
  assert.equal(askDeadlineState(e, '2026-11-29T10:00:00.001Z'), 'past');
  for (const bad of [undefined, null, 'garbage', 12345, '']) assert.equal(askDeadlineState(bad, ms), 'unreadable', String(bad));
  assert.equal(askDeadlineState(e, 'garbage'), 'unreadable');
  assert.equal(askDeadlineState(e, NaN), 'unreadable');
});

test('13d guard: no file compares an ask deadline with a clock by hand (src/ask.js owns it)', () => {
  const re = /Date\.now\(\) [<>]=? (?:expiresMs|Date\.parse\()|Date\.parse\([\w.]*expiresAt\) [<>]=? Date\.now\(\)|Date\.parse\(nowIso\) [<>]=? Date\.parse\(/;
  assert.deepEqual(find(re), []);
});

import { wordCount } from '../src/wordcount.js';
test('13e: wordCount counts runs of non-space characters; empty or blank is 0', () => {
  assert.equal(wordCount(''), 0);
  assert.equal(wordCount('   \n '), 0);
  assert.equal(wordCount('one'), 1);
  assert.equal(wordCount('  two   words\nhere '), 3);
});

test('13e guard: no file counts words by splitting on whitespace by hand (closers.js counts as bareguard does, on purpose)', () => {
  assert.deepEqual(find(/\.split\(\/\\s\+\/\)(?:\.filter\(Boolean\))?\.length/, new Map([['src/wordcount.js', 'the one owner']])), []);
});

import { readAnswerObject } from '../src/jsonbrace.js';
import { parseMapAnswer } from '../src/pagemap.js';
import { parseShapeAnswer } from '../src/shapelook.js';
import { parseSheetAnswer } from '../src/sheetlook.js';
test('13f: readAnswerObject is one JSON object or {ok:false}; the three look readers use it', () => {
  assert.deepEqual(readAnswerObject(' {"a":1} '), { ok: true, value: { a: 1 } });
  for (const bad of ['[1]', '"x"', 'null', '7', '{"a":', '', undefined, null]) assert.deepEqual(readAnswerObject(bad), { ok: false }, String(bad));
  for (const read of [parseMapAnswer, parseSheetAnswer, parseShapeAnswer]) {
    for (const bad of ['[]', 'null', '"x"', '{', '{}', '{"facts":5,"shapes":5}']) assert.deepEqual(read(bad), { ok: false }, `${read.name} ${bad}`);
  }
  assert.equal(parseShapeAnswer('{"shapes":[]}').ok, true);
  assert.equal(parseMapAnswer('{"facts":[]}').ok, true);
});

test('13f guard: only src/jsonbrace.js opens an AI answer as JSON with the `String(text ?? "").trim()` prelude', () => {
  assert.deepEqual(find(/JSON\.parse\(String\(text \?\? ''\)\.trim\(\)\)/, new Map([
    ['src/jsonbrace.js', 'the one owner'],
    ['src/shapelook.js', "bareloop's text from SHAPE_CALL_LABEL through parseShapeAnswer is pinned to the tag byte for byte (test/m19-shapelook-strings.test.js)"],
  ])), []);
});

test('13a guard (negated form): no `x === null || typeof x !== "object" || Array.isArray(x)` by hand', () => {
  assert.deepEqual(find(/([\w.?]+) === null \|\| typeof \1 !== 'object' \|\| Array\.isArray\(\1\)|!([\w.?]+) \|\| typeof \2 !== 'object' \|\| Array\.isArray\(\2\)/, new Map([
    ['src/shapelook.js', "bareloop's text is pinned to the tag byte for byte (test/m19-shapelook-strings.test.js)"],
  ])), []);
});

import { CEILING_OUTPUT_TOKENS } from '../src/provider.js';
import { DEFAULT_REDO_CAP } from '../src/signed-text.js';
import { TICKET_LOOK_MS } from '../src/trigger-tickets.js';
import { lookProblemWords } from '../src/summary-words.js';
test('13g/13h/13i: the numbers are written once and the sentences read them', () => {
  assert.equal(CEILING_OUTPUT_TOKENS, 16000);
  assert.equal(DEFAULT_REDO_CAP, 3);
  assert.equal(TICKET_LOOK_MS, 15 * 60_000);
  assert.match(lookProblemWords({ why: 'x' }), new RegExp(`in ${TICKET_LOOK_MS / 60_000} minutes\\.$`));
});

test('13g guard: the 16000-token round is CEILING_OUTPUT_TOKENS, never a literal beside it', () => {
  assert.deepEqual(find(/\b16_?000\b/, new Map([['src/provider.js', 'the one owner']])), []);
});

test('13h guard: the redo-cap default is DEFAULT_REDO_CAP (src/signed-text.js), never a literal `?? 3`', () => {
  assert.deepEqual(find(/redoCap \?\? \d/), []);
});

test('13i guard: no sentence types the ticket look interval by hand', () => {
  assert.deepEqual(find(/\b15 (?:min|minutes)\b/, new Map([['src/trigger-tickets.js', 'the owner (its comment says the number)'], ['src/panel/scheduler.js', 'line 80 is a code comment, not a sentence a person reads']])), []);
});
