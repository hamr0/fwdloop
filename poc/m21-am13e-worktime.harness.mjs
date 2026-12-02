// F304 POC (M21 am13e item 1): a run's working time over every saved run. Read-only; $0.
// Not the owner: reads files directly with node:fs. Run: node poc/m21-am13e-worktime.harness.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TOL = 1000; // ms, pre-registered clock-rounding allowance
const NOTES = new Set(['stop-asked', 'stop-not-honoured', 'ask-reopened', 'lock-removed', 'stale-answer-ignored', 'answer-after-run']);
const TRY = new Set(['green', 'hitl', 'red', 'not-done', 'softgreen']); // ENDINGS tryVerdict
const jsonl = (f) => {
  try {
    return fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return null; }
};
const ms = (s) => (typeof s === 'string' ? Date.parse(s) : NaN);

const roots = [path.join(os.homedir(), '.config/fwdloop/flows')];
const scratch = '/home/hamr/PycharmProjects/fwdloop/.claude/scratch';
for (const d of fs.existsSync(scratch) ? fs.readdirSync(scratch) : []) roots.push(path.join(scratch, d, 'flows'));

/** alt = also count other non-note, non-paused rows as leg ends (the text does not say) */
function working(runDir, alt) {
  const pids = jsonl(path.join(runDir, 'pids.jsonl'));
  if (!pids || pids.length === 0) return { unknown: 'no pids.jsonl' };
  const starts = pids.map((p) => ms(p.startedAt));
  if (starts.some(Number.isNaN)) return { unknown: 'unreadable startedAt' };
  const audit = jsonl(path.join(runDir, 'audit.jsonl')) ?? [];
  let total = 0;
  for (let i = 0; i < starts.length; i += 1) {
    const lo = starts[i];
    const hi = i + 1 < starts.length ? starts[i + 1] : Infinity;
    const rows = audit.filter((r) => { const t = ms(r.at); return t >= lo && t < hi; });
    const paused = rows.find((r) => r.verdict === 'paused');
    const isEnd = (r) => (alt ? !NOTES.has(r.verdict) && r.verdict !== 'paused' : TRY.has(r.verdict) || r.verdict === 'stopped');
    const end = paused ?? rows.findLast(isEnd);
    if (!end) return { unknown: `leg ${i + 1} has no row of its own`, legs: starts.length };
    total += ms(end.at) - lo;
  }
  return { ms: total, legs: starts.length };
}

const fmt = (n) => (n === null || n === undefined ? '-' : n >= 3600000 ? `${(n / 3600000).toFixed(1)}h` : n >= 60000 ? `${(n / 60000).toFixed(1)}m` : `${(n / 1000).toFixed(1)}s`);
const rowsOut = [];
for (const root of roots) {
  if (!fs.existsSync(root)) continue;
  for (const flow of fs.readdirSync(root)) {
    const runsDir = path.join(root, flow, 'runs');
    if (!fs.existsSync(runsDir)) continue;
    const hist = jsonl(path.join(root, flow, 'history.jsonl')) ?? [];
    for (const run of fs.readdirSync(runsDir).filter((r) => r.startsWith('run-'))) {
      const dir = path.join(runsDir, run);
      const h = hist.findLast((r) => r.runId === run);
      const old = typeof h?.wallMs === 'number' ? h.wallMs : null;
      const w = working(dir, false);
      const a = working(dir, true);
      rowsOut.push({
        p: dir.replace(os.homedir(), '~').replace('/home/hamr/PycharmProjects/fwdloop/.claude/scratch/', 'scratch:'),
        flow, run, old, new: w.ms ?? null, legs: w.legs ?? 0, why: w.unknown ?? '', alt: a.ms ?? null,
      });
    }
  }
}
console.log('run path | old wallMs | new ms | legs | why unknown');
for (const r of rowsOut) console.log(`${r.p} | ${r.old ?? 'no history row'} | ${r.new ?? '-'} | ${r.legs} | ${r.why}`);

const ended = rowsOut.filter((r) => r.old !== null);
const known = ended.filter((r) => r.new !== null);
const bigger = known.filter((r) => r.new > r.old + TOL);
const reasons = {};
for (const r of rowsOut.filter((x) => x.new === null)) reasons[r.why] = (reasons[r.why] ?? 0) + 1;
console.log(`\nTOTALS\nruns: ${rowsOut.length}\nended runs (history row): ${ended.length}\nended with a new figure: ${known.length}`);
console.log(`new <= old (+${TOL}ms): ${known.length - bigger.length}\nnew > old: ${bigger.length}`);
for (const r of bigger) console.log(`  BIGGER ${r.p} old=${r.old} new=${r.new}`);
console.log(`unknown (all runs): ${rowsOut.filter((x) => x.new === null).length} ${JSON.stringify(reasons)}`);
console.log(`unknown among ended: ${ended.length - known.length}`);
const altDiff = rowsOut.filter((r) => r.new !== null && r.alt !== null && r.alt !== r.new);
console.log(`UNSETTLED: runs where counting every non-note non-paused row as a leg end differs from the literal rule: ${altDiff.length}`);
for (const r of altDiff.slice(0, 10)) console.log(`  ${r.p} literal=${r.new} alt=${r.alt}`);
console.log('\n5 BIGGEST DROPS (old -> new)');
for (const r of known.map((x) => ({ ...x, d: x.old - x.new })).sort((a, b) => b.d - a.d).slice(0, 5)) console.log(`  ${r.p}: ${fmt(r.old)} -> ${fmt(r.new)}`);
console.log('\nNAMED');
for (const r of rowsOut.filter((x) => (x.flow === 'walk-m21-real-2' && x.run === 'run-2') || (x.flow === 'aging-live-4' && x.run === 'run-23'))) console.log(`  ${r.p}: old ${r.old} (${fmt(r.old)}) -> new ${r.new} (${fmt(r.new)}) legs ${r.legs} ${r.why}`);
