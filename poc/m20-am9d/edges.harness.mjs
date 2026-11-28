// F282 (M20 am9d) $0 read-only harness: which saved word rules read differently, and do signed jobs keep their numbers?
// Usage: node edges.harness.mjs <label>   (run before and after the build; writes .claude/scratch/m20-am9d/f282-<label>.json)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countCheck } from '../../src/blockpick.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? 'run';
const root = process.env.F282_ROOT ?? `${os.homedir()}/.config/fwdloop/flows`;
const WORDS = /\b(under|fewer than|below|less than|more than|over|at most|at least|no more than|no fewer than|up to)\s+[\d,]+\s*words?\b/i;
const EDGE = /\b(under|fewer than|below|less than|more than|over)\s+[\d,]+\s*words?\b/i;

const rules = new Map(); // text -> { files:Set, signed:Set }
const note = (text, file) => { const t = text.trim(); if (!WORDS.test(t)) return; const e = rules.get(t) ?? { files: new Set(), stored: [] }; e.files.add(file); rules.set(t, e); };
const declStored = [];   // signed declarations: the numbers they hold
function walk(dir, fn) { for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); const st = fs.lstatSync(p); if (st.isDirectory()) walk(p, fn); else fn(p); } }
walk(root, (p) => {
  const rel = path.relative(root, p);
  const b = path.basename(p);
  if (b === 'prose.txt') for (const line of fs.readFileSync(p, 'utf8').split('\n')) { const m = /^\s*(?:guardrail:|~)\s*(.*)$/.exec(line); if (m) note(m[1], rel); }
  else if (b === 'declaration.json') {
    let d; try { d = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return; }
    const nums = [];
    for (const st of d.steps ?? []) if (st?.close?.shape?.maxWords !== undefined) nums.push({ step: st.emits, maxWords: st.close.shape.maxWords });
    for (const r of Array.isArray(d.checkList) ? d.checkList : []) if (r && (r.check === 'maxWords' || r.check === 'minWords' || r.pick?.rule === 'maxWords' || r.pick?.rule === 'minWords')) nums.push({ key: r.key, check: r.check ?? r.pick?.rule, value: r.value ?? r.pick?.value });
    if (nums.length) declStored.push({ file: rel, nums });
  } else if (b === 'setup.jsonl' || b === 'card.json' || /^redraft-\d+\.json$/.test(b)) {
    const txt = fs.readFileSync(p, 'utf8');
    for (const m of txt.matchAll(/[^"\\\n]*\b(?:under|fewer than|below|less than|more than|over)\s+[\d,]+\s*words?\b[^"\\\n]*/gi)) note(m[0], rel);
  }
});
const out = { label, ruleTexts: [], storedBySignedDeclarations: declStored.sort((a, b) => a.file.localeCompare(b.file)) };
for (const [text, e] of [...rules].sort((a, b) => a[0].localeCompare(b[0]))) {
  let c = null; try { c = countCheck(text); } catch (err) { c = { error: String(err.message) }; }
  out.ruleTexts.push({ text, edgeWord: EDGE.test(text), read: c, files: [...e.files].sort() });
}
fs.mkdirSync(path.resolve(here, '../../.claude/scratch/m20-am9d'), { recursive: true });
fs.writeFileSync(path.resolve(here, `../../.claude/scratch/m20-am9d/f282-${label}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ distinct: out.ruleTexts.length, edge: out.ruleTexts.filter((r) => r.edgeWord).length, signedWithNumbers: declStored.length }), '\n' + out.ruleTexts.map((r) => `${r.edgeWord ? 'EDGE' : '    '} ${JSON.stringify(r.text).slice(0, 90)} => ${JSON.stringify(r.read)} (${r.files.length} files)`).join('\n'));
