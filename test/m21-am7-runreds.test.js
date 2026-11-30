// M21 am7 (signed 2026-11-30): a run's red, stop and ending reasons (am1 batch 3). Each am7 item 1-10 sentence has one assertion on its exact signed "after" text,
// through the real owner or door the batch file names (.claude/scratch/m21-scan/am1-batch3-runreds.md); the item 14 sentences are asserted unchanged; the retry text the
// step is told (a close red, a happened red, a model red) keeps its names, numbers and kinds; a stored Audit row is byte-identical; two guards (item 1 `whole` flag, item 7 no
// word-stripping). Written red on purpose (F294): every changing row and both guards must FAIL on the code as it stood before the build and pass on the build.
// $0: no provider (scripted answers); every scratch folder is a tracked mkdtemp.
// Must fail when: a row passes on the old code (it does not test the change); an item 14 sentence changes; a fact is lost; a stored Audit row changes; an outcome code changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mkdirSync, readFileSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { loadCatalogue } from '../src/catalogue.js';
import { writeFlow } from '../src/flow.js';
import { runFlow } from '../src/runner.js';
import { sendViaPrimitive } from '../src/send.js';
import { canFlowRun, willNotRunSay, unbuildableSay } from '../src/canrun.js';
import { resolvePrimitives } from '../src/primitives.js';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const CAT = loadCatalogue().primitives;
const tmp = (p) => mkdtempSync(path.join(tmpdir(), `fwdloop-m21am7-${p}-`));

/** The signed "after" sentence must be inside the text; the failure shows what the code says today. */
const says = (actual, after, label = '') => assert.ok(typeof actual === 'string' && actual.includes(after), `${label}\n  want: ${after}\n  got:  ${actual}`);
const exactly = (actual, after, label = '') => assert.equal(actual, after, label);

/** A signed job #2 flow in a scratch root (copied from test/m21-am5-asks.test.js: that file runs its tests on import). */
function mkRun(tag, cap = '0.25') {
  const base = tmp(`run-${tag}`);
  const w = {
    base, root: path.join(base, 'flows'), dest: path.join(base, 'dest'), src: path.join(base, 'src'),
  };
  for (const d of [w.root, w.dest, w.src]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(w.src, 'resume.docx'), 'Resume text.');
  writeFileSync(path.join(w.src, 'jd.md'), 'JD text.');
  const prose = fixture('job2-with-sources.signed.txt').replaceAll('file:poc/m0/out', `file:${w.dest}`).replace('cap $0.25', `cap $${cap}`);
  const r = writeFlow({
    root: w.root, name: 'job2', proseText: prose, declaration: JSON.parse(fixture('job2.m1.declaration.json')), signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z', catalogue: CAT,
  });
  assert.equal(r.ok, true, r.ok ? '' : r.reds.join('\n'));
  w.flowDir = path.join(w.root, 'job2');
  w.runDir = path.join(w.flowDir, 'runs', 'run-1');
  w.sources = [{ id: 'resume', path: path.join(w.src, 'resume.docx') }, { id: 'jd', path: path.join(w.src, 'jd.md') }];
  return w;
}
function stepFn() {
  return async (ctx) => {
    let text;
    if (ctx.goal.includes('resume .docx')) text = 'resume text'; else if (ctx.goal.includes('job description markdown')) text = 'jd text';
    else text = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';
    return { ok: true, costUsd: 0.001, artifact: { text, done: true } };
  };
}
const runArgs = (w, modelStep, extra = {}) => ({
  root: w.root, name: 'job2', runId: 'run-1', catalogue: CAT, modelStep, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01', ceilingUsd: 0.01, ...extra,
});

// ---------------------------------------------------------------------------
// item 1: the job will not run
// ---------------------------------------------------------------------------
const decl = (step, extra = {}) => ({ steps: [{ emits: 'out', fromLine: 3, ...step }], ...extra });

test('item 1: a verb this version cannot run reads `Line N uses "<verb>", which this version cannot run yet.` (canrun owner, the run door)', () => {
  const can = canFlowRun({ ok: true, declaration: decl({ primitives: ['ghost'] }) });
  assert.equal(can.ok, false);
  exactly(can.red, 'Line 3 uses "ghost", which this version cannot run yet.');
});

test('item 1: resolvePrimitives with no line reads `The job uses "<verb>", which this version cannot run yet.` / `... does not know.`', () => {
  const cat = [...CAT, { verb: 'ghost', component: 'x', package: 'x', symbol: 'x', tool: 'x', class: 'read', skill: 'core', desc: 'x' }];
  const dir = tmp('prim');
  const unwired = resolvePrimitives(cat, ['ghost'], { runDir: dir, inputs: [] });
  exactly(unwired.reds[0], 'The job uses "ghost", which this version cannot run yet.');
  const unknown = resolvePrimitives(CAT, ['nonesuch'], { runDir: dir, inputs: [] });
  exactly(unknown.reds[0], 'The job uses "nonesuch", which this version does not know.');
});

test('item 1: a job tool the job does not list reads `Line N uses the tool ...`; an MCP job with no tool call reads `No line of this job uses a tool of "<server>".`', () => {
  const stray = canFlowRun({ ok: true, declaration: decl({ mcpTools: ['issue_write'] }, { mcp: { server: 'github', tools: ['issue_read'] } }) });
  exactly(stray.red, 'Line 3 uses the tool "issue_write", which this job does not list for "github".');
  const none = canFlowRun({ ok: true, declaration: decl({}, { mcp: { server: 'github', tools: ['issue_read'] }, flowType: 'mcp' }) });
  exactly(none.red, 'No line of this job uses a tool of "github".');
});

test('item 1: a run id that already holds a question or an answer reads `The run "<id>" already holds <a question or an answer> from an earlier run. Use a new run id.` (real runFlow)', async () => {
  for (const [file, kind] of [['ask.json', 'a question'], ['answer.json', 'an answer']]) {
    const w = mkRun(`fresh-${kind.split(' ')[1]}`);
    mkdirSync(w.runDir, { recursive: true });
    writeFileSync(path.join(w.runDir, file), '{}');
    const r = await runFlow({ ...runArgs(w, stepFn()), sources: w.sources });
    exactly(r.red, `The run "run-1" already holds ${kind} from an earlier run. Use a new run id.`);
    assert.equal(r.outcome, 'preflight-red');
  }
});

test('item 1 guard: willNotRunSay reads a typed `whole` flag, not the words `This flow will not run:`', () => {
  const sentence = 'Line 2 uses "ghost", which this version cannot run yet.';
  // a plain red is framed; a red flagged whole is returned as it is, whatever words it starts with
  exactly(willNotRunSay('job2', sentence, false), `"job2" will not run: ${sentence}`);
  exactly(willNotRunSay('job2', sentence, true), sentence);
  // the words no longer decide: a red that starts with them but is not flagged whole is framed
  const s = unbuildableSay(3, { sections: [] });
  assert.match(s, /^This flow will not run: step 3's/);
  exactly(willNotRunSay('job2', s, false), `"job2" will not run: ${s}`);
  // the unbuildable-check result carries the flag (a step with a retired cell cite: green, no cite, no sheet)
  const can = canFlowRun({ ok: true, declaration: decl({ close: { class: 'green' } }) });
  assert.equal(can.ok, false);
  assert.equal(can.whole, true);
  const other = canFlowRun({ ok: true, declaration: decl({ primitives: ['ghost'] }) });
  assert.notEqual(other.whole, true);
});
