// M23 piece F (docs/wiki/the-module-ladder.md, "M23 scope" item F): a queued file or ticket whose start is refused BEFORE its run starts waits
// 1, 2, 3, 5, 8, 13, then 21 minutes between tries (21 held), per file (sha), in the scheduler's memory only. Busy, the monthly limit and clock
// schedules are unchanged; no give-up, no pause, no new row, no new file, no new screen word.
// The REAL trigger door over a mkdtemp job (test/m9-sched-job.mjs), the REAL scheduler, a fake clock: no panel, no model, no provider ($0).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { createTriggerDoor, readOutcomes } from '../src/panel/authortrigger.js';
import { createScheduler } from '../src/panel/scheduler.js';
import { writeModelRecord } from '../src/flowmodel.js';
import { readTriggerLedger } from '../src/jsonl-append.js';
import { ledgerOf, readSchedule } from '../src/schedule.js';
import { scheduledJob } from './m9-sched-job.mjs';

const MIN = 60_000;
const T0 = new Date(2026, 9, 13, 8).getTime();
const REASON = 'F: no key for the model';

/** a job2 with a new-file trigger over an inbox, a door whose checks the test steers, and a scheduler driven by hand */
async function world(t, { trigger = null } = {}) {
  const w = await scheduledJob();
  t.after(() => rmSync(path.join(w.root, '..'), { recursive: true, force: true }));
  writeModelRecord(w.flowDir, { slot: 'DEEPSEEK_API_KEY', model: 'fake-ticked' });   // the job's recorded model, so a start that passes every check really starts
  const clock = { t: T0 };
  const inbox = path.join(w.root, '..', 'inbox');
  mkdirSync(inbox);
  const s = { tries: [], reason: REASON, busy: null, monthly: null, starts: [] };
  const door = createTriggerDoor({
    root: w.root,
    flowsDoor: { editBlock: () => null, scheduleBusy: () => s.busy, lastSourcesOf: () => ({ sources: { resume: path.join(w.src, 'resume.docx'), jd: path.join(w.src, 'jd.md') } }) },
    starter: { canStart: () => null, start: () => { s.starts.push((clock.t - T0) / MIN); return { status: 202, body: { ok: true, runId: `run-${s.starts.length + 8}`, startId: 's' } }; } },
    loadEnv: () => { s.tries.push((clock.t - T0) / MIN); return s.reason === null ? { ok: true, env: {}, keyNames: [] } : { ok: false, refusal: s.reason }; },
    monthlyClaim: () => s.monthly, modelRefusal: () => [], now: () => clock.t,
  });
  const trig = trigger ?? { kind: 'new-file', role: 'jd', folder: inbox };
  const p = door.prepare({ flow: 'job2', trigger: trig });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(door.set({ flow: 'job2', trigger: trig, hash: p.body.hash }).status, 200);
  const sched = createScheduler({ door, now: () => clock.t, intervalMs: 0 });
  const drop = (name) => { writeFileSync(path.join(inbox, name), `# ${name}\n`); for (let i = 0; i < 4; i++) { clock.t += 500; sched.tick(); } };
  /** tick every `stepMs` for `ms` of fake time */
  const run = (ms, stepMs = 10_000) => { for (let e = 0; e < ms; e += stepMs) { clock.t += stepMs; sched.tick(); } };
  for (let i = 0; i < 4; i++) sched.tick();   // the folder's starting point (empty)
  return { w, clock, inbox, s, door, sched, drop, run };
}
const round = (a) => a.map((x) => Math.round(x * 10) / 10);   // the first try lands on a 500 ms tick, the rest on 10 s ones

test('F (1): a refused queued file is tried again only after its wait: 1, 2, 3, 5, 8, 13, then 21 minutes held', async (t) => {
  const f = await world(t);
  f.drop('a.md');
  f.run(80 * MIN);
  const first = f.s.tries[0];
  const rel = round(f.s.tries.map((x) => x - first));
  assert.deepEqual(rel.slice(0, 9), [0, 1, 3, 6, 11, 19, 32, 53, 74], `tries at minutes ${rel.join(', ')}`);
});

test('F (2): a second file does not inherit the first file\'s wait: it starts at 1 minute', async (t) => {
  const f = await world(t);
  f.drop('a.md');
  f.run(8 * MIN);   // a.md is tried at 0, 1, 3, 6 minutes: three waits behind it
  f.drop('b.md');   // arrives behind a.md, which still blocks it
  f.s.reason = null;   // the cause is fixed: a.md starts at its next try
  for (let i = 0; i < 90 && f.s.starts.length === 0; i++) f.run(10_000);   // a.md starts at its next try, and the cause is back before b.md's first
  f.s.reason = REASON;
  assert.equal(f.s.starts.length, 1, 'a.md started once');
  f.s.tries.length = 0;
  const b0 = (f.clock.t - T0) / MIN;
  f.run(8 * MIN);
  const rel = round(f.s.tries.map((x) => x - f.s.tries[0]));
  assert.deepEqual(rel.slice(0, 4), [0, 1, 3, 6], `b.md tries (minutes after its first, started near ${b0}): ${rel.join(', ')}`);
});

test('F (3): a busy, monthly-limit or clock-schedule start does not wait', async (t) => {
  // busy: told, the file waits for the job, and the very next free tick starts it (no ladder in the way)
  const g = await world(t);
  g.s.reason = null;   // every other check passes: only the job being busy holds the file
  g.s.busy = 'a run is working';
  g.drop('a.md');
  g.run(30_000, 500);
  g.s.busy = null;
  g.run(1000, 500);
  assert.equal(g.s.starts.length, 1, 'busy cleared: the file starts at once');
  // the monthly limit: the same
  const m = await world(t);
  m.s.reason = null;
  m.s.monthly = { ok: false, room: { leftUsd: 0, needUsd: 1 } };
  m.drop('a.md');
  m.run(30_000, 500);
  assert.equal(m.s.starts.length, 0);
  m.s.monthly = null;
  m.run(1000, 500);
  assert.equal(m.s.starts.length, 1, 'room again: the file starts at once');
  // a clock schedule: its slot is the only wait; a refused slot never delays the next one
  const c = await world(t, { trigger: { kind: 'daily', hour: 9, minute: 0 } });
  c.run(2 * 60 * MIN, 30_000);   // 08:00 -> 10:00: the 09:00 slot fires and is refused
  assert.equal(c.s.tries.length, 1, 'the 09:00 slot was tried once');
  c.s.reason = null;
  c.run(23 * 60 * MIN, 30_000);   // -> 09:00 the next day
  c.run(MIN, 30_000);
  assert.equal(c.s.starts.length, 1, 'the next day\'s slot starts on time');
});

test('F (4): nothing new is written: one told-once row, the same ledger kinds, the same files as today', async (t) => {
  const f = await world(t);
  f.drop('a.md');
  const before = readdirSync(f.w.flowDir).sort();
  f.run(120 * MIN);
  const rows = readOutcomes(f.w.flowDir);
  assert.equal(rows.length, 1, JSON.stringify(rows));
  assert.deepEqual([rows[0].outcome, rows[0].why], ['refused', REASON]);
  assert.deepEqual(readTriggerLedger(ledgerOf(f.w.flowDir), readSchedule(f.w.flowDir).sig).map((r) => r.kind), ['armed', 'arrived']);
  assert.deepEqual(readdirSync(f.w.flowDir).sort(), before);
  assert.deepEqual(before, ['declaration.json', 'history.jsonl', 'model.json', 'prose.txt', 'runs', 'schedule-ledger.jsonl', 'schedule.json', 'signature.json', 'signed', 'triggers.jsonl'], 'the files a refused queued file leaves are the ones today leaves');
});
