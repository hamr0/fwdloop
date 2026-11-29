// M21 item 9: ONE reader of a run id (src/runid.js `readRunId` / `runNumberOf`), and the live-run block finds a RUNNING rerun (`run-<n>-rerun-<m>`).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';

import { isFwdloopAlive, procStartOf } from '../src/liveness.js';
import { createStarter } from '../src/panel/authorstart.js';
import { createFlowsDoor } from '../src/panel/authorflows.js';
import { nextRunId } from '../src/flow.js';
import { readRunId, runNumberOf } from '../src/runid.js';
import { killChildrenAfter, until } from './m4e-world.mjs';
import { greenWorld } from './m9-trigger-world.mjs';

killChildrenAfter();
const procs = [];
process.on('exit', () => { for (const p of procs) { try { p.kill('SIGKILL'); } catch { /* gone */ } } });

test('readRunId / runNumberOf: run-N, reruns and chains read; anything else is null', () => {
  assert.deepEqual(readRunId('run-12'), { n: 12, reruns: [] });
  assert.deepEqual(readRunId('run-1-rerun-2'), { n: 1, reruns: [2] });
  assert.deepEqual(readRunId('run-1-rerun-1-rerun-3'), { n: 1, reruns: [1, 3] });
  for (const bad of ['run-x', 'run-', 'seed-pass', 'run-1-rerun', 'run-1-rerun-1x', '']) assert.equal(readRunId(bad), null, bad);
  assert.equal(runNumberOf('run-12'), 12);
  assert.equal(runNumberOf('run-1-rerun-1'), null);
});

test('a live rerun run blocks the schedule and Edit (the block found only run-<n> before)', async () => {
  const g = await greenWorld();
  const door = createFlowsDoor({
    root: g.w.root, loadEnv: () => ({ ok: true, env: {} }), starter: createStarter({ root: g.w.root }), monthlyClaim: () => ({}), modelRefusal: () => [],
  });
  assert.equal(door.scheduleBusy('job2'), null);
  const dir = path.join(g.w.work, 'fake');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'fwdloop'), 'setInterval(() => {}, 1000);\n');
  const c = spawn(process.execPath, [path.join(dir, 'fwdloop')], { stdio: 'ignore' });
  c.unref();
  procs.push(c);
  await until(() => isFwdloopAlive(c.pid) === true);
  const run = path.join(g.flowDir, 'runs', 'run-3-rerun-1');
  mkdirSync(run, { recursive: true });
  writeFileSync(path.join(run, 'pids.jsonl'), `${JSON.stringify({ pid: c.pid, startedAt: new Date().toISOString(), procStart: procStartOf(c.pid), leg: 'run' })}\n`);
  assert.notEqual(door.scheduleBusy('job2'), null);
  assert.notEqual(door.editBlock('job2'), null);
  assert.equal(nextRunId(g.flowDir).startsWith('run-'), true);
});

// guard: no src or bin .js file reads a run id with its own pattern (the page's index.html has its own copy: it cannot import)
test('guard: only src/runid.js spells a run-id pattern', async () => {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
  const walk = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? walk(p) : (/\.js$|^fwdloop$/.test(n) ? [p] : []); });
  const hits = [];
  for (const f of [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'bin'))]) {
    const rel = f.slice(ROOT.length + 1);
    if (rel === 'src/runid.js') continue;
    readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/\/\^run-|startsWith\('run-'\)/.test(l)) hits.push(`${rel}:${i + 1}`); });
  }
  assert.deepEqual(hits, []);
});
