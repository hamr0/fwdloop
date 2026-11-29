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
  ]);
});
