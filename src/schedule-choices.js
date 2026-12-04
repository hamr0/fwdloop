import { DAY_KINDS, isClockKind } from './trigger-clock.js';
import { isFileKind } from './trigger-files.js';
import { isFlowType } from './declaration.js';

// M20 am5 item 1: the ONE list of schedule choices per flow type. The Run card's When and the New job card's Schedule both ask it (the page gets it from the server,
// `__FWDLOOP_SCHEDULE_CHOICES__`; every door asks `allowsTrigger`). The words are the Run card's.
// M22 piece I (amendment 3, item 1): every flow type is offered By hand, "Every … minutes" (15 / 30 / 60) and "Every … at" (the day tick boxes and a time); a plain job keeps the two file
// choices, a Tickets MCP job keeps a new ticket. fwd has no Check type, so every job takes bareloop's list for a rubric job.
// borrowed-from: bareloop src/schedulechoices.js@v0.66.0 (57c735ad) `scheduleChoicesOf` / `allowsTrigger`, in fwd's shape (flow type only; the choice words stay in this file's table, M20 am5).
// What a choice needs from the job (a file input for the two file kinds, a ticket list for a new ticket) is the card's own availability rule, not this list's.

/** one choice: `kinds` = the stored trigger kinds it stands for (a signed schedule of one of them opens on this choice and is allowed by it); By hand has none */
const CHOICES = Object.freeze({
  hand: Object.freeze({ kinds: Object.freeze([]), label: 'By hand' }),
  'every-minutes': Object.freeze({ kinds: Object.freeze(['every-minutes']), label: 'Every … minutes' }),
  days: Object.freeze({ kinds: DAY_KINDS, label: 'Every … at' }),
  'file-updated': Object.freeze({ kinds: Object.freeze(['file-updated']), label: 'When <file> is updated' }),
  'new-file': Object.freeze({ kinds: Object.freeze(['new-file']), label: 'When a new file arrives in <folder>' }),
  // the New job card has no input box for a ticket list (the plan names the one list), so its word for that choice is the signed M13 item 7 one
  'new-ticket': Object.freeze({ kinds: Object.freeze(['new-ticket']), label: 'When a new ticket arrives in <input name>', newCardLabel: 'When a new ticket arrives' }),
});

const COMMON = Object.freeze(['hand', 'every-minutes', 'days']);
const BY_TYPE = Object.freeze({
  plain: Object.freeze([...COMMON, 'file-updated', 'new-file']),
  mcp: COMMON,
  tickets: Object.freeze([...COMMON, 'new-ticket']),
});

/** the radios under "Every … minutes": 15, 30, 60; the last, 60 (fewest runs), is the default. Both cards paint them from this list. */
export const SCHEDULE_MINUTE_CHOICES = Object.freeze([15, 30, 60]);
/** the day tick boxes of "Every … at", in week order, `[stored day, words]`. Both cards paint them from this list. */
export const SCHEDULE_DAY_TICKS = Object.freeze([['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']]);
/** the words beside the time box of the day ticks */
export const SCHEDULE_TIME_WORDS = 'Time, HH:MM';

/** @param {unknown} flowType @returns {'plain'|'mcp'|'tickets'} */
const typeOf = (flowType) => (isFlowType(flowType) ? /** @type {'plain'|'mcp'|'tickets'} */ (flowType) : 'plain');

/** the choices a flow type offers (their ids), in the Run card's order @param {unknown} flowType @returns {string[]} */
export const scheduleKindsOf = (flowType) => [...BY_TYPE[typeOf(flowType)]];

/**
 * M22 am3 Must fail: is this a trigger the flow type's list offers? ONE check, asked by the Run card's click 1, the New job card's check and sign with the job. A trigger that is not an object
 * (By hand is `null` and has no kind) is not a choice. @param {unknown} flowType @param {unknown} trigger @returns {boolean}
 */
export function allowsTrigger(flowType, trigger) {
  if (!trigger || typeof trigger !== 'object') return false;
  const kind = /** @type {{kind?: unknown}} */ (trigger).kind;
  return BY_TYPE[typeOf(flowType)].some((id) => /** @type {readonly unknown[]} */ (CHOICES[/** @type {keyof typeof CHOICES} */ (id)].kinds).includes(kind));
}

/** the whole list as the page takes it: per flow type, `{kind, clock, minutes, file, label, newCardLabel, kinds}` (`kind` = the choice's id; clock, file: the answers of isClockKind and isFileKind for its kinds; minutes: it takes the 15 / 30 / 60 radios, not a time) @returns {Record<string, {kind: string, clock: boolean, minutes: boolean, file: boolean, label: string, newCardLabel: string, kinds: string[]}[]>} */
export function scheduleChoices() {
  return Object.fromEntries(Object.entries(BY_TYPE).map(([type, ids]) => [type, ids.map((id) => {
    const c = /** @type {{kinds: readonly string[], label: string, newCardLabel?: string}} */ (CHOICES[/** @type {keyof typeof CHOICES} */ (id)]);
    return { kind: id, clock: c.kinds.length > 0 && c.kinds.every(isClockKind), minutes: id === 'every-minutes', file: c.kinds.length > 0 && c.kinds.every(isFileKind), label: c.label, newCardLabel: c.newCardLabel ?? c.label, kinds: [...c.kinds] };
  })]));
}
