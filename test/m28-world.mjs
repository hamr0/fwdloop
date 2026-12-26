// Shared by the M28 door and page tests: the M4e world (a real panel on port 0, $0 test providers) whose `resume` input is a sheet with a Total row, read by the plan's first step.
import assert from 'node:assert/strict';
import {
  appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  HERE, until, untilDraft, world,
} from './m4e-world.mjs';
import { inputsText } from './m4e-box-fixture.mjs';
import { setTrigger, DAILY } from './m9-trigger-world.mjs';
import { SEND_DIR } from './send-sandbox.js';
import { readFlow, writeFlow } from '../src/flow.js';
import { loadCatalogue } from '../src/catalogue.js';
import { isFwdloopAlive } from '../src/liveness.js';
import { runFlow, makeParkingAskStep, readAsk } from '../src/runner.js';
import { sendViaPrimitive } from '../src/send.js';
import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

export const SHEET = 'Id,Item,Amount\n1,pens,10\n2,paper,22\nTotal,,32\n';
export const CUT = 'Id,Item,Amount\n1,pens,10\n2,paper,22\n';
export const ROW_TEXT = 'Total, , 32';

export async function sheetWorld(o = {}) {
  const sent = { path: '' };
  const w = await world({ limit: 5, ...o, extraEnv: { FWDLOOP_TEST_DRAFT_PROVIDER: path.join(HERE, 'fixtures', 'm28-draft-provider.mjs'), ...o.extraEnv } });
  sent.path = path.join(w.work, 'sent');
  w.env.FWDLOOP_TEST_DRAFT_SENT = sent.path;
  w.sheet = path.join(w.inDir, 'resume.csv');
  writeFileSync(w.sheet, SHEET);
  w.sheetInputs = () => inputsText([['resume', w.sheet], ['jd', path.join(w.inDir, 'jd.md')]]);
  w.sheetCard = (over = {}) => w.card({ inputs: w.sheetInputs(), ...over });
  w.sent = () => { try { return readFileSync(sent.path, 'utf8'); } catch { return ''; } };
  return w;
}

const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
/** `fwdloop <args> --root <root>`, as the person types it */
export const cli = (env, root, ...args) => spawnSync(process.execPath, [BIN, ...args, '--root', root], { env, encoding: 'utf8', timeout: 90000 });

/** the sentence of the scheduled run below (M28 am3 item 2: the written file's own) */
export const LEFT_OUT = 'Sheet "resume": rows 2 to 3 were read. Row 4 was left out: 3, ink, 101';

/**
 * M28 am3: a job signed with "No" and run again with "Yes", then a schedule's own start on a later file whose last row is a real row: it is left out with nobody asked, and the run waits on its Ask.
 * `first` answered No, `third` is the scheduled run. `accept()` answers and resumes it.
 */
export async function scheduledLeftOut() {
  const clock = { t: new Date(2026, 9, 13, 8).getTime() };
  const w = await sheetWorld({ authorOpts: { now: () => clock.t }, scheduler: { intervalMs: 0 } });
  const answerTo = (res, a) => { assert.equal(res.status, 409, res.text); const q = res.json(); return { [q.sheet]: { answer: a, sha: q.sha } }; };
  const no = answerTo(await w.post('/api/author/draft', w.sheetCard()), 'no');
  const id = (await w.post('/api/author/draft', w.sheetCard({ lastRow: no }))).json().draftId;
  const g = await untilDraft(w.dir, id, async () => { const j = (await w.get(`/api/author/${id}`)).json(); return ['green', 'red', 'stopped'].includes(j?.phase) ? j : null; });
  assert.equal(g.phase, 'green', JSON.stringify(g));
  const runDirOf = (runId) => path.join(w.root, 'job2', 'runs', runId);
  const ran = async (started) => { assert.equal(started.status, 202, started.text); const { runId } = started.json(); await until(() => existsSync(path.join(runDirOf(runId), 'ask.json')), 90000); return runId; };
  const first = await ran(await w.post(`/api/author/${id}/sign`, { hash: g.hash }));
  const body = { flow: 'job2', runId: '', inputs: [{ role: 'resume', path: w.sheet }, { role: 'jd', path: path.join(w.inDir, 'jd.md') }] };
  const yes = answerTo(await w.post('/api/author/run', body), 'yes');
  const second = await ran(await w.post('/api/author/run', { ...body, lastRow: yes }));
  const read = readFlow({ root: w.root, name: 'job2', catalogue: loadCatalogue().primitives });
  appendFileSync(path.join(w.root, 'job2', 'history.jsonl'), `${JSON.stringify({ runId: second, at: '2026-10-06T10:00:00.000Z', outcome: 'complete', spentUsd: 0, spendComplete: true, capUsd: 0.25, wallMs: 1, signatureHash: read.signature.flow })}\n`);
  writeFileSync(w.sheet, 'Id,Item,Amount\n1,pens,10\n2,paper,22\n3,ink,101\n');
  assert.equal((await setTrigger(w, DAILY)).status, 200);
  const runs = () => readdirSync(path.join(w.root, 'job2', 'runs'));
  const before = runs();
  clock.t = new Date(2026, 9, 14, 9, 0, 30).getTime();
  w.h.tick();
  const third = await until(() => runs().find((n) => !before.includes(n) && existsSync(path.join(runDirOf(n), 'ask.json'))), 90000);
  const runDir = runDirOf(third);
  await until(() => { try { const p = JSON.parse(readFileSync(path.join(runDir, 'pid.json'), 'utf8')); return isFwdloopAlive(p.pid, p.procStart) !== true; } catch { return true; } });
  const askId = JSON.parse(readFileSync(path.join(runDir, 'ask.json'), 'utf8')).askId;
  const api = async (runId = third) => ({ asks: (await w.get(`/api/runs/job2/${runId}/asks`)).json(), result: (await w.get(`/api/runs/job2/${runId}/result`)).json() });
  /** accept and resume; `between` is called once the ask is answered and not yet resumed. The written file's text */
  const accept = async (between = async () => {}) => {
    assert.equal(cli(w.env, w.root, 'answer', askId, 'accept').status, 0);
    await between();
    const r = cli(w.env, w.root, 'resume', third, '--flow', 'job2');
    assert.equal(r.status, 0, r.stderr);
    const files = readdirSync(w.outDir).filter((x) => x.endsWith('.md'));
    assert.equal(files.length, 1, JSON.stringify(files));
    return readFileSync(path.join(w.outDir, files[0]), 'utf8');
  };
  return {
    w, first, third, askId, api, accept,
  };
}

/** a job with no signed Ask, on these sheets with these answers, parked at the stop before the write (the M26 way), and a panel on its folder. The caller closes `h`. */
export async function stopWorld(files, answers) {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-m28-stop-'));
  const root = path.join(base, 'flows');
  mkdirSync(root);
  const step = (goal, fromLine, emits, reads, primitives) => ({
    goal, primitives, reads, emits, fromLine, close: { class: 'hitl' },
  });
  const prose = `1. Write the note\n2. Write it out\n\nArbiter guardrails (belong to no line; human-signed, tighten-only):\nguardrail: cap $1 per run\nguardrail: send at line 2 to file:${SEND_DIR}\n`;
  const signed = writeFlow({
    root, name: 'job2', proseText: prose, declaration: {
      guardrailClasses: {}, unjudgeable: {}, refused: [], inputFacts: {}, steps: [step('Write the note', 1, 'n1', [], ['read']), step('Write it out', 2, 'out', ['n1'], ['write'])],
    }, signedBy: 'test', signedAt: '2026-11-20T10:00:00Z', catalogue: loadCatalogue().primitives,
  });
  assert.equal(signed.ok, true, JSON.stringify(signed.reds));
  const sources = Object.entries(files).map(([name, text]) => { const file = path.join(base, name); writeFileSync(file, text); return { id: name.split('.')[0], path: file }; });
  const parked = await runFlow({
    root, name: 'job2', runId: 'run-1', catalogue: loadCatalogue().primitives, modelStep: async () => ({ ok: true, costUsd: 0.001, artifact: { text: 'NOTE', done: true } }), sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-11-20', askStep: makeParkingAskStep(), sources, lastRow: answers,
  });
  assert.equal(parked.outcome, 'paused', parked.red);
  const env = { PATH: process.env.PATH, NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: path.join(base, 'cfg') };
  const h = remember(await createPanelServer({ port: 0, root, settings: { home: path.join(base, 'cfg'), env: {} } }));
  const ask = readAsk(path.join(root, 'job2', 'runs', 'run-1'));
  assert.equal(ask.kind, 'action-stop');
  const get = async (what) => (await fetch(`http://127.0.0.1:${h.port}/api/runs/job2/run-1/${what}`)).json();
  return {
    root, env, h, askId: ask.askId, sources, get,
  };
}
