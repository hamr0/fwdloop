// M20 am9 item 1: src/books.js ENDINGS (read through auditSignWord) is the ONE place a verdict becomes a word, a sign or a try mark. The server hands the page
// its `sign`, `word` and marks; the page and every other src file derive none. Allow-list entries are readers of a DIFFERENT question, each with its reason.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENDINGS } from '../src/books.js';

const SRC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function walk(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (n.endsWith('.js') || n.endsWith('.mjs') || n === 'index.html') out.push(p);
  }
  return out;
}
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
/** src-relative path -> source text, comments removed (the page included) */
const load = () => Object.fromEntries(walk(SRC).map((f) => [path.relative(SRC, f), strip(readFileSync(f, 'utf8'))]));

/** file -> why its verdict-to-word or verdict-to-mark mapping asks a different question than an Audit row's sign and word */
export const ALLOW = {
  'books.js': 'the table itself',
  'audit-fold.js': 'what the human did on an ask card (humanWords: "you accepted", "you said redo") and the mark of that answer (a Stop is a no there); not an Audit row\'s sign and word',
};

/** per statement: spelled verbatim in its file, blanked out before the scan; an entry found nowhere fails the test */
export const ALLOW_STATEMENTS = [
  { file: 'panel/data.js', snippet: "if (last.verdict === 'stopped') return 'user-stopped';", why: 'the step group\'s state name for a Stop (a CSS-class word of the group, not a row\'s word or sign); a cap-halt group reads its word from the table (endingWord)' },
];

// a verdict compared with a word and then a literal returned, or a verdict compared with a word and a sign picked: a second mapping
const RETURNS_LITERAL = /\bverdict\s*===\s*['"][\w-]+['"]\s*\)?\s*(?:\{\s*)?return\s+['"`]/;
const PICKS_SIGN = /\bverdict\s*===\s*['"][\w-]+['"]\s*\?\s*['"][✓✗·■]['"]/;
const OLD_PAGE_OWNERS = /function\s+verdict(?:Word|Glyph|Passed)\s*\(/;
/** every Audit word the table holds that is spelled nowhere else as a word (the plain ones, "failed" and "passed", are everyday words) */
const AUDIT_WORDS = [...new Set(Object.values(ENDINGS).map((e) => e.audit?.word).filter((w) => typeof w === 'string' && / /.test(w) && w !== 'not done' && w !== 'human check'))];

/** the files that map a verdict themselves @param {Record<string,string>} files @param {Record<string,string>} allow */
export function strays(files, allow = ALLOW, statements = ALLOW_STATEMENTS) {
  const out = [];
  for (const [f, whole] of Object.entries(files)) {
    if (Object.hasOwn(allow, f)) continue;
    let text = whole;
    for (const a of statements.filter((x) => x.file === f)) text = text.split(a.snippet).join('');
    if (RETURNS_LITERAL.test(text)) out.push(`${f}: returns a literal for a verdict`);
    if (PICKS_SIGN.test(text)) out.push(`${f}: picks a sign for a verdict`);
    if (OLD_PAGE_OWNERS.test(text)) out.push(`${f}: a verdictWord/verdictGlyph function`);
  }
  const page = files['panel/index.html'] ?? '';
  for (const w of AUDIT_WORDS) if (page.includes(w)) out.push(`panel/index.html: spells the Audit word "${w}"`);
  return out;
}

test('am9 item 1: no src file or the page maps a verdict to a word or a sign; the allow-list holds only readers of another question', () => {
  const files = load();
  assert.deepEqual(strays(files), []);
  for (const a of ALLOW_STATEMENTS) assert.ok((files[a.file] ?? '').includes(a.snippet), `stale allow-list statement: ${a.file}: ${a.snippet}`);
  for (const f of Object.keys(ALLOW)) assert.ok(readdirSync(SRC).includes(f) || f === 'books.js', `the allow-list names a file that is not there: ${f}`);
});

test('am9 item 1: the guard can fail: it sees the old page functions, a returned literal, a picked sign and a spelled Audit word', () => {
  const oldPage = [
    'function verdictWord(verdict, closeClass, gap){',
    '  if(closeClass === "hitl" && verdict === "red") return "redo by you" + (gap ? ": " + gap : "");',
    '  if(verdict === "paused") return "paused for you";',
    '}',
    'function verdictGlyph(verdict){ return verdict === "green" ? "✓" : "✗"; }',
  ].join('\n');
  const found = strays({ 'panel/index.html': strip(oldPage) });
  assert.ok(found.some((s) => /returns a literal/.test(s)), found.join('\n'));
  assert.ok(found.some((s) => /picks a sign/.test(s)), found.join('\n'));
  assert.ok(found.some((s) => /verdictWord\/verdictGlyph function/.test(s)), found.join('\n'));
  assert.ok(found.some((s) => /spells the Audit word "paused for you"/.test(s)), found.join('\n'));
  assert.ok(strays({ 'panel/other.js': "const w = (v) => { if (verdict === 'cap-halt') return 'failed'; };" }).length > 0);
  assert.deepEqual(strays({ 'audit-fold.js': oldPage }), [], 'an allow-listed file is not reported');
});

test('am9 item 1: every verdict with an Audit column has all three (sign, word, mark) and no run-only ending has one', () => {
  for (const [k, e] of Object.entries(ENDINGS)) {
    if (e.runOnly) { assert.equal(e.audit, undefined, `${k} is run-only: no Audit column`); continue; }
    assert.ok(e.audit && 'sign' in e.audit && typeof e.audit.word === 'string' && typeof e.audit.mark === 'string', `${k} needs an Audit sign, word and mark (or runOnly)`);
  }
});
