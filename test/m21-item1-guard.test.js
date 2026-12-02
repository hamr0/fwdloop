// M21 am12 item 6 (the item 1 guard): "A guard test fails if a src or bin file builds a
// person-facing sentence outside the owners (a short allow-list, each with its reason)."
// Reads every src/ and bin/ file through wordlist(), sorts each row with applyRules and the
// saved sorts (a typed sort, never a regex on prose). Plants are in memory, never files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { wordlist } from '../scripts/wordlist.mjs';
import { applyRules, CATS, MIXED_OWNER_FILES, OWNER_FILES } from '../scripts/wordlist-rules.mjs';

const SORTS = JSON.parse(readFileSync(new URL('../scripts/wordlist-sorts.json', import.meta.url), 'utf8'));

// am12 item 5: the raw checker text stays (am8 item 8 option A): "that red's raw text stays in
// the `> ` line and the CLI print as today"; the drafter's retry text is unchanged. One entry per file.
const RAW_CHECKER = 'am8 item 8 option A: a red no plain rule matches keeps its raw text in the `> ` line and the CLI print as today';
// One entry per file (am12 item 5: the 7 files of item 2 batch 9b, 405 rows). M21 am9 item 5's entries
// (Plan hash:, (hash <12>...), plan <8>/<12>, ARBITER_HEADING, duration()) hold no `person` row after
// the 9a re-sort (label / dev, each with its reason in scripts/wordlist-sorts.json), so an entry for
// them would be an entry with no matching row, which this guard refuses.
export const ALLOW = Object.fromEntries([
  'src/declaration.js', 'src/citedcheck.js', 'src/rubricstep.js', 'src/sheetchecks.js',
  'src/placerule.js', 'src/citedwords.js', 'src/checklistsign.js',
].map((f) => [f, { reason: RAW_CHECKER }]));

// Returns the list of failures (strings); empty = pass.
export function guard(rows, sorts, allow) {
  const bad = [];
  const hit = new Set();
  for (const r of rows) {
    const where = `${r.file}:${r.line} ${JSON.stringify(r.text.slice(0, 70))}`;
    const s = applyRules(r) || sorts[r.file]?.[r.text];
    if (!s) { bad.push(`unsorted: ${where}`); continue; }
    if (!CATS.includes(s.cat)) { bad.push(`unknown cat "${s.cat}": ${where}`); continue; }
    if (s.cat !== 'person') continue;
    if (allow[r.file]) { hit.add(r.file); continue; }
    if (s.owner && s.owner !== r.file) { bad.push(`person row whose owner is another file (${s.owner}): ${where}`); continue; }
    if (s.batch) { bad.push(`person row with the batch tag standing as a pass: ${where}`); continue; }
    const owned = OWNER_FILES.includes(r.file) || (MIXED_OWNER_FILES.includes(r.file) && s.owner === r.file);
    if (!owned) bad.push(`person row outside an owner: ${where}`);
  }
  for (const [file, e] of Object.entries(allow)) {
    if (!e || typeof e.reason !== 'string' || !e.reason.trim()) bad.push(`allow-list entry without a reason: ${file}`);
    if (!hit.has(file)) bad.push(`allow-list entry with no matching person row: ${file}`);
  }
  return bad;
}

const plant = (file, text = 'This is a brand new sentence a person reads', ctx = 'return') => ({ file, line: 1, kind: 'string', text, ctx });
const person = (extra) => ({ [extra.file]: { [extra.text]: { cat: 'person', ...extra.sort } } });

test('the build: every src/ and bin/ row is sorted, and no person row stands outside an owner or the allow-list', () => {
  const rows = wordlist(['src/', 'bin/fwdloop']);
  assert.ok(rows.length > 3000, 'the word list reads the tree');
  const bad = guard(rows, SORTS, ALLOW);
  assert.deepEqual(bad, [], `${bad.length} failure(s):\n` + bad.join('\n'));
});

test('planted: a new sentence in src/ fails, then passes moved into src/refusalwords.js', () => {
  assert.equal(guard([plant('src/newthing.js')], {}, {}).length, 1);
  const p = plant('src/newthing.js');
  assert.match(guard([p], person({ file: p.file, text: p.text, sort: { owner: 'src/refusalwords.js' } }), {})[0], /owner is another file/);
  assert.deepEqual(guard([plant('src/refusalwords.js')], {}, {}), []);
});

test('planted: a new sentence in bin/fwdloop fails, then passes moved into src/refusalwords.js', () => {
  assert.equal(guard([plant('bin/fwdloop')], {}, {}).length, 1);
  assert.deepEqual(guard([plant('src/refusalwords.js')], {}, {}), []);
});

test('planted: the same sorted person with the batch tag fails (batch is not a pass)', () => {
  for (const file of ['src/newthing.js', 'bin/fwdloop', 'src/books.js']) {
    const p = plant(file);
    const bad = guard([p], person({ file, text: p.text, sort: { batch: 4 } }), {});
    assert.equal(bad.length, 1, file);
    assert.match(bad[0], /batch tag/);
  }
});

test('planted: the same sorted person with another file as owner fails', () => {
  const p = plant('src/newthing.js');
  const bad = guard([p], person({ file: p.file, text: p.text, sort: { owner: 'src/reasons.js' } }), {});
  assert.equal(bad.length, 1);
  assert.match(bad[0], /owner is another file/);
  const q = plant('src/books.js');
  assert.match(guard([q], person({ file: q.file, text: q.text, sort: { owner: 'src/reasons.js' } }), {})[0], /owner is another file/);
});

test('planted: a mixed file that names itself as owner passes', () => {
  const p = plant('src/books.js');
  assert.deepEqual(guard([p], person({ file: p.file, text: p.text, sort: { owner: 'src/books.js' } }), {}), []);
});

test('planted: an allow-list entry with no reason fails, a blank reason fails, one with no row fails', () => {
  const p = plant('src/declaration.js');
  const sorts = person({ file: p.file, text: p.text, sort: { batch: 4 } });
  assert.deepEqual(guard([p], sorts, { 'src/declaration.js': { reason: RAW_CHECKER } }), []);
  assert.match(guard([p], sorts, { 'src/declaration.js': {} })[0], /without a reason/);
  assert.match(guard([p], sorts, { 'src/declaration.js': { reason: '  ' } })[0], /without a reason/);
  assert.match(guard([p], sorts, { 'src/declaration.js': { reason: RAW_CHECKER }, 'src/citedcheck.js': { reason: RAW_CHECKER } })[0], /no matching person row: src\/citedcheck.js/);
});

test('planted: an unsorted row fails', () => {
  assert.match(guard([plant('src/newthing.js')], {}, {})[0], /unsorted/);
});

test('every allow-list entry carries a reason', () => {
  for (const [f, e] of Object.entries(ALLOW)) assert.ok(e.reason && e.reason.trim(), f);
});
