// M9 piece 1 (docs/wiki/the-module-ladder.md, "M9" items 1 and 3, amendment 2 item 1): the clock trigger.
// Pure schedule maths plus an append-only ledger. Proven first in poc/m9 (ported, not imported).
// M22 piece I (item 2 I, amendment 3): the kinds `days` and `every-minutes`, `clockTriggerOfTicks`, `ticksOfTrigger` and `withTicks`.
// borrowed-from: bareloop src/triggerclock.js@v0.66.0 (57c735ad), ported into fwd's ledger (src/jsonl-append.js, no withoutReleased) and shape; bareloop's `skipsWhenBusy` is NOT copied:
// fwd records a due slot before the start for every kind (M9 item 4), so a slot that finds the job busy is consumed already.
//
// A schedule is a typed object, never cron text:
//   { kind:'daily', hour, minute } | { kind:'weekdays', hour, minute } | { kind:'weekly', day:'mon'|..., hour, minute }
//   | { kind:'days', days:['mon'..'sun' in week order], hour, minute } (two to six days that are not Monday to Friday)
//   | { kind:'every-minutes', minutes:15|30|60 } (slots at :00 :15 :30 :45 / :00 :30 / :00)
// Times are LOCAL. One slot per calendar day at most (built with the local Date constructor), so a DST
// change day can neither lose nor double a slot: a 02:30 that does not exist shifts to 03:30, one that
// happens twice is the first.
//
// Ledger: append-only JSONL, write-once rows keyed by `id`, re-read from disk every time (no process state).
//   { id:'armed:<ms>', kind:'armed', at }                       the trigger was set: the starting point
//   { id:'fire:<slotMs>', kind:'fire', slot, at, catchUp, missed } one run started for that slot
// Starting a run is NOT this file; the caller does it after `recordFire`.
import { isRec } from './isrec.js';
import { appendTriggerLedger } from './jsonl-append.js';

/** @typedef {{kind:'daily'|'weekdays', hour:number, minute:number} | {kind:'weekly', day:string, hour:number, minute:number} | {kind:'days', days:string[], hour:number, minute:number} | {kind:'every-minutes', minutes:15|30|60}} Schedule */
/** @typedef {{id:string, kind:'armed'|'fire', at:number, slot?:number, catchUp?:boolean, missed?:number, sig?:string, ticketN?:number}} ClockRow */
/** @typedef {{fire:boolean, catchUp:boolean, missed:number, slot?:number}} Due */

/** A slot seen MORE than this after its set time is a catch-up (M9 am2 item 1). Exactly this late is on time. */
export const GRACE_MS = 120_000;

/** M22 am3 item 2: the stored kinds the day tick boxes stand for (a signed old schedule of one of them opens on the ticks) */
export const DAY_KINDS = Object.freeze(['daily', 'weekdays', 'weekly', 'days']);
/** M20 am6, now five kinds (M22 am3 item 3): the one list of clock schedule kinds, and the one question "is this a clock kind" */
export const CLOCK_KINDS = Object.freeze([...DAY_KINDS, 'every-minutes']);
/** @param {unknown} kind @returns {boolean} */
export const isClockKind = (kind) => CLOCK_KINDS.includes(/** @type {string} */ (kind));

export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** Monday first: the order the ticks row and a stored `days` list read. */
export const WEEK = [...DAYS.slice(1), DAYS[0]];

/**
 * The ONE owner of "which stored kind do these ticked days make" (bareloop ITEM33-BUILD 2026-12-01). All 7 = daily, Monday to Friday exactly = weekdays, exactly one = weekly, any other set = days
 * (in week order), so a signed daily/weekdays/weekly schedule hashes as it always did. No day, a repeated or unknown day, or a bad time is refused. The shape check (src/schedule-shape.js),
 * the card check and `validateSchedule` (a hand-made `days` that maps to another kind) read this and nothing else.
 * @param {unknown} days the ticked days, any order @param {unknown} hour @param {unknown} minute
 * @returns {{ok: true, trigger: Schedule} | {ok: false, why: 'none'|'bad'|'time'}} `why` is a code; its plain words are `scheduleDaysText` in src/refusalwords.js (this file imports no words)
 */
export function clockTriggerOfTicks(days, hour, minute) {
  /** @param {'none'|'bad'|'time'} why */
  const no = (why) => ({ ok: /** @type {const} */ (false), why });
  if (!Array.isArray(days) || days.length === 0) return no('none');
  if (days.some((d) => typeof d !== 'string' || !DAYS.includes(d)) || new Set(days).size !== days.length) return no('bad');
  if (!Number.isInteger(hour) || /** @type {number} */ (hour) < 0 || /** @type {number} */ (hour) > 23 || !Number.isInteger(minute) || /** @type {number} */ (minute) < 0 || /** @type {number} */ (minute) > 59) return no('time');
  const h = /** @type {number} */ (hour); const m = /** @type {number} */ (minute);
  const set = WEEK.filter((d) => days.includes(d));
  if (set.length === 7) return { ok: true, trigger: { kind: 'daily', hour: h, minute: m } };
  if (set.length === 5 && !set.includes('sat') && !set.includes('sun')) return { ok: true, trigger: { kind: 'weekdays', hour: h, minute: m } };
  if (set.length === 1) return { ok: true, trigger: { kind: 'weekly', day: set[0], hour: h, minute: m } };
  return { ok: true, trigger: { kind: 'days', days: set, hour: h, minute: m } };
}

/**
 * The inverse, for display: the days a stored clock trigger ticks (week order), or null when it is not a day kind. Never stored, never signed.
 * @param {unknown} t @returns {string[]|null}
 */
export function ticksOfTrigger(t) {
  const o = /** @type {any} */ (t);
  if (!o || typeof o !== 'object') return null;
  if (o.kind === 'daily') return [...WEEK];
  if (o.kind === 'weekdays') return WEEK.slice(0, 5);
  if (o.kind === 'weekly' && typeof o.day === 'string') return [o.day];
  if (o.kind === 'days' && Array.isArray(o.days)) return [...o.days];
  return null;
}

/**
 * A stored trigger as the page reads it: a day kind (daily, weekdays, weekly, days) also carries the `days` it ticks, so a signed old schedule opens on the same ticks. Display only, never stored.
 * @template T @param {T} t @returns {T}
 */
export function withTicks(t) {
  const d = ticksOfTrigger(t);
  return d ? { ...t, days: d } : t;
}

/**
 * The only way a schedule enters the system. Refuses anything else, naming the field.
 * @param {unknown} s
 * @returns {Schedule}
 */
export function validateSchedule(s) {
  if (!isRec(s)) throw new Error('schedule must be an object like { kind, hour, minute }, not text');
  const o = /** @type {Record<string, unknown>} */ (s);
  if (!isClockKind(o.kind)) throw new Error(`schedule kind "${o.kind}" is not one of ${CLOCK_KINDS.join(', ')}`);
  if (o.kind === 'every-minutes') {
    for (const k of Object.keys(o)) if (k !== 'kind' && k !== 'minutes') throw new Error(`schedule field "${k}" is not allowed on a ${o.kind} schedule`);
    if (o.minutes !== 15 && o.minutes !== 30 && o.minutes !== 60) throw new Error('schedule minutes must be 15, 30 or 60');
    return { kind: 'every-minutes', minutes: o.minutes };
  }
  const allowed = o.kind === 'weekly' ? ['kind', 'day', 'hour', 'minute'] : o.kind === 'days' ? ['kind', 'days', 'hour', 'minute'] : ['kind', 'hour', 'minute'];
  for (const k of Object.keys(o)) if (!allowed.includes(k)) throw new Error(`schedule field "${k}" is not allowed on a ${o.kind} schedule`);
  const hour = o.hour; const minute = o.minute;
  if (!Number.isInteger(hour) || /** @type {number} */ (hour) < 0 || /** @type {number} */ (hour) > 23) throw new Error('schedule hour must be a whole number 0-23');
  if (!Number.isInteger(minute) || /** @type {number} */ (minute) < 0 || /** @type {number} */ (minute) > 59) throw new Error('schedule minute must be a whole number 0-59');
  if (o.kind === 'days') {
    if (!Array.isArray(o.days)) throw new Error(`schedule days must be a list of days from ${DAYS.join(', ')}`);
    const made = clockTriggerOfTicks(o.days, hour, minute);
    if (!made.ok) throw new Error(`schedule days are not valid (${made.why})`);
    if (made.trigger.kind !== 'days') throw new Error(`schedule days ${o.days.join(', ')} is a ${made.trigger.kind} schedule: store it as ${made.trigger.kind}`);
    if (made.trigger.days.join() !== o.days.join()) throw new Error('schedule days must be listed in week order, Monday first');
    return made.trigger;
  }
  if (o.kind === 'weekly') {
    if (typeof o.day !== 'string' || !DAYS.includes(o.day)) throw new Error(`schedule day must be one of ${DAYS.join(', ')}`);
    return { kind: 'weekly', day: o.day, hour: /** @type {number} */ (hour), minute: /** @type {number} */ (minute) };
  }
  return { kind: /** @type {'daily'|'weekdays'} */ (o.kind), hour: /** @type {number} */ (hour), minute: /** @type {number} */ (minute) };
}

/**
 * Slots (epoch ms) in (afterMs, untilMs], oldest first.
 * @param {Schedule} sc
 * @param {number} afterMs
 * @param {number} untilMs
 * @returns {number[]}
 */
function slotsBetween(sc, afterMs, untilMs) {
  const out = [];
  if (sc.kind === 'every-minutes') {
    // wall-clock slots: :00 :15 :30 :45 (or :00 :30, or :00), in LOCAL time (whole minutes, so a DST hour shift never moves the minute)
    const step = sc.minutes * 60_000;
    const d = new Date(afterMs);
    d.setSeconds(0, 0);
    d.setMinutes(Math.floor(d.getMinutes() / sc.minutes) * sc.minutes);
    for (let t = d.getTime(); t <= untilMs; t += step) if (t > afterMs) out.push(t);
    return out;
  }
  const s = new Date(afterMs);
  for (let i = 0; ; i++) {
    const d = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i);
    if (d.getTime() > untilMs) break;
    const dow = d.getDay();
    const ok = sc.kind === 'daily'
      || (sc.kind === 'weekdays' && dow >= 1 && dow <= 5)
      || (sc.kind === 'weekly' && dow === DAYS.indexOf(/** @type {{day:string}} */ (sc).day))
      || (sc.kind === 'days' && sc.days.includes(DAYS[dow]));
    if (!ok) continue;
    const slot = new Date(d.getFullYear(), d.getMonth(), d.getDate(), sc.hour, sc.minute).getTime();
    if (slot > afterMs && slot <= untilMs) out.push(slot);
  }
  return out;
}

/**
 * The starting point: the latest of the arm time(s) and every recorded fire slot. No arm row = null.
 * @param {ClockRow[]} rows
 */
function lastPoint(rows) {
  let armed = false; let last = -Infinity;
  for (const r of rows) {
    if (r.kind === 'armed') { armed = true; last = Math.max(last, r.at); } else if (r.kind === 'fire') last = Math.max(last, /** @type {number} */ (r.slot));
  }
  return armed ? last : null;
}

/**
 * Is a run due at `now`? Slots missed (panel off) collapse to ONE fire, for the latest slot, marked catch-up.
 * Catch-up = more than one slot was missed, or the latest slot is more than GRACE_MS old.
 * @param {Schedule} schedule
 * @param {ClockRow[]} rows
 * @param {number} now epoch ms
 * @returns {Due}
 */
export function due(schedule, rows, now) {
  const last = lastPoint(rows);
  if (last === null) return { fire: false, catchUp: false, missed: 0 };
  const slots = slotsBetween(validateSchedule(schedule), last, now);
  if (!slots.length) return { fire: false, catchUp: false, missed: 0 };
  const slot = slots[slots.length - 1];
  const catchUp = slots.length > 1 || now - slot > GRACE_MS;
  return { fire: true, catchUp, missed: catchUp ? slots.length : 0, slot };
}

/**
 * The next slot time strictly after `afterMs` (epoch ms). Words ("Next run Mon 13 Oct, 09:00.") are the caller's.
 * @param {Schedule} schedule
 * @param {number} afterMs
 * @returns {number}
 */
export function nextSlot(schedule, afterMs) {
  const sc = validateSchedule(schedule);
  // a week plus a day always holds a slot of any kind
  const found = slotsBetween(sc, afterMs, afterMs + 9 * 86_400_000)[0];
  return /** @type {number} */ (found);
}

/** The trigger was set at `now`: no slot before this ever fires. M13 piece 5: `ticketN` = the highest ticket number the first green run read; a ticket schedule's first look baselines only tickets up to it. @param {string} file @param {number} now @param {string} [sig] @param {number} [ticketN] */
export function armTrigger(file, now, sig, ticketN) {
  appendTriggerLedger(file, { id: `armed:${now}`, kind: 'armed', at: now, ...(Number.isInteger(ticketN) ? { ticketN } : {}) }, sig, { throwIfWritten: true });
}

/**
 * Record that the run for this due slot is starting. Call BEFORE starting the run: a crash loses a run, never doubles one.
 * @param {string} file @param {Due} d the result of `due` with fire true @param {number} now @param {string} [sig]
 */
export function recordFire(file, d, now, sig) {
  if (!d.fire || d.slot === undefined) throw new Error('recordFire needs a due result with fire true');
  appendTriggerLedger(file, { id: `fire:${d.slot}`, kind: 'fire', slot: d.slot, at: now, catchUp: d.catchUp, missed: d.missed }, sig, { throwIfWritten: true });
}
