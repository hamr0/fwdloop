// M28 am5: the ONE owner of "the saved text of a try" (the Audit payload and the Result tab ask here). Pure: the run's audit rows and log.json's attempts in.
import { leaves } from '../report.js';
import { isAskRow } from '../books.js';
import { isTryRow } from '../audit-fold.js';

/**
 * Aligned to `auditRows`: the log.json entry holding that try's answer, or null. Matched by step and attempt, in order among repeats, verdict and gap equal.
 * Walked from the end: a run from before F83 kept only its later legs' tries.
 * M28 am5a: an answer is always an object (the artifact call's fields). Where a call gave none, the runner saves its own error sentence, a string: that is not what the AI wrote, so nothing was saved.
 * @param {any[]} auditRows @param {any[]|undefined} attempts log.json's @returns {any[]}
 */
export function attemptsOfRows(auditRows, attempts) {
  const queues = new Map();
  for (const a of Array.isArray(attempts) ? attempts : []) {
    const k = JSON.stringify([a.step, a.attempt]);
    if (!queues.has(k)) queues.set(k, []);
    queues.get(k).push(a);
  }
  const out = auditRows.map(() => null);
  for (let i = auditRows.length - 1; i >= 0; i -= 1) {
    const r = auditRows[i];
    if (isAskRow(r)) continue;
    const q = queues.get(JSON.stringify([r.step, r.attempt]));
    const head = q?.at(-1);
    if (!head || head.verdict !== r.verdict || head.gap !== r.gap) continue;
    q.pop();   // its own try's entry, answer or not: never another row's
    if (typeof head.modelOutput === 'object' && head.modelOutput !== null) out[i] = head;
  }
  return out;
}

/** Was the AI called on this row's try? Read off the books' typed fields: a row written with no call (a cap halt before it, a sheet refused at $0) names no model and counts no tokens. @param {any} r */
export const aiWasCalled = (r) => !isAskRow(r) && isTryRow(r) && Number.isInteger(r.attempt) && (r.model != null || r.tokens != null);

/**
 * Aligned to `auditRows`, what each row's `what the AI wrote` says: `{text}` saved, `{working: true}` not saved yet, `{missing: true}` never saved; null = no fold.
 * @param {any[]} auditRows @param {any[]|undefined} attempts log.json's @param {boolean} working the run is working now
 */
export function saidOfRows(auditRows, attempts, working) {
  return attemptsOfRows(auditRows, attempts).map((a, i) => {
    if (a) return { text: answerTextOf(a.modelOutput) };
    if (!aiWasCalled(auditRows[i])) return null;
    return working ? { working: true } : { missing: true };
  });
}

/** What the AI wrote, as text: an answer that is only `text` as it is; anything else as `name: value` lines. `done` is the typed flag, not the answer; an empty blocker says nothing. @param {object} out */
export function answerTextOf(out) {
  const kept = Object.entries(out).filter(([k, v]) => k !== 'done' && !(k === 'blocker' && (v === '' || v === null)));
  if (kept.length === 1 && kept[0][0] === 'text' && typeof kept[0][1] === 'string') return kept[0][1];
  return kept.flatMap(([k, v]) => leaves([k], v, true)).map((l) => `${l.parts.join('.')}:${l.text === '' ? '' : ` ${l.text}`}`).join('\n');
}
