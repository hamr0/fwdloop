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
