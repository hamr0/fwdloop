// M21 am6 item 1: the word lister finds exactly the 2+ word literals, with a ctx tag.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

test('lists two-word strings and templates with ctx, skips one-word and comments', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wordlist-'));
  mkdirSync(join(dir, 'src'));
  const file = join(dir, 'src', 'planted.js');
  writeFileSync(file, [
    "const a = 'hello there';",
    "const b = 'single';",
    'const c = `n is ${x} here`;',
    "// a comment sentence here",
    "function f() { throw new Error('it broke badly'); }",
    "const o = { say: 'nothing was sent' };",
    "const g = () => { return 'two words'; };",
    "const h = '<button title=\"Save the job\">Go</button>';",
    "const m = '<div class=\"pv-cell nolbl\">';",
    "const n = '<outside root>';",
    "const p = 'arbiter: line {} field \"capUsd\" must be > 0, got {}';",
    "const q = ' in Audit\\\">';",
    '',
  ].join('\n'));
  const out = execFileSync(process.execPath, ['scripts/wordlist.mjs', file], { encoding: 'utf8', timeout: 60000 });
  const rows = out.trim().split('\n').map((l) => JSON.parse(l));
  const got = rows.map((r) => [r.line, r.kind, r.text, r.ctx]);
  assert.deepEqual(got, [
    [1, 'string', 'hello there', 'const:a'],
    [3, 'template', 'n is {} here', 'const:c'],
    [5, 'string', 'it broke badly', 'throw'],
    [6, 'string', 'nothing was sent', 'object-key:say'],
    [7, 'string', 'two words', 'return'],
    [8, 'html-attr', 'Save the job', 'const:h'],
    [10, 'string', '<outside root>', 'const:n'],
    [11, 'string', 'arbiter: line {} field "capUsd" must be > 0, got {}', 'const:p'],
    [12, 'string', ' in Audit">', 'const:q'],
  ]);
});

test('lists title/placeholder/aria-label/alt values of 2+ words from html markup', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wordlist-'));
  const file = join(dir, 'page.html');
  writeFileSync(file, [
    '<div class="pv-cell nolbl" data-title="not an attr here">',
    '<input placeholder="Type a name here" aria-label="Name box" title="one">',
    '</div>',
    '',
  ].join('\n'));
  const out = execFileSync(process.execPath, ['scripts/wordlist.mjs', file], { encoding: 'utf8', timeout: 60000 });
  const got = out.trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.line, r.kind, r.text]);
  assert.deepEqual(got, [[2, 'html-attr', 'Type a name here'], [2, 'html-attr', 'Name box']]);
});

test('--check: an unsorted literal fails, a sorted one passes, a stale entry is reported', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wordlist-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'a.js'), "const a = 'hello there';\nconst b = 'second sentence here';\n");
  const sortsFile = join(dir, 'sorts.json');
  const run = (sorts) => {
    writeFileSync(sortsFile, JSON.stringify(sorts));
    try {
      return { code: 0, out: execFileSync(process.execPath, [join(process.cwd(), 'scripts/wordlist.mjs'), '--check', '--sorts', sortsFile, 'src'], { cwd: dir, encoding: 'utf8', timeout: 60000 }) };
    } catch (e) { return { code: e.status, out: e.stdout }; }
  };
  // one of two sorted: fails and names the other
  const one = run({ 'src/a.js': { 'hello there': { cat: 'dev' } } });
  assert.equal(one.code, 1);
  assert.match(one.out, /unsorted \(not sorted\) src\/a\.js:2 "second sentence here"/);
  assert.doesNotMatch(one.out, /hello there/);
  // a person row with neither owner nor batch is not sorted
  assert.equal(run({ 'src/a.js': { 'hello there': { cat: 'person' }, 'second sentence here': { cat: 'label' } } }).code, 1);
  // both sorted: passes
  const all = run({ 'src/a.js': { 'hello there': { cat: 'person', batch: 4 }, 'second sentence here': { cat: 'label' } } });
  assert.equal(all.code, 0);
  // a saved entry no row matches is reported as stale
  const stale = run({ 'src/a.js': { 'hello there': { cat: 'dev' }, 'second sentence here': { cat: 'dev' }, 'gone text now': { cat: 'dev' } } });
  assert.equal(stale.code, 1);
  assert.match(stale.out, /stale src\/a\.js "gone text now"/);
});

test('--check: rules sort owner-file, description and *_SYSTEM rows with no saved entry', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wordlist-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src', 'reasons.js'), "export const r = { left: 'a person reads this' };\n");
  writeFileSync(join(dir, 'src', 'x.js'), "const s = { description: 'what the model reads' };\nconst A_SYSTEM = 'You map a job';\n");
  writeFileSync(join(dir, 'src', 'y.js'), "const t = { title: 'not a rule row' };\n");
  const sortsFile = join(dir, 'sorts.json');
  writeFileSync(sortsFile, '{}');
  let out = '';
  try { execFileSync(process.execPath, [join(process.cwd(), 'scripts/wordlist.mjs'), '--check', '--sorts', sortsFile, 'src'], { cwd: dir, encoding: 'utf8', timeout: 60000 }); } catch (e) { out = e.stdout; }
  assert.equal(out.trim().split('\n').filter((l) => l.startsWith('unsorted')).length, 1);
  assert.match(out, /src\/y\.js:1 "not a rule row"/);
});

// M21 am7 item 12: a literal that starts with one word and a colon is a frame of a red and is listed.
test('lists a one-word frame (`provider-red: ...`) but not a url, a key:value or a bare word', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wordlist-'));
  mkdirSync(join(dir, 'src'));
  const file = join(dir, 'src', 'frames.js');
  writeFileSync(file, [
    'const a = `provider-red: ${m}`;',
    "const b = 'struck-out: step \"g\" — x';",
    "const c = 'http://127.0.0.1:4700';",
    "const d = 'type:string';",
    "const e = 'single';",
    "const f = 'frame:';",
    '',
  ].join('\n'));
  const out = execFileSync(process.execPath, ['scripts/wordlist.mjs', file], { encoding: 'utf8', timeout: 60000 });
  const got = out.trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.line, r.text]);
  assert.deepEqual(got, [[1, 'provider-red: {}'], [2, 'struck-out: step "g" — x']]);
  // --check: a planted frame is unsorted until it is sorted
  const sortsFile = join(dir, 'sorts.json');
  const check = (sorts) => {
    writeFileSync(sortsFile, JSON.stringify(sorts));
    try { execFileSync(process.execPath, [join(process.cwd(), 'scripts/wordlist.mjs'), '--check', '--sorts', sortsFile, 'src'], { cwd: dir, encoding: 'utf8', timeout: 60000 }); return 0; } catch (e) { return e.status; }
  };
  assert.equal(check({}), 1);
  assert.equal(check({ 'src/frames.js': { 'provider-red: {}': { cat: 'person', batch: 3 }, 'struck-out: step "g" — x': { cat: 'person', batch: 3 } } }), 0);
});
