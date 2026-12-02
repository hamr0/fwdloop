// Shared by the M4e piece 2b tests: a scratch world (flows root, config home 0700 with a keys file holding a CANARY 0600,
// input files, a destination folder) and a real panel on port 0 driven over real HTTP, with the test draft provider and
// the test model step (both $0). Everything lives under mkdtemp dirs removed at exit; `killChildren` kills every child a
// test left running (the draft and start folders' pid files). Never touches the real HOME or config home.
import {
  appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync,
} from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { after } from 'node:test';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

import { createPanelServer } from '../src/panel/server.js';
import { keysForDoor, keysFilePath } from '../src/keysfile.js';
import { isFwdloopAlive } from '../src/liveness.js';
import { signDraft } from '../src/authoring.js';
import { remember, cookieHeader } from '../scripts/panel-fixtures/panel-auth.mjs';
import { BOX_JOB, inputsText } from './m4e-box-fixture.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FAKE_DRAFT = path.join(HERE, 'fixtures', 'cli-fake-draft-provider.mjs');
export const FAKE_STEP = path.join(HERE, 'fixtures', 'm4e-fake-model-step.mjs');
export const GATED_STEP = path.join(HERE, 'fixtures', 'm4e-gated-model-step.mjs');
export const CANARY = 'sk-canary-M4E-piece2b-3c9d1e7a5b2f4860bb77';
export const JOB = BOX_JOB;
export const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
export const tmp = (p) => mkdtempSync(path.join(tmpdir(), `fwdloop-m4e-2b-${p}-`));

const HANDLES = [];
const ROOTS = [];

/** SIGKILL the process group of every live child listed in a root's draft and start folders. */
function killListedChildren(roots, signal = 'SIGKILL') {
  /** @type {number[]} */
  const hit = [];
  for (const root of roots) {
    for (const sub of ['.drafts', '.starts']) {
      const dd = path.join(root, sub);
      if (!existsSync(dd)) continue;
      for (const id of readdirSync(dd)) {
        try {
          const pid = JSON.parse(readFileSync(path.join(dd, id, 'pid.json'), 'utf8'));
          if (isFwdloopAlive(pid.pid, pid.procStart) === true) { process.kill(-pid.pid, signal); hit.push(pid.pid); }
        } catch { /* none */ }
      }
    }
  }
  return hit;
}

/** A child that is mid page-fetch owns a chromium that barebrowse started detached (its own process group): a SIGKILL cannot reach it
 *  and it is orphaned. SIGTERM lets barebrowse's own handler reap it; wait for the child to exit, then SIGKILL what is left. */
async function termThenKill(roots) {
  const hit = killListedChildren(roots, 'SIGTERM');
  const gone = (pid) => isFwdloopAlive(pid, null) !== true;
  for (let i = 0; i < 100 && !hit.every(gone); i++) await sleep(50);
  killListedChildren(roots);
}

/**
 * Close every panel first (a scheduler tick or starter can still spawn a child until its panel is closed), then kill every child
 * the folders list, then scan once more for one that landed during the kill. Roots and handles are the module's own unless a test
 * passes its own.
 */
export async function reapChildren(roots = ROOTS, handles = HANDLES) {
  await Promise.all(handles.map((h) => h.close()));
  await termThenKill(roots);
  killListedChildren(roots);
}

/** Close every panel, then kill every child a test started (drafts and starts). Call once per test file. */
export function killChildrenAfter() {
  after(() => reapChildren());
}

/**
 * Point the HOME of BOTH the panel (this process: os.homedir() reads process.env.HOME at each call) and its children (`w.env`) at `fakeHome`.
 * Setting only `w.env.HOME` leaves the in-process MCP discovery on the developer's real home: green there, red on CI.
 * @param {{env: Record<string,string>}} w @param {string} fakeHome
 */
export function useHome(w, fakeHome) {
  const old = process.env.HOME;
  w.env.HOME = fakeHome;
  process.env.HOME = fakeHome;
  after(() => { if (old === undefined) delete process.env.HOME; else process.env.HOME = old; });
}

export function rq(port, {
  method = 'GET', url = '/', headers = {}, body,
} = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body));
    const hd = { host: `127.0.0.1:${port}`, ...cookieHeader(port), ...headers };
    if (method === 'POST' && hd.origin === undefined) hd.origin = `http://127.0.0.1:${port}`;
    if (hd.origin === null) delete hd.origin;
    if (hd.cookie === null) delete hd.cookie;
    if (data !== undefined) hd['content-length'] = Buffer.byteLength(data);
    const r = http.request({ host: '127.0.0.1', port, method, path: url, headers: hd, agent: false }, (res) => {
      const ch = [];
      res.on('data', (c) => ch.push(c));
      res.on('end', () => {
        const text = Buffer.concat(ch).toString('utf8');
        resolve({ status: res.statusCode, text, json() { try { return JSON.parse(text); } catch { return null; } } });
      });
    });
    r.on('error', reject);
    if (data !== undefined) r.write(data);
    r.end();
  });
}

export async function until(fn, ms = 20000) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn(); // eslint-disable-line no-await-in-loop
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error(`until timed out: ${fn}`);
    await sleep(25); // eslint-disable-line no-await-in-loop
  }
}

/**
 * `until` for a wait on a draft child's result (F261): the deadline is tied to the child, not the clock. While the draft's child process is alive the wait goes on
 * (up to `hardMs`, so a hung child still fails); once the child is gone, `graceMs` more for the result files to be read. A fixed 20 s timed out under suite load,
 * when the child was only slow (a loaded machine runs the same draft 5-10x slower).
 * @param {(id: string) => string} dirOf `w.dir` @param {string} id @param {() => any} fn
 */
export async function untilDraft(dirOf, id, fn, { graceMs = 20000, hardMs = 240000 } = {}) {
  const t0 = Date.now();
  let lastAlive = t0;
  const alive = () => {
    try { const p = JSON.parse(readFileSync(path.join(dirOf(id), 'pid.json'), 'utf8')); return isFwdloopAlive(p.pid, p.procStart) === true; } catch { return false; }
  };
  for (;;) {
    const v = await fn(); // eslint-disable-line no-await-in-loop
    if (v) return v;
    const now = Date.now();
    if (alive()) lastAlive = now;
    if (now - t0 > hardMs) throw new Error(`until (child) hard deadline: ${fn}`);
    if (now - Math.max(lastAlive, t0) > graceMs) throw new Error(`until timed out, child gone: ${fn}`);
    await sleep(25); // eslint-disable-line no-await-in-loop
  }
}

/**
 * @param {{ limit?: number, mode?: string, keysMode?: number, step?: string, bin?: string, extraEnv?: Record<string,string> }} [o]
 */
/** The config the world's home starts from (M4d am6: a key row with an address, one ticked model), plus `extra` (e.g. a monthly limit). */
export const tickedConfig = (extra = {}) => ({
  providers: { DEEPSEEK_API_KEY: { shape: 'openai-api', baseUrl: 'http://127.0.0.1:9' } },
  models: { DEEPSEEK_API_KEY: [{ model: 'fake-ticked', use: true, inPerM: 0.75, outPerM: 1.625 }] },
  ...extra,
});

export async function world({
  limit, mode, keysMode = 0o600, step = FAKE_STEP, bin, extraEnv = {}, authorOpts = {}, scheduler,
} = {}) {
  const work = tmp('w');
  const root = path.join(work, 'flows');
  const inDir = path.join(work, 'in');
  const outDir = path.join(work, 'out');
  const home = path.join(work, 'cfg', 'fwdloop');
  for (const d of [root, inDir, outDir]) mkdirSync(d);
  mkdirSync(home, { recursive: true, mode: 0o700 });
  writeFileSync(keysFilePath(home), `DEEPSEEK_API_KEY=${CANARY}\n`, { mode: keysMode });
  chmodSync(keysFilePath(home), keysMode);
  // M4d am5: the model's hold comes from the ticked Settings line. These prices make one round's hold $0.05
  // (32000 in-tokens x 0.75 + 16000 out-tokens x 1.625, per 1M), the figure these walks were written around.
  writeFileSync(path.join(home, 'config.json'), JSON.stringify(tickedConfig(limit !== undefined ? { monthlyLimitUsd: limit } : {})));
  writeFileSync(path.join(inDir, 'resume.md'), '# R\n');
  writeFileSync(path.join(inDir, 'jd.md'), '# J\n');
  const gate = path.join(work, 'gate');
  const env = {
    PATH: process.env.PATH ?? '', NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: home, FWDLOOP_TEST_DRAFT_PROVIDER: FAKE_DRAFT, FWDLOOP_TEST_MODEL_STEP: step, FWDLOOP_TEST_GATE: gate, ...(mode ? { FWDLOOP_TEST_DRAFT_MODE: mode } : {}), ...extraEnv,
  };
  const open = async ({ bin: binOverride } = {}) => {
    const h = remember(await createPanelServer({
      port: 0, root, settings: { home, env: {} }, ...(scheduler === undefined ? {} : { scheduler }), author: { loadEnv: () => keysForDoor({ env, keysHome: home }), ...(binOverride ?? bin ? { bin: binOverride ?? bin } : {}), ...authorOpts },
    }));
    HANDLES.push(h);
    return h;
  };
  ROOTS.push(root);
  const h = await open();
  const card = (over = {}) => ({
    flowName: 'job2', job: JOB, capUsd: '0.25', askWait: '1h', destination: outDir, provider: 'DEEPSEEK_API_KEY', model: 'fake-ticked',
    inputs: inputsText([['resume', path.join(inDir, 'resume.md')], ['jd', path.join(inDir, 'jd.md')]]), ...over,
  });
  const post = (url, body, headers) => rq(h.port, { method: 'POST', url, body, headers });
  const get = (url, headers) => rq(h.port, { url, headers });
  const w = {
    work, root, inDir, outDir, home, env, gate, h, open, card, post, get,
    dir: (id) => path.join(root, '.drafts', id),
    starts: () => (existsSync(path.join(root, '.starts')) ? readdirSync(path.join(root, '.starts')) : []),
    inputs: () => [{ role: 'resume', path: path.join(inDir, 'resume.md') }, { role: 'jd', path: path.join(inDir, 'jd.md') }],
    /** Give a flow one PASSED run (a run folder plus a `complete` history row) so the Signed flow list offers it (amendment 7 item 7). The id is not `run-<n>`: run naming is unchanged. */
    seedPassed(flow, runId = 'seed-pass', row = {}) {
      mkdirSync(path.join(root, flow, 'runs', runId), { recursive: true });
      const hist = {
        runId, at: '2026-10-06T10:00:00.000Z', outcome: 'complete', spentUsd: 0.02, spendComplete: true, capUsd: 0.25, wallMs: 90_000, signatureHash: 'x', ...row,
      };
      appendFileSync(path.join(root, flow, 'history.jsonl'), `${JSON.stringify(hist)}\n`);
      // M21 am13e: a run's time is read off its books (src/worktime.js), so a seeded run with a time gets one leg of exactly that length (none = time not recorded)
      if (typeof hist.wallMs === 'number') {
        const end = Date.parse(hist.at);
        appendFileSync(path.join(root, flow, 'runs', runId, 'pids.jsonl'), `${JSON.stringify({ pid: 1, startedAt: new Date(end - hist.wallMs).toISOString(), procStart: '1', leg: 'run' })}\n`);
        appendFileSync(path.join(root, flow, 'runs', runId, 'audit.jsonl'), `${JSON.stringify({ step: 's', attempt: 1, verdict: 'green', gap: null, usd: 0, spendComplete: true, wallMs: 0, at: hist.at })}\n`);
      }
    },
    /** Draft through the panel's own door, wait green, sign in-process with the CLI's own `signDraft` (what `fwdloop sign` calls). */
    async signedFlow(over = {}) {
      const id = (await post('/api/author/draft', card(over))).json().draftId;
      const g = await until(async () => { const j = (await get(`/api/author/${id}`)).json(); return ['green', 'red', 'stopped'].includes(j?.phase) ? j : null; });
      if (g.phase !== 'green') throw new Error(`draft not green: ${JSON.stringify(g)}`);
      // the child writes spec.hash and THEN settles its money hold on exit: wait for it to be gone so a test that watches runs.jsonl sees a still ledger
      const pid = JSON.parse(readFileSync(path.join(w.dir(id), 'pid.json'), 'utf8'));
      await until(() => isFwdloopAlive(pid.pid, pid.procStart) !== true);
      const r = signDraft({ dir: path.join(w.dir(id), 'draft'), approve: g.hash, signedBy: 'test', env: {} });
      if (!r.ok) throw new Error(`sign failed: ${r.reds.join('; ')}`);
      return { id, flow: over.flowName ?? 'job2', flowDir: r.flowDir };
    },
  };
  return w;
}
