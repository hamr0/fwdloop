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
