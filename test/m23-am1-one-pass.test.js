// M23 am1 (docs/wiki/the-module-ladder.md, "M23 amendment 1"): the scheduler reads each job once per tick; retire, arm and scan share what was read, in that order;
// a job retire or arm changed is read again before scan; nothing is kept from one tick to the next; the same runs start, the same rows are written.
// Six jobs in a mkdtemp root, the REAL trigger door, the REAL scheduler, a fake clock ($0, no panel, no provider). Ported from F325's mkdtemp part.
//   SIDE A: `scheduler.tick()` (one pass).  SIDE B: the three door calls with no pass, which read per call exactly as before the amendment (the control).
import assert from 'node:assert/strict';
import fs, { cpSync, mkdirSync, mkdtempSync as realMkdtemp, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

import { loadCatalogue } from '../src/catalogue.js';
import { listFlowNames, readFlow, writeFlow } from '../src/flow.js';
import { createTriggerDoor, firstGreenRunFor } from '../src/panel/authortrigger.js';
import { createScheduler } from '../src/panel/scheduler.js';
import { ledgerOf, removeSchedule, scheduleFileOf, sigOf } from '../src/schedule.js';
import { triggerHash } from '../src/trigger-line.js';
import { scheduledJob } from './m9-sched-job.mjs';
import { seedGreen } from './m9-trigger-world.mjs';

const CAT = loadCatalogue().primitives;
const NOW = new Date(2026, 9, 13, 8).getTime();   // 08:00: the 09:00 daily slot is not due, so nothing fires and the ticks only retire, arm and scan
const DAILY = { kind: 'daily', hour: 9, minute: 0 };
const BAD_HASH = 'b'.repeat(64);

// every write to the three scheduling files, in order, while a tick runs (the root is cut out of the path so two roots compare)
const writes = []; let logOn = false; let logRoot = '';
const origWrite = {};
for (const n of ['appendFileSync', 'rmSync', 'renameSync', 'writeFileSync']) {
  const orig = origWrite[n] = fs[n];
  fs[n] = function (...a) {
    if (logOn) { const p = String(n === 'renameSync' ? a[1] : a[0]); if (['schedule.json', 'schedule-ledger.jsonl', 'triggers.jsonl'].includes(path.basename(p))) writes.push(`${n}:${p.replace(logRoot, '')}`); }
    return orig.apply(this, a);
  };
}
// every read of a job's schedule and signed job (its prose.txt: one `readSignedFlow` reads it once), per flow, while a tick runs
const reads = new Map(); let readsOn = false;
const origRead = fs.readFileSync;
fs.readFileSync = function (p, ...a) {
  if (readsOn) { const b = path.basename(String(p)); if (b === 'schedule.json' || b === 'prose.txt') { const k = `${path.basename(path.dirname(String(p)))}|${b}`; reads.set(k, (reads.get(k) ?? 0) + 1); } }
  return origRead.call(this, p, ...a);
};
syncBuiltinESMExports();
after(() => { fs.readFileSync = origRead; Object.assign(fs, origWrite); syncBuiltinESMExports(); });

const deps = (root) => ({
  root, flowsDoor: { editBlock: () => null, scheduleBusy: () => null, lastSourcesOf: () => ({ sources: {} }) }, starter: { canStart: () => null, start: () => ({ status: 500, body: {} }) },
  loadEnv: () => ({ ok: true, env: {}, keyNames: [] }), monthlyClaim: () => null, modelRefusal: () => [], now: () => NOW,
});

/** six jobs: job2 armed daily; job-arm signed + green + not yet armed; job-stale with a schedule for another job hash; job-nosched green, none; job-nogreen schedule, no green run; job-plain */
async function sixJobs(t) {
  const w = await scheduledJob();
  const base = path.dirname(w.root);
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const mk = (name) => { const r = writeFlow({ root: w.root, name, proseText: w.prose, declaration: w.decl, signedBy: 'hamr', signedAt: '2026-10-10T10:00:00Z', catalogue: CAT }); assert.ok(r.ok, r.ok ? '' : r.reds.join()); return path.join(w.root, name); };
  const hashOf = (root, flow) => readFlow({ root, name: flow, catalogue: CAT }).signature.flow;
  const hand = (flowDir, flow, flowHash) => {
    const bound = triggerHash({ flow, flowSignatureHash: flowHash, trigger: DAILY }); const signedAt = '2026-10-12T10:00:00.000Z';
    writeFileSync(scheduleFileOf(flowDir), JSON.stringify({ v: 1, flow, trigger: DAILY, flowSignatureHash: flowHash, bound, sig: sigOf(bound, signedAt), signedBy: 'hamr', signedAt, model: null, destination: null, inputs: null, plan: null, from: null }));
  };
  const setup = createTriggerDoor(deps(w.root));
  const dArm = mk('job-arm'); seedGreen({ root: w.root, inDir: base }, 'job-arm');
  const p = setup.prepare({ flow: 'job-arm', trigger: DAILY }); assert.equal(setup.set({ flow: 'job-arm', trigger: DAILY, hash: p.body.hash }).status, 200);
  writeFileSync(ledgerOf(dArm), '');   // signed and green, but NOT armed yet
  const dStale = mk('job-stale'); hand(dStale, 'job-stale', 'a'.repeat(64));
  writeFileSync(ledgerOf(dStale), `${JSON.stringify({ kind: 'armed', at: '2026-10-12T10:00:00.000Z', sig: JSON.parse(readFileSync(scheduleFileOf(dStale), 'utf8')).sig })}\n`);
  mk('job-nosched'); seedGreen({ root: w.root, inDir: base }, 'job-nosched');
  const dNoGreen = mk('job-nogreen'); hand(dNoGreen, 'job-nogreen', hashOf(w.root, 'job-nogreen'));
  mk('job-plain');
  const copy = (tag) => { const d = realMkdtemp(path.join(tmpdir(), `fwdloop-m23am1-${tag}-`)); t.after(() => rmSync(d, { recursive: true, force: true })); cpSync(w.root, `${d}/flows`, { recursive: true }); return `${d}/flows`; };
  /** the changes between tick 1 and tick 2: a schedule removed, a first green run, a valid schedule appears, a schedule re-bound to another job hash */
  const mutate = (root) => {
    const fd = (f) => path.join(root, f);
    removeSchedule(fd('job2'));
    seedGreen({ root, inDir: base }, 'job-nogreen');
    hand(fd('job-nosched'), 'job-nosched', hashOf(root, 'job-nosched'));
    hand(fd('job-arm'), 'job-arm', BAD_HASH);
  };
  return { rootA: copy('one-pass'), rootB: copy('three-calls'), mutate, hand, hashOf };
}

const jobsOf = (list) => JSON.stringify(list.map((x) => [x.flow, x.sig, x.trigger.kind]));
const snap = (root) => {
  const o = {};
  for (const f of listFlowNames(root)) for (const n of ['schedule.json', 'schedule-ledger.jsonl', 'triggers.jsonl']) { try { o[`${f}/${n}`] = readFileSync(path.join(root, f, n), 'utf8'); } catch { o[`${f}/${n}`] = null; } }
  return JSON.stringify(o).replaceAll(root, '<ROOT>');
};

/** side A: the real scheduler over a spying door; records the order the door was called in and what scan found */
function sideA(root) {
  const door = createTriggerDoor(deps(root));
  const order = []; const scans = [];
  const spy = {
    readPass: () => door.readPass(),
    retireStale: (pass) => { order.push('retire'); door.retireStale(pass); },
    armWaiting: (pass) => { order.push('arm'); door.armWaiting(pass); },
    scan: (pass) => { order.push('scan'); const l = door.scan(pass); scans.push(jobsOf(l)); return l; },
    busy: (j) => door.busy(j), note: (j, r) => door.note(j, r), refuse: (j, w) => door.refuse(j, w), fire: (j, c, h) => door.fire(j, c, h),
  };
  const sched = createScheduler({ door: spy, now: () => NOW, intervalMs: 0 });
  return { tick: () => { order.length = 0; sched.tick(); return [...order]; }, scans };
}
/** side B: the same three calls with no pass: each reads for itself, as it did before the amendment */
function sideB(root) {
  const door = createTriggerDoor(deps(root));
  const scans = [];
  return { tick: () => { door.retireStale(); door.armWaiting(); const l = door.scan(); scans.push(jobsOf(l)); return ['retire', 'arm', 'scan']; }, scans };
}
/** three ticks with the changes between 1 and 2, as `{orders, snaps, writes, reads}` per tick */
function drive(side, root, mutate) {
  const out = { orders: [], snaps: [], writes: [], reads: [], scans: [] };
  logRoot = root;
  for (let i = 1; i <= 3; i++) {
    if (i === 2) mutate(root);
    writes.length = 0; reads.clear(); logOn = true; readsOn = true;
    out.orders.push(side.tick());
    logOn = false; readsOn = false;
    out.snaps.push(snap(root)); out.writes.push([...writes]); out.reads.push(new Map(reads));
  }
  out.scans = [...side.scans];
  return out;
}

test('am1 (1): a tick reads a job\'s schedule and signed job once, again only for a job retire or arm changed in that tick', async (t) => {
  const w = await sixJobs(t);
  const a = sideA(w.rootA);
  const root = w.rootA;
  // the first green run is its own read (`firstGreenRunFor`, kept by the amendment): measure what it reads of a job's files, so a tick may add exactly that for an unarmed job
  const greenReads = (flow) => { reads.clear(); readsOn = true; firstGreenRunFor(path.join(root, flow)); readsOn = false; return reads.get(`${flow}|prose.txt`) ?? 0; };
  const ticks = [
    { changed: ['job-stale', 'job-arm'], unarmed: ['job-arm', 'job-nogreen'] },       // retire cancels job-stale, arm turns job-arm on
    { changed: ['job-nogreen', 'job-nosched', 'job-arm'], unarmed: ['job-nosched', 'job-nogreen'] },   // after the changes: two are turned on, job-arm (re-bound) is retired
    { changed: [], unarmed: [] },
  ];
  for (let i = 0; i < 3; i++) {
    if (i === 1) w.mutate(root);
    const extra = Object.fromEntries(ticks[i].unarmed.map((f) => [f, greenReads(f)]));
    reads.clear(); readsOn = true;
    a.tick();
    readsOn = false;
    for (const [k, n] of reads) {
      const [flow, file] = k.split('|');
      if (!listFlowNames(root).includes(flow)) continue;   // a run's own job copy (a folder called `job`) is not a job read
      const allowed = 1 + (ticks[i].changed.includes(flow) ? 1 : 0) + (file === 'prose.txt' ? (extra[flow] ?? 0) : 0);
      assert.ok(n <= allowed, `tick ${i + 1}: ${k} read ${n} times, at most ${allowed}`);
    }
  }
});

test('am1 (2): a change between two ticks is seen by the next tick (nothing is kept from tick to tick)', async (t) => {
  const w = await sixJobs(t);
  const a = sideA(w.rootA);
  a.tick();
  w.mutate(w.rootA);
  a.tick();
  const names = (i) => JSON.parse(a.scans[i]).map((x) => x[0]);
  assert.deepEqual(names(0), ['job-arm', 'job2'], 'tick 1: job-arm was turned on in this tick and is scanned; job-stale was retired');
  assert.deepEqual(names(1), ['job-nogreen', 'job-nosched'], 'tick 2: job2 lost its schedule, job-arm was re-bound (retired), the two new ones are armed and scanned');
  const sched = (f) => { try { return readFileSync(path.join(w.rootA, f, 'schedule.json'), 'utf8'); } catch { return null; } };
  assert.equal(sched('job2'), null);
  assert.equal(sched('job-arm'), null);
  assert.equal(sched('job-stale'), null);
  assert.match(readFileSync(ledgerOf(path.join(w.rootA, 'job-nogreen')), 'utf8'), /"kind":"armed"/);
  assert.match(readFileSync(ledgerOf(path.join(w.rootA, 'job-nosched')), 'utf8'), /"kind":"armed"/);
});

test('am1 (3): the order is retire, then arm, then scan, every tick', async (t) => {
  const w = await sixJobs(t);
  const a = drive(sideA(w.rootA), w.rootA, w.mutate);
  assert.deepEqual(a.orders, [['retire', 'arm', 'scan'], ['retire', 'arm', 'scan'], ['retire', 'arm', 'scan']]);
});

test('am1 (4): the same jobs are scanned, the same rows and files are written, in the same order, as with three separate reads', async (t) => {
  const w = await sixJobs(t);
  const a = drive(sideA(w.rootA), w.rootA, w.mutate);
  const b = drive(sideB(w.rootB), w.rootB, w.mutate);
  assert.deepEqual(a.snaps, b.snaps, 'the files after every tick');
  assert.deepEqual(a.writes, b.writes, 'the writes, in order');
  assert.deepEqual(a.scans, b.scans, 'the jobs scan found, every tick');
  assert.notEqual(a.snaps[0], a.snaps[1], 'the control is not empty: the changes between the ticks wrote something');
});
