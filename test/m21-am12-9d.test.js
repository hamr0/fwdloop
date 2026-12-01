// M21 am12 batch 9d (signed 2026-12-01): every person-facing sentence of the run path, records and the smaller src files moves into an owner (src/refusalwords.js) with the SAME words.
// Red first: test/fixtures/m21-am12-9d-rows.json lists the 313 old file:line literals (HEAD 10248c9f+docs); this file fails while any of them stands in its old file.
// Left where they are (7 rows): src/books.js (its own owner: the ending words, and the run-file names hamr ruled "2A" stay spelled) and src/runner.js:2252, :3170 (run-file names inside the sentence, "2A").
// Must fail when: a listed literal still stands in its file; a moved sentence changes by a byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { wordlist } from '../scripts/wordlist.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const OLD = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm21-am12-9d-rows.json'), 'utf8'));

test('9d: no old literal stands in its file (every sentence lives in an owner)', () => {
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
