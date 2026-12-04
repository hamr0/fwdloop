// M22 piece I (docs/wiki/the-module-ladder.md, M22 item 2 I and amendment 3): the clock maths of the two new schedule kinds, `every-minutes` and `days`, and the one owner that turns
// ticked days into a stored kind. Ported from bareloop tests/trigger-clock.test.js@v0.66.0 (57c735ad), not imported; fwd's own ledger (src/jsonl-append.js) in place of loop's.
// $0, no network, no real sleeps. Local-time slots are built with the Date constructor, so the suite does not depend on the time zone (the DST case runs in a child with TZ=Europe/Berlin).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import * as clock from '../src/trigger-clock.js';
import { readTriggerLedger } from '../src/jsonl-append.js';

const { validateSchedule, due, nextSlot } = clock;
const dir = () => mkdtempSync(path.join(tmpdir(), 'm22iclock-'));
const at = (y, mo, d, h, mi, s = 0) => new Date(y, mo - 1, d, h, mi, s).getTime();
// 2026-10-12 is a Monday.

test('M20 am6 / M22 am3 item 3: the one list of clock kinds is five: daily, weekdays, weekly, days, every-minutes', () => {
  assert.deepEqual([...clock.CLOCK_KINDS], ['daily', 'weekdays', 'weekly', 'days', 'every-minutes']);
  for (const k of clock.CLOCK_KINDS) assert.equal(clock.isClockKind(k), true, k);
  for (const k of ['hourly', 'ticks', 'new-file', 'file-updated', 'new-ticket', 'hand', undefined]) assert.equal(clock.isClockKind(k), false, String(k));
});

test('validateSchedule: every-minutes takes 15, 30 or 60 only, nothing else rides along; hourly is gone', () => {
  for (const minutes of [15, 30, 60]) assert.deepEqual(validateSchedule({ kind: 'every-minutes', minutes }), { kind: 'every-minutes', minutes });
  const bad = [
    [{ kind: 'every-minutes', minutes: 20 }, /minutes/], [{ kind: 'every-minutes' }, /minutes/], [{ kind: 'every-minutes', minutes: '15' }, /minutes/],
    [{ kind: 'every-minutes', minutes: 45 }, /minutes/], [{ kind: 'every-minutes', minutes: 15, hour: 1 }, /hour/],
    [{ kind: 'hourly', minute: 5 }, /kind "hourly"/],
  ];
  for (const [b, re] of bad) assert.throws(() => validateSchedule(b), re, JSON.stringify(b));
});

test('every 15 minutes fires at :00 :15 :30 :45, every 30 at :00 :30, every 60 on the hour (local time); the next slot is strictly after', () => {
  const m15 = { kind: 'every-minutes', minutes: 15 };
  const m30 = { kind: 'every-minutes', minutes: 30 };
  const m60 = { kind: 'every-minutes', minutes: 60 };
  assert.equal(nextSlot(m15, at(2026, 10, 12, 10, 0)), at(2026, 10, 12, 10, 15));
  assert.equal(nextSlot(m15, at(2026, 10, 12, 10, 14, 59)), at(2026, 10, 12, 10, 15));
  assert.equal(nextSlot(m15, at(2026, 10, 12, 23, 50)), at(2026, 10, 13, 0, 0));
  assert.equal(nextSlot(m30, at(2026, 10, 12, 10, 1)), at(2026, 10, 12, 10, 30));
  assert.equal(nextSlot(m30, at(2026, 10, 12, 10, 30)), at(2026, 10, 12, 11, 0));
  assert.equal(nextSlot(m60, at(2026, 10, 12, 10, 0)), at(2026, 10, 12, 11, 0));
  assert.equal(nextSlot(m60, at(2026, 10, 12, 10, 59, 59)), at(2026, 10, 12, 11, 0));
  assert.equal(nextSlot(m60, at(2026, 10, 12, 23, 20)), at(2026, 10, 13, 0, 0));
  const armed = [{ id: 'a', kind: 'armed', at: at(2026, 10, 12, 10, 1) }];
  assert.equal(due(m15, armed, at(2026, 10, 12, 10, 14)).fire, false);
  const d = due(m15, armed, at(2026, 10, 12, 10, 15));
  assert.deepEqual([d.fire, d.catchUp, d.slot], [true, false, at(2026, 10, 12, 10, 15)]);
  const h = due(m60, armed, at(2026, 10, 12, 11, 0));
  assert.deepEqual([h.fire, h.catchUp, h.slot], [true, false, at(2026, 10, 12, 11, 0)]);
});

test('slots missed while off collapse to ONE catch-up for every-minutes (the latest slot, marked), and the old slots never fire later', () => {
  const armed = [{ id: 'a', kind: 'armed', at: at(2026, 10, 12, 10, 1) }];
  const d = due({ kind: 'every-minutes', minutes: 15 }, armed, at(2026, 10, 12, 12, 1));
  assert.deepEqual([d.fire, d.catchUp, d.slot, d.missed], [true, true, at(2026, 10, 12, 12, 0), 8]);
  const h = due({ kind: 'every-minutes', minutes: 60 }, armed, at(2026, 10, 12, 15, 40));
  assert.deepEqual([h.fire, h.catchUp, h.slot, h.missed], [true, true, at(2026, 10, 12, 15, 0), 5]);
  const f = `${dir()}/ledger.jsonl`;
  clock.armTrigger(f, at(2026, 10, 12, 10, 1), 'sig');
  clock.recordFire(f, d, at(2026, 10, 12, 12, 1), 'sig');
  assert.equal(due({ kind: 'every-minutes', minutes: 15 }, readTriggerLedger(f, 'sig'), at(2026, 10, 12, 12, 2)).fire, false, 'the old slots never fire later');
});

// ---- the ONE mapping owner: ticked days -> the stored kind
test('clockTriggerOfTicks: all 7 = daily, Mon-Fri = weekdays, one = weekly, any other set = days (week order); none or junk refused', () => {
  const all = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const t = (days) => clock.clockTriggerOfTicks(days, 9, 5);
  assert.deepEqual(t(all), { ok: true, trigger: { kind: 'daily', hour: 9, minute: 5 } });
  assert.deepEqual(t([...all].reverse()), { ok: true, trigger: { kind: 'daily', hour: 9, minute: 5 } }, 'tick order never matters');
  assert.deepEqual(t(['fri', 'mon', 'wed', 'thu', 'tue']), { ok: true, trigger: { kind: 'weekdays', hour: 9, minute: 5 } });
  assert.deepEqual(t(['wed']), { ok: true, trigger: { kind: 'weekly', day: 'wed', hour: 9, minute: 5 } });
  assert.deepEqual(t(['sun']), { ok: true, trigger: { kind: 'weekly', day: 'sun', hour: 9, minute: 5 } });
  assert.deepEqual(t(['fri', 'wed', 'mon']), { ok: true, trigger: { kind: 'days', days: ['mon', 'wed', 'fri'], hour: 9, minute: 5 } });
  assert.deepEqual(t(['sun', 'sat']), { ok: true, trigger: { kind: 'days', days: ['sat', 'sun'], hour: 9, minute: 5 } }, 'week order is Monday first');
  assert.deepEqual(t(['mon', 'tue', 'wed', 'thu', 'fri', 'sat']), { ok: true, trigger: { kind: 'days', days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'], hour: 9, minute: 5 } });
  assert.equal(t([]).ok, false);
  assert.equal(t([]).why, 'none');
  assert.equal(t(['mon', 'mon']).why, 'bad');
  assert.equal(clock.clockTriggerOfTicks(['mon'], 24, 0).why, 'time');
  for (const bad of [['mon', 'mon'], ['funday'], 'mon', null, [1]]) assert.equal(t(bad).ok, false, JSON.stringify(bad));
  assert.equal(clock.clockTriggerOfTicks(['mon'], 24, 0).ok, false);
  assert.equal(clock.clockTriggerOfTicks(['mon'], 9, 60).ok, false);
});

test('ticksOfTrigger is the inverse: old kinds read back as their ticks, others as none; withTicks adds them for display only', () => {
  assert.deepEqual(clock.ticksOfTrigger({ kind: 'daily', hour: 9, minute: 0 }), ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
  assert.deepEqual(clock.ticksOfTrigger({ kind: 'weekdays', hour: 9, minute: 0 }), ['mon', 'tue', 'wed', 'thu', 'fri']);
  assert.deepEqual(clock.ticksOfTrigger({ kind: 'weekly', day: 'sun', hour: 9, minute: 0 }), ['sun']);
  assert.deepEqual(clock.ticksOfTrigger({ kind: 'days', days: ['mon', 'fri'], hour: 9, minute: 0 }), ['mon', 'fri']);
  assert.equal(clock.ticksOfTrigger({ kind: 'every-minutes', minutes: 15 }), null);
  assert.equal(clock.ticksOfTrigger(null), null);
  for (const t of [{ kind: 'daily', hour: 1, minute: 2 }, { kind: 'weekdays', hour: 1, minute: 2 }, { kind: 'weekly', day: 'sat', hour: 1, minute: 2 }, { kind: 'days', days: ['tue', 'thu'], hour: 1, minute: 2 }]) {
    assert.deepEqual(clock.clockTriggerOfTicks(clock.ticksOfTrigger(t), t.hour, t.minute), { ok: true, trigger: t }, t.kind);
  }
  assert.deepEqual(clock.withTicks({ kind: 'weekdays', hour: 9, minute: 0 }), { kind: 'weekdays', hour: 9, minute: 0, days: ['mon', 'tue', 'wed', 'thu', 'fri'] });
  assert.deepEqual(clock.withTicks({ kind: 'every-minutes', minutes: 30 }), { kind: 'every-minutes', minutes: 30 }, 'a kind with no days is returned as it is');
});

test('validateSchedule: days is validated; one that equals daily, weekdays or weekly (the owner decides) is refused', () => {
  assert.deepEqual(validateSchedule({ kind: 'days', days: ['mon', 'wed', 'fri'], hour: 9, minute: 0 }), { kind: 'days', days: ['mon', 'wed', 'fri'], hour: 9, minute: 0 });
  const bad = [
    [{ kind: 'days', days: ['mon'], hour: 9, minute: 0 }, /weekly/], [{ kind: 'days', days: ['mon', 'tue', 'wed', 'thu', 'fri'], hour: 9, minute: 0 }, /weekdays/],
    [{ kind: 'days', days: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], hour: 9, minute: 0 }, /daily/], [{ kind: 'days', days: ['wed', 'mon'], hour: 9, minute: 0 }, /week order/],
    [{ kind: 'days', days: ['mon', 'mon', 'fri'], hour: 9, minute: 0 }, /day/], [{ kind: 'days', days: ['mon', 'xxx'], hour: 9, minute: 0 }, /day/],
    [{ kind: 'days', hour: 9, minute: 0 }, /days/], [{ kind: 'days', days: 'mon,fri', hour: 9, minute: 0 }, /days/], [{ kind: 'days', days: ['mon', 'fri'], hour: 24, minute: 0 }, /hour/],
    [{ kind: 'days', days: ['mon', 'fri'], hour: 9, minute: 0, day: 'mon' }, /day/], [{ kind: 'ticks', days: ['mon', 'fri'], hour: 9, minute: 0 }, /kind "ticks"/],
  ];
  for (const [b, re] of bad) assert.throws(() => validateSchedule(b), re, JSON.stringify(b));
});

test('days: the next slot lands on a ticked day, including across a week wrap', () => {
  const mwf = { kind: 'days', days: ['mon', 'wed', 'fri'], hour: 9, minute: 30 };
  assert.equal(nextSlot(mwf, at(2026, 10, 12, 8, 0)), at(2026, 10, 12, 9, 30));
  assert.equal(nextSlot(mwf, at(2026, 10, 12, 9, 30)), at(2026, 10, 14, 9, 30), 'Monday 09:30 is past: Wednesday');
  assert.equal(nextSlot(mwf, at(2026, 10, 14, 10, 0)), at(2026, 10, 16, 9, 30));
  assert.equal(nextSlot(mwf, at(2026, 10, 16, 10, 0)), at(2026, 10, 19, 9, 30), 'Friday after the slot wraps to next Monday');
  const weekend = { kind: 'days', days: ['sat', 'sun'], hour: 7, minute: 0 };
  assert.equal(nextSlot(weekend, at(2026, 10, 18, 8, 0)), at(2026, 10, 24, 7, 0), 'Sunday after the slot wraps to the next Saturday');
  const armed = [{ id: 'a', kind: 'armed', at: at(2026, 10, 12, 10, 0) }];
  assert.equal(due(mwf, armed, at(2026, 10, 13, 12, 0)).fire, false, 'Tuesday is not ticked');
  const d = due(mwf, armed, at(2026, 10, 16, 9, 31));
  assert.deepEqual([d.fire, d.slot, d.missed], [true, at(2026, 10, 16, 9, 30), 2], 'Wednesday and Friday were missed: ONE catch-up');
});

// the daylight-saving day, in a child with the time zone pinned (F317 B3 measures the same on the real arm)
test('every 15 minutes on the Berlin spring-forward day (2026-03-29): four slots in every local hour but the lost one, which holds none', () => {
  const code = `
    const { nextSlot } = await import(${JSON.stringify(new URL('../src/trigger-clock.js', import.meta.url).href)});
    const per = {};
    let t = new Date(2026, 2, 29, 0, 0).getTime() - 1;
    const end = new Date(2026, 2, 30, 0, 0).getTime();
    for (let i = 0; i < 200; i++) { t = nextSlot({ kind: 'every-minutes', minutes: 15 }, t); if (t >= end) break; const h = new Date(t).getHours(); per[h] = (per[h] ?? 0) + 1; }
    console.log(JSON.stringify(per));`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, TZ: 'Europe/Berlin' }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const per = JSON.parse(r.stdout);
  for (let h = 0; h < 24; h++) assert.equal(per[h] ?? 0, h === 2 ? 0 : 4, `hour ${h}`);
});
