// M12 piece 3 (docs/wiki/the-module-ladder.md, "M12 scope (restart)" item 9; mockup docs/product/m12-ticket-results-mock.html, variant E): the ticket list in the
// Result tab of the run the ticket schedule was set from. One row per ticket NUMBER, for all time: the ticket's newest run decides its group. The rows are read
// from the runs themselves (`run.json` keeps `ticket: {number, title}` for every ticket run, M12 p3) and the schedule ledger's `arrived` rows (arrival time, and
// the reason a watched change made a ticket arrive again). No file of its own; nothing written. Pure of the panel: the run lookups are injected.
import { join } from 'node:path';

import { readSchedule, ledgerOf } from '../schedule.js';
import { compareNatural } from '../natural.js';
import { readRunInputs } from '../runfile.js';
import { recordAnyway, TICKET_LOOK_MS } from '../trigger-tickets.js';
import { isTicketNumber, TICKET_NUMBER_WORDS } from '../ticket-shape.js';
import { readTriggerLedger } from '../jsonl-append.js';
import { TAIL } from '../refusalwords.js';

/** the four groups, in the mockup's order: key, label, open at first. The page draws them; it types none of these words. */
export const TICKET_GROUPS = Object.freeze([
  { key: 'wait', label: 'Needs you', open: true },
  { key: 'stop', label: 'Stopped', open: true },
  { key: 'done', label: 'Passed', open: false },
  { key: 'skip', label: 'Skipped', open: false },
]);

/** a run's sign -> its group. Running / stuck / expired / waiting all need a person or are still going: Needs you. */
export const GROUP_OF = Object.freeze({
  '[·]': 'wait', '[▶]': 'wait', '[II]': 'wait', '[!]': 'wait', '[✓]': 'done', '[–]': 'skip', '[✗]': 'stop', '[■]': 'stop', '[?]': 'stop',
});

/**
 * The ticket schedule this run was set from, or null (no schedule, not a ticket schedule, or set from another run).
 * @param {string} flowDir @param {string} runId @param {(dir: string) => any} [readSched]
 */
export function ticketScheduleOf(flowDir, runId, readSched = readSchedule) {
  const s = readSched(flowDir);
  return s && s.trigger?.kind === 'new-ticket' && s.from === runId ? s : null;
}

/**
 * @param {{flowDir: string, runId: string, runIdsOf: (flowDir: string) => string[], glyphOf: (runId: string) => {glyph: string, label: string}|null, atOf?: (runId: string) => number|null, readSched?: (dir: string) => any}} a
 * @returns {null | {line: string, list: string, groups: Array<{key: string, label: string, open: boolean, rows: any[]}>}}
 */
export function ticketListOf({ flowDir, runId, runIdsOf, glyphOf, atOf = () => null, readSched }) {
  const sched = ticketScheduleOf(flowDir, runId, readSched);
  if (!sched) return null;
  const arrivals = new Map();
  for (const r of /** @type {any[]} */ (readTriggerLedger(ledgerOf(flowDir), sched.sig))) {
    if (r.kind !== 'arrived' || !Number.isInteger(r.number)) continue;
    const a = arrivals.get(r.number) ?? { first: r.at, last: r.at, count: 0, reason: null };
    arrivals.set(r.number, { first: Math.min(a.first, r.at), last: Math.max(a.last, r.at), count: a.count + 1, reason: typeof r.reason === 'string' ? r.reason : a.reason });
  }
  /** @type {Map<number, any>} */
  const byNumber = new Map();
  for (const id of runIdsOf(flowDir)) {
    const runDir = join(flowDir, 'runs', id);
    const inputs = readRunInputs(runDir);
    const entry = inputs.ok ? inputs.entries.find((e) => e && e.ticket && Number.isInteger(e.ticket.number)) : null;
    if (!entry) continue;
    const g = glyphOf(id);
    if (!g) continue;
    const at = atOf(id) ?? Date.now();
    const n = entry.ticket.number;
    const arr = arrivals.get(n);
    const row = {
      number: n, title: typeof entry.ticket.title === 'string' ? entry.ticket.title : null, group: GROUP_OF[g.glyph] ?? 'stop', glyph: g.glyph,
      runId: id, at: arr ? arr.last : at,
      reason: g.glyph === '[–]' ? g.label.replace(/^skipped — ?/, '') || null : null,
      changed: arr && arr.count > 1 ? arr.reason : null,
    };
    const prior = byNumber.get(n);
    if (!prior || compareNatural(id, prior.runId) > 0) byNumber.set(n, row);
  }
  const rows = [...byNumber.values()].sort((a, b) => b.at - a.at || b.number - a.number);
  return {
    line: `When a new ticket arrives in ${sched.trigger.role} · looks every ${TICKET_LOOK_MS / 60_000} min`,
    list: sched.trigger.list,
    groups: TICKET_GROUPS.map((g) => ({ ...g, rows: rows.filter((r) => r.group === g.key) })),
  };
}

/** a "Run it anyway" reason: short, never blank. The same bar as a rerun's. */
export const ANYWAY_REASON_MAX = 500;

/**
 * `POST /api/author/ticket-anyway`: queue a SKIPPED ticket as a new arrival, after a short reason. Without a reason nothing starts. The queue is the schedule builder's:
 * `queue.arriveAnyway({flow, number, reason})` is the ONE seam (production: `arriveAnywayOf`).
 * @param {{body: any, listOf: (flow: string, runId: string) => ReturnType<typeof ticketListOf>, queue: {arriveAnyway: (a: {flow: string, runId: string, number: number, reason: string}) => {ok: boolean, say?: string, started?: boolean}}}} a
 * @returns {{status: number, body: Record<string, any>}}
 */
export function ticketAnyway({ body, listOf, queue }) {
  const b = body !== null && typeof body === 'object' ? body : {};
  const reason = typeof b.reason === 'string' ? b.reason.trim() : '';
  if (reason === '') return { status: 400, body: { ok: false, refused: 'reason-required', say: 'Please write a reason to run it anyway.' } };
  if (reason.length > ANYWAY_REASON_MAX) return { status: 400, body: { ok: false, refused: 'reason-too-long', say: `Keep the reason under ${ANYWAY_REASON_MAX} characters. ${TAIL.started}` } };
  if (typeof b.flow !== 'string' || typeof b.runId !== 'string' || !isTicketNumber(b.number)) return { status: 400, body: { ok: false, refused: 'bad-request', say: `Name the job, the run and the ticket number (${TICKET_NUMBER_WORDS}). ${TAIL.started}` } };
  const list = listOf(b.flow, b.runId);
  const row = list?.groups.find((g) => g.key === 'skip')?.rows.find((r) => r.number === b.number);
  if (!row) return { status: 409, body: { ok: false, refused: 'not-skipped', say: `Ticket #${b.number} is not a skipped ticket of this list. ${TAIL.started}` } };
  const r = queue.arriveAnyway({ flow: b.flow, runId: b.runId, number: b.number, reason });
  if (!r.ok) return { status: 409, body: { ok: false, refused: 'queue', say: r.say ?? `The ticket was not queued. ${TAIL.started}` } };
  if (r.started === true) return { status: 202, body: { ok: true, started: true, number: b.number, say: r.say } };   // M13 am3: the schedule is off, so the run started at once
  return { status: 202, body: { ok: true, queued: true, number: b.number, say: `Ticket #${b.number} is queued; it runs when its turn comes.` } };
}

/**
 * The production queue seam: ONE `arrived` row (`recordAnyway`, the ledger's writer) in the job's schedule ledger, so the scheduler's queue starts the ticket as a new
 * arrival under the job's normal cap. A job with no live ticket schedule is refused by name, at $0, with nothing written.
 * M13 am3: a ticket schedule that is signed but OFF (`startAnyway`, the trigger door's one by-hand start) starts the ticket at once instead; it writes no row.
 * @param {{scan: () => any[], now: () => number, startAnyway?: (a: {flow: string, number: number}) => {ok: boolean, say: string} | null}} a
 * @returns {{arriveAnyway: (a: {flow: string, runId: string, number: number, reason: string}) => {ok: boolean, say?: string, started?: boolean}}}
 */
export function arriveAnywayOf({ scan, now, startAnyway }) {
  return {
    arriveAnyway({ flow, number, reason }) {
      const job = scan().find((j) => j.flow === flow && j.trigger?.kind === 'new-ticket');
      if (!job && startAnyway) { const r = startAnyway({ flow, number }); if (r !== null) return { ok: r.ok, say: r.say, started: r.ok }; }
      if (!job) return { ok: false, say: `Job "${flow}" has no live ticket schedule, so Run it anyway has no queue to join. ${TAIL.started}` };
      return recordAnyway(ledgerOf(job.flowDir), job.sig, { number, reason }, now());
    },
  };
}
