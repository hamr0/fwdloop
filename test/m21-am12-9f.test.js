// M21 am12 batch 9f (signed 2026-12-01): the page's refusal-like sentences leave src/panel/index.html. The server hands the word (src/page-words.js `say`, built from src/refusalwords.js) and the page draws it, the words the same (M21 item 4).
// Red first: test/fixtures/m21-am12-9f-rows.json lists the 67 old file:line literals (HEAD 73241fec); the first test fails while any of them stands in the page.
// Left in the page (static labels, help text and button words, re-sorted `label` in 9a) are not in the fixture.
// Must fail when: a listed literal still stands in the page; a moved sentence changes by a byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { wordlist } from '../scripts/wordlist.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const OLD = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm21-am12-9f-rows.json'), 'utf8'));

test('9f: no old literal stands in the page (the server hands every refusal-like sentence)', () => {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    const now = new Set(wordlist(['src/panel/index.html']).map((r) => r.text));
    const standing = OLD.filter((r) => now.has(r.text)).map((r) => `${r.file}:${r.line} ${JSON.stringify(r.text).slice(0, 70)}`);
    assert.deepEqual(standing, [], `${standing.length} old literals stand`);
  } finally { process.chdir(cwd); }
});
