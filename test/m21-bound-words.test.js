// M21 item 7: ONE reader of "under / fewer than / below / less than N" (src/blockpick.js FEWER_THAN, through `underNumbers`).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { underNumbers } from '../src/blockpick.js';
import { upper } from '../src/shaperows.js';

test('upper: "under N+1" only when the words really say under N+1; "not under 5", "no fewer than 5" and "thunder 5" are not "under 5"', () => {
  assert.equal(upper(4, 'words', 'under 5 words'), 'under 5 words');
  assert.equal(upper(4, 'words', 'fewer than 5 words'), 'under 5 words');
  assert.equal(upper(4, 'words', 'less than 5 words'), 'under 5 words');
  assert.equal(upper(4, 'words', 'below 5 words'), 'under 5 words');
  for (const said of ['not under 5 words', 'no fewer than 5 words', 'thunder 5 words']) assert.equal(upper(4, 'words', said), 'at most 4 words', said);
  assert.equal(upper(4, 'words', 'at most 4 words'), 'at most 4 words');
});

test('upper and underNumbers read the same words', () => {
  for (const said of ['under 5 words', 'not under 5 words', 'no fewer than 5', 'thunder 5', 'Fewer than 5 and below 7', '']) {
    assert.equal(upper(4, '', said) === 'under 5', underNumbers(said).includes(5), said);
  }
});

test('guard: only src/blockpick.js spells the under / fewer than / below word list', () => {
  const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
  const ALLOW = new Map([
    ['src/blockpick.js', 'the one owner'],
    ['src/rubricstep.js', 'money directions (under $500): the number carries a currency, a different question'],
    ['src/checkpick.js', 'the drafter prompt text, not a reader'],
    ['src/shapebuild.js', 'a comment'], ['src/shapewords.js', 'a comment'], ['src/pageplace.js', 'an unrelated sentence'], ['src/shaperows.js', 'a comment'],
  ]);
  const hits = [];
  for (const n of readdirSync(path.join(ROOT, 'src'))) {
    if (!n.endsWith('.js') || ALLOW.has(`src/${n}`)) continue;
    readFileSync(path.join(ROOT, 'src', n), 'utf8').split('\n').forEach((l, i) => { if (/\(\?:fewer\|less\)|fewer than\|less than|under\|fewer than/i.test(l)) hits.push(`src/${n}:${i + 1}`); });
  }
  assert.deepEqual(hits, []);
});
