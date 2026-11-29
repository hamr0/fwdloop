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
