// M22 piece I, amendment 3 Must fail: "a 15, 30 or 60 minute schedule fires before the job's first green run". The New job card's off-until-green path (door.signSchedule, then the real scheduler
// with an injected clock): no armed row and no start before a green run, one armed row after it, then a fire at a slot. Also: two ticks inside one slot fire once, and a slot that finds the job
// busy is consumed (fwd's M9 item 4 rule for every kind; bareloop's busy skip for every-minutes is not copied). $0, stub starter, no model.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createTriggerDoor, readOutcomes } from '../src/panel/authortrigger.js';
import { createScheduler } from '../src/panel/scheduler.js';
import { ledgerOf, readSchedule } from '../src/schedule.js';
import { readTriggerLedger } from '../src/jsonl-append.js';
import { world, killChildrenAfter } from './m4e-world.mjs';
import { seedGreen } from './m9-trigger-world.mjs';

killChildrenAfter();
const MIN = 60_000;
const at = (h, m, s = 0) => new Date(2026, 11, 4, h, m, s).getTime();

async function everyWorld(minutes, { busy = false } = {}) {
  const w = await world({ limit: 5 });
  await w.signedFlow();
  const flowDir = path.join(w.root, 'job2');
  const clock = { t: at(10, 0) };
  const ctl = { busy, starts: [] };
  const door = createTriggerDoor({
    root: w.root,
    flowsDoor: { editBlock: () => null, scheduleBusy: () => (ctl.busy ? 'A run of this job is working.' : null), lastSourcesOf: () => ({ sources: { resume: path.join(w.inDir, 'resume.md'), jd: path.join(w.inDir, 'jd.md') } }) },
    starter: { canStart: () => null, start: (a) => { ctl.starts.push(a.trigger?.kind ?? null); return { status: 202, body: { ok: true, runId: `run-${ctl.starts.length}`, startId: 's' } }; } },
    loadEnv: () => ({ ok: true, env: {}, keyNames: [JSON.parse(readFileSync(path.join(flowDir, 'model.json'), 'utf8')).slot] }), monthlyClaim: () => null, modelRefusal: () => [], now: () => clock.t,
  });
  const sched = createScheduler({ door, now: () => clock.t, intervalMs: 0 });
  const sig = JSON.parse(readFileSync(path.join(flowDir, 'signature.json'), 'utf8')).flow;
  door.signSchedule({ flow: 'job2', flowSignatureHash: sig, trigger: { kind: 'every-minutes', minutes }, from: null, signedBy: 'hamr' });
  const rows = () => { const sc = readSchedule(flowDir); return sc === null ? null : readTriggerLedger(ledgerOf(flowDir), sc.sig); };
  const tick = async (ms) => { clock.t += ms; sched.tick(); await sched.settled?.(); };
  return { w, flowDir, clock, ctl, rows, tick, sched };
}

for (const minutes of [15, 30, 60]) {
  test(`Must fail: a ${minutes} minute schedule fires before the job's first green run; after it, it arms once and fires at a slot`, async () => {
    const f = await everyWorld(minutes);
    assert.notEqual(f.rows(), null, 'the signed every-minutes schedule reads back (schedule.json holds, its hashes check)');
    for (let i = 0; i < 6; i++) await f.tick(minutes * MIN);
    assert.deepEqual((f.rows() ?? []).filter((r) => r.kind === 'armed' || r.kind === 'fire'), [], 'no armed row, no fire row');
    assert.equal(f.ctl.starts.length, 0, 'nothing started before the first green run');
    seedGreen(f.w);
    await f.tick(MIN);
    const armed = f.rows().filter((r) => r.kind === 'armed');
    assert.equal(armed.length, 1, 'the first green run turns it on, once');
    for (let i = 0; i < 3; i++) await f.tick(minutes * MIN);
    const fires = f.rows().filter((r) => r.kind === 'fire');
    assert.ok(fires.length >= 1 && f.ctl.starts.length >= 1, `fired: ${fires.length} rows, ${f.ctl.starts.length} starts`);
    for (const r of fires) assert.ok(r.slot > armed[0].at, 'no slot at or before the arm time ever fires');
    assert.equal(f.ctl.starts.every((k) => k === 'clock'), true, 'started by the clock');
  });
}

test('two ticks inside one slot start one run, not two (the fire row is written once per slot)', async () => {
  const f = await everyWorld(15);
  seedGreen(f.w);
  await f.tick(MIN);                      // armed at 10:01
  await f.tick(15 * MIN);                 // 10:16: the 10:15 slot fires
  const n = f.ctl.starts.length;
  await f.tick(MIN); await f.tick(MIN);   // 10:17, 10:18: still the same slot
  assert.equal(n, 1);
  assert.equal(f.ctl.starts.length, 1);
  assert.equal(f.rows().filter((r) => r.kind === 'fire').length, 1);
});

test('a slot that finds the job busy is consumed for every-minutes too: a busy row, no start, and the slot does not come back (M9 item 4)', async () => {
  const f = await everyWorld(15);
  seedGreen(f.w);
  await f.tick(MIN);
  f.ctl.busy = true;
  await f.tick(15 * MIN);                 // 10:16: busy
  assert.equal(f.ctl.starts.length, 0);
  assert.equal(readOutcomes(f.flowDir).some((r) => r.outcome === 'busy'), true, 'a busy row is recorded');
  f.ctl.busy = false;
  await f.tick(MIN);                      // 10:17: the old slot is not retried
  assert.equal(f.ctl.starts.length, 0, 'a consumed slot stays consumed');
});
