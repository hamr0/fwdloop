// F284 (M20 am9i POC, docs/logs/FINDINGS.md): does telling a numbers-tie step the rule BEFORE its first try help?
// Arm A = today's brief; arm B = today's brief + `numbersBrief(close)` (src/model-step.js, the one writer the build will use).
// Real call path: `runStepRalph` (runner.js) on a copy of the saved run folder, the real `makeLiveModelStep`, the run's own `resolvePrimitives` read tool, the real closers.
// One try only: `triesDone = MAX_ATTEMPTS - 1` leaves the step one try. Thinking off (attempt 1, box off). The saved run folders are only READ; every sample works on its own mkdtemp copy.
//
//   DEEPSEEK_API_KEY=<key from the shell> node poc/m20-am9i/numbers-brief.harness.mjs --tag <new-tag>
//   node poc/m20-am9i/numbers-brief.harness.mjs --tag <new-tag> --dry     ($0: a stub provider, no key, no network)
//
// Not a test: the name ends .harness.mjs so the suite never runs it.
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync,
} from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { numbersInQuote } from 'bareguard';

import { runStepRalph, readArtifactsMapChecked, MAX_ATTEMPTS } from '../../src/runner.js';
import { makeLiveModelStep, numbersBrief } from '../../src/model-step.js';
import { resolvePrimitives } from '../../src/primitives.js';
import { loadCatalogue } from '../../src/catalogue.js';
import { quotesOfLines } from '../../src/cited-record.js';
import { closeNumbers } from '../../src/closers.js';
import { appendAudit } from '../../src/books.js';
import {
  checkKeyPreflight, resolveUsableModel, pickTicked, readPriceConfig, ceilingCostUsd,
} from '../../src/provider.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..');
const OUT_DIR = join(REPO, '.claude', 'scratch', 'm20-am9i');
const FLOWS = join(process.env.HOME ?? '', '.config', 'fwdloop', 'flows');
const INPUTS = ['walk-m20-flights-eur2', 'walk-m20-flights-eur3'];
const SAMPLES = 4;
const CAP_USD = 0.40;
const DRY_CEILING = 0.01;

const argv = process.argv.slice(2);
const dry = argv.includes('--dry');
const tagAt = argv.indexOf('--tag');
const tag = tagAt >= 0 ? argv[tagAt + 1] : undefined;
const die = (msg) => { console.error(msg); process.exit(2); };
if (!tag || !/^[A-Za-z0-9._-]+$/.test(tag)) die('give a new tag: --tag <letters, digits, . _ ->');
const outFile = join(OUT_DIR, `poc-${tag}.jsonl`);
if (existsSync(outFile)) die(`${outFile} exists: results are never overwritten; use a new tag`);

// one place that reads each flow: its model record, its saved run-1 folder, its step and the quotes line 2 passed
const flows = INPUTS.map((name) => {
  const flowDir = join(FLOWS, name);
  const runDir = join(flowDir, 'runs', 'run-1');
  const modelRec = JSON.parse(readFileSync(join(flowDir, 'model.json'), 'utf8'));
  const decl = JSON.parse(readFileSync(join(runDir, 'job', 'declaration.json'), 'utf8'));
  const step = decl.steps.find((s) => Array.isArray(s.close?.numbersFrom));
  if (!step || !Array.isArray(step.close?.numbersFrom)) die(`${name}: no step with the numbers tie`);
  const q = quotesOfLines(runDir, step.close.numbersFrom);
  if (q.missing.length > 0) die(`${name}: line ${q.missing.join(', ')} has no passed cited record in the saved run`);
  return { name, runDir, slot: modelRec.slot, model: modelRec.model, step, checkList: decl.checkList, quotes: q };
});

// the money door, before any write: the key (live only) and the model's own Settings prices (the per-round hold)
const holds = new Map();
if (!dry) {
  const config = readPriceConfig();
  for (const f of flows) {
    const key = checkKeyPreflight(f.slot, process.env);
    if (!key.ok) die(key.message);
    const pick = pickTicked(config, { model: f.model, provider: f.slot });
    if (!pick.ok) die(pick.say);
    const usable = resolveUsableModel(f.slot, { config, model: f.model });
    if (!usable.ok) die(usable.say);
    holds.set(f.name, { usable, ceilingUsd: ceilingCostUsd(usable.rates) });
  }
}
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(outFile, '', { flag: 'wx' });
const write = (row) => appendFileSync(outFile, `${JSON.stringify(row)}\n`);

/** a copy of the saved run as it stood when line 4's first try began: audit and diary cut before the step, the step's own and later artifacts gone */
function sampleCopy(f) {
  const root = mkdtempSync(join(tmpdir(), 'fwdloop-f284-'));
  const runDir = join(root, 'run-1');
  cpSync(f.runDir, runDir, { recursive: true });
  const cut = (file) => {
    const p = join(runDir, file);
    if (!existsSync(p)) return;
    const lines = readFileSync(p, 'utf8').split('\n').filter((l) => l.trim() !== '');
    const at = lines.findIndex((l) => { try { return JSON.parse(l).step === f.step.emits; } catch { return false; } });
    writeFileSync(p, `${(at < 0 ? lines : lines.slice(0, at)).join('\n')}\n`);
  };
  cut('audit.jsonl'); cut('diary.jsonl');
  writeFileSync(join(runDir, 'spend.jsonl'), '');
  rmSync(join(runDir, 'out'), { recursive: true, force: true });
  const laterAt = f.step.fromLine;
  for (const s of JSON.parse(readFileSync(join(runDir, 'job', 'declaration.json'), 'utf8')).steps) {
    if (s.fromLine >= laterAt) rmSync(join(runDir, 'artifacts', `${s.emits}.json`), { force: true });
  }
  return { root, runDir };
}

/** the dry stub: answers once with an artifact and keeps what the model would have been sent */
function stubProvider(sent) {
  return {
    generate: async (messages) => {
      if (messages.at(-1).role === 'tool') return { text: 'done', toolCalls: [], usage: { inputTokens: 1, outputTokens: 1 }, stopReason: 'stop', model: 'stub' };
      sent.push(JSON.parse(messages.find((m) => m.role === 'user').content));
      return { text: '', toolCalls: [{ id: 't1', name: 'emit_artifact', arguments: { text: 'Wizz Air nonstop from 42 euros, Madrid to Rome.', done: true } }], usage: { inputTokens: 10, outputTokens: 5 }, stopReason: 'tool_calls', model: 'stub' };
    },
  };
}

async function runSample(f, arm, sample, remainingUsd, ceilingUsd) {
  const { root, runDir } = sampleCopy(f);
  const sent = [];
  try {
    const spendPath = join(runDir, 'spend.jsonl');
    const base = dry
      ? makeLiveModelStep({ spendPath, provider: stubProvider(sent), rates: { in: 0, out: 0 }, modelId: 'stub' })
      : makeLiveModelStep({ slot: f.slot, model: holds.get(f.name).usable.model, spendPath, env: process.env });
    const sentence = arm === 'B' ? numbersBrief(f.step.close) : null;
    if (arm === 'B' && sentence === null) throw new Error('numbersBrief gave no sentence for a numbers-tie close');
    // the build will set this one key from the runner's stepMeta; here the wrapper does, so the real model step builds the real brief
    const modelStep = sentence === null ? base : (c, g, m, s) => base(c, g, { ...m, numbersRule: sentence }, s);
    const frozen = (JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8')).inputs ?? []).map((e) => ({ id: e.id, frozen: join(runDir, 'inputs', basename(e.frozen)) }));
    const prim = resolvePrimitives(loadCatalogue().primitives, f.step.primitives ?? [], { runDir, inputs: frozen });
    if (prim.reds.length > 0) throw new Error(prim.reds.join('; '));
    const reads = readArtifactsMapChecked(runDir, f.step.reads);
    if (!reads.ok) throw new Error(reads.red);
    const audits = [];
    const outputs = [];
    const spent = { value: 0 };
    const out = await runStepRalph({
      step: f.step, primitivesMap: prim.tools, readsMap: reads.map, businessDate: '2026-11-28', modelStep, spent, capUsd: remainingUsd, ceilingUsd,
      recordAudit: (row, modelOutput) => { audits.push(row); outputs.push(modelOutput); appendAudit(runDir, row); },
      runDir, checkList: f.checkList, triesDone: MAX_ATTEMPTS - 1,
    });
    const row1 = audits[0] ?? null;
    const raw = outputs[0] && typeof outputs[0] === 'object' ? outputs[0] : null;
    const text = typeof raw?.text === 'string' ? raw.text : null;
    const tied = text === null ? null : numbersInQuote(text, f.quotes.quotes['2'].join('\n'));
    const graded = raw === null ? null : closeNumbers(f.step, { text }, f.step.close.numbersFrom, f.quotes);
    const calls = existsSync(join(runDir, 'diary.jsonl'))
      ? readFileSync(join(runDir, 'diary.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.kind === 'call' && r.step === f.step.emits)
      : [];
    const providerRed = row1 !== null && (row1.verdict === 'provider-red' || row1.verdict === 'pricing-red');
    const ok = out.ok === true && row1 !== null && row1.verdict !== 'red' && graded?.verdict === 'green' && raw?.done === true && typeof text === 'string' && text.trim() !== '';
    const usd = typeof row1?.usd === 'number' ? row1.usd : null;
    return {
      row: {
        input: f.name, arm, sample, ok, runnerOutcome: out.ok ? 'ok' : out.outcome, verdict: row1?.verdict ?? null, gradeVerdict: graded?.verdict ?? null, numbersFlagged: tied ? tied.missing : null,
        done: raw?.done ?? null, usd, spendComplete: row1?.spendComplete ?? false, tokens: row1?.tokens ?? null, stopReasons: calls.map((c) => c.stopReason), providerRed,
        ...(dry ? { briefKeys: Object.keys(sent[0] ?? {}), numbersRuleSent: sent[0]?.numbersRule ?? null } : {}),
      },
      booked: usd ?? ceilingUsd,
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const rows = [];
let total = 0;
let stoppedAt = null;
outer: for (let s = 1; s <= SAMPLES; s += 1) {
  for (const f of flows) {
    for (const arm of ['A', 'B']) {
      const ceilingUsd = dry ? DRY_CEILING : holds.get(f.name).ceilingUsd;
      if (total + ceilingUsd > CAP_USD) { stoppedAt = `${f.name} ${arm} ${s}: a call could cross $${CAP_USD} (spent so far $${total.toFixed(4)})`; break outer; }
      // eslint-disable-next-line no-await-in-loop
      const r = await runSample(f, arm, s, CAP_USD - total, ceilingUsd);
      total += r.booked;
      rows.push(r.row);
      write(r.row);
      console.log(JSON.stringify(r.row));
    }
  }
}

const armOf = (a) => {
  const mine = rows.filter((r) => r.arm === a);
  const known = mine.every((r) => r.usd !== null);
  return { arm: a, n: mine.length, pass: mine.filter((r) => r.ok).length, meanUsd: mine.length ? mine.reduce((t, r) => t + (r.usd ?? 0), 0) / mine.length : null, costComplete: known };
};
const A = armOf('A');
const B = armOf('B');
const providerReds = rows.filter((r) => r.providerRed).length;
let verdict;
if (rows.length < 2 * INPUTS.length * SAMPLES || providerReds > 2 || !A.costComplete || !B.costComplete) verdict = 'INCONCLUSIVE';
else verdict = B.pass > A.pass && B.meanUsd <= A.meanUsd * 1.10 ? 'PASS' : 'FAIL';
const summary = {
  summary: true, tag, dry, verdict, graded: rows.length, providerReds, A, B, bars: { bPassGtA: B.pass > A.pass, bCostWithin110pctOfA: B.meanUsd !== null && A.meanUsd !== null && B.meanUsd <= A.meanUsd * 1.10 },
  totalUsd: total, ...(stoppedAt ? { stoppedAt } : {}),
};
write(summary);
console.log(JSON.stringify(summary));
