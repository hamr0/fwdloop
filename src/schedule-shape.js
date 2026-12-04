// M20 am5 item 1: what a typed schedule is and whether its file or folder is there, ONE place for the Run card's door (src/panel/authortrigger.js `inspect`) and the New job card
// (its card check and its sign). `shapeOf` moved verbatim out of src/panel/authortrigger.js; the file/folder check is `fileTriggerWhy` in src/trigger-files.js. Reads and writes no file.
import { isRec } from './isrec.js';
import { isAbsolute } from 'node:path';
import { clockTriggerOfTicks, validateSchedule } from './trigger-clock.js';
import { isFileKind } from './trigger-files.js';
import { WATCHABLE } from './ticket-shape.js';
import {
  PICK_WHEN_TYPED_TEXT_SAY, scheduleDaysText, scheduleExtraFieldText, scheduleTriggerTakesText, scheduleNoInputNamedText, scheduleFullPathText, newTicketTriggerTakesText, ticketWatchOnlyText, nothingChangedText,
} from './refusalwords.js';

/** @typedef {import('./trigger-line.js').Trigger} Trigger */

/**
 * The trigger a body asks for, checked as data: null (By hand) or exactly one of the five shapes, the role one of the job's inputs, a full
 * path. Returns the typed trigger or the sentence that says what to fix.
 * @param {unknown} t @param {string[]} roles
 * @returns {{ok: true, trigger: Trigger|null} | {ok: false, say: string}}
 */
export function shapeOf(t, roles) {
  if (t === null) return { ok: true, trigger: null };
  if (!isRec(t)) return { ok: false, say: PICK_WHEN_TYPED_TEXT_SAY };
  const o = /** @type {Record<string, unknown>} */ (t);
  if (isFileKind(o.kind)) {
    const where = o.kind === 'new-file' ? 'folder' : 'path';
    const extra = Object.keys(o).filter((k) => !['kind', 'role', where].includes(k));
    if (extra.length > 0) return { ok: false, say: scheduleTriggerTakesText(/** @type {string} */ (o.kind), where, extra[0]) };
    if (typeof o.role !== 'string' || !roles.includes(o.role)) return { ok: false, say: scheduleNoInputNamedText(String(o.role), roles) };
    const p = o[where];
    // eslint-disable-next-line no-control-regex
    if (typeof p !== 'string' || p === '' || !isAbsolute(p) || /[\x00-\x1f\x7f]/.test(p)) return { ok: false, say: scheduleFullPathText(where) };
    return { ok: true, trigger: /** @type {Trigger} */ (o.kind === 'new-file' ? { kind: 'new-file', role: o.role, folder: p } : { kind: 'file-updated', role: o.role, path: p }) };
  }
  if (o.kind === 'new-ticket') {
    // M12 piece 2: the person picks the input; the list address, the job's server and the look's tool are filled from the signed job (inspect), never typed here
    const extra = Object.keys(o).filter((k) => !['kind', 'role', 'watch'].includes(k));
    if (extra.length > 0) return { ok: false, say: newTicketTriggerTakesText(extra[0]) };
    if (typeof o.role !== 'string' || !roles.includes(o.role)) return { ok: false, say: scheduleNoInputNamedText(String(o.role), roles) };
    if (o.watch !== undefined && !(Array.isArray(o.watch) && o.watch.every((w) => WATCHABLE.includes(w)))) return { ok: false, say: ticketWatchOnlyText(WATCHABLE) };
    return { ok: true, trigger: /** @type {Trigger} */ ({ kind: 'new-ticket', role: o.role, list: '', server: '', tool: '', ...(o.watch ? { watch: o.watch } : {}) }) };
  }
  // M22 piece I: the page sends the ticked days as `{kind:'ticks', days, hour, minute}`; the ONE owner maps them to the stored kind (7 = daily, Mon-Fri = weekdays, 1 = weekly, else days). `ticks` is never stored.
  if (o.kind === 'ticks') {
    const extra = Object.keys(o).filter((k) => !['kind', 'days', 'hour', 'minute'].includes(k));
    if (extra.length > 0) return { ok: false, say: scheduleExtraFieldText('ticks', extra[0]) };
    const made = clockTriggerOfTicks(o.days, o.hour, o.minute);
    return made.ok ? { ok: true, trigger: made.trigger } : { ok: false, say: nothingChangedText(`${scheduleDaysText(made.why)}.`) };
  }
  try { return { ok: true, trigger: validateSchedule(t) }; } catch (e) { return { ok: false, say: nothingChangedText(`${/** @type {Error} */ (e).message}.`) }; }
}
