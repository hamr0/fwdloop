// M20 am9f ($0, read-only): time listStops on the real flows root (5 calls, median) and print its output as JSON to <out file> (byte comparison before/after).
// Usage: node stops.mjs <out.json>   (needs "go": it runs the panel reader on every real run)
import fs from 'node:fs';
import os from 'node:os';
import { listStops } from '../../../src/panel/data.js';
import { loadCatalogue } from '../../../src/catalogue.js';

const root = `${os.homedir()}/.config/fwdloop/flows`;
const cat = loadCatalogue();
if (!cat.ok) throw new Error('catalogue failed to load');
const times = [];
let last = null;
for (let i = 0; i < 5; i++) {
  const t0 = process.hrtime.bigint();
  last = listStops({ root, resumeAttempt: undefined, catalogue: cat.primitives });
  times.push(Number(process.hrtime.bigint() - t0) / 1e6);
}
const sorted = [...times].sort((a, b) => a - b);
fs.writeFileSync(process.argv[2], JSON.stringify(last, null, 1));
console.log(JSON.stringify({ rows: last.length, callsMs: times.map((t) => Math.round(t)), medianMs: Math.round(sorted[2]) }));
