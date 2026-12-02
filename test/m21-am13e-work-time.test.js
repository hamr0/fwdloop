// M21 am13e (signed 2026-12-02): a run's time is its WORKING time (bareloop v0.65.0 legsWallMs), and a run that drafted again shows its own drafting.
// Fixtures: walk-m21-real-2 run-2 (test/fixtures/m21-am13d: an Ask answered minutes later, then Stop and Resume) and walk-m21-exp2 (test/fixtures/m21-am13e: run-1 not-done,
// run-2 a rerun that drafted again and keeps its own setup.jsonl). Both are saved runs of hamr's walks, no personal path or name.
// Must fail when (1): the Run tab `took`, the runs list, the runs grid or the Reuse average reads the elapsed time (red on HEAD: history wallMs 276635 for run-2, 29435 is its
// working time); a Stop note or a panel note row ends a leg; a run with no pids.jsonl reads a number or 0; a leg with no row of its own reads a number; a stored row changes by a
// byte; a second owner of the time appears. (2): exp2 run-2's Draft group is run-1's drafting (red on HEAD); a run with no own setup.jsonl changes.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import {
  appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync,
} from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HANDLES = [];
after(() => Promise.all(HANDLES.map((h) => h.close())));

/** A fresh root holding copies of both saved fixtures, and the panel on it. */
async function world() {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-am13e-'));
  const root = path.join(base, 'root');
  mkdirSync(root, { recursive: true });
  cpSync(path.join(HERE, 'fixtures', 'm21-am13d', 'root', 'walk-m21-real-2'), path.join(root, 'walk-m21-real-2'), { recursive: true });
  cpSync(path.join(HERE, 'fixtures', 'm21-am13e', 'root', 'walk-m21-exp2'), path.join(root, 'walk-m21-exp2'), { recursive: true });
  mkdirSync(path.join(base, 'cfg'), { recursive: true });
  const h = remember(await createPanelServer({ port: 0, root, settings: { home: path.join(base, 'cfg'), env: {} } }));
  HANDLES.push(h);
  const get = async (p) => (await fetch(`http://127.0.0.1:${h.port}${p}`)).json();
  const run = (flow, id) => path.join(root, flow, 'runs', id);
  return { root, get, run };
}
const gridRow = (grid, id) => grid.groups.flatMap((g) => g.rows).find((r) => r.runId === id);
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const REAL2 = 29435; // leg 1 29186 (to its first paused row) + leg 2 186 + leg 3 63; the elapsed time (history wallMs) is 276635
const EXP2_R1 = 10081; // one leg, start 06:57:31.946 to its last row 06:57:42.027
const EXP2_R2 = 14951; // 14876 + 24 + 51

test('am13e item 1: the Run tab, the runs list and the runs grid read the working time of a run with an Ask answered later and a Stop then Resume', async () => {
  const { get } = await world();
  const detail = await get('/api/runs/walk-m21-real-2/run-2');
  assert.equal(detail.wallMs, REAL2);
  assert.equal(detail.durationText, '29.4s');
  const list = await get('/api/runs');
  const row = list.rows.find((r) => r.flow === 'walk-m21-real-2' && r.runId === 'run-2');
  assert.equal(row.wallMs, REAL2);
  assert.equal(row.durationText, '29.4s');
  const grid = await get('/api/runs/walk-m21-real-2/run-2/grid');
  assert.equal(gridRow(grid, 'run-2').time.value, REAL2);
});

test('am13e item 1: the Reuse card average is the mean of the runs\' working times', async () => {
  const { get } = await world();
  const flows = (await get('/api/author/flows')).flows;
  assert.equal(flows.find((f) => f.flow === 'walk-m21-exp2').stats.avgWallMs, (EXP2_R1 + EXP2_R2) / 2);
  assert.equal(flows.find((f) => f.flow === 'walk-m21-real-2').stats.avgWallMs, REAL2);
});

test('am13e item 1: a Stop note or a panel note written much later never ends a leg', async () => {
  const { get, run } = await world();
  const dir = run('walk-m21-exp2', 'run-2');
  for (const verdict of ['stop-asked', 'stop-not-honoured', 'ask-reopened', 'lock-removed', 'stale-answer-ignored', 'answer-after-run']) {
    appendFileSync(path.join(dir, 'audit.jsonl'), `${JSON.stringify({ step: null, attempt: null, verdict, gap: null, usd: 0, spendComplete: true, wallMs: 0, at: '2026-12-09T00:00:00.000Z' })}\n`);
  }
  assert.equal((await get('/api/runs/walk-m21-exp2/run-2')).wallMs, EXP2_R2);
});

test('am13e item 1: a run with no pids.jsonl reads `time not recorded`, never a number or 0', async () => {
  const { get, run } = await world();
  rmSync(path.join(run('walk-m21-exp2', 'run-2'), 'pids.jsonl'));
  const d = await get('/api/runs/walk-m21-exp2/run-2');
  assert.equal(d.wallMs, null);
  assert.equal(d.durationText, null);
  assert.equal(d.wallMsWhy, 'time not recorded');
  const row = (await get('/api/runs')).rows.find((r) => r.flow === 'walk-m21-exp2' && r.runId === 'run-2');
  assert.equal(row.wallMs, null);
  assert.equal(row.durationText, null);
  const grid = await get('/api/runs/walk-m21-exp2/run-2/grid');
  assert.equal(gridRow(grid, 'run-2').time.value, null);
});

test('am13e item 1: a leg with no row of its own makes the whole run `time not recorded`', async () => {
  const { get, run } = await world();
  appendFileSync(path.join(run('walk-m21-exp2', 'run-2'), 'pids.jsonl'), `${JSON.stringify({ pid: 1, startedAt: '2026-12-08T00:00:00.000Z', procStart: '1', leg: 'resume' })}\n`);
  const d = await get('/api/runs/walk-m21-exp2/run-2');
  assert.equal(d.wallMs, null);
  assert.equal(d.wallMsWhy, 'time not recorded');
});

test('am13e item 1: reading the time rewrites nothing (history, audit and pids stay byte for byte)', async () => {
  const { get, run } = await world();
  const files = ['history.jsonl'].map((f) => path.join(path.dirname(path.dirname(run('walk-m21-exp2', 'run-2'))), f))
    .concat(['audit.jsonl', 'pids.jsonl'].map((f) => path.join(run('walk-m21-exp2', 'run-2'), f)));
  const before = files.map(sha);
  await get('/api/runs/walk-m21-exp2/run-2'); await get('/api/runs'); await get('/api/author/flows');
  assert.deepEqual(files.map(sha), before);
});

test('am13e item 1: one owner (no screen reads a history row\'s wallMs for a run\'s time; only src/worktime.js reads the pid rows for it)', () => {
  for (const f of ['src/panel/data.js', 'src/panel/jobgrid.js', 'src/panel/authorflows.js']) {
    const src = readFileSync(path.join(HERE, '..', f), 'utf8');
    assert.equal(/historyRow\??\.wallMs|history\??\.wallMs|end\.wallMs/.test(src), false, `${f} still reads a history row's wallMs`);
  }
  assert.equal(existsSync(path.join(HERE, '..', 'src', 'worktime.js')), true);
});

test('am13e item 2: a run that drafted again shows its own drafting; a run with no setup.jsonl of its own shows the job\'s', async () => {
  const { get, run } = await world();
  assert.equal(existsSync(path.join(run('walk-m21-exp2', 'run-2'), 'setup.jsonl')), true);
  const own = (await get('/api/runs/walk-m21-exp2/run-2/audit')).draft.summary;
  const ownRows = readFileSync(path.join(run('walk-m21-exp2', 'run-2'), 'setup.jsonl'), 'utf8');
  assert.equal(own.calls, 5, 'run-2 drafted in 5 rounds');
  assert.equal(Number(own.usd.toFixed(4)), 0.0127);
  assert.ok(ownRows.length > 0);
  // a run with no setup.jsonl of its own reads the job's (run-1 has none)
  assert.equal(existsSync(path.join(run('walk-m21-exp2', 'run-1'), 'setup.jsonl')), false);
  const first = (await get('/api/runs/walk-m21-exp2/run-1/audit')).draft.summary;
  assert.equal(first.calls, 6);
  assert.equal(Number(first.usd.toFixed(4)), 0.0149);
  // real-2 never drafted again: unchanged, the job's
  assert.equal((await get('/api/runs/walk-m21-real-2/run-2/audit')).draft.present, true);
});
