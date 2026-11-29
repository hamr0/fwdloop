// M21 item 10: ONE "is this path inside that folder" (src/inside.js `isInside`); no other src/bin file spells it by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isInside, realpathOfNew } from '../src/inside.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('isInside: equal and under are inside; a sibling that shares the prefix is not', () => {
  assert.equal(isInside('/a/b', '/a/b'), true);
  assert.equal(isInside('/a/b/c', '/a/b'), true);
  assert.equal(isInside('/a/bc', '/a/b'), false);
  assert.equal(isInside('/a', '/a/b'), false);
  assert.equal(isInside('/x', '/'), true);
});

const files = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  if (statSync(p).isDirectory()) return files(p);
  return /\.js$|^fwdloop$/.test(n) ? [p] : [];
});

// a path-prefix test written by hand: `startsWith(<x> + sep)` / `startsWith(<x> + path.sep)` / `(<x> + sep).startsWith(`
const HAND_RE = /startsWith\([^()]*\+\s*(?:path\.)?sep\)|\([^()]*\+\s*(?:path\.)?sep\)\.startsWith\(/;
const ALLOW = new Map([['src/inside.js', 'the one owner']]);

test('guard: no src or bin file spells "inside a folder" by hand', () => {
  const hits = [];
  for (const f of [...files(join(ROOT, 'src')), ...files(join(ROOT, 'bin'))]) {
    const rel = f.slice(ROOT.length + 1);
    if (ALLOW.has(rel)) continue;
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (HAND_RE.test(l)) hits.push(`${rel}:${i + 1}`); });
  }
  assert.deepEqual(hits, []);
});

test('realpathOfNew: a path that does not exist yet resolves through a symlinked ancestor', () => {
  const d = mkdtempSync(join(tmpdir(), 'm21-rp-'));
  try {
    mkdirSync(join(d, 'real'));
    symlinkSync(join(d, 'real'), join(d, 'link'));
    assert.equal(realpathOfNew(join(d, 'link', 'new', 'x')), join(realpathSync(d), 'real', 'new', 'x'));
    assert.equal(realpathOfNew(join(d, 'real')), join(realpathSync(d), 'real'));
  } finally { rmSync(d, { recursive: true, force: true }); }
});

// the climb "real path of the nearest existing ancestor + the rest" written by hand; and the one spot that falls back to the lexical path on purpose
const CLIMB_RE = /rest\.push\((?:path\.)?basename\(/;
const LEXICAL_ALLOW = new Map([['src/runner.js', 'send-target check falls back to the lexical path on purpose (never follows a symlink above a missing path)']]);

test('guard: no src or bin file climbs to a real path by hand, and realOrResolved lives only where it is allow-listed', () => {
  const hits = [];
  for (const f of [...files(join(ROOT, 'src')), ...files(join(ROOT, 'bin'))]) {
    const rel = f.slice(ROOT.length + 1);
    const text = readFileSync(f, 'utf8');
    if (rel !== 'src/inside.js' && CLIMB_RE.test(text)) hits.push(`${rel}: climbs by hand`);
    if (/\brealOrResolved\b/.test(text) && !LEXICAL_ALLOW.has(rel)) hits.push(`${rel}: realOrResolved`);
  }
  assert.deepEqual(hits, []);
});
