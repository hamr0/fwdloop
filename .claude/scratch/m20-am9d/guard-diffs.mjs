// M20 am9d: every differing leaf of the two guard tests, read-only. Run from the repo root: node .claude/scratch/m20-am9d/guard-diffs.mjs > guard-diffs.txt
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSignedText } from '../../../src/signed-text.js';
import { csvRolesOf, sheetLineBlocks } from '../../../src/sheetblock.js';
import { CheckBlock } from '../../../src/checkblock.js';
import { allSnapshots } from '../../../test/m19-block-snapshot.mjs';

const diff = (a, b, p = '') => {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    return keys.flatMap((k) => diff(a[k], b[k], `${p}.${k}`));
  }
  return [`${p}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`];
};
// ---- m16-block-parity ----
const FIX = 'poc/f185-block/fixtures'; const VENDOR = path.resolve('poc/f185-block/vendor');
const V = (await import(pathToFileURL(path.join(VENDOR, 'checkblock.js')).href)).CheckBlock;
const rd = (p) => fs.readFileSync(path.join(FIX, p), 'utf8');
function stepLines(prose, declaration) {
  const p = parseSignedText(prose);
  const skip = new Set([...p.arbiter.asks.map((a) => a.line), ...p.arbiter.sends.map((s) => s.line)]);
  const sheet = declaration ? sheetLineBlocks({ declaration, lines: p.lines.map((l) => ({ n: l.n, guardrail: l.guardrail })), csvRoles: csvRolesOf(p.arbiter) }) : [];
  for (const b of sheet) skip.add(b.line);
  return p.lines.filter((l) => !skip.has(l.n)).map((l) => ({ n: l.n, text: l.text, rules: l.guardrail ? l.guardrail.split('; ').map((s) => s.trim()).filter(Boolean) : [] }));
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const noCopy = ({ after: _a, grown: _g, oneOf: _o, ...r }) => r;
const jobs = [
  { id: 'm14-walk-5', prose: rd('m14-walk-5/prose.txt'), texts: { notes: rd('m14-walk-5/notes.md') }, look: null, decl: null },
  { id: 'flights', prose: rd('flights/draft-prose.txt'), texts: { flights: rd('flights/flights.txt') }, look: JSON.parse(rd('flights/page-look.json')), decl: null },
];
function run(Block, j) {
  const b = new Block({ texts: j.texts, labels: Object.keys(j.texts), asks: true, split: true });
  b.fromJob(stepLines(j.prose, j.decl));
  const lk = j.look?.look ?? { facts: [], dropped: [] };
  b.addLook(lk.facts.map((f) => { const { phrases: _p, ...rest } = f; return rest.shape === 'phrase' && rest.words?.length > 1 ? { ...rest, words: [rest.words[0]] } : rest; }), lk.dropped);
  return { close: plain(b.reconcile()), rows: plain(b.rows).map(noCopy), open: plain(b.open) };
}
console.log('== test/m16-block-parity.test.js:64 (port -> vendor v0.56.0 copy; "a -> b" = port value -> vendor value)');
for (const j of jobs) { const d = diff(run(CheckBlock, j), run(V, j)); console.log(`-- ${j.id}: ${d.length} differing leaves`); d.forEach((x) => console.log('  ' + x)); }
// ---- m19-block-same ----
const DIR = 'test/fixtures/m19-block-snapshot';
const now = await allSnapshots();
console.log('\n== test/m19-block-same.test.js (snapshot -> now; "a -> b" = old snapshot value -> new value)');
for (const g of ['blocks', 'drafts', 'csv', 'fixtures']) {
  const was = JSON.parse(fs.readFileSync(`${DIR}/${g}.json`, 'utf8'));
  for (const k of Object.keys(was)) { const d = diff(was[k], now[g][k]); if (d.length) { console.log(`-- ${g} / ${k}: ${d.length} differing leaves`); d.forEach((x) => console.log('  ' + x.slice(0, 300))); } }
}
