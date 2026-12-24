// M27 item 1 (docs/wiki/the-module-ladder.md "M27 scope"): an empty row stops a draft and a run start at $0, before any AI call. Fake data, fake provider / fake model steps, $0.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { draft } from '../src/drafter.js';
import { freezeInputs, runFlow } from '../src/runner.js';
import { writeFlow } from '../src/flow.js';
import { loadCatalogue } from '../src/catalogue.js';
import { readHistory } from '../src/books.js';
import { parseSignedText } from '../src/signed-text.js';
import { RATES, MODEL, fakeProvider, toolReply, textReply } from './drafter-fixture.mjs';
import { sandboxSend } from './send-sandbox.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const made = [];
const tmp = () => { const d = mkdtempSync(path.join(tmpdir(), 'fwdloop-m27-')); made.push(d); return d; };
const CONFIG_HOME = tmp();
process.env.FWDLOOP_CONFIG_HOME = CONFIG_HOME;
process.env.HOME = CONFIG_HOME;
after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

const one = (t) => `Two tables detected in the sheet "${t}": row 3 is empty. A sheet holds one table. Delete the empty row, or put the second table on its own sheet.`;

// ---- the draft ----------------------------------------------------------------------------------------------------------
const OK = 'Item,Amount\na,1\nb,2\n';
const EMPTY3 = 'Item,Amount\na,1\n\nb,2\n';

/** draft a job over the named sheets (role -> CSV text); `rule` = the `~` rule of line 1, or none. Every provider call is counted. */
async function draftOver(sheets, rule) {
  const dir = tmp();
  const sources = Object.entries(sheets).map(([role, text]) => { const p = path.join(dir, `${role}.csv`); writeFileSync(p, text); return `guardrail: source ${role} = file:${p}`; });
  const prose = `1. Read the sheet\n${rule ? `   guardrail: ${rule}\n` : ''}2. Write it out\n\nArbiter guardrails (belong to no line; human-signed, tighten-only):\nguardrail: cap $0.25 per run\nguardrail: send at line 2 to file:poc/m0/out\n${sources.join('\n')}\n`;
  const provider = fakeProvider([{ ...textReply('{"facts":[]}'), usage: { inputTokens: 1000, outputTokens: 200 } }, toolReply({ steps: [], guardrailClasses: {}, unjudgeable: {}, refused: [] })]);
  const real = provider.generate.bind(provider);
  let calls = 0;
  provider.generate = (...a) => { calls += 1; return real(...a); };
  const result = await draft({ proseText: prose, provider, rates: RATES, modelId: MODEL });
  return { result, calls };
}
const stopped = (r, reds) => {
  assert.equal(r.calls, 0, 'no AI call');
  assert.equal(r.result.ok, false);
  assert.deepEqual(r.result.reds, reds);
  assert.equal(r.result.box, 'inputs');
  assert.equal(r.result.stop, 'pre-flight');
  assert.equal(r.result.costUsd, 0);
};

test('draft: an empty row stops before the first AI call, with a ~ rule on the job', async () => {
  stopped(await draftOver({ feb: EMPTY3 }, 'no duplicate Item'), [one('feb')]);
});

test('draft: every .csv is looked at, also one that no check reads (no ~ rule at all)', async () => {
  stopped(await draftOver({ feb: EMPTY3 }, null), [one('feb')]);
});

test('draft: two sheets with an empty row give one sentence each', async () => {
  stopped(await draftOver({ jan: EMPTY3, feb: EMPTY3 }, null), [one('jan'), one('feb')]);
});

test('draft: a row of separators only (`,,,`) is an empty row', async () => {
  stopped(await draftOver({ feb: 'Item,Amount,Qty,Total\na,1,1,1\n,,,\nb,2,1,2\n' }, null), [one('feb')]);
});

for (const [name, csv] of [['no empty row', OK], ['blank lines at the end of the file', `${OK}\n\n\n`], ['a blank first line', `\n${OK}`], ['a header with no rows', 'Item,Amount\n'], ['uneven rows and an empty row (not a table)', 'Item,Amount\na,1\n\nb\n']]) {
  test(`draft: ${name} does not stop: the AI is called`, async () => {
    const r = await draftOver({ feb: csv }, null);
    assert.ok(r.calls >= 1, JSON.stringify(r.result.reds));
    assert.equal((r.result.reds ?? []).some((x) => /empty/.test(x) && /tables? detected/i.test(x)), false);
  });
}

// ---- the run start ------------------------------------------------------------------------------------------------------
const cat = loadCatalogue();
const AS_OF = '2026-10-11';
const AGING = path.join(HERE, 'fixtures', 'm10b-sheets', 'aging.csv');
const DUP = (role, id = 'c_dup') => ({ id, rule: 'table', table: role, op: 'noDuplicates', column: 'Invoice #' });
const NOEMPTY = { id: 'c_empty', rule: 'table', table: 'aging', op: 'noEmptyRows' };
const withEmptyRow = (text) => { const l = text.split('\n'); l.splice(2, 0, ''); return l.join('\n'); };

function agingWorld(checks) {
  const root = tmp();
  const d = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm4d-am8.aging.declaration.json'), 'utf8'));
  d.steps[1].reads = ['aging']; d.steps[2].reads = ['bucket_assignment'];
  d.steps[1].close = { class: 'green', sheet: checks };
  const csv = path.join(root, 'aging.csv');
  writeFileSync(csv, readFileSync(AGING));
  const prose = readFileSync(path.join(HERE, 'fixtures', 'm4d-am8.aging.signed.txt'), 'utf8');
  const text = sandboxSend(prose.replace('file:/home/hamr/fwdloop-out', 'file:poc/m0/out').replace(/source aging = file:.*/, `source aging = file:${csv}`));
  assert.equal(parseSignedText(text).ok, true);
  const w = writeFlow({ root, name: 'aging', proseText: text, declaration: d, signedBy: 'hamr', signedAt: '2026-10-22T00:00:00Z', catalogue: cat.primitives });
  assert.equal(w.ok, true, w.ok ? '' : w.reds.join('\n'));
  let calls = 0;
  const go = (runId) => runFlow({
    root, name: 'aging', runId, sources: [{ id: 'aging', path: csv }], catalogue: cat.primitives, modelStep: async () => { calls += 1; return { ok: true, costUsd: 0.001, artifact: { text: 'x', done: true } }; },
    askStep: async () => ({ decision: 'accept' }), sendStep: async () => ({ ok: true, bytes: 1 }), primitives: {}, businessDate: AS_OF,
  });
  return { root, csv, go, calls: () => calls, flowDir: path.join(root, 'aging') };
}
/** every file under a folder whose path holds "learn" (the ledger under the config home, the notes under the flow), as one string */
function learnings(...dirs) {
  const out = [];
  const walk = (d) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (/learn/.test(p.slice(tmpdir().length))) out.push([p, readFileSync(p, 'utf8')]);
    }
  };
  dirs.forEach(walk);
  return JSON.stringify(out);
}
const signedFiles = (flowDir) => JSON.stringify(readdirSync(path.join(flowDir, 'signed')).map((f) => [f, readFileSync(path.join(flowDir, 'signed', f), 'utf8')]));

for (const [name, checks] of [['a plan signed before the `no empty rows` check existed', [DUP('aging')]], ['a plan with the check', [DUP('aging'), NOEMPTY]]]) {
  test(`run start, ${name}: no AI call, $0, the sentence alone, nothing into learnings; the fixed sheet then runs the same plan`, async () => {
    const w = agingWorld(checks);
    const good = readFileSync(w.csv, 'utf8');
    writeFileSync(w.csv, withEmptyRow(good));
    const before = { learn: learnings(CONFIG_HOME, w.flowDir), signed: signedFiles(w.flowDir) };
    const out = await w.go('run-1');
    assert.equal(w.calls(), 0, 'no AI call');
    assert.equal(out.outcome, 'preflight-red');
    assert.equal(out.red, one('aging'));
    const h = readHistory(w.flowDir).filter((r) => r.runId === 'run-1').at(-1);
    assert.equal(h.spentUsd, 0);
    assert.equal(learnings(CONFIG_HOME, w.flowDir), before.learn, 'learnings unchanged');
    writeFileSync(w.csv, good);
    await w.go('run-2');
    assert.ok(w.calls() >= 1, 'the fixed sheet runs');
    assert.equal(signedFiles(w.flowDir), before.signed, 'the signed plan is unchanged');
  });
}

/** freeze sheets as a run start does, each named as read by a check */
async function startWith(sheets) {
  const dir = tmp();
  const sources = Object.entries(sheets).map(([id, text]) => { const p = path.join(dir, `${id}.csv`); writeFileSync(p, text); return { id, path: p }; });
  return freezeInputs(path.join(dir, 'run'), sources, { tableRoles: Object.keys(sheets) });
}

test('run start: two sheets with an empty row give one sentence each', async () => {
  const f = await startWith({ jan: EMPTY3, feb: EMPTY3 });
  assert.equal(f.ok, false);
  assert.equal(f.red, `${one('jan')} ${one('feb')}`);
});

test('run start: a row of separators only (`,,,`) is an empty row', async () => {
  assert.equal((await startWith({ feb: 'Item,Amount,Qty,Total\na,1,1,1\n,,,\nb,2,1,2\n' })).red, one('feb'));
});

for (const [name, csv] of [['blank lines at the end of the file', `${OK}\n\n\n`], ['a blank first line', `\n${OK}`], ['a header with no rows', 'Item,Amount\n']]) {
  test(`run start: ${name} does not stop`, async () => {
    const f = await startWith({ feb: csv });
    assert.equal(f.ok, true, f.red);
  });
}
