// F281 (M20 am9b) $0 read-only harness: does `unjudgedCount` on a hitl+red Audit row tell a human redo from a machine red?
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRunAudit } from '../../src/panel/data.js';
import { loadCatalogue } from '../../src/catalogue.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.F281_ROOT ?? `${os.homedir()}/.config/fwdloop/flows`;
const cat = loadCatalogue();
if (!cat.ok) throw new Error('catalogue failed to load');
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

const withU = [], withoutU = [], mismatches = [];
for (const flow of fs.readdirSync(root)) {
  const runsDir = `${root}/${flow}/runs`;
  if (!fs.existsSync(runsDir)) continue;
  for (const runId of fs.readdirSync(runsDir)) {
    const a = getRunAudit({ root, flow, runId, catalogue: cat.primitives });
    if (!a) continue;
    const rows = a.rows.filter((r) => r.verdict === 'red' && r.class === 'hitl');
    if (rows.length === 0) continue;
    const runDir = `${runsDir}/${runId}`;
    // consumed answers by step: decision redo or rerun
    const answered = {};
    for (const n of fs.readdirSync(runDir)) {
      const m = /^answer\.(.+)\.consumed\.json$/.exec(n);
      if (!m) continue;
      const ans = readJson(`${runDir}/${n}`);
      const ask = readJson(`${runDir}/asks/${m[1]}.json`);
      if (ans && ask && (ans.decision === 'redo' || ans.decision === 'rerun')) answered[ask.emits] = (answered[ask.emits] ?? 0) + 1;
    }
    const perStep = {};
    for (const r of rows) {
      const has = Object.hasOwn(r, 'unjudgedCount');
      const machine = r.model != null || r.tokens != null;
      const rec = { run: `${flow}/${runId}`, step: r.step, attempt: r.attempt, has, model: r.model ?? null, tokens: r.tokens != null };
      if (has) { withU.push(rec); perStep[`${runId}|${r.step}`] = (perStep[`${runId}|${r.step}`] ?? 0) + 1; if (machine) mismatches.push({ ...rec, why: 'has unjudgedCount but carries a model or tokens' }); }
      else { withoutU.push(rec); if (!machine) mismatches.push({ ...rec, why: 'no unjudgedCount and no model or tokens' }); }
    }
    for (const [k, n] of Object.entries(perStep)) {
      const step = k.split('|')[1];
      if ((answered[step] ?? 0) < n) mismatches.push({ run: `${flow}/${runId}`, step, why: `${n} rows with unjudgedCount, ${answered[step] ?? 0} consumed redo/rerun answers for the step` });
    }
  }
}
// (c) the runner
const src = fs.readFileSync(path.join(here, '../../src/runner.js'), 'utf8');
const copies = [...src.matchAll(/const recordAudit = \(row, modelOutput, unjudgedCount\) => \{[\s\S]{0,400}?const fullRow = unjudgedCount === undefined \? row : \{ \.\.\.row, unjudgedCount \};/g)].length;
const askRed = /verdict: 'red', gap: reason[^\n]*\n[\s\S]{0,200}\}\), undefined, unjudgedCount\)/.test(src);
const out = { withUnjudgedCount: withU.length, withoutUnjudgedCount: withoutU.length, mismatches, recordAuditCopiesThatWrite: copies, askRedPassesIt: askRed, withU, withoutU };
fs.mkdirSync(path.resolve(here, '../../.claude/scratch/m20-am9b'), { recursive: true });
fs.writeFileSync(path.resolve(here, '../../.claude/scratch/m20-am9b/f281-out.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, withU: undefined, withoutU: withoutU.map((r) => `${r.run} ${r.step}#${r.attempt} model=${r.model}`) }, null, 1));
