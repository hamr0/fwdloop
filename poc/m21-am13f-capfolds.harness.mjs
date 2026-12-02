// F305 POC (M21 am13f): (1) where a `cap-halt` row splits a step into folds on every saved run, and the spend at each halt; (2) the dead POC scripts. Read-only; $0.
// Run: node poc/m21-am13f-capfolds.harness.mjs [folds|dead|all]   (default all). Exit 0 always: the verdict is read from the printed lines.
// Reuses fwd's owners: runMoney (src/panel/jobgrid.js), costDisplay + deriveStepTryMarks (src/panel/data.js), isTryRow (src/audit-fold.js), isStopNote (src/books.js).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMoney } from '../src/panel/jobgrid.js';
import { costDisplay, deriveStepTryMarks } from '../src/panel/data.js';
import { isTryRow } from '../src/audit-fold.js';
import { isStopNote } from '../src/books.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] ?? 'all';
const jsonl = (f) => {
  try { return fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean); } catch { return []; }
};
const ms = (s) => (typeof s === 'string' ? Date.parse(s) : NaN);

// ---------------------------------------------------------------- item 1
function foldsPart() {
  const roots = [path.join(os.homedir(), '.config/fwdloop/flows')];
  const scratch = path.join(REPO, '.claude/scratch');
  for (const d of fs.existsSync(scratch) ? fs.readdirSync(scratch) : []) roots.push(path.join(scratch, d, 'flows'));
  let runs = 0;
  const split = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    for (const flow of fs.readdirSync(root)) {
      const runsDir = path.join(root, flow, 'runs');
      if (!fs.existsSync(runsDir)) continue;
      const history = jsonl(path.join(root, flow, 'history.jsonl'));
      for (const runId of fs.readdirSync(runsDir)) {
        const runDir = path.join(runsDir, runId);
        if (!fs.statSync(runDir).isDirectory()) continue;
        runs += 1;
        const rows = jsonl(path.join(runDir, 'audit.jsonl'));
        const steps = [...new Set(rows.map((r) => r.step).filter((s) => typeof s === 'string' && s))];
        for (const step of steps) {
          const own = rows.filter((r) => r.step === step);
          const cuts = [];
          own.forEach((r, i) => { if (r.verdict === 'cap-halt' && own.slice(i + 1).some((x) => !isStopNote(x.verdict))) cuts.push(i + 1); });
          if (cuts.length === 0) continue;
          const bounds = [0, ...cuts, own.length];
          const closeClass = own[0].class ?? null;
          const folds = bounds.slice(1).map((end, k) => {
            const slice = own.slice(bounds[k], end);
            const tryRows = slice.filter(isTryRow);
            const marks = deriveStepTryMarks(closeClass, tryRows);
            return { verdicts: slice.map((r) => r.verdict), attempts: slice.map((r) => r.attempt), tryCount: marks.length, marks: marks.join(''), tryRows: tryRows.length };
          });
          // the halt's spend: the history row of this run whose outcome is `cap-halt`, nearest the halt row's own `at`
          const halts = cuts.map((c) => own[c - 1]);
          const spends = halts.map((h) => {
            const cand = history.filter((x) => x.runId === runId && x.outcome === 'cap-halt');
            cand.sort((a, b) => Math.abs(ms(a.at) - ms(h.at)) - Math.abs(ms(b.at) - ms(h.at)));
            const m = cand.length ? runMoney(cand[0], []) : { usd: null, complete: false };
            const cd = m.usd === null ? null : costDisplay(m.usd, m.complete);
            return { usd: m.usd, complete: m.complete, words: cd && cd.ok ? cd.display : null, histAt: cand[0]?.at ?? null, haltAt: h.at };
          });
          split.push({ flow, runId, step, folds, spends });
        }
      }
    }
  }
  console.log(`# item 1: ${runs} run folders read; ${split.length} step(s) split at a cap-halt`);
  for (const s of split) {
    console.log(`${s.flow} ${s.runId} step ${s.step}: ${s.folds.length} folds`);
    s.folds.forEach((f, k) => console.log(`  fold ${k + 1}: rows [${f.verdicts.join(', ')}] attempts [${f.attempts.join(',')}] tryCount ${f.tryCount} marks ${f.marks} (try rows ${f.tryRows})`));
    s.spends.forEach((p) => console.log(`  spend at halt (${p.haltAt}): ${p.words ?? 'not computable'} (usd ${p.usd}, complete ${p.complete}, history row ${p.histAt})`));
  }
  const named = ['aging-live-1/run-1', 'm10-walk-flights/run-1', 'walk-am9/run-3'];
  for (const n of named) {
    const hits = split.filter((s) => `${s.flow}/${s.runId}` === n);
    const ok = hits.length === 1 && hits[0].folds.length === 2 && hits[0].folds.every((f) => f.tryCount === f.tryRows) && hits[0].spends.every((p) => p.usd !== null);
    console.log(`bar 1 named run ${n}: ${hits.length} split step(s), folds ${hits.map((h) => h.folds.length).join(',')}, spend computable ${hits.every((h) => h.spends.every((p) => p.usd !== null))} -> ${ok ? 'ok' : 'NOT ok'}`);
  }
  const others = split.filter((s) => !named.includes(`${s.flow}/${s.runId}`));
  console.log(`bar 1 every other run: ${others.length} split(s) ${others.map((s) => `${s.flow}/${s.runId}:${s.step}`).join(' ')} -> ${others.length === 0 ? 'ok' : 'NOT ok'}`);
}

// ---------------------------------------------------------------- item 2
const SKIP_DIRS = new Set(['node_modules', '.git']);
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (/\.(c|m)?js$/.test(e.name)) out.push(p);
  }
  return out;
}
/** the files `node --test` with no arguments runs (Node 22 default patterns) @param {string} rel */
function suiteRuns(rel) {
  const base = path.basename(rel);
  if (/\.test\.(c|m)?js$/.test(base) || /-test\.(c|m)?js$/.test(base) || /_test\.(c|m)?js$/.test(base) || /^test-.*\.(c|m)?js$/.test(base) || /^test\.(c|m)?js$/.test(base)) return true;
  return rel.split(path.sep).slice(0, -1).includes('test');
}
const IMPORT_RE = /(?:^|[;\n])\s*(?:import\s+([\s\S]*?)\s+from\s+|import\s+|export\s+(?:\*|\{[\s\S]*?\})\s+from\s+)['"]([^'"]+)['"]/g;
const DYNAMIC_RE = /import\(\s*['"]([^'"]+)['"]\s*\)/g;
function resolveSpec(fromFile, spec) {
  if (!spec.startsWith('.')) return null;
  const base = path.resolve(path.dirname(fromFile), spec);
  for (const c of [base, `${base}.js`, `${base}.mjs`, path.join(base, 'index.js')]) if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  return { missing: base };
}
const exportCache = new Map();
/** @returns {{names: Set<string>, star: boolean}} */
function exportsOf(file) {
  if (exportCache.has(file)) return exportCache.get(file);
  const res = { names: new Set(), star: false };
  exportCache.set(file, res);
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm)) res.names.add(m[1]);
  for (const m of src.matchAll(/^export\s*\{([\s\S]*?)\}(?:\s*from\s*['"]([^'"]+)['"])?/gm)) {
    for (const part of m[1].split(',')) { const t = part.trim(); if (t) res.names.add(t.split(/\s+as\s+/).pop().trim()); }
  }
  if (/^export\s+default\b/m.test(src)) res.names.add('default');
  for (const m of src.matchAll(/^export\s*\*\s*from\s*['"]([^'"]+)['"]/gm)) {
    const t = resolveSpec(file, m[1]);
    if (typeof t === 'string') for (const n of exportsOf(t).names) res.names.add(n);
  }
  return res;
}
function importsOf(file) {
  const src = fs.readFileSync(file, 'utf8');
  const out = [];
  for (const m of src.matchAll(IMPORT_RE)) {
    const clause = m[1] ?? '';
    const names = [];
    if (clause) {
      const brace = clause.match(/\{([\s\S]*)\}/);
      if (brace) for (const part of brace[1].split(',')) { const t = part.trim().replace(/^type\s+/, ''); if (t) names.push(t.split(/\s+as\s+/)[0].trim()); }
      const head = clause.replace(/\{[\s\S]*\}/, '').replace(/,/g, ' ').trim();
      if (head && !head.startsWith('*')) names.push('default');
    }
    out.push({ spec: m[2], names });
  }
  for (const m of src.matchAll(DYNAMIC_RE)) out.push({ spec: m[1], names: [] });
  return out;
}
function deadPart() {
  const files = ['poc', 'test', 'src', 'scripts', 'bin'].flatMap((d) => (fs.existsSync(path.join(REPO, d)) ? walk(path.join(REPO, d)) : []));
  if (fs.existsSync(path.join(REPO, 'bin'))) for (const e of fs.readdirSync(path.join(REPO, 'bin'))) { const p = path.join(REPO, 'bin', e); if (fs.statSync(p).isFile() && !files.includes(p)) files.push(p); }
  const importedBy = new Map();
  const broken = new Map();
  for (const f of files) {
    for (const imp of importsOf(f)) {
      const t = resolveSpec(f, imp.spec);
      if (t === null) continue;
      if (typeof t !== 'string') { (broken.get(f) ?? broken.set(f, []).get(f)).push(`${imp.spec} (module missing)`); continue; }
      (importedBy.get(t) ?? importedBy.set(t, new Set()).get(t)).add(f);
      if (imp.names.length && !t.endsWith('.json')) {
        const ex = exportsOf(t);
        for (const n of imp.names) if (!ex.names.has(n)) (broken.get(f) ?? broken.set(f, []).get(f)).push(`${n} from ${path.relative(REPO, t)}`);
      }
    }
  }
  const pocs = files.filter((f) => f.startsWith(path.join(REPO, 'poc') + path.sep));
  const dead = [];
  const partial = [];
  for (const f of pocs) {
    const rel = path.relative(REPO, f);
    const t1 = (broken.get(f) ?? []).length > 0;
    const t2 = !importedBy.has(f) || importedBy.get(f).size === 0;
    const t3 = !suiteRuns(rel);
    const n = [t1, t2, t3].filter(Boolean).length;
    if (n === 3) dead.push({ rel, missing: broken.get(f) });
    else if (t1) partial.push({ rel, t1, t2, t3, missing: broken.get(f), importedBy: [...(importedBy.get(f) ?? [])].map((x) => path.relative(REPO, x)) });
  }
  console.log(`# item 2: ${pocs.length} poc script(s) read; ${dead.length} dead (missing export + imported by nobody + not run by node --test)`);
  for (const d of dead) console.log(`DEAD ${d.rel}: ${d.missing.join('; ')}`);
  const t1only = pocs.filter((f) => (broken.get(f) ?? []).length > 0);
  console.log(`# any missing export or module at all: ${t1only.length}; of those imported by nobody: ${t1only.filter((f) => !importedBy.has(f)).length}; not run by the suite: ${t1only.filter((f) => !suiteRuns(path.relative(REPO, f))).length}`);
  console.log(`# stay (a missing export but fails one or two of the three tests): ${partial.length}`);
  for (const p of partial) console.log(`STAY ${p.rel}: missing ${p.missing.join('; ')} | imported by ${p.importedBy.join(',') || 'nobody'} | run by suite ${!p.t3}`);
  const self = path.relative(REPO, fileURLToPath(import.meta.url));
  console.log(`self-check: ${self} listed as dead: ${dead.some((d) => d.rel === self)}`);
}

if (mode === 'folds' || mode === 'all') foldsPart();
if (mode === 'dead' || mode === 'all') deadPart();
