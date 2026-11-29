// M21 item 10: ONE "is this path inside that folder" (src/inside.js `isInside`); no other src/bin file spells it by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isInside } from '../src/inside.js';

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
