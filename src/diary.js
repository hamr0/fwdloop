// M4d am29 item 1-3 / M8b item 2: the run's one add-only step diary, `diary.jsonl`, in the run's own folder, the way bareloop keeps its gate audit sidecar
// (src/planrun.js: `new Gate({ audit: { path } })`, the path denied to the worker with `fs.deny`). Every row carries `kind`, in the order the rows were written:
//   kind 'call'   one row per MODEL CALL:  step, try, round, cost, tokens, time, stop reason, thinking asked and status
//   kind 'tool'   one row per TOOL CALL:   step, try, round, tool, path, the guard's decision (allow / deny + rule / no check)
//   kind 'try-start' one row per model-step TRY, written when it begins: step, try, at (M20 am1 item 8; report-only, the Run tab's NOW row reads it; no check, cost or count reads it)
//   kind 'checks' one row per TRY that ran checks: each check numbered, ✓/✗, its result, where it comes from, and the output it judged
// Never saved: what the model said, what was in any file (a tool row names a path, never its content). Every string is scrubbed with the
// ONE secret inventory (`redactSecrets`, src/redact.js) before the row is written. The model can never read this file: the step's
// bareguard Gate denies it (src/primitives.js) and a grep over the run folder drops its hits.
// Rounds count from 1 in EACH STEP (they keep counting across that step's tries); `nextRound` reads the count off the diary.
//
// borrowed-from: bareloop src/planrun.js@fd78723 (the gate audit sidecar + fs.deny of its path; the per-round rows emitted from the onLlmResult wrapper)
import { join } from 'node:path';
import { readdirInside } from './inside.js';
import { appendRow } from './jsonl-append.js';
import { readLines } from './books.js';
import { redactSecrets } from './redact.js';
import {
  RUN_JOB_DIR, AUDIT_FILE, STATE_ENTRIES, RUN_FILE, LINE_CHECKS_FILE, LOG_FILE, RUN_PLAN_MARKER, VALUES_ENTRIES, ASK_ENTRIES, ANSWER_ENTRIES, HALT_ENTRIES, REOPEN_ENTRIES,
  TRIGGER_RECORD_FILE, PIDS_FILE, SPEND_FILE, SETUP_FILE, LEARNINGS_FILE, ASKS_DIR, DIARY_FILE,
} from './runnames.js';

/** M21 am13 item 4: the run folder's own entries a step's read and grep tools never reach, the one list (copied from bareloop v0.65.0 src/planrun.js:2552-2560, `fs.deny` of its audit, book stores and state file).
 *  M21 am13a item 3: every name is an import of src/runnames.js (the one file that spells them), none is spelled here.
 *  Names at the run folder's top level; `*` matches any run of characters (bareguard's `fs.deny` takes whole paths and folders, no globs, so a `*` name is expanded against the folder at gate-build time). */
export const DENIED_RUN_ENTRIES = Object.freeze([
  RUN_JOB_DIR, AUDIT_FILE, STATE_ENTRIES, RUN_FILE, LINE_CHECKS_FILE, LOG_FILE, RUN_PLAN_MARKER, VALUES_ENTRIES, ASK_ENTRIES, ANSWER_ENTRIES, HALT_ENTRIES, REOPEN_ENTRIES,
  TRIGGER_RECORD_FILE, PIDS_FILE, SPEND_FILE, SETUP_FILE, LEARNINGS_FILE, ASKS_DIR, DIARY_FILE,
]);

/** Does `name` match `pattern`, where each `*` stands for any run of characters (nothing else is special)? @param {string} pattern @param {string} name @returns {boolean} */
const matchesEntry = (pattern, name) => {
  const [first, ...rest] = pattern.split('*');
  if (!rest.length) return name === pattern;
  const last = /** @type {string} */ (rest.pop());
  if (name.length < first.length + last.length || !name.startsWith(first) || !name.endsWith(last)) return false;
  let at = first.length;
  const end = name.length - last.length;
  for (const mid of rest) {
    const i = name.indexOf(mid, at);
    if (i < 0 || i + mid.length > end) return false;
    at = i + mid.length;
  }
  return true;
};

/** Is this top-level run-folder entry name one a step may not reach? @param {string} name @returns {boolean} */
export const isDeniedRunEntry = (name) => DENIED_RUN_ENTRIES.some((p) => matchesEntry(p, name));

/** The absolute paths to hand a step's `fs.deny`: every plain name always (a file made later is still denied), every `*` name as the entries now in the folder. @param {string} runDir @returns {string[]} */
export function deniedRunPaths(runDir) {
  const names = new Set(DENIED_RUN_ENTRIES.filter((n) => !n.includes('*')));
  for (const name of readdirInside(runDir, '')) if (isDeniedRunEntry(name)) names.add(name);
  return [...names].map((n) => join(runDir, n));
}

/** @typedef {'call'|'tool'|'checks'|'try-start'} DiaryKind */

/** A copy of a JSON value with every string scrubbed. @param {any} v @returns {any} */
function scrub(v) {
  if (typeof v === 'string') return redactSecrets(v);
  if (Array.isArray(v)) return v.map(scrub);
  if (v !== null && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x)]));
  return v;
}

/** The ONE writer of a diary row. @param {string} runDir @param {DiaryKind} kind @param {Record<string, any>} row */
function write(runDir, kind, row) { appendRow(join(runDir, DIARY_FILE), scrub({ kind, ...row })); }

/** @param {string} runDir @param {{step:string|null, try:number|null, round:number, at:string, model:string|null, costUsd:number|null, tokens:{in:number,out:number,cache:number}|null, ms:number|null, stopReason:string|null, thinking:{asked:string|null,status:string|null}}} row */
export const appendCall = (runDir, row) => write(runDir, 'call', row);
/** @param {string} runDir @param {{step:string|null, try:number|null, round:number, at:string, tool:string, path:string|null, decision:'allow'|'deny'|'no check', rule:string|null}} row */
export const appendTool = (runDir, row) => write(runDir, 'tool', row);
/** @param {string} runDir @param {{step:string|null, try:number, at:string, lastRound:number, checks:Array<{n:number, text:string, ok:boolean, result:string|null, source:string}>, output:{file:string, bytes:number, sha256:string}|null}} row */
export const appendChecks = (runDir, row) => write(runDir, 'checks', row);

/** @param {string} runDir @param {{step:string|null, try:number, at:string}} row */
export const appendTryStart = (runDir, row) => write(runDir, 'try-start', row);

/** The rows of one kind, in the order they were written; a torn or unparseable line is skipped (the writer's fresh-line rule is its other half). @param {string} runDir @param {DiaryKind} kind @returns {any[]} */
const readKind = (runDir, kind) => readLines(runDir, DIARY_FILE).filter((r) => r.kind === kind);
/** @param {string} runDir @returns {any[]} */
export const readCalls = (runDir) => readKind(runDir, 'call');
/** @param {string} runDir @returns {any[]} */
export const readTools = (runDir) => readKind(runDir, 'tool');
/** @param {string} runDir @returns {any[]} */
export const readChecks = (runDir) => readKind(runDir, 'checks');

/** @param {string} runDir @returns {any[]} */
export const readTryStarts = (runDir) => readKind(runDir, 'try-start');

/** The round number of this step's next model call: one more than the highest round it has in the diary, so it counts on across tries and across resumes.
 *  Read off the file each time (the diary is the one record), never a copy held in memory. @param {string} runDir @param {string|null} step */
export const nextRound = (runDir, step) => readCalls(runDir).filter((r) => r.step === step).reduce((m, r) => Math.max(m, r.round), 0) + 1;

/**
 * M20 am3g item 23: the ONE rule for a step's newest-try checks, over the run's `checks` rows (`readChecks`): a row of this step with a whole-number `try` and a `checks` list;
 * the highest `try`, a tie going to the later row; the row, or null when the step has none. The Audit, the Result tab and the ticket grid ask it and keep their own words
 * and tags; the Audit card's "checks on the last try" count asks it too (its per-try fold is another question).
 * @param {any[]|null|undefined} diary @param {unknown} stepId @returns {any|null}
 */
export function newestChecksOf(diary, stepId) {
  let newest = null;
  for (const r of diary ?? []) {
    if (!r || r.step !== stepId || !Number.isInteger(r.try) || !Array.isArray(r.checks)) continue;
    if (newest === null || r.try >= newest.try) newest = r;
  }
  return newest;
}
