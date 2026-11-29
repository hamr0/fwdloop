// M21 item 8: ONE reader of "is this a WHOLE web address" (src/weburl.js `isWholeWebUrl`) for the card, the signed line, and the Base URL box;
// `isWebUrl` stays the one reader of how an address STARTS (the card's page-or-file split, the run).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { isWebUrl, isWholeWebUrl } from '../src/weburl.js';
import { parseSignedText } from '../src/signed-text.js';
import { providerFieldProblem } from '../src/config.js';
import { checkInputRows } from '../src/panel/authorcard.js';

const CASES = [
  ['https://a.com/x?y=1', true], ['HTTP://a.com', true], ['http://a.com', true],
  ['http://', false], ['https://', false], ['http://a b', false], ['http://?x', false], ['http:///x', false], ['ftp://a.com', false], ['/tmp/x', false], ['', false],
];

test('isWholeWebUrl: a scheme, a host, no spaces', () => {
  for (const [v, want] of CASES) assert.equal(isWholeWebUrl(v), want, JSON.stringify(v));
  assert.equal(isWholeWebUrl(undefined), false);
  assert.equal(isWebUrl('http://'), true); // the start of an address: the split sends it to the whole-address check, which refuses it
});

test('every box asks the one reader: the signed line, the card input row and the Base URL box agree on each case', () => {
  const block = (line) => `1. Read it,\n\nArbiter guardrails:\nguardrail: cap $0.25 per run\nguardrail: ${line}\n`;
  for (const [v, want] of CASES) {
    if (!/^https?:/i.test(v)) continue;
    const signed = parseSignedText(block(`source s = page:${v}`));
    const sources = signed.ok ? (signed.arbiter?.sources ?? []) : [];
    if (want) assert.ok(sources.some((s) => s.kind === 'page'), `signed ${v}: ${JSON.stringify(signed.reds ?? [])}`);
    else assert.ok(!sources.some((s) => s.kind === 'page'), `signed ${v}`);
    const card = checkInputRows([{ role: 's', path: v }]);
    assert.equal(card.length === 0, want, `card ${v}`);
    assert.equal(providerFieldProblem('baseUrl', v) === null, want, `baseUrl ${v}`);
  }
  assert.equal(providerFieldProblem('baseUrl', ''), null);
});

const files = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? files(p) : (/\.js$|^fwdloop$/.test(n) ? [p] : []); });
const ALLOW = new Map([
  ['src/weburl.js', 'the one owner'],
  ['src/learn.js', "bareloop-borrowed file whose import closure is pinned to learn.js + redact.js (test/m8-learn-b1.test.js, the 'no model' guard): it cannot import weburl.js; its placeOf only decides host-vs-path"],
]);
test('guard: only src/weburl.js spells an http(s) address pattern (the page itself cannot import and has its own)', () => {
  const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
  const hits = [];
  for (const f of [...files(path.join(ROOT, 'src')), ...files(path.join(ROOT, 'bin'))]) {
    const rel = f.slice(ROOT.length + 1);
    if (ALLOW.has(rel)) continue;
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/https\?:/.test(l)) hits.push(`${rel}:${i + 1}`); });
  }
  assert.deepEqual(hits, []);
});
