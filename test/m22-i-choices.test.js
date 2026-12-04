// M22 piece I (docs/wiki/the-module-ladder.md, M22 item 2 I, item 5 and amendment 3): the ONE list of schedule choices per job type, the ticks mapping at the one shape check, the words of
// the two new kinds, and the old signed shapes (kind, hash, reading) pinned. Ported from bareloop tests/schedule-choices.test.js@v0.66.0 (57c735ad) into fwd's shape (flow type only: fwd has no Check type).
// $0, no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cpSync, readFileSync, readdirSync, statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import * as choices from '../src/schedule-choices.js';
import { shapeOf } from '../src/schedule-shape.js';
import { scheduledWords, scheduleHead } from '../src/summary-words.js';
import { triggerLine, triggerHash } from '../src/trigger-line.js';
import { readSchedule } from '../src/schedule.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '..', 'src');
const ids = (type) => choices.scheduleChoices()[type].map((c) => c.kind);

test('M22 am3 item 1: every job type is offered By hand, Every … minutes and the day ticks; a plain job keeps the two file choices; a Tickets MCP job keeps a new ticket', () => {
  assert.deepEqual(ids('plain'), ['hand', 'every-minutes', 'days', 'file-updated', 'new-file']);
  assert.deepEqual(ids('mcp'), ['hand', 'every-minutes', 'days']);
  assert.deepEqual(ids('tickets'), ['hand', 'every-minutes', 'days', 'new-ticket']);
  assert.deepEqual(Object.keys(choices.scheduleChoices()), ['plain', 'mcp', 'tickets']);
});

test('M22 am3 item 2: no Every day, Weekdays or Every <day> option is offered any more; the words of the two new choices are bareloop\'s', () => {
  for (const type of ['plain', 'mcp', 'tickets']) {
    const list = choices.scheduleChoices()[type];
    for (const gone of ['daily', 'weekdays', 'weekly', 'hourly']) assert.equal(list.some((c) => c.kind === gone), false, `${type}: ${gone}`);
    assert.deepEqual(list.slice(0, 3).map((c) => c.label), ['By hand', 'Every … minutes', 'Every … at']);
    assert.deepEqual(list.slice(0, 3).map((c) => c.newCardLabel), ['By hand', 'Every … minutes', 'Every … at']);
    assert.deepEqual(list.slice(0, 3).map((c) => c.clock), [false, true, true], 'the page shows a time or minutes box for a clock choice');
    assert.deepEqual(list.slice(0, 3).map((c) => c.file), [false, false, false]);
  }
  const days = choices.scheduleChoices().plain[2];
  assert.deepEqual(days.kinds, ['daily', 'weekdays', 'weekly', 'days'], 'the stored kinds the ticks stand for, so a signed old schedule opens on them');
  assert.deepEqual(choices.SCHEDULE_MINUTE_CHOICES, [15, 30, 60], 'the radios, 60 (the last) is the default');
  assert.deepEqual(choices.SCHEDULE_DAY_TICKS.map((d) => d[0]), ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], 'the ticks row is in week order');
});

test('allowsTrigger: the one check every door asks: a trigger is allowed when its kind is one of the type\'s choices\' kinds', () => {
  const old = [{ kind: 'daily', hour: 1, minute: 2 }, { kind: 'weekdays', hour: 1, minute: 2 }, { kind: 'weekly', day: 'sun', hour: 1, minute: 2 }, { kind: 'days', days: ['mon', 'wed'], hour: 1, minute: 2 }];
  const minutes = [15, 30, 60].map((m) => ({ kind: 'every-minutes', minutes: m }));
  for (const type of ['plain', 'mcp', 'tickets']) {
    for (const t of [...old, ...minutes]) assert.equal(choices.allowsTrigger(type, t), true, `${type} ${t.kind}`);
    for (const t of [{ kind: 'hourly', minute: 5 }, { kind: 'ticks', days: ['mon'] }, { kind: 'monthly' }, null, 'daily']) assert.equal(choices.allowsTrigger(type, t), false, `${type} ${JSON.stringify(t)}`);
  }
  assert.equal(choices.allowsTrigger('plain', { kind: 'new-file', role: 'r', folder: '/in' }), true);
  assert.equal(choices.allowsTrigger('plain', { kind: 'file-updated', role: 'r', path: '/in/f' }), true);
  assert.equal(choices.allowsTrigger('plain', { kind: 'new-ticket' }), false);
  for (const kind of ['new-file', 'file-updated', 'new-ticket']) assert.equal(choices.allowsTrigger('mcp', { kind }), false, `mcp ${kind}`);
  assert.equal(choices.allowsTrigger('tickets', { kind: 'new-ticket' }), true);
  for (const kind of ['new-file', 'file-updated']) assert.equal(choices.allowsTrigger('tickets', { kind }), false, `tickets ${kind}`);
  assert.equal(choices.allowsTrigger('nonsense', { kind: 'every-minutes', minutes: 15 }), true, 'an unknown type is read as plain, as flowTypeOf reads a job with no mcp block');
});

test('shapeOf (the one shape check): a ticks body is mapped by the ONE owner (7 = daily, Mon-Fri = weekdays, 1 = weekly, else days); `ticks` is never a stored trigger', () => {
  const ok = (body) => { const r = shapeOf(body, []); assert.equal(r.ok, true, JSON.stringify(r)); return r.trigger; };
  const week = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  assert.deepEqual(ok({ kind: 'ticks', days: week, hour: 7, minute: 5 }), { kind: 'daily', hour: 7, minute: 5 });
  assert.deepEqual(ok({ kind: 'ticks', days: ['fri', 'mon', 'wed', 'tue', 'thu'], hour: 7, minute: 5 }), { kind: 'weekdays', hour: 7, minute: 5 });
  assert.deepEqual(ok({ kind: 'ticks', days: ['fri'], hour: 7, minute: 5 }), { kind: 'weekly', day: 'fri', hour: 7, minute: 5 });
  assert.deepEqual(ok({ kind: 'ticks', days: ['wed', 'mon'], hour: 7, minute: 5 }), { kind: 'days', days: ['mon', 'wed'], hour: 7, minute: 5 });
  assert.deepEqual(ok({ kind: 'every-minutes', minutes: 30 }), { kind: 'every-minutes', minutes: 30 });
  const no = (body) => { const r = shapeOf(body, []); assert.equal(r.ok, false, JSON.stringify(body)); return r.say; };
  assert.match(no({ kind: 'ticks', days: [], hour: 9, minute: 0 }), /^Tick at least one day\. Nothing was changed\.$/);
  assert.match(no({ kind: 'ticks', days: ['mon', 'funday'], hour: 9, minute: 0 }), /not days of the week/);
  assert.match(no({ kind: 'ticks', days: ['mon', 'wed'], hour: 25, minute: 0 }), /^The time must be a whole hour 0-23 and minute 0-59\. Nothing was changed\.$/);
  assert.match(no({ kind: 'every-minutes', minutes: 20 }), /minutes/);
  assert.match(no({ kind: 'hourly', minute: 5 }), /hourly/);
  // a hand-made `days` that is another kind is refused (the owner decides)
  assert.match(no({ kind: 'days', days: ['mon', 'tue', 'wed', 'thu', 'fri'], hour: 9, minute: 0 }), /weekdays/);
});

test('words: the two new kinds read as bareloop reads them; no kind falls through to the new-file words', () => {
  assert.equal(scheduledWords({ kind: 'every-minutes', minutes: 15 }), 'Every 15 minutes');
  assert.equal(scheduledWords({ kind: 'every-minutes', minutes: 60 }), 'Every 60 minutes');
  assert.equal(scheduledWords({ kind: 'days', days: ['mon', 'wed', 'fri'], hour: 9, minute: 0 }), 'Every Mon, Wed, Fri at 09:00');
  assert.equal(scheduleHead({ kind: 'every-minutes', minutes: 30 }), 'every 30 minutes');
  // the old kinds read as they always did
  assert.equal(scheduledWords({ kind: 'daily', hour: 9, minute: 0 }), 'Every day at 09:00');
  assert.equal(scheduledWords({ kind: 'weekdays', hour: 9, minute: 5 }), 'Weekdays at 09:05');
  assert.equal(scheduledWords({ kind: 'weekly', day: 'mon', hour: 9, minute: 0 }), 'Mondays at 09:00');
  for (const t of [{ kind: 'every-minutes', minutes: 15 }, { kind: 'days', days: ['sat', 'sun'], hour: 7, minute: 0 }]) {
    assert.doesNotMatch(String(triggerLine(t)), /undefined|NaN/, `describe(${t.kind}) feeds the audit row and the started-by words`);
    assert.doesNotMatch(String(scheduledWords(t)), /undefined|new file/);
  }
});

// ---- old signed shapes: kind, reading and hash do not move (M22 am3 Must fail: "a schedule signed before this changes its shape, hash or firing")
test('the six old trigger shapes hash exactly as before (pinned at HEAD 47e81dbc, before piece I)', () => {
  const flowSignatureHash = 'f'.repeat(64);
  const pinned = [
    [{ kind: 'daily', hour: 9, minute: 0 }, '232ac41b7a9a9c552f2649dd372dc69cd2bcb6618d97f92fbc9df36c82f9e8be'],
    [{ kind: 'weekdays', hour: 9, minute: 5 }, '1a31f7ba021e9f60e3b87e9c712999062ae750632911fd4aaa339d77af630d63'],
    [{ kind: 'weekly', day: 'mon', hour: 9, minute: 0 }, '5c0f0bbb45845b90d3f909a0e34455b145ea7fba18e285fbd289bdb806ea1eb6'],
    [{ kind: 'new-file', role: 'resume', folder: '/in' }, '8a7bfc94ac3d745e81d7de715aa714a9ee89132958c2f580d41a66fbd678a471'],
    [{ kind: 'file-updated', role: 'resume', path: '/in/f.txt' }, 'b3369d457e07a7d7e1c256e95f2590cfe6d2904def4ce7df6d1d58a4069073d5'],
    [{ kind: 'new-ticket', role: 'issues', list: 'https://github.com/example/repo/issues', server: 'github', tool: 'list_issues' }, 'da444d19a0b2b37113366a045e623a7cb2fa749c880d4a7317349b33a5035a97'],
  ];
  for (const [trigger, hash] of pinned) assert.equal(triggerHash({ flow: 'job', flowSignatureHash, trigger }), hash, JSON.stringify(trigger));
});

test('a ticks body for each old day kind lands on that exact stored trigger, so it binds the exact hash an old signing bound', () => {
  const flowSignatureHash = 'f'.repeat(64);
  const pinned = {
    daily: [{ kind: 'daily', hour: 9, minute: 0 }, '232ac41b7a9a9c552f2649dd372dc69cd2bcb6618d97f92fbc9df36c82f9e8be'],
    weekdays: [{ kind: 'weekdays', hour: 9, minute: 5 }, '1a31f7ba021e9f60e3b87e9c712999062ae750632911fd4aaa339d77af630d63'],
    weekly: [{ kind: 'weekly', day: 'mon', hour: 9, minute: 0 }, '5c0f0bbb45845b90d3f909a0e34455b145ea7fba18e285fbd289bdb806ea1eb6'],
  };
  // the ticks body of each old day kind lands on that exact stored trigger, so it binds that exact hash
  for (const [days, hour, minute, want] of [
    [['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], 9, 0, pinned.daily], [['mon', 'tue', 'wed', 'thu', 'fri'], 9, 5, pinned.weekdays], [['mon'], 9, 0, pinned.weekly],
  ]) {
    const r = shapeOf({ kind: 'ticks', days, hour, minute }, []);
    assert.deepEqual(r.trigger, want[0]);
    assert.equal(triggerHash({ flow: 'job', flowSignatureHash, trigger: r.trigger }), want[1]);
  }
});

test('two schedules signed before piece I (a daily and a new-ticket one, copies of real saved files with the names and the list address changed) still read, unchanged', () => {
  for (const [file, kind] of [['saved-daily.schedule.json', 'daily'], ['saved-ticket.schedule.json', 'new-ticket']]) {
    const dir = mkdtempSync(path.join(tmpdir(), 'm22i-saved-'));
    cpSync(path.join(HERE, 'fixtures', 'm22-i', file), path.join(dir, 'schedule.json'));
    const want = JSON.parse(readFileSync(path.join(dir, 'schedule.json'), 'utf8'));
    const got = readSchedule(dir);
    assert.notEqual(got, null, `${kind}: the saved schedule reads (its own hashes hold)`);
    assert.deepEqual(got, want);
    assert.equal(got.trigger.kind, kind);
  }
});

// ---- the guard: one owner of the clock kinds (M20 am6 item 1, now five kinds, signed by M22 am3 item 3)
test('the list of schedule kinds is spelled once: no file but src/trigger-clock.js, src/trigger-files.js and src/schedule-choices.js names the stored kinds together (page script included)', () => {
  const OWNERS = new Set(['trigger-clock.js', 'trigger-files.js', 'schedule-choices.js']);
  const KINDS = ['daily', 'weekdays', 'weekly', 'days', 'ticks', 'every-minutes'];
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : [path.join(d, f)]));
  const bad = [];
  for (const f of walk(SRC).filter((p) => /\.(js|html)$/.test(p))) {
    const rel = path.relative(SRC, f);
    if (OWNERS.has(rel)) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      const named = KINDS.filter((k) => line.includes(`'${k}'`) || line.includes(`"${k}"`));
      if (named.length >= 3 && !/^\s*(\/\/|\*)/.test(line)) bad.push(`${rel}:${i + 1}: ${named.join(',')}`);
    });
  }
  assert.deepEqual(bad, []);
  const page = readFileSync(path.join(SRC, 'panel', 'index.html'), 'utf8');
  assert.doesNotMatch(page, /<option value="(daily|weekdays|weekly|days|every-minutes|new-ticket)"/, 'the page lists no kind: it shows what the server returned');
});

test('the page gets the one list, the day ticks and the minute radios from the server, not from its own text', () => {
  const page = readFileSync(path.join(SRC, 'panel', 'index.html'), 'utf8');
  for (const token of ['__FWDLOOP_SCHEDULE_CHOICES__', '__FWDLOOP_SCHED_DAYS__', '__FWDLOOP_SCHED_MINUTES__']) assert.equal(page.split(token).length, 2, `${token} appears once`);
  const server = readFileSync(path.join(SRC, 'panel', 'server.js'), 'utf8');
  for (const token of ['__FWDLOOP_SCHED_DAYS__', '__FWDLOOP_SCHED_MINUTES__']) assert.ok(server.includes(token), `the server fills ${token}`);
});
