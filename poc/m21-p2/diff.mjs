// M21 P2: usage: node poc/m21-p2/diff.mjs <before.json> <after.json>
// Prints every key whose value changed (or was added / removed) with a short before/after sample. Exit 0 when none, 1 otherwise.
import { readFileSync } from 'node:fs';

const [a, b] = process.argv.slice(2);
if (!a || !b) { console.error('usage: diff.mjs <before.json> <after.json>'); process.exit(2); }
const before = JSON.parse(readFileSync(a, 'utf8'));
const after = JSON.parse(readFileSync(b, 'utf8'));
const SAMPLE = 200;
const short = (v) => { const s = JSON.stringify(v); return s === undefined ? 'undefined' : s.slice(0, SAMPLE); };
// the first differing path inside one key's value, so the sample points at the change
const firstDiff = (x, y, path = '') => {
  if (JSON.stringify(x) === JSON.stringify(y)) return null;
  if (x && y && typeof x === 'object' && typeof y === 'object' && Array.isArray(x) === Array.isArray(y)) {
    for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const d = firstDiff(x[k], y[k], `${path}/${k}`);
      if (d) return d;
    }
  }
  return { path, x, y };
};
let changed = 0;
for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
  const d = firstDiff(before[k], after[k]);
  if (!d) continue;
  changed += 1;
  console.log(`${k}\n  at ${d.path || '/'}\n  before: ${short(d.x)}\n  after:  ${short(d.y)}`);
}
console.log(`changed keys: ${changed} of ${new Set([...Object.keys(before), ...Object.keys(after)]).size}`);
process.exit(changed === 0 ? 0 : 1);
