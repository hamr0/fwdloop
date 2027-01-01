// M4a piece 2 (docs/wiki/the-module-ladder.md, "M4a — read-only panel —
// SIGNED", scope item 2): the panel's data layer. Every function here is a
// pure reader — it takes `--root` plus a flow/run identity, reads fwdloop's
// own books through the readers `src/` already owns (`readFlow`, `readAudit`,
// `readHistory`, `readAsk`, `readRunState`, `readLog`, `readSpendRows`,
// `readAskEvidence`, `loadCatalogue`), and returns plain JSON-able data. No
// function here ever writes anything, and none reaches into `process.env`
// for a key/secret.
//
// Field derivations (the glyph rules, the cost-floor display) are ported
// from the M4a POC (poc/m4/panel-data.mjs, proven at F47 to hit the POC bar:
// 114 FILLED, 11 EMPTY-WITH-WHY, 0 GAP across every real run on disk) —
// never re-derived ad hoc, and the POC itself is never shipped (project
// rule: "never ship the POC" — this is the clean rebuild in `src/`).
//
// PATH SAFETY: every flow name is checked with `checkFlowName` and every
// runId is resolved with `resolveRunDir` (both `src/flow.js`) before this
// module touches a filesystem path for it — `src/panel/server.js` checks the
// same things at the route level, but this module refuses on its own too
// (negative scenario v: nothing outside `--root` is ever read).

import { LOOK, ncRowsOf } from '../checklook.js';
import {
  existsSync, realpathSync,
} from 'node:fs';
// fwd: sha256Hex from src/sha256.js (M21 item 12)
import { sha256Hex } from '../sha256.js';
import { durationText, reopenWaitText, plainWaitText, capText } from '../timewords.js';
import {
  COST_UNKNOWN, costText, NO_ROUND_PRICED, NO_PRICED_SPEND, ANSWER_UNREADABLE, OLD_LOCK_SAY, QUESTION_NOT_KEPT, DRAFT_NOT_KEPT, OLD_ASK_WHY, ASK_STEP_UNKNOWN_WHY, joinReds,
  NOT_RECORDED, TIME_NOT_RECORDED, RUN_PROCESS_GONE, RUN_PARKED_UNKNOWN, RUN_UNKNOWN_OLD, RUN_FRESH_NO_PROCESS, RUN_START_NOT_RECORDED, noEndingYetText, MODEL_NOT_YET, MODEL_NEVER_RECORDED,
  NO_ATTEMPT_YET, SIGNATURE_INCOMPLETE, jobUnreadableText, JOB_PLAN_NO_STEPS,
  RESUME_REASON_UNKNOWN, WAITING_LABEL, STUCK_LABEL, STUCK_LOCK_LABEL, BROKEN_ANSWER_WHY, CRASHED_LABEL, JOB_EDITED_LINE, RUNNING_WHY, LATE_ANSWER_WHY, NO_ANSWER_WHY, ANSWER_PICKING_UP_LABEL,
  ANSWER_SAVED_STOPPED_LABEL, RESUME_TOOK_OVER_LABEL, stoppedAtAskResumeText, STOPPED_AFTER_STEP_LABEL, capHaltResumeLabel, RERUN_STOPPED_LABEL, ASK_EXPIRED_LABEL, failedOutcomeLabel,
  ASK_EXPIRED_NOT_RESUMED_LABEL, ANSWERED_NOT_RESUMED_LABEL, NOT_READ_CANNOT_RESUME, resumeToGoOnText, FLOW_NO_RUNS_WHY, RUNNING_NO_SPEND_WHY, STOP_REASON_CLEAN, STOP_REASON_RERUN,
  waitingOnYouText, STOP_REASON_NOT_STOPPED, NO_HISTORY_ROW_WHY, copyMismatchText, RESULT_TAB_NOT_FOUND, unrecognisedAnswerText,
  STOPPED_BY_YOU_REASON, stopDividerText, moneyCapReachedReason, changedInputNoteText,
} from '../refusalwords.js';
import { plainPlanCheck, pickPlanRed } from '../plain-checks.js';
import { compareNatural } from '../natural.js';
import { join } from 'node:path';

import { readFlow, readPlan, readRunPlan, readRunJobCopy, listFlowNames, listRunIds, resolveRunDir, checkFlowName } from '../flow.js';
import { isInside, readFileInside, readdirInside, stampsInside } from '../inside.js';
import { runWorkMs } from '../worktime.js';
import { readAudit, readHistory, endRow, readPidRows, readSavedAnswer, processStarted, readRunState, readLog, readHaltRecord, readTriggerRecord, endingWord, auditSignWord, toneOf, isAskRow, isBlockedEnding, isGoodEnding, isWaitingEnding, isStopNote, isResumableEnding, redWhyOf, isDraftRowVerdict, auditRowTokens, auditRowAt, auditRowTools, INPUT_CHANGED_VERDICT } from '../books.js';
import {
  readAsk, stopPending,
} from '../runner.js';
import { readSpendRows } from '../provider.js';
import { applyRunValues, listRunValues, parseWaitMs, pickRunValues } from '../runvalues.js';
import { readSetup } from '../setup.js';
import { parseHintBlock } from '../learn.js';
import { checkedLines, notCheckedView, notCheckedLabelOf, listPartRows } from '../checked.js';
import { EVERY_STEP_TEXTS } from '../try-checks.js';
import { LABEL_PICKED, tagOf } from '../checkwords.js';
import { listLinesOf } from '../checklistsign.js';
import { auditChecksOf } from '../auditchecks.js';
import { panelQuestionText, decidedWords } from '../pageask.js';
import { csvRolesOf, askSheetCard } from '../sheetblock.js';
import { readSheetChecks } from '../sheet-record.js';
import {
  NO_COPY_SAY, catchUpWords, endedLineWords, endedWords, needsLeftWords, nextInWords, nextTimeWords, scheduleAuditWords, scheduleBlockWords, scheduleFieldWords, scheduledNextFor, scheduledWords, shortStamp, startedNothing, startedWords,
} from '../summary-words.js';
import { MAX_STRUCTURE_RETRIES } from '../drafter.js';
import { hasResultCards, checkTypeOf, buildResult, downloadOf, readCitedChecks } from './result.js';
import { ticketListOf, ticketScheduleOf } from './tickets.js';
import { buildJobGrid, runMoney } from './jobgrid.js';
import { readChecks, readTryStarts } from '../diary.js';
import { saidOfRows } from './trytext.js';
import { mmss, stepped, usdText } from '../draftspend.js';
import { readRerunWords, readRunInputs } from '../runfile.js';
import { changedInputLines } from '../changedinput.js';
import { lastRowNotesOfRun } from '../lastrow.js';
import { filterUnsure } from '../ticket-labels.js';
import { readSchedule } from '../schedule.js';
import { flowTypeOf } from '../declaration.js';
import { thinkingRuleWords, thinkingTryWords } from '../thinking.js';
import { readLearningsRecord } from '../flowmodel.js';
import { readRunThinking } from '../runfile.js';
import {
  isTryRow, loadDiaries, deriveFold, cardLine, summaryLines,
} from '../audit-fold.js';
import {
  runLiveness, booksFresh, readResumeLock, lockMayBeHeld,
} from '../liveness.js';
import {
  readAskEvidence, listArchivedAsks, normalizeDecision, DECISION_STATUS, decisionStatus, answerTiming, askDeadlineState,
} from '../ask.js';
import { consumedAnswerName, askIdOfConsumedName, SPEND_FILE, ASKS_DIR, RUN_JOB_DIR } from '../runnames.js';

/** `{ ok:false, red }` result shape every exported function here can return
 *  instead of throwing — the server maps this to a 4xx, never a crash.
 *  `why` is an optional machine reason the server can branch on (never matched from `red`).
 *  @param {string} red
 *  @param {'outside-root'} [why]
 *  @returns {{ok:false, red:string, why?:'outside-root'}} */
function refuse(red, why) {
  return why ? { ok: false, red, why } : { ok: false, red };
}

/**
 * Resolve `<root>/<flowName>` safely — `checkFlowName` first (never a raw
 * string joined into a path). `checkFlowName` rules out a flowName that
 * escapes `root` lexically (no `/`, `\`, `..`), but a flow directory named
 * by URL is not required to have come from `listFlowNames` first — a
 * request can name a flow directly. So if `<root>/<flowName>` actually
 * exists, it is re-checked with `realpathSync`: it must resolve inside the
 * real `root`, same class of hole `resolveRunDir` closes for a run dir one
 * level down (a symlinked flow directory would never show up in a
 * `listFlowNames` listing, since a symlink dirent never reports
 * `isDirectory()`, but a direct request naming it by its allow-list-legal
 * name must still be refused). A not-yet-existing flow directory has
 * nothing to realpath, so only the lexical result applies to it.
 * Returns the flow directory, or a refusal.
 * @param {string} root
 * @param {string} flowName
 * @returns {{ok:true, flowDir:string}|{ok:false, red:string, why?:'outside-root'}}
 */
export function resolveFlowDir(root, flowName) {
  const check = checkFlowName(flowName);
  if (!check.ok) return refuse(check.red);
  const flowDir = join(root, flowName);
  if (existsSync(flowDir)) {
    let realFlowDir;
    let realRoot;
    try {
      realFlowDir = realpathSync(flowDir);
      realRoot = realpathSync(root);
    } catch {
      return refuse(`flow: could not resolve "${flowName}"`);
    }
    if (!isInside(realFlowDir, realRoot)) {
      return refuse(`flow: "${flowName}" is a symlink that resolves outside root — refused`, 'outside-root');
    }
  }
  return { ok: true, flowDir };
}

/**
 * Resolve `<root>/<flowName>/runs/<runId>` safely — `resolveFlowDir` then
 * `resolveRunDir` (character allow-list plus a lexical-containment re-check,
 * same posture `src/flow.js` already applies everywhere else a runId
 * reaches a path). Neither check trusts the URL beyond what it verifies.
 * @param {string} root
 * @param {string} flowName
 * @param {string} runId
 * @returns {{ok:true, flowDir:string, runDir:string}|{ok:false, red:string}}
 */
function resolveRunPath(root, flowName, runId) {
  const flow = resolveFlowDir(root, flowName);
  if (!flow.ok) return flow;
  const run = resolveRunDir(flow.flowDir, runId);
  if (!run.ok) return run;
  return { ok: true, flowDir: flow.flowDir, runDir: run.runDir };
}

/**
 * A consumed-answer marker exists for THIS ask (`askId`) — `answerAsk`'s own write
 * (`src/ask.js`) renames to `answer.<askId>.consumed.json` on accept, and
 * `resumeRun` (`src/runner.js`) does the same when it consumes an in-place
 * `answer.json`. A directory-naming-convention check, not a "book" with its
 * own single-row shape, so it lives here rather than growing a one-off
 * reader in either writer's module. Per the signed rule (ladder M4a scope
 * item 4) it is per the OPEN ask's askId: after redo -> re-park the old
 * ask's marker stays on disk and must not answer the new ask. An ask with no
 * askId (pre-M3) can be paired with no marker: false.
 * @param {string} runDir
 * @param {string|null} askId the open ask's own askId
 * @returns {boolean}
 */
export function hasConsumedAnswer(runDir, askId) {
  if (!existsSync(runDir) || typeof askId !== 'string' || askId.length === 0) return false;
  // F48 round 3: `readdirInside` (`src/flow.js`) skips a symlinked entry
  // rather than reporting its name — a run dir cannot be made to show a
  // consumed answer that isn't really there by planting a symlink named to
  // match the pattern.
  const names = readdirInside(runDir, '.');
  return names.includes(consumedAnswerName(askId));
}

/**
 * M4b piece 2: a SAVED, not-yet-consumed answer, as the panel shows it: `readSavedAnswer` (src/books.js, the one reader) read for an answer that names an ask.
 * `null` when there is none or it is unreadable, unparseable or names no askId. `broken` is the reader's own field (M20 am3b item 1).
 * @param {string} runDir
 * @returns {{askId: string, decision: string|null, answeredAt: string|null, broken: boolean}|null}
 */
export function savedAnswerOf(runDir) {
  const r = readSavedAnswer(runDir);
  if (!r.ok || r.askId === null) return null;
  return { askId: r.askId, decision: r.decision === null ? null : normalizeDecision(r.decision), answeredAt: r.answeredAt, broken: r.broken };
}

/** What the `resume` field says when the panel has no attempt record for a run
 *  (it restarted since the answer was saved) — said so, never blank. */
export { RESUME_REASON_UNKNOWN };

/**
 * M4b amendment 1 scope 2: the ONE derivation of "answer saved, resume not
 * started" (now worded "your answer is saved; the run stopped before using it" — M4c-fix amendment 3 (c)).
 * From the books: an answer saved (`answer.json` present) and so unconsumed. From the panel's in-memory attempt record (`attempt`, may be
 * null): whether a resume is still being started, and the resume's own refusal.
 * `null` when there is nothing to say (no saved answer and no attempt).
 * M4c amendment 3: `ask` (the run's open `ask.json`, may be null; its `expiresAt` is the effective deadline). A saved
 * answer for that ask that was NOT saved in time, once the deadline has passed, is not a resumable answer: it reads
 * as none, so the ask is expired and offers the reopen (M4c-fix amendment 1 (b)). One with no readable time, before
 * the deadline, reads `broken` (amendment 1 (a)).
 * @param {{savedAnswer: {askId:string, decision:string|null, answeredAt?:string|null, broken?: boolean}|null, attempt: any, ask?: any, now?: () => number}} ctx
 * @returns {{state: 'starting'|'not-started'|'broken'|'took-over', askId: string|null, tries: number|null, maxTries: number|null, reason: string|null, label: string}|null}
 */
export function deriveResumeState({ savedAnswer: savedOnDisk, attempt, ask = null, now = Date.now }) {
  // An answer.json naming another ask than the open one is not this run's answer (answerAsk refuses to write one; a
  // hand-placed file can): the run reads as what it is, waiting at the open ask. Readers never move the file.
  const saved = savedOnDisk && ask && typeof ask.askId === 'string' && savedOnDisk.askId !== ask.askId ? null : savedOnDisk;
  const pastDeadline = !!(ask && saved && ask.askId === saved.askId && askDeadlineState(ask.expiresAt, now()) === 'past');
  if (saved && pastDeadline && answerTiming(saved.answeredAt, ask.expiresAt) !== 'on-time') return null;
  const tries = attempt ? attempt.tries : null;
  const maxTries = attempt ? attempt.maxTries : null;
  if (saved) {
    // M4c-fix amendment 1 (a): a saved answer with no readable time is broken — the resume would refuse it every
    // time. It is not stuck, not "answer saved": the doors come back with a note, and answering again sets it aside.
    if (saved.broken) {
      return {
        state: 'broken', askId: saved.askId, tries: null, maxTries: null, reason: BROKEN_ANSWER_WHY, label: BROKEN_LABEL,
      };
    }
    if (attempt && attempt.state === 'in-flight' && attempt.askId === saved.askId) {
      return {
        state: 'starting', askId: saved.askId, tries, maxTries, reason: null, label: ANSWER_PICKING_UP_LABEL,
      };
    }
    const mine = attempt && attempt.askId === saved.askId;
    return {
      state: 'not-started',
      askId: saved.askId,
      tries: mine ? tries : null,
      maxTries: mine ? maxTries : null,
      reason: mine && typeof attempt.refusal === 'string' && attempt.refusal.length > 0 ? attempt.refusal : RESUME_REASON_UNKNOWN,
      label: ANSWER_SAVED_STOPPED_LABEL,
    };
  }
  if (attempt) {
    return {
      state: 'took-over', askId: attempt.askId, tries, maxTries, reason: null, label: RESUME_TOOK_OVER_LABEL,
    };
  }
  return null;
}

/** M20 am8: the one question "is THIS ask's saved answer being picked up, or the run stopped before using it" (`resume` = `deriveResumeState`: starting or not-started, for this ask) @param {any} resume @param {unknown} askId @returns {boolean} */
export const answerPickedUp = (resume, askId) => resume != null && resume.askId === askId
  && (resume.state === 'starting' || resume.state === 'not-started');

export { WAITING_LABEL, STUCK_LABEL, STUCK_LOCK_LABEL, BROKEN_ANSWER_WHY, CRASHED_LABEL };
export const BROKEN_LABEL = ANSWER_UNREADABLE;

/**
 * M4c-fix amendment 2 (g): the ONE table from a sign to its bold word. Runs, the Inbox and the run header all show
 * the word this table gives (the server stamps it on every row; the page never invents one).
 * @type {Record<string, string>}
 */
export const SIGN_WORDS = {
  '[▶]': 'running', '[·]': 'waiting', '[II]': 'stuck', '[!]': endingWord('ask-expired') ?? '', '[?]': 'crashed', '[✓]': endingWord('complete') ?? '', '[✗]': endingWord('red') ?? '', '[■]': endingWord('stopped') ?? '', '[–]': endingWord('skipped') ?? '',
};

/**
 * The sign's word and the plain line after the dash. The existing plain line is kept as is; only a line that already
 * opens with the word ("stuck — …") or is the word itself ("passed") loses that repeat, so it is never said twice.
 * `noWord`: a run the human ended on purpose with rerun wears `[✗]` but is never called "failed" (M4b amendment 3),
 * so it shows its plain line alone.
 * @param {string} glyph a `computeGlyph` sign @param {string} label its plain line @param {boolean} [noWord] @param {{outcome: string|null|undefined}|null} [ending] the run's end row outcome
 * @returns {{word: string|null, line: string|null}}
 */
export function signParts(glyph, label, noWord = false, ending = null) {
  // M20 am1 items 1 and 9: a run that has ended reads the word of its ENDING (the one table, src/books.js); a sign alone gives the word for the rest
  const word = noWord ? null : ((ending && ending.outcome ? endingWord(ending.outcome) : null) ?? SIGN_WORDS[glyph] ?? null);
  if (word === null) return { word: null, line: label ?? null };
  if (typeof label !== 'string' || label === word) return { word, line: null };
  if (label.startsWith(`${word} — `)) return { word, line: label.slice(word.length + 3) };
  // amendment 16 I4: the signed words `stopped at the ask of step N` are drawn whole, never as a bold "stopped" + dash + the rest
  if (STOPPED_AT_ASK_START_RE.test(label)) return { word: null, line: label };
  return { word, line: label };
}

/**
 * M21 am9 item 1 / am9a item 3b: the ONE owner of a step's sign, word and tone (a step group, a step-map box, a Run tab step card and the Audit group header all read it).
 * `state` is `deriveStepGroupState`'s (null = no group = no row yet = not started). Words: `[✓] passed` `[✗] failed` `[·] waiting` `[■] stopped` `[■] capped` (sign + word), `not started` (no sign),
 * the server's own `stateText` for `noted` (no sign), any other state as itself (no sign).
 * @param {string|null} state @param {string|null} [stateText] @returns {{sign: string|null, word: string, tone: string}}
 */
export function stepSignWord(state, stateText = null) {
  const tone = toneOf('state', state);
  if (state === null || state === 'pending') return { sign: null, word: 'not started', tone };
  if (state === 'noted') return { sign: null, word: stateText || state, tone };
  const sign = STEP_SIGN[state] ?? null;
  if (sign === null) return { sign: null, word: state, tone };
  // a capped step's state value IS the table's word for a cap-halt (`deriveStepGroupState`), so it is its own word; every other state reads its sign's word
  return { sign, word: state === endingWord('cap-halt') ? state : (SIGN_WORDS[sign] ?? state), tone };
}
const STEP_SIGN = Object.freeze(/** @type {Record<string, string>} */ ({ done: '[✓]', stopped: '[✗]', waiting: '[·]', 'user-stopped': '[■]', [endingWord('cap-halt') ?? '']: '[■]' }));

/**
 * M21 am9 item 1 (SC7): the draft's sign, word and tone, ONE rule for the card, the Audit header and the Run tab map box: a sign row (`ended` `done`) reads `[✓] passed`, a record without one reads `not signed`; no record: all null
 * @param {boolean} present @param {string|null|undefined} ended @returns {{sign: string|null, word: string|null, tone: string|null}}
 */
export function draftSignWord(present, ended) {
  if (!present) return { sign: null, word: null, tone: null };
  return ended === 'done' ? stepSignWord('done') : { sign: null, word: 'not signed', tone: toneOf('state', 'pending') };
}

/** M21 am9 item 1 (SC6): the ONE decider of a finished run, by its sign: [✓], [✗] or [■] @param {string} glyph @returns {boolean} */
export const finishedGlyph = (glyph) => glyph === '[✓]' || glyph === '[✗]' || glyph === '[■]';

/** M21 am9 item 1 (OW1): a passed run's row reads `goal met` when its own line has nothing to add; the page prints `line` @param {string} glyph @param {{word: string|null, line: string|null}} parts */
export function goalMet(glyph, parts) {
  return parts.word === 'passed' && glyph === '[✓]' && !parts.line ? { ...parts, line: 'goal met' } : parts;
}

/** The sign an Inbox row wears (null for a past answer, which shows its status word instead). */
function stopGlyph(r) {
  if (r.working) return '[▶]';
  if (r.stuck) return '[II]';
  if (r.waiting || r.resume) return '[·]';
  return null;
}

/** The typed reasons a stuck run can have. `retry`: nothing is wrong that the books name, so trying again is the
 *  action. `lock-no-holder`: the resume lock has no recorded holder, so trying again can never work. */
export const STUCK_REASONS = {
  retry: { label: STUCK_LABEL, why: null },
  'lock-no-holder': { label: STUCK_LOCK_LABEL, why: OLD_LOCK_SAY },
};

/**
 * The ONE decision "is this run stuck, why, and what does it say" (M4c amendment 2 (a), amendment 3 (e), M4c-fix 15,
 * 16). The answer is saved and not yet taken (`resume.state === 'not-started'`: `answer.json` is on disk; the
 * panel's transient 'starting' and the `late` state are not stuck) and nothing is carrying the run on: the newest
 * pid row's process is not alive AND the resume lock is not held by a live process, nor by one whose liveness
 * cannot be told (`unknown`: never called stuck). The reason is typed, derived from the lock file and the saved
 * answer themselves — never from a refusal string, so it is the same after a panel restart. Everything that shows
 * "stuck" (computeGlyph, the Inbox, Runs, the Ask tab) reads this.
 * @param {{resume?: any, liveness?: 'running'|'gone'|'unknown', lock?: string}} ctx
 * @returns {{stuck: false, reason: null, label: null, why: null}|{stuck: true, reason: 'retry'|'lock-no-holder', label: string, why: string|null}}
 */
export function stuckState({ resume, liveness, lock }) {
  if (!resume || resume.state !== 'not-started' || liveness === 'running' || lockMayBeHeld(lock)) {
    return {
      stuck: false, reason: null, label: null, why: null,
    };
  }
  // The runner takes the lock before it reads the answer, so a lock problem is what it would refuse on first.
  const reason = lock === 'empty' ? 'lock-no-holder' : 'retry';
  return { stuck: true, reason, ...STUCK_REASONS[reason] };
}

/** @param {{resume?: any, liveness?: 'running'|'gone'|'unknown', lock?: string}} ctx @returns {boolean} */
export function isStuck(ctx) {
  return stuckState(ctx).stuck;
}

/**
 * The ONE filesystem read behind "stuck": the newest pid row's liveness and the resume lock, read together once.
 * @param {string} runDir
 * @returns {{liveness: 'running'|'gone'|'unknown', lock: 'none'|'live'|'dead'|'unknown'|'empty', lockPath: string}}
 */
function readStuckInputs(runDir) {
  const lock = readResumeLock(runDir);
  return { liveness: runLiveness(runDir), lock: lock.state, lockPath: lock.path };
}

/**
 * Read a run's stuck state: the inputs once, then `stuckState`. Used by the Ask tab and the Inbox; the run
 * list's own read is `loadRunContext` (the same `readStuckInputs`).
 * @param {string} runDir @param {any} resume the run's `deriveResumeState`
 */
function runStuck(runDir, resume) {
  const inputs = readStuckInputs(runDir);
  return { ...inputs, ...stuckState({ resume, ...inputs }) };
}

/**
 * M4c item 1: does this sign pulse? Only `[▶]` running and `[·]` WAITING ON YOU
 * do, and `[II]` stuck (M4c amendment 2: it is not a final state). The other
 * `[·]` states (answered not resumed, resume starting) are not waiting on the
 * human, so they stay still. The one place that decides.
 * @param {{glyph: string, label: string}} g a `computeGlyph` result
 * @returns {boolean}
 */
export function glyphPulses(g) {
  return g.glyph === '[▶]' || g.glyph === '[II]' || (g.glyph === '[·]' && g.label === WAITING_LABEL);
}

/**
 * The glyph + human-words label for one run — ported verbatim (in spirit,
 * from real derivation, not a shortcut) from `poc/m4/panel-data.mjs`'s
 * `computeGlyph`, the derivation the M4a POC proved against every real run
 * on disk. Ladder wording (M4a scope item 4):
 *  - `[✓]` passed — a history row with `outcome:'complete'`.
 *  - `[■]` stopped (M4e amendment 4) — a history row `stopped`, or `cap-halt` with a halt record to continue from.
 *  - `[✗]` failed — a history row with any other outcome (never `[?]`).
 *  - `[·]` waiting on you — parked (`ask.json` present), no consumed answer,
 *    NOT past its own `expiresAt`.
 *  - `[!]` ask expired, not resumed yet — parked, no consumed answer, but
 *    its own `expiresAt` is already past (hamr's 2026-09-27 browser-walk bug
 *    #3: the runs list/header glyph disagreed with the Inbox, which already
 *    reports `expired` correctly off the exact same `askJson.expiresAt` —
 *    `[!]` is not in the ladder's signed M4a vocabulary; picked here as an
 *    honest fourth state, distinct from every signed glyph, pending a
 *    ruling — see the report). Never `[·]` waiting (nobody can still answer
 *    it in time), never `[✗]` (the run itself never failed a check), never
 *    `[?]` (the books DO know what happened here).
 *  - `[·]` answered, not resumed yet — parked, a consumed answer exists, but
 *    no history row yet (resume hasn't finished) — always in words, never
 *    the same line as "waiting on you", never `[?]`.
 *  - `[?]` died / unknown — no history row, no open ask, and either the
 *    pid row's process is gone (M4c), or there is no pid row / no /proc and
 *    the books are older than 10 minutes. Never guessed into `[✗]` or `[✓]`.
 *  - `[·]` your answer is saved; the run stopped before using it / starting (M4b amendment 1) —
 *    `answer.json` still on disk (`resume` = `deriveResumeState`): never
 *    "waiting on you" (the human already answered) and never a success.
 *  - `[▶]` running (M4c) — no end row, no open unanswered ask, and either the
 *    newest pid row's process is alive and is fwdloop (`liveness`, src/liveness.js)
 *    or (`liveness` unknown) the run's books changed in the last 10 minutes
 *    (`booksFresh`). A gone process is `[?]`. Absent `liveness`/`booksFresh`
 *    (a direct caller) reads as unknown / not fresh.
 *  - `[II]` stuck (M4c amendment 2, `isStuck`) — the answer is saved, not taken,
 *    and no live process (pid row or resume lock holder) carries the run on.
 *    A saved answer with a live process is `[▶]` working on your answer.
 *  - `[▶]` starting (live-walk fix) — no end row, no open ask, no pid row yet, and the starter reads this run's start folder as phase `starting` (`ctx.starting`).
 *  - `[?]` crashed after taking your answer (amendment 2 (f)) — the answer was
 *    consumed, the process is gone, no end row: cannot be carried on.
 * @param {{historyRow: any, askJson: any, consumedAnswerExists: boolean, hasStateJson: boolean, resume?: any, liveness?: 'running'|'gone'|'unknown', booksFresh?: boolean, lock?: string, resumable?: boolean, stoppedAtAsk?: string|null, jobEdited?: boolean, starting?: boolean, now?: () => number}} ctx
 * @returns {{glyph: '[✓]'|'[✗]'|'[·]'|'[!]'|'[▶]'|'[?]'|'[II]'|'[■]'|'[–]', label: string}}
 */
export function computeGlyph({
  historyRow, askJson, consumedAnswerExists, hasStateJson, resume, liveness, booksFresh, lock, resumable, stoppedAtAsk, jobEdited, starting, now = Date.now,
}) {
  if (historyRow) {
    if (historyRow.outcome === 'complete') return { glyph: '[✓]', label: 'passed' };
    // M12 piece 3 (item 9): a ticket the signed labels do not match, or a closed one: grey, never failed
    if (historyRow.outcome === 'skipped') return { glyph: '[–]', label: typeof historyRow.skipReason === 'string' && historyRow.skipReason !== '' ? `skipped — ${historyRow.skipReason}` : 'skipped' };
    // M6 amendment 4: a stopped (or cap-halted) run whose job was edited and signed since cannot be resumed; the words say so.
    if (jobEdited === true && isResumableEnding(historyRow.outcome)) return { glyph: '[■]', label: JOB_EDITED_LINE };
    // M4e amendment 4 item 4: a run the human stopped, or one that hit its money cap and can be continued, is `[■]` stopped — never "failed".
    if (historyRow.outcome === 'stopped') {
      return { glyph: '[■]', label: stoppedAtAsk ? stoppedAtAskResumeText(stoppedAtAsk, STOPPED_AT_ASK_START_RE.test(stoppedAtAsk)) : STOPPED_AFTER_STEP_LABEL };
    }
    // M20 am9 item 2: every cap reads `[■] capped`; one that can be continued says why and what to do. One that cannot (M20 am1 item 9) is never "failed (cap-halt)"
    if (historyRow.outcome === 'cap-halt' && resumable) return { glyph: '[■]', label: capHaltResumeLabel(endingWord('cap-halt')) };
    if (historyRow.outcome === 'cap-halt') return { glyph: '[■]', label: endingWord('cap-halt') ?? '' };
    // M4b amendment 3: a run the human ended on purpose with rerun is not a failure.
    if (historyRow.outcome === 'rerun') return { glyph: '[✗]', label: RERUN_STOPPED_LABEL };
    // M4c-fix amendment 1 (c): a run ended because its ask expired is `[!]` expired, never failed (it spent nothing more).
    if (historyRow.outcome === 'ask-expired') return { glyph: '[!]', label: ASK_EXPIRED_LABEL };
    return { glyph: '[✗]', label: failedOutcomeLabel(historyRow.outcome) };
  }
  if (askJson && resume && resume.state === 'starting') {
    return { glyph: '[·]', label: resume.label };
  }
  if (askJson && resume && resume.state === 'not-started') {
    const stuck = stuckState({ resume, liveness, lock });
    if (stuck.stuck) return { glyph: '[II]', label: stuck.label };
    return { glyph: '[▶]', label: 'working on your answer' };
  }
  // No history row. A park never writes one, and a consumed answer file
  // stays on disk until resume writes its own history row — "no history
  // row" alone never means died.
  if (askJson && !consumedAnswerExists) {
    if (askDeadlineState(askJson.expiresAt, now()) === 'past') {
      return { glyph: '[!]', label: ASK_EXPIRED_NOT_RESUMED_LABEL };
    }
    return { glyph: '[·]', label: WAITING_LABEL };
  }
  if (askJson && consumedAnswerExists) {
    // M4c: the answer was consumed — a resume process took it. Alive = working on it.
    if (liveness === 'running') return { glyph: '[▶]', label: 'working on your answer' };
    if (liveness === 'gone') return { glyph: '[?]', label: CRASHED_LABEL };
    return { glyph: '[·]', label: ANSWERED_NOT_RESUMED_LABEL };
  }
  // M4c: no end row, no open ask — is a process still working? Pid row first
  // (`liveness`, src/liveness.js); with no row or no /proc (`unknown`), the
  // 10-minute books rule. Never `[▶]` off a parked ask (branches above).
  if (liveness === 'running') return { glyph: '[▶]', label: 'running' };
  // The starter's own word (`startingFor`): the start folder is alive and the run has no pid row yet — not a crash.
  if (starting === true && liveness !== 'gone') return { glyph: '[▶]', label: 'starting' };
  if (liveness === 'gone') return { glyph: '[?]', label: RUN_PROCESS_GONE };
  if (booksFresh) return { glyph: '[▶]', label: RUN_FRESH_NO_PROCESS };
  if (hasStateJson && !askJson) {
    return { glyph: '[?]', label: RUN_PARKED_UNKNOWN };
  }
  return { glyph: '[?]', label: RUN_UNKNOWN_OLD };
}

/** A cap in an Audit row: a typed or signed number reads with its two decimals (`$5.00`), anything else as typed. @param {unknown} x */
const capCell = (x) => (x !== '' && x !== null && Number.isFinite(Number(x)) ? usdText(Number(x)) : `$${x ?? '?'}`);

/**
 * "$X.XXXX" or, when the book itself says the number is a floor
 * (`spendComplete:false`), "at least $X.XXXX" — never a bare total presented
 * as complete when it isn't (negative scenario iv), and never `$0` standing
 * in for a missing/unknown number (project rule).
 * @param {number|null|undefined} spentUsd
 * @param {boolean|undefined} spendComplete
 * @returns {{ok:true, display:string}|{ok:false, why:string}}
 */
export function costDisplay(spentUsd, spendComplete) {
  if (typeof spentUsd !== 'number') {
    return { ok: false, why: COST_UNKNOWN };
  }
  return { ok: true, display: costText(spentUsd, spendComplete) };
}

/**
 * A run's spend in the Runs list and the Run tab's words (four decimals even for an exact zero; the ticket grid writes a bare zero, src/panel/jobgrid.js `moneyWords`, on the guard's
 * allow-list). The NUMBER is `runMoney`'s (M20 am3g item 24): the history row's total, else the priced spend rows as an "at least" floor (used ONLY when there is no history
 * row yet), else null (never `$0` for unknown). A history row whose total is not a number gives null, never the rows' floor.
 * @param {any} historyRow @param {any[]} spendRows @returns {string|null}
 */
function runSpendDisplay(historyRow, spendRows) {
  const m = runMoney(historyRow ?? null, historyRow ? [] : spendRows);
  const cd = m.usd === null ? null : costDisplay(m.usd, m.complete);
  return cd !== null && cd.ok ? cd.display : null;
}

/**
 * The model this run's own book rows actually name — hamr's review #1/#7:
 * no `declaration.json`/`signature.json` field records a model at all (the
 * flow's steps carry primitives and a close class, never a model choice),
 * so `audit.jsonl`'s own per-attempt `model` field (`src/books.js`'s
 * `appendAudit` row shape) is the ONLY book that can answer "what model did
 * this run use" — never invented, never defaulted to a catalogue/provider
 * default the run may not have actually hit. Reads book order BACKWARDS and
 * returns the LAST row that names a model (the most recent attempt's own
 * choice), so a run that changed model slot mid-run (would show as a
 * `modelMatch:"substituted"` row) still reports what actually ran last,
 * never a stale first-attempt value. `null` (never a guess) when no row in
 * this run ever named one (e.g. every step is `hitl`, no model step ran).
 * No provider/API-kind field exists in ANY book (`src/provider.js`'s
 * a provider row maps to a model, but nothing writes which
 * row served a given run back to `audit.jsonl`/`spend.jsonl`) — provider is
 * never shown alongside it (hamr's own instruction: "if the provider isn't
 * in any book, show model only").
 * @param {any[]} auditRows
 * @returns {string|null}
 */
export function deriveRunModel(auditRows) {
  for (let i = auditRows.length - 1; i >= 0; i -= 1) {
    const m = auditRows[i]?.model;
    if (typeof m === 'string' && m.length > 0) return m;
  }
  return null;
}

/**
 * The Audit tab's "Action" column (hamr's review #6, tightened by hamr's
 * 2026-09-27 live check): exactly three words, derived STRICTLY from a
 * row's own fields — never the step name/id, never a model name, never
 * "unknown action":
 *  - "model call" — a row with a non-empty `model` field (the model itself
 *    still shows in the Cost/Verdict area elsewhere; this column names only
 *    the KIND of action).
 *  - "human" — an ask-slot row: `src/runner.js`'s `runAskSlot` is the ONLY
 *    place that ever passes a third argument (`unjudgedCount`) into
 *    `recordAudit`, so `Object.prototype.hasOwnProperty.call(row,
 *    'unjudgedCount')` is true for exactly that step's own rows (paused,
 *    and the human's own accept/redo/rerun/refused answers) and false for
 *    every other row shape in the book — a real, always-present marker
 *    (`unjudgedCount` is a number, 0 included, never omitted on an ask row),
 *    never the step's close class (a NON-ask hitl step, e.g. a plain write
 *    step, is ALSO `class:'hitl'` — that was the exact bug this replaces:
 *    class alone can't tell "the ask" apart from "any other hitl step").
 *  - "no model call" — everything else: a mechanical green/not-done/red
 *    close, a cap-halt, a send confirmation, a non-ask hitl pass-through
 *    (e.g. a write step) — no model ran and no human answered THIS row.
 * @param {any} row one `audit.jsonl` row
 * @returns {'model call'|'human'|'no model call'}
 */
export function deriveAuditAction(row) {
  if (isAskRow(row)) return 'human';
  if (typeof row?.model === 'string' && row.model.length > 0) return 'model call';
  return 'no model call';
}

/**
 * The Audit tab's Cost cell token phrase (hamr's 2026-09-27 review item c):
 * a per-ROW token total, read through `auditRowTokens` (`src/books.js`) so
 * this module never re-derives "was this row written before M4a-2" itself.
 * Three honest outcomes, never folded into one another:
 *  - `{kind:'total', total}` — a real (post-M4a-2) model-call row: `total`
 *    sums ALL three fields the row's own `tokens` object carries
 *    (`inputTokens + outputTokens + cacheReadTokens`) — every token this
 *    row's call actually touched, cache-read included (labelled plainly as
 *    "N tokens", never split out here; a cache-read token is still a token
 *    the call processed, so folding it into the total is the honest sum,
 *    not a hidden discount).
 *  - `{kind:'not-recorded'}` — a row written before Amendment M4a-2 (no
 *    `tokens` key at all) — shown as "tokens not recorded", never a 0 or a
 *    blank.
 *  - `{kind:'no-model'}` — a post-M4a-2 row that genuinely carries no model
 *    call (`tokens:null`, `model:null` — an ask/hitl row) — the tokens
 *    phrase is omitted entirely rather than shown as "0 tokens" or "not
 *    recorded" (there was never anything to record).
 * @param {any} row one `audit.jsonl` row
 * @returns {{kind:'total', total:number}|{kind:'not-recorded'}|{kind:'no-model'}}
 */
export function deriveAuditTokensDisplay(row) {
  const result = auditRowTokens(row);
  if (result.tokens === null) {
    return result.why ? { kind: 'not-recorded' } : { kind: 'no-model' };
  }
  const { inputTokens, outputTokens, cacheReadTokens } = result.tokens;
  return { kind: 'total', total: inputTokens + outputTokens + cacheReadTokens };
}

/**
 * hamr's request (Amendment M4a-3): the Audit tab's Action cell gets a
 * one-line tool tally appended for a MODEL-call row whose own `tools` was
 * actually recorded (Amendment M4a-3) — `", read 3, write 1"` — read
 * straight through `auditRowTools` (`src/books.js`), never re-derived. Three
 * honest outcomes, matching `deriveAuditTokensDisplay`'s own shape exactly:
 * `null` for a non-model row (nothing to append — a human/no-model-call row
 * never claims a tool tally), `null` for a pre-M4a-3 model row (`why` set —
 * appending nothing beats guessing a tally that was never recorded), and a
 * real phrase, sorted by count desc then name, for a model row that DOES
 * carry `tools` (including `{}` — zero tool calls that round — which still
 * returns `null`: there is nothing to list, so nothing is appended).
 * @param {any} row one `audit.jsonl` row
 * @returns {string|null}
 */
export function deriveAuditToolsPhrase(row) {
  if (!(typeof row?.model === 'string' && row.model.length > 0)) return null;
  const { tools, why } = auditRowTools(row);
  if (why || !tools) return null;
  const entries = Object.entries(tools).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (entries.length === 0) return null;
  return entries.map(([name, count]) => `${name} ${count}`).join(', ');
}

/**
 * Amendment M4a-3's own step-level tool tally, the same honesty rules
 * `deriveAuditGroups` already applies to `tokensTotal`: sums `auditRowTools`
 * over every row in one step's own group. `toolsTotal` is `null` (never a
 * guessed `{}`) when the step made no model call at all (nothing to sum) OR
 * when ANY model-call row in the step predates Amendment M4a-3 (`why` set on
 * that row) — a partial sum is never shown as if it were the whole step's
 * total, mirroring the tokens rule exactly. `ungranted` unions every row's
 * own `ungranted` list (deduped, insertion order) regardless of whether the
 * total itself could be summed — an ungranted call is never hidden just
 * because an earlier row in the same step predates M4a-3.
 * @param {any[]} rows one step's own audit rows (book order)
 * @returns {{toolsTotal: Record<string, number>|null, toolsWhy: string|null, ungranted: string[]}}
 */
function summarizeStepTools(rows) {
  let sawModelRow = false;
  let anyNotRecorded = false;
  const totals = {};
  const ungrantedSeen = [];
  const ungrantedSet = new Set();
  for (const r of rows) {
    const hasModel = typeof r.model === 'string' && r.model.length > 0;
    const { tools, ungranted, why } = auditRowTools(r);
    for (const u of ungranted) {
      if (!ungrantedSet.has(u)) { ungrantedSet.add(u); ungrantedSeen.push(u); }
    }
    if (!hasModel) continue;
    sawModelRow = true;
    if (why) { anyNotRecorded = true; continue; }
    if (tools) {
      for (const [name, count] of Object.entries(tools)) totals[name] = (totals[name] ?? 0) + count;
    }
  }
  if (!sawModelRow) return { toolsTotal: null, toolsWhy: null, ungranted: ungrantedSeen };
  if (anyNotRecorded) {
    return { toolsTotal: null, toolsWhy: NOT_RECORDED, ungranted: ungrantedSeen };
  }
  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { toolsTotal: Object.fromEntries(sorted), toolsWhy: null, ungranted: ungrantedSeen };
}

/**
 * The Audit tab's new Time column (hamr's 2026-09-27 review item d): this
 * row's own `why` when `at` predates Amendment M4a-2, else `null` (the row
 * DOES carry a real `at` — the client formats it with `readableDateTime`,
 * the same local-time formatter every other timestamp on this page already
 * uses; formatting to the viewer's own locale belongs in the browser, not
 * here). Read through `auditRowAt` (`src/books.js`) — never re-derived.
 * @param {any} row one `audit.jsonl` row
 * @returns {string|null}
 */
export function deriveAuditAtWhy(row) {
  return auditRowAt(row).why ?? null;
}

/**
 * hamr's 2026-09-27 exit-check review #2: the Audit tab's Blocked filter —
 * ONE server-side function naming exactly which verdicts count as "did not
 * pass", derived strictly from a row's own `verdict` string (never a second,
 * client-side guess). Blocked: `not-done`, `red` (a mechanical close miss OR
 * a human's own redo on a hitl step — both are "this attempt did not
 * pass"), `refused` (a blank redo/rerun reason), `ask-timeout` and
 * `ask-expired` (the human never answered in time), `cap-halt`,
 * `provider-red`, `pricing-red`, `close-casualty` (every other halt shape
 * `src/runner.js` records). NOT blocked: `green`/`hitl` (passed), `paused`
 * (still open — waiting, not yet failed), `stale-answer-ignored` (a book
 * hygiene note about a late answer, not an attempt outcome).
 * @param {string|null|undefined} verdict
 * @returns {boolean}
 */
export function isBlockedVerdict(verdict) {
  return isBlockedEnding(verdict);
}

/**
 * hamr's 2026-09-27 exit-check review #1: one mark per TRY (never per raw
 * audit row — a `hitl`-classed ask step's `paused` row and its own
 * resolution row are the SAME try, the same pairing `computeTryCount`
 * already applies) for the Audit tab's grouped-by-step header. `✓` passed
 * (`green`/`hitl`), `✗` failed/redone/blocked (everything
 * `isBlockedVerdict` names, plus any other non-passing verdict), `·` still
 * open (`paused`/`refused`/`ask-timeout`/`ask-expired` — waiting, not yet
 * resolved either way). A `refused` (blank-reason) row is its own re-ask,
 * not a resolution, so it reads as `·` like `paused` — the try it belongs to
 * is still open.
 * @param {{verdict: string|null|undefined, gap?: string|null}} row
 * @param {string|null|undefined} closeClass
 * @returns {'✓'|'✗'|'·'|'■'}
 */
function markForVerdict(row, closeClass) {
  return auditSignWord(row.verdict, closeClass, row.gap, isAskRow(row)).mark;
}

/**
 * One mark per try, in try order — mirrors `computeTryCount`'s own pairing
 * exactly (a `hitl` step's `paused` row plus its next resolving row is ONE
 * try; every other step's own row is ONE try each) so a group header's
 * `tryMarks.length` always equals its own `tryCount`. A `paused` row with no
 * resolution yet in this run's own book order keeps its `·` mark (still
 * open, not resolved).
 * @param {string|null} closeClass
 * @param {Array<{verdict:string}>} rows one step's own audit rows, book order
 * @returns {Array<'✓'|'✗'|'·'|'■'>}
 */
export function deriveStepTryMarks(closeClass, rows) {
  if (!rows || !rows.length) return [];
  if (closeClass === 'hitl') {
    const pausedIdxs = [];
    rows.forEach((r, i) => { if (r.verdict === 'paused') pausedIdxs.push(i); });
    if (pausedIdxs.length === 0) {
      // No paused row at all is not a shape this step produces in practice
      // (guarded the same way `computeTryCount` already is) — one mark per
      // row rather than hiding that a try happened.
      return rows.map((r) => markForVerdict(r, closeClass));
    }
    return pausedIdxs.map((idx, i) => {
      // The resolving row is the LAST row before the next `paused` boundary
      // (or the end of the run), never the first non-paused row after this
      // one: a blank-reason `refused` re-ask (`src/runner.js`'s redo loop
      // never writes a new `paused` row for it — it just re-asks in place)
      // can sit BETWEEN a `paused` row and its real resolution, and taking
      // the first non-paused row would wrongly read that in-progress re-ask
      // as the try's own outcome.
      const nextPausedIdx = pausedIdxs[i + 1] ?? rows.length;
      const lastIdx = nextPausedIdx - 1;
      if (lastIdx === idx) return '·'; // still paused, no resolution row yet in this run's book
      return markForVerdict(rows[lastIdx], closeClass);
    });
  }
  return rows.map((r) => markForVerdict(r, closeClass));
}

/** The name of the one group for audit rows that name no step. */
const RUN_GROUP = 'run';
/** The one decider of a row's step name for the Audit tab: its step, else the run's own group name. */
function auditStepName(step) {
  return typeof step === 'string' && step.length > 0 ? step : RUN_GROUP;
}

/**
 * A step group's own state word for the Audit tab's collapsed header —
 * the ONE decider of a step's state: the Run tab's map and cards read it too
 * (`groupState` on each step; the page keeps no rule of its own), last-row-wins: `waiting`
 * (the run is currently parked on this step — its last attempt's verdict is
 * `paused`/`refused`), `done` (the last attempt passed — `green`/`hitl`),
 * `user-stopped` (M4e amendment 10: the step's own last row is `stopped`, a Stop
 * the human asked), `stopped` (the last attempt failed for any other reason). A group only
 * ever exists for a step with at least one row, so `pending` never appears
 * here (unlike the Run tab's map, which also covers never-attempted steps).
 * @param {Array<{verdict:string, class?: string|null, gap?: string|null}>} rows one step's own audit rows, book order
 * `noted` (M20 am9a: the last row has no sign from the owner and is none of the above, a human redo or a reopen; the heading wears the owner's word, `groupStateText`, never "failed").
 * `capped` (M20 am9 item 2: the step's own last row is a `cap-halt`; the word is the table's, `endingWord('cap-halt')`).
 * @returns {string} `done`, `waiting`, `stopped`, `user-stopped`, `noted`, or the table's word for a cap-halt
 */
export function deriveStepGroupState(rows) {
  const last = lastRowOfGroup(rows);
  if (isWaitingEnding(last.verdict)) return 'waiting';
  if (last.verdict === 'stopped') return 'user-stopped';
  if (auditSignWord(last.verdict).sign === '■') return endingWord(last.verdict) ?? 'stopped';
  if (isGoodEnding(last.verdict)) return 'done';
  return auditSignWord(last.verdict, last.class, last.gap, isAskRow(last)).sign === null ? 'noted' : 'stopped';
}

/** a Stop's notes (asked / not honoured) say nothing about the step's own state; a step with only notes reads as its last row @param {Array<{verdict:string, class?: string|null, gap?: string|null, word?: string}>} rows */
function lastRowOfGroup(rows) {
  const own = rows.filter((r) => !isStopNote(r.verdict));
  return own.length > 0 ? own[own.length - 1] : rows[rows.length - 1];
}

/** M20 am9a: the heading's own word for a `noted` group: the owner's word for its last row (`redo by you: <gap>`, `reopened by you`); `null` for any other state @param {Array<{verdict:string, class?: string|null, gap?: string|null, word?: string}>} rows */
export function groupStateText(rows) {
  if (deriveStepGroupState(rows) !== 'noted') return null;
  const last = lastRowOfGroup(rows);
  // a drawn row already has its word (and the changed-file row no gap to make it from again)
  return last.word || auditSignWord(last.verdict, last.class, last.gap, isAskRow(last)).word;
}

/** A step's own cost words from its rows (the group header's, or one leg's of a step with a Stop): a bare `$X`, `at least $X` when a row is a floor, `costWhy` when no row ever priced. @param {any[]} rows */
function groupCostOf(rows) {
  const priced = rows.filter((r) => typeof r.usd === 'number' && Number.isFinite(r.usd));
  if (priced.length === 0) return { cost: null, costWhy: COST_UNKNOWN };
  const sum = priced.reduce((acc, r) => acc + r.usd, 0);
  const cd = costDisplay(sum, !priced.some((r) => r.spendComplete === false));
  return { cost: cd.ok ? cd.display : null, costWhy: cd.ok ? null : cd.why };
}

/**
 * hamr's 2026-09-27 exit-check review #1: the Audit tab's grouped-by-step
 * header pieces, computed HERE (server-side) so `src/panel/index.html` only
 * ever renders them, never re-derives them. One entry per step, first-seen
 * order preserved (never re-sorted): `step` (the emits id, the header IS the
 * step's own name — no separate Step column in Grouped view), `state`
 * (`deriveStepGroupState`), `closeClass`, `timeMs` (this step's own attempts'
 * `wallMs` summed — "total time from wallMs", never a guess), `cost`/
 * `costWhy` (a bare `$X` sum when every priced row is complete, `"at least
 * $X"` when any priced row in this step is a floor, `null`+why when no row
 * in this step has ever priced), `tokensTotal` (the sum of every row's own
 * token total, ONLY when every row in the step either carries real
 * (post-M4a-2) tokens or genuinely made no model call — one row missing
 * tokens (a pre-M4a-2 row) means the WHOLE step's total is withheld, never a
 * partial sum shown as complete; `null` also when the step made no model
 * call at all, nothing to sum), `toolsTotal`/`toolsWhy`/`ungranted`
 * (Amendment M4a-3, `summarizeStepTools` — the same "no partial sum" honesty
 * rule as `tokensTotal`, plus the deduped union of every row's own
 * `ungranted` calls), `tryCount`/`tryMarks` (`deriveStepTryMarks`),
 * `rows` (this step's own enriched audit rows, for the group's own table —
 * never a second, separately-filtered copy on the client).
 * @param {any[]} enrichedRows `getRunAudit`'s own rows, already carrying
 *   `action`/`tokensDisplay`/`atWhy`/`blocked` (this function never
 *   re-derives any of those, only groups and sums them)
 * @returns {any[]}
 */
export function deriveAuditGroups(enrichedRows) {
  const order = [];
  const byStep = new Map();
  // a row naming no step (a Stop before step 1) is the run's own: one group, `run: true`, never a null id
  for (const r of enrichedRows) {
    const key = typeof r.step === 'string' && r.step.length > 0 ? r.step : null;
    if (!byStep.has(key)) { byStep.set(key, []); order.push(key); }
    byStep.get(key).push(r);
  }
  return order.map((key) => auditGroupOf(key, byStep.get(key)));
}

/** M21 am13d: one group (header pieces and rows) of a step's `rows`, or of one leg's slice of them; the ONE builder of a group, `deriveAuditGroups` and the Stop split both call it. @param {string|null} key @param {any[]} rows */
function auditGroupOf(key, rows) {
  const step = auditStepName(key);
  const closeClass = rows[0].class ?? null;
  const timeMs = rows.reduce((acc, r) => acc + (typeof r.wallMs === 'number' ? r.wallMs : 0), 0);

  const { cost, costWhy } = groupCostOf(rows);

  let anyNotRecorded = false;
  let anyTotal = false;
  let tokensTotal = 0;
  for (const r of rows) {
    const td = r.tokensDisplay;
    if (td && td.kind === 'not-recorded') anyNotRecorded = true;
    else if (td && td.kind === 'total') { anyTotal = true; tokensTotal += td.total; }
  }
  const tokensTotalValue = (anyNotRecorded || !anyTotal) ? null : tokensTotal;

  const tryMarks = deriveStepTryMarks(closeClass, rows.filter(isTryRow));
  const { toolsTotal, toolsWhy, ungranted } = summarizeStepTools(rows);
  const state = deriveStepGroupState(rows);
  const stateText = groupStateText(rows);
  return {
    step,
    state,
    stateText,
    ...stepSignWord(state, stateText),
    closeClass,
    timeMs,
    durationText: durationText(timeMs),
    cost,
    costWhy,
    tokensTotal: tokensTotalValue,
    toolsTotal,
    toolsWhy,
    ungranted,
    tryCount: key === null ? 0 : tryMarks.length,
    tryMarks: key === null ? [] : tryMarks,
    tryTones: key === null ? [] : tryMarks.map((m) => toneOf('mark', m)),
    ...(key === null ? { run: true } : {}),
    rows,
  };
}

/**
 * Run-level totals from `spend.jsonl` (hamr's review #1): rounds, input/
 * output/cache-read tokens — shown ONLY as a run-wide sum, never attributed
 * to a step (a spend row carries no `step` field at all — `src/model-step.js`
 * appends it before any step identity is threaded through, so per-step
 * attribution would be invented, not read). Honest about partial data: a
 * field this run's rows never populated (e.g. no row ever carried
 * `tokens.cacheReadTokens`) is `null` with its own `*Why`, never folded into
 * a 0. `null` `rows`/`empty:true` (with a why) when spend.jsonl has no rows
 * at all yet.
 * @param {any[]} spendRows
 * @returns {{empty:true, why:string}|{empty:false, rounds:number, tokensIn:number|null, tokensInWhy:string|null, tokensOut:number|null, tokensOutWhy:string|null, cacheReadTokens:number|null, cacheReadTokensWhy:string|null}}
 */
export function summarizeSpendRows(spendRows) {
  if (!Array.isArray(spendRows) || spendRows.length === 0) {
    return { empty: true, why: NO_ROUND_PRICED };
  }
  const rounds = spendRows.reduce((acc, r) => acc + (typeof r.rounds === 'number' ? r.rounds : 0), 0);
  const sumTokenField = (field) => {
    let any = false;
    let total = 0;
    for (const r of spendRows) {
      const v = r?.tokens?.[field];
      if (typeof v === 'number' && Number.isFinite(v)) { any = true; total += v; }
    }
    return any ? total : null;
  };
  const tokensIn = sumTokenField('inputTokens');
  const tokensOut = sumTokenField('outputTokens');
  const cacheReadTokens = sumTokenField('cacheReadTokens');
  return {
    empty: false,
    rounds,
    tokensIn,
    tokensInWhy: tokensIn === null ? 'no spend.jsonl row recorded input tokens' : null,
    tokensOut,
    tokensOutWhy: tokensOut === null ? 'no spend.jsonl row recorded output tokens' : null,
    cacheReadTokens,
    cacheReadTokensWhy: cacheReadTokens === null ? 'no spend.jsonl row recorded cache-read tokens' : null,
  };
}

/** M6 F5: the ONE comparison of a run's halt record with the job on disk (`sameJob`; the runner refuses a Resume otherwise). */
const haltMatchesJob = (halt, flowRead) => halt.ok && flowRead.ok && halt.halt.signatureHash === flowRead.signature.flow;

/**
 * M9 am12: the job a run is read against on the page = the one it resumes against (`readRunPlan`, its own kept copy). Only a run with no copy at
 * all (before M6) falls back to the workflow's job, for DISPLAY; `ownCopy` is false there and the run cannot be resumed (the runner refuses it by name).
 * @param {{root: string, name: string, catalogue: any, runDir: string}} a
 */
function readRunJob(a) {
  const own = readRunPlan(a);
  if (!own.ok && 'noCopy' in own) return { read: readPlan(a), ownCopy: false };
  return { read: own, ownCopy: true };
}
/** M6 amendment 4: a stopped / cap-halted run (its halt record agrees with its end row) whose readable job is not the one it halted under. */
const runJobEdited = (halt, historyRow, flowRead) => halt.ok && flowRead.ok && historyRow !== null && historyRow.outcome === halt.halt.outcome && !haltMatchesJob(halt, flowRead);
/** The whole line (Runs, Ask and Inbox alike) of a stopped run whose job was edited since: no Resume is offered. */

/**
 * Read every book fwdloop can hold for one run, once. The shared context
 * every deriver below (and the POC before it) builds its fields from.
 * @param {string} root
 * @param {string} flowDir
 * @param {string} runDir
 * @param {string} flowName
 * @param {string} runId
 * @param {any} catalogue
 * @param {any} [attempt] the panel's in-memory resume-attempt record for this run, or null
 * @param {(flow: string, runId: string) => boolean} [startingRun] the starter's "this run's start is in phase `starting`" (absent = no)
 * @param {{history?: {rows: any[]|null}, jobOnlyIfResumable?: boolean}} [opts] M20 am9f: `history` = a box shared by the runs of one flow in one call, filled by the first run that reads the flow's history (read once per flow per call); `jobOnlyIfResumable` = read and signature-check the run's job only when its ending can be resumed (only that ending compares the job; the Inbox needs nothing else of it)
 * @returns {any}
 */
function loadRunContext(root, flowDir, runDir, flowName, runId, catalogue, attempt = null, startingRun = undefined, opts = {}) {
  let historyRows = opts.history?.rows ?? null;
  if (historyRows === null) { historyRows = readHistory(flowDir); if (opts.history) opts.history.rows = historyRows; }
  const historyRow = endRow(historyRows, runDir, runId);
  const noJob = opts.jobOnlyIfResumable === true && !(historyRow !== null && isResumableEnding(historyRow.outcome));
  const { read: flowRead, ownCopy } = /** @type {{read: any, ownCopy: boolean}} */ (noJob ? { read: { ok: false, reds: [NOT_READ_CANNOT_RESUME] }, ownCopy: false } : readRunJob({ root, name: flowName, catalogue, runDir }));
  // M4e amendment 5 item 3 / amendment 4 item 6: the run's own signed values (its newest version) lie over the flow's
  const inForce = flowRead.ok ? applyRunValues(flowRead.arbiter, flowName, flowRead.signature.flow, pickRunValues(runDir)) : null;
  const halt = readHaltRecord(runDir);
  const auditRows = readAudit(runDir);
  const spendRows = readSpendRows(join(runDir, SPEND_FILE));
  const logJson = readLog(runDir);
  const askJson = readAsk(runDir);
  const stateJson = readRunState(runDir);
  const consumedAnswerExists = hasConsumedAnswer(runDir, askJson && typeof askJson.askId === 'string' ? askJson.askId : null);
  // A finished run has no resume to report (its history row says how it ended).
  const savedAnswer = historyRow ? null : savedAnswerOf(runDir);
  const resume = historyRow ? null : deriveResumeState({ savedAnswer, attempt, ask: askJson });
  const stuckInputs = historyRow ? { liveness: 'unknown', lock: 'none' } : readStuckInputs(runDir);

  return {
    flowName,
    runId,
    flowDir,
    runDir,
    flowRead,
    ownCopy,
    // the arbiter this run executes under (the flow's own unless the run has signed values), or null when the flow does not read
    arbiter: inForce && inForce.ok ? inForce.arbiter : (flowRead.ok ? flowRead.arbiter : null),
    historyRow,
    // M21 am13f: every history row of the flow (the loader's own read), for the money at a continued cap halt
    historyRows,
    // M4e amendment 4 item 4: a cap-halted or stopped run that can be continued (`halt.json` is the runner's record)
    resumable: halt.ok && historyRow !== null && historyRow.outcome === halt.halt.outcome,
    // M6 F5: the job on disk is still the one the run halted under (the runner refuses a Resume otherwise: "signature mismatch")
    sameJob: ownCopy && haltMatchesJob(halt, flowRead),
    // M6 amendment 4: the stopped / cap-halted run whose job was edited since (the opposite of `sameJob`, only where the job could be read)
    jobEdited: runJobEdited(halt, historyRow, flowRead),
    // amendment 16 I4: how a stopped run was stopped, in the runner's own words (`stopped at the ask of step N`), or null (stopped after a step)
    stoppedAtAsk: lastStoppedAtAsk(runDir, auditRows, historyRow !== null),
    auditRows,
    // M21 am13e: the run's time is its working time, the ONE owner (src/worktime.js); only an ended run has one (a run still going has no history row)
    workMs: historyRow ? runWorkMs(runDir, auditRows) : null,
    spendRows,
    logJson,
    askJson,
    stateJson,
    consumedAnswerExists,
    hasStateJson: stateJson !== null,
    resume,
    // M11 am4 item 1: when the saved answer was written (a stuck run has no stop time; its 7 days in Needs you count from here), or null
    savedAnswerAt: savedAnswer ? savedAnswer.answeredAt : null,
    // M4c: only read for a run with no end row (an end row always wins).
    liveness: stuckInputs.liveness,
    lock: stuckInputs.lock,
    booksFresh: historyRow ? false : booksFresh(runDir),
    // M20 am1 item 8: the newest `try-start` diary row of a run with no end row (the NOW row reads it), else null
    tryStart: historyRow ? null : (readTryStarts(runDir).at(-1) ?? null),
    // M4c exit walk: when the process that is working on the run started (its newest pid row's
    // own `startedAt`), so a `[▶]` run has a real time and never "parked or died". Not a book change.
    startedAt: historyRow ? null : lastPidStartedAt(runDir),
    starting: !historyRow && !askJson && startingRun?.(flowName, runId) === true,
  };
}

const STOPPED_AT_ASK_RE = /^stopped at the ask of step \d+$/;
const STOPPED_AT_ASK_START_RE = /^stopped at the ask of step \d+/;
/**
 * The ONE reader of the words a stopped ask wears (amendment 19 3): for each ask, oldest-first, the `stopped at the ask of step N`
 * row written for the step `deriveAskStepInfo` pairs it with, or null when the books cannot name that step (never a guess; never
 * by counting those rows in order: a Stop that landed before any ask parked writes one too, with no ask behind it).
 * @param {any[]} ordered `runAsksInOrder`'s asks, oldest-first @param {any[]} audit this run's audit rows
 * @returns {(string|null)[]}
 */
function stoppedAskWords(ordered, audit) {
  const stepOf = deriveAskStepInfo(ordered, audit, null);
  const atAsk = audit.filter((r) => r.verdict === 'stopped' && STOPPED_AT_ASK_RE.test(String(r.gap)));
  return ordered.map((_, i) => {
    if (stepOf[i].step === null) return null;
    const words = atAsk.filter((r) => r.step === stepOf[i].step).pop()?.gap;
    return typeof words === 'string' ? words : null;
  });
}

/** What the Runs label says of a run stopped at an ask whose step the books cannot name; the Ask tab and the Inbox say the same. */
const STOPPED_STEP_UNKNOWN = 'stopped';
/** The whole line a stopped run reads when its step cannot be named (Runs, Ask and Inbox alike; am41 item 4). `computeGlyph` builds the same words from STOPPED_STEP_UNKNOWN. */
const STOPPED_UNKNOWN_LINE = resumeToGoOnText(STOPPED_STEP_UNKNOWN);

/**
 * How a stopped run was stopped, for its Runs label: the newest `stopped` audit row, when the runner wrote its `gap` as
 * `stopped at the ask of step N` (amendment 13's signed words) -> those words, as the Ask tab's row for that ask reads them
 * (`stoppedAskWords`, the one reader); `stopped` alone when the step cannot be known; null for any other stop (after a step, before step 1).
 * @param {string} runDir @param {any[]} auditRows @param {boolean} hasHistoryRow @returns {string|null}
 */
function lastStoppedAtAsk(runDir, auditRows, hasHistoryRow) {
  const stopped = auditRows.filter((r) => r.verdict === 'stopped' && typeof r.gap === 'string' && !Number.isInteger(r.attempt));
  const last = stopped.length > 0 ? stopped[stopped.length - 1] : null;
  if (!last || !STOPPED_AT_ASK_RE.test(last.gap)) return null;
  const ordered = runAsksInOrder(runDir, hasHistoryRow, auditRows);
  const stepOf = deriveAskStepInfo(ordered, auditRows, null);
  const words = stoppedAskWords(ordered, auditRows);
  const i = stepOf.findIndex((x) => x.step !== null && x.step === last.step);
  return i >= 0 && words[i] !== null ? words[i] : STOPPED_STEP_UNKNOWN;
}

/** @param {string} runDir @returns {string|null} */
function lastPidStartedAt(runDir) {
  const rows = readPidRows(runDir);
  const at = rows[rows.length - 1]?.startedAt;
  return typeof at === 'string' && !Number.isNaN(Date.parse(at)) ? at : null;
}

/** M9 am7 item 5: when the run's FIRST process began (a resumed run keeps its first start), or null when no pid row names one. @param {string} runDir */
function firstPidStartedAt(runDir) {
  for (const r of readPidRows(runDir)) if (typeof r.startedAt === 'string' && !Number.isNaN(Date.parse(r.startedAt))) return r.startedAt;
  return null;
}

/** The ONE running rule for wording is the glyph's own (`computeGlyph` -> `[▶]`, which already
 *  folds in `runLiveness`): a run with no end row whose glyph is `[▶]` is running. */
/** @param {any} ctx @param {string} glyph */
const isRunningNow = (ctx, glyph) => !ctx.historyRow && glyph === '[▶]';

/**
 * M4e amendment 4 item 4: the ONE decision for the Run tab's Stop and Resume buttons (the Stop and Resume doors read the
 * same object, so the page never offers what the door would refuse). `running` is the glyph's own rule (`isRunningNow`);
 * a run with no process record yet is `starting`; a parked run (`[·]`/`[!]`, an open ask) is neither.
 * @param {any} ctx `loadRunContext`'s result @param {string} glyph `computeGlyph`'s sign
 * @returns {{canStop: boolean, atAsk: boolean, stopRequested: boolean, starting: boolean, canResume: boolean, noCopySay: string|null, resumeOutcome: string|null, spentUsd: number|null, spendComplete: boolean|null, capUsd: number|null}}
 */
export function runControls(ctx, glyph, label = '') {
  // M6 F1: ask.json stays on disk once the human has answered, so it blocks `running` only while the ask is unanswered
  // (`[▶]` with an ask is only ever "working on your answer": a saved answer, or a consumed one with a live process).
  const running = isRunningNow(ctx, glyph) && (!ctx.askJson || ctx.consumedAnswerExists || ctx.resume?.state === 'not-started');
  // M4e amendment 13: a run waiting at its ask (open, unanswered, not expired) shows Stop too; it stops the run at the ask.
  const atAsk = !ctx.historyRow && !!ctx.askJson && glyph === '[·]' && label === WAITING_LABEL;
  const starting = !ctx.historyRow && !ctx.askJson && !processStarted(ctx.runDir);
  const canResume = ctx.resumable === true && ctx.sameJob === true;
  return {
    canStop: running || atAsk,
    atAsk,
    stopRequested: running && stopPending(ctx.runDir),
    starting,
    canResume,
    // M9 am12: a run that would be resumable but has no kept copy says why, never silence
    noCopySay: ctx.resumable === true && ctx.ownCopy === false ? NO_COPY_SAY : null,
    resumeOutcome: canResume ? ctx.historyRow.outcome : null,
    spentUsd: canResume && typeof ctx.historyRow.spentUsd === 'number' ? ctx.historyRow.spentUsd : null,
    spendComplete: canResume ? ctx.historyRow.spendComplete !== false : null,
    capUsd: canResume && typeof ctx.historyRow.capUsd === 'number' ? ctx.historyRow.capUsd : null,
  };
}

/**
 * `runControls` for one run read straight from the books (the Stop door's own read). `null` when the run does not resolve.
 * @param {{root: string, flow: string, runId: string, catalogue: any}} opts
 */
export function getRunControls({
  root, flow, runId, catalogue,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok || !existsSync(run.runDir)) return null;
  const ctx = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, null);
  const g = computeGlyph(ctx);
  return runControls(ctx, g.glyph, g.label);
}

/**
 * M6 am9: the glyph and label of one run, by the panel's ONE rule (`computeGlyph`), read straight from the books. `null` when the run does not resolve.
 * "Red" in the signed text is exactly `glyph === '[✗]'`.
 * @param {{root: string, flow: string, runId: string, catalogue: any}} opts
 */
export function getRunGlyph({
  root, flow, runId, catalogue,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok || !existsSync(run.runDir)) return null;
  return computeGlyph(loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, null));
}

/**
 * The time (ms) the run's history row was written, or null when it has none. @param {{root: string, flow: string, runId: string, catalogue: any}} opts
 */
function getRunEndedAt({
  root, flow, runId, catalogue,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok) return null;
  const at = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, null).historyRow?.at;
  const ms = typeof at === 'string' ? Date.parse(at) : NaN;
  return Number.isFinite(ms) ? ms : null;
}

/**
 * `GET /api/runs` — every flow under `root`, every run under each flow
 * (M4a scope item 2). A flow with zero runs still gets one row (`runId:
 * null`, an explicit `why`) — no flow is silently missing from the list.
 * Ordered by `orderRuns` (waiting on you, running, then newest `at` first; a row
 * with no `at` is never given a guessed one).
 * @param {{root: string, catalogue: any, resumeAttempt?: (flow: string, runId: string) => any, startingRun?: (flow: string, runId: string) => boolean, now?: () => number}} opts
 *   `now`: the clock for Needs you's 7-day rule (absent = Date.now). `startingRun`: the starter's phase-`starting` rule for one run (absent = no). `resumeAttempt`: the panel's in-memory resume-attempt lookup (M4b piece 2); absent = none.
 * @returns {any[]}
 */
export function listRuns({ root, catalogue, resumeAttempt, startingRun, now = Date.now }) {
  const rows = [];
  const memory = openRunMemory('runs', root, catalogue);
  for (const flowName of listFlowNames(root)) {
    const flowDir = join(root, flowName);
    const runIds = listRunIds(flowDir);
    if (runIds.length === 0) {
      rows.push({
        flow: flowName, runId: null, glyph: null, label: null, spend: null, at: null,
        why: FLOW_NO_RUNS_WHY,
      });
      continue;
    }
    const flowSig = flowFilesSig(flowDir);
    for (const runId of runIds) {
      const run = resolveRunPath(root, flowName, runId);
      if (!run.ok) {
        rows.push({
          flow: flowName, runId, glyph: null, label: null, spend: null, at: null, why: run.red,
        });
        continue;
      }
      // a resume attempt or a start held in memory changes no file: such a run is built again
      const attempt = resumeAttempt?.(flowName, runId) ?? null;
      const live = attempt !== null || startingRun?.(flowName, runId) === true;
      rows.push({ ...memory.answer(run.runDir, `${flowSig}|${runFilesSig(run.runDir)}`, live, () => {
        const ctx = loadRunContext(root, run.flowDir, run.runDir, flowName, runId, catalogue, attempt, startingRun);
        const { glyph, label } = computeGlyph({ ...ctx, now });
        const controls = runControls(ctx, glyph, label);
        // M4c amendment 1 (c): the ask waiting on the human, by the same rule
        // listStops uses (deriveAskOpenFields) — the least time left if several.
        const waitingAsk = runAsksInOrder(run.runDir, !!ctx.historyRow, ctx.auditRows, false, false, now)
          .map((ask) => ({ ask, ...deriveAskOpenFields(ask, !!ctx.historyRow, ctx.resume) }))
          .filter((r) => r.waiting)
          .reduce((best, r) => (best === null || (r.timeLeftMs ?? Infinity) < (best.timeLeftMs ?? Infinity) ? r : best), /** @type {any} */ (null));
        const spend = runSpendDisplay(ctx.historyRow, ctx.spendRows);
        // browser re-walk bug #4: a parked run's ask.json holds a real,
        // book-held timestamp (`askedAt`) — a run with an open ask is never
        // "unknown", even with no history row yet. `atWhy`'s generic "no
        // history row" text is reserved for the case that's ACTUALLY true of
        // it: no history row AND no ask either (e.g. died before ever
        // parking) — never rendered when the books do hold a date.
        const askedAt = (!ctx.historyRow && ctx.askJson && typeof ctx.askJson.askedAt === 'string')
          ? ctx.askJson.askedAt
          : null;
        const need = needsYouOf({
          runDir: run.runDir, ctx, glyph, controls, nowMs: now(), reopenAt: reopenableAt(run.runDir, ctx),
        });
        // kept only when the row read no clock (no Needs-you episode, no open ask) and no process (an ended run)
        return { keep: ctx.historyRow !== null && need.key === null && ctx.resume === null && waitingAsk === null, value: {
          flow: flowName,
          runId,
          glyph,
          label,
          ...goalMet(glyph, signParts(glyph, label, ctx.historyRow?.outcome === 'rerun', ctx.historyRow ? { outcome: ctx.historyRow.outcome } : null)),
          tone: toneOf('glyph', glyph),
          pulse: glyphPulses({ glyph, label }),
          stuck: glyph === '[II]',
          controls,
          needs: need.tag,
          live: isRunningNow(ctx, glyph),
          model: deriveRunModel(ctx.auditRows),
          resume: ctx.resume,
          spend,
          spendWhy: (!ctx.historyRow && spend === null)
            ? (isRunningNow(ctx, glyph) ? RUNNING_NO_SPEND_WHY : NO_PRICED_SPEND)
            : null,
          waiting: waitingAsk !== null,
          waitingAskId: waitingAsk ? waitingAsk.ask.askId : null,
          timeLeftMs: waitingAsk ? waitingAsk.timeLeftMs : null,
          at: ctx.historyRow ? ctx.historyRow.at : null,
          wallMs: ctx.workMs,
          durationText: ctx.workMs !== null ? durationText(ctx.workMs) : null,
          askedAt,
          startedAt: isRunningNow(ctx, glyph) ? ctx.startedAt : null,
          atWhy: (ctx.historyRow || askedAt) ? null
            : isRunningNow(ctx, glyph)
              ? (ctx.startedAt ? null : RUN_START_NOT_RECORDED)
              : noEndingYetText('listed'),
        } };
      }) });
    }
  }
  memory.close();
  return orderRuns(rows);
}

/**
 * The ONE ordering of Runs — History and Workflows both render the list in the
 * order given (M4c amendment 1 (c)); a flow's top row is therefore the first
 * run of that flow here, so a waiting run is the parent with no second rule:
 *  1 waiting on you — least time left first; a stuck run (`[II]`, amendment 2)
 *    after the ones with a timer, only while it is still in Needs you (M11 am15: a stuck run past its 7 days is section 3);
 *  2 running (`[▶]`, the glyph's own liveness rule);
 *  3 everything else — finish time `at`, newest first.
 * A row with no known time keeps input order at the end of its section.
 * @param {any[]} rows
 * @returns {any[]}
 */
export function orderRuns(rows) {
  // M11 am15: a stuck run that has left Needs you (`needs` null: the 7 days, `needsYouOf`) is no longer a top row; it sorts by time like the rest.
  const sectionOf = (r) => ((r.waiting || (r.stuck && r.needs !== null)) ? 1 : r.glyph === '[▶]' ? 2 : 3);
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const sa = sectionOf(a.row);
      const sb = sectionOf(b.row);
      if (sa !== sb) return sa - sb;
      if (sa === 1) {
        if (!!a.row.stuck !== !!b.row.stuck) return a.row.stuck ? 1 : -1;
        const at = typeof a.row.timeLeftMs === 'number' ? a.row.timeLeftMs : Infinity;
        const bt = typeof b.row.timeLeftMs === 'number' ? b.row.timeLeftMs : Infinity;
        return at !== bt ? at - bt : a.index - b.index;
      }
      const am = typeof a.row.at === 'string' ? Date.parse(a.row.at) : NaN;
      const bm = typeof b.row.at === 'string' ? Date.parse(b.row.at) : NaN;
      const aKnown = Number.isFinite(am);
      const bKnown = Number.isFinite(bm);
      if (aKnown && bKnown && am !== bm) return bm - am;
      if (aKnown !== bKnown) return aKnown ? -1 : 1;
      return a.index - b.index;
    })
    .map(({ row }) => row);
}

/**
 * The ONE rule for a run's Needs-you tag, read off the sign and `runControls` (no second rule). M11 am11 item 1-2: `Answer`: waiting at an open ask (was `Accept`).
 * `Reopen`: an expired ask that can still be reopened (`reopenAt`, its expiry time, is given). `Resume`: stuck `[II]`, or stopped `[■]` whose Run tab shows the Resume button.
 * An expired ask that cannot be reopened is never here. This is the tag BEFORE it leaves: see `needsYouOf` for the 7 days and Remove.
 * @param {string} glyph a `computeGlyph` sign @param {{atAsk: boolean, canResume: boolean}} controls `runControls`' answer @param {string|null} [reopenAt] expiry of a reopenable expired ask
 * @returns {'Answer'|'Reopen'|'Resume'|null}
 */
function needsYouKind(glyph, controls, reopenAt = null) {
  if (glyph === '[·]' && controls.atAsk) return 'Answer';
  if (reopenAt !== null) return 'Reopen';
  if (glyph !== '[II]' && !(glyph === '[■]' && controls.canResume)) return null;
  return 'Resume';
}

/** M11 am3 item 5 / am11 item 4: exactly `needsYouDays` old (since the card joined) is out; no readable time stays in. @param {string|null|undefined} at @param {number} nowMs */
const needsYouAged = (at, nowMs) => {
  const t = typeof at === 'string' ? Date.parse(at) : NaN;
  return Number.isFinite(t) && nowMs - t >= RUNS_LIST_LIMITS.needsYouDays * 86_400_000;
};

/**
 * The tag with the 7-day rule (M11 am3 item 5, am4 item 1, am11 item 4): the card leaves Needs you `needsYouDays` after it joined. `at` is when it joined: the run's stop time
 * (a stuck `[II]` run has none; the caller passes the time its saved answer was written) or the ask's expiry for `Reopen`. An `Answer` run is never dropped by age (its ask has its own wait).
 * @param {string} glyph @param {{atAsk: boolean, canResume: boolean}} controls @param {string|null} [at] @param {number} [nowMs] @param {string|null} [reopenAt]
 * @returns {'Answer'|'Reopen'|'Resume'|null}
 */
export function needsYouTag(glyph, controls, at = null, nowMs = Date.now(), reopenAt = null) {
  const kind = needsYouKind(glyph, controls, reopenAt);
  if (kind === null || kind === 'Answer') return kind;
  return needsYouAged(kind === 'Reopen' ? reopenAt : at, nowMs) ? null : kind;
}

/** The marker file of one Needs-you episode: write-once, named by a hash of the episode key (a reopen / resume starts a NEW episode with another key). @param {string} key */
export const needsRemovedFile = (key) => `needs-removed-${sha256Hex(key).slice(0, 16)}.json`;

/** M11 am11 item 3: the human's Remove, written once for the episode it was written for, or null. @param {string} runDir @param {string} key @returns {{at: string}|null} */
function readNeedsRemoval(runDir, key) {
  const f = readFileInside(runDir, needsRemovedFile(key), 'run');
  if (!f.ok) return null;
  try {
    const j = JSON.parse(f.text);
    return j && j.key === key && typeof j.at === 'string' ? { at: j.at } : null;
  } catch { return null; }
}

/**
 * M11 am11: where a run stands in Needs you, by the ONE rule (the runs list, the Remove route and the Audit all read it).
 * `tag`: what the card carries now, or null. `removable`: Remove from Needs you is offered (`Reopen` and `Resume`, never `Answer`). `left`: why a card that would be here is not
 * (item 3 `{by: 'you', at}`, item 4 `{by: 'age'}`). `key`: the episode a Remove is written for (item 5): the ask and its expiry for `Reopen`, the stop time for a stopped run, the saved-answer
 * time for a stuck one, so a reopened or resumed run that needs you again is a NEW episode and comes back.
 * @param {{runDir: string, ctx: any, glyph: string, controls: {atAsk: boolean, canResume: boolean}, nowMs: number, reopenAt: string|null}} o
 * @returns {{tag: 'Answer'|'Reopen'|'Resume'|null, removable: boolean, left: {by: 'you', at: string}|{by: 'age'}|null, key: string|null}}
 */
export function needsYouOf({
  runDir, ctx, glyph, controls, nowMs, reopenAt,
}) {
  const kind = needsYouKind(glyph, controls, reopenAt);
  if (kind === null) return { tag: null, removable: false, left: null, key: null };
  if (kind === 'Answer') return { tag: 'Answer', removable: false, left: null, key: null };
  const stuck = glyph === '[II]';
  const at = kind === 'Reopen' ? reopenAt : (stuck ? ctx.savedAnswerAt : (ctx.historyRow ? ctx.historyRow.at : null));
  const key = kind === 'Reopen' ? `ask:${ctx.askJson.askId}@${reopenAt}` : `${stuck ? 'stuck' : 'stop'}:${at ?? ''}`;
  const removed = readNeedsRemoval(runDir, key);
  if (removed) return { tag: null, removable: false, left: { by: 'you', at: removed.at }, key };
  if (needsYouAged(at, nowMs)) return { tag: null, removable: false, left: { by: 'age' }, key };
  return { tag: kind, removable: true, left: null, key };
}

/**
 * M11 am22: the ONE read of "does this run offer Reopen": the first of its asks `reopenOffer` (the Ask tab's own rule) says yes to, else null.
 * The Run tab's `reopen`, Needs you's Reopen tag (`reopenableAt`) and the Ask tab's per-ask `reopen` all come from `reopenOffer`, never a second rule.
 * @param {string} runDir @param {any} ctx `loadRunContext`'s result
 * @returns {{askId: string, waitMs: number, late: boolean, why: string}|null}
 */
function runReopenOffer(runDir, ctx) {
  if (ctx.historyRow || !ctx.askJson) return null;
  const savedAskId = savedAnswerOf(runDir)?.askId;
  for (const a of runAsksInOrder(runDir, false, ctx.auditRows)) {
    const offer = reopenOffer(a, ctx.askJson, ctx.resume, savedAskId === a.askId);
    if (offer !== null) return { askId: a.askId, ...offer };
  }
  return null;
}

/**
 * M11 am11 item 2: the expiry time of this run's ask when it has expired and can still be reopened (the Ask tab's own `reopenOffer` rule), else null.
 * @param {string} runDir @param {any} ctx `loadRunContext`'s result
 */
function reopenableAt(runDir, ctx) {
  return runReopenOffer(runDir, ctx) !== null && typeof ctx.askJson.expiresAt === 'string' ? ctx.askJson.expiresAt : null;
}

/**
 * M11 am11: `needsYouOf` for one run, read straight from the books (the Remove route's and the Audit's read; the runs list calls `needsYouOf` itself with the context it already has).
 * `null` when the run does not resolve.
 * @param {{root: string, flow: string, runId: string, catalogue: any, nowMs?: number, resumeAttempt?: (flow: string, runId: string) => any}} o
 */
export function getRunNeeds({
  root, flow, runId, catalogue, nowMs = Date.now(), resumeAttempt,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok || !existsSync(run.runDir)) return null;
  const ctx = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, resumeAttempt?.(flow, runId) ?? null);
  const { glyph, label } = computeGlyph(ctx);
  const controls = runControls(ctx, glyph, label);
  return { runDir: run.runDir, ...needsYouOf({ runDir: run.runDir, ctx, glyph, controls, nowMs, reopenAt: reopenableAt(run.runDir, ctx) }) };
}

export const RUNS_LIST_LIMITS = Object.freeze({ quietDays: 30, olderRuns: 7, needsYouDays: 7 });

/**
 * M11: one entry per job (flow), newest activity first. A job's activity is its newest KNOWN run time (`at`, else `askedAt`, else `startedAt`);
 * `quiet` only when that time is known and older than the quiet limit: an unknown age is never guessed into quiet, and a job with no runs is not quiet.
 * @param {any[]} rows `listRuns` rows @param {number} nowMs
 * @returns {{flow: string, quiet: boolean, activityMs: number|null}[]}
 */
export function summarizeJobs(rows, nowMs) {
  /** @type {Map<string, number|null>} */
  const byFlow = new Map();
  for (const r of rows) {
    if (!byFlow.has(r.flow)) byFlow.set(r.flow, null);
    if (r.runId === null) continue; // eslint-disable-line no-continue
    const t = [r.at, r.askedAt, r.startedAt].map((x) => (typeof x === 'string' ? Date.parse(x) : NaN)).find((x) => Number.isFinite(x));
    if (t !== undefined && (byFlow.get(r.flow) === null || t > /** @type {number} */ (byFlow.get(r.flow)))) byFlow.set(r.flow, t);
  }
  const quietMs = RUNS_LIST_LIMITS.quietDays * 86_400_000;
  return [...byFlow.entries()]
    .map(([flow, activityMs]) => ({ flow, quiet: activityMs !== null && nowMs - activityMs > quietMs, activityMs }))
    .sort((a, b) => {
      if (a.activityMs !== b.activityMs) {
        if (a.activityMs === null) return 1;
        if (b.activityMs === null) return -1;
        return b.activityMs - a.activityMs;
      }
      return a.flow < b.flow ? -1 : a.flow > b.flow ? 1 : 0;
    });
}

/**
 * M11 am1 item 3: every job with a trigger, soonest next run first (a job with no clock slot — a file trigger, or not armed yet — after those that
 * have one, by name). Built from the owners the run page's SCHEDULED block uses (`triggerRead`, `scheduledWords`); `at` / `in` are null when
 * there is no next time (nothing is invented). A job that cannot be read, or has no trigger, is absent.
 * M11 am4 item 2: each card carries `runId`, the job's newest run (the first row `listRuns` gives that job, the one the runs list heads its job card with), or null when it has none.
 * @param {{root: string, triggerRead: (flow: string) => any, now?: () => number, home?: string, rows?: {flow: string, runId: string|null}[]}} opts
 * @returns {{flow: string, at: string|null, in: string|null, words: string, runId: string|null}[]}
 */
export function listScheduled({
  root, triggerRead, now = Date.now, home, rows = [],
}) {
  const t0 = now();
  const out = [];
  for (const flow of listFlowNames(root)) {
    const t = triggerRead(flow);
    if (!t || !t.trigger) continue; // eslint-disable-line no-continue
    const ms = t.armed && typeof t.nextSlotMs === 'number' ? t.nextSlotMs : null;
    out.push({
      ms, flow, at: ms === null ? null : nextTimeWords(ms, t0), in: ms === null ? null : nextInWords(ms, t0), words: String(scheduledWords(t.trigger, home)),
      runId: rows.find((r) => r.flow === flow)?.runId ?? null,
    });
  }
  out.sort((a, b) => {
    if (a.ms !== b.ms) return a.ms === null ? 1 : b.ms === null ? -1 : a.ms - b.ms;
    return a.flow < b.flow ? -1 : a.flow > b.flow ? 1 : 0;
  });
  return out.map(({ ms, ...card }) => card);
}

/**
 * hamr's 2026-09-27 step-card review: the ONE place raw `audit.jsonl` rows
 * get their server-derived fields (`action`/`tokensDisplay`/`atWhy`/
 * `blocked`) added — called by BOTH `getRunAudit` (the Audit tab) and
 * `getRunDetail` (the Run tab's step cards), off the SAME raw rows, so
 * `deriveAuditGroups` run on this output always produces identical numbers
 * for both tabs. Never mutates `rawRows`.
 * @param {any[]} rawRows `readAudit`'s own rows for one run
 * @returns {any[]}
 */
function enrichAuditRows(rawRows) {
  return rawRows.map((row) => ({
    ...row,
    stepName: auditStepName(row.step),
    action: deriveAuditAction(row),
    tokensDisplay: deriveAuditTokensDisplay(row),
    toolsPhrase: deriveAuditToolsPhrase(row),
    thinkingPhrase: thinkingTryWords(row.thinking),   // M4d am26: null for a row that kept no thinking record
    atWhy: deriveAuditAtWhy(row),
    blocked: isBlockedVerdict(row.verdict),
    durationText: durationText(row.wallMs),
    ...signWordOf(row),
  }));
}

/** M20 am9 item 1: the sign, the word and the tone (colour) the page shows for a row (`sign` null = none), from the one table (src/books.js `auditSignWord`); the page derives none of them. @param {{verdict: unknown, class?: string|null, gap?: string|null}} row */
function signWordOf(row) {
  const { sign, word, tone } = auditSignWord(row.verdict, row.class, row.gap, isAskRow(row));
  // M26 am1 item 4: the changed-file row's sentence is its word, so the drawn row carries it once (the stored row keeps its gap)
  return { sign, word, tone, ...(row.verdict === INPUT_CHANGED_VERDICT ? { gap: '' } : {}) };
}

/**
 * "try N" (map node / step-card badge) counts different things for
 * different close classes, and must never just be `attempts.length` (browser
 * re-walk bug #2): an ask (`hitl`-classed) step's audit rows are
 * paused/answer PAIRS — a `paused` row starts one ask shown to the human,
 * and its very next resolution row (the reject or the accept) is that SAME
 * try, never a second one. So a paused, reject, paused, accept shape (4
 * rows) is 2 tries, not 4. A model-classed step has no pause/answer
 * pairing at all — each row IS one model attempt, so try N stays
 * `list.length` there, unchanged from before this fix.
 * @param {string|null} closeClass
 * @param {Array<{verdict:string}>} listAll
 * @returns {number}
 */
function computeTryCount(closeClass, listAll) {
  const list = (listAll ?? []).filter(isTryRow);
  if (!list.length) return 0;
  if (closeClass === 'hitl') {
    const pausedCount = list.filter((a) => a.verdict === 'paused').length;
    // No paused row at all is not a shape this step ever produces in
    // practice, but falls back to the row count rather than 0 — a missing
    // pause is never grounds to hide that a try happened.
    return pausedCount > 0 ? pausedCount : list.length;
  }
  return list.length;
}

/** The job line a step of this run came from (`fromLine` of the declared step that emits `emits`), or null when the books cannot say. */
function lineOfStep(ctx, emits) {
  if (!ctx.flowRead.ok || typeof emits !== 'string') return null;
  const st = (ctx.flowRead.declaration.steps ?? []).find((x) => x.emits === emits);
  return st && Number.isInteger(st.fromLine) ? st.fromLine : null;
}

/** The job line of the ask a waiting run is parked at: its newest `paused` audit row's step. */
function waitingLineOf(ctx) {
  let emits = null;
  for (const r of ctx.auditRows) if (r.verdict === 'paused') emits = r.step;
  return lineOfStep(ctx, emits);
}

/**
 * M9 piece 6: the line of the ask this JOB is waiting at (any of its runs, the newest first), or null. Reads each run that holds an ask
 * through the same `runControls` the Stop door uses (`atAsk`), so "waiting" is one decision.
 */
function jobWaitingLine(root, flowDir, flow, catalogue) {
  const ids = listRunIds(flowDir).sort((a, b) => compareNatural(b, a));
  for (const id of ids) {
    const run = resolveRunDir(flowDir, id);
    if (!run.ok || !readAsk(run.runDir)) continue; // eslint-disable-line no-continue
    const ctx = loadRunContext(root, flowDir, run.runDir, flow, id, catalogue, null);
    if (ctx.historyRow !== null) continue; // `atAsk` needs no end row (`runControls`): an ended run is skipped by the same `endRow` rule
    const g = computeGlyph(ctx);
    if (runControls(ctx, g.glyph, g.label).atAsk) return waitingLineOf(ctx);
  }
  return null;
}

/**
 * The Run tab's SCHEDULE block for one job, from the job's schedule facts `t` (`trigger.facts`, or null). ONE builder: the Run tab and the Audit's
 * `schedule` section (its red sign, M9 am11) both call it, so they cannot disagree.
 * @param {{root: string, flowDir: string, flow: string, catalogue: any, t: any, home?: string, now: () => number}} o
 */
function scheduleBlockOf({ root, flowDir, flow, catalogue, t, home, now }) {
  const fires = t && Array.isArray(t.fires) ? t.fires : [];
  const lastStart = fires.findLast((x) => x.outcome === 'started' && typeof x.runId === 'string');
  const lastRec = lastStart ? readTriggerRecord(join(flowDir, 'runs', lastStart.runId)) : null;
  const lastGlyph = lastStart ? getRunGlyph({ root, flow, runId: lastStart.runId, catalogue }) : null;
  const latest = fires.length > 0 ? fires[fires.length - 1] : null;
  return scheduleBlockWords({
    trigger: t && t.trigger ? t.trigger : null, home,
    last: lastStart ? { at: lastStart.at, runId: lastStart.runId, outcome: lastGlyph ? (SIGN_WORDS[lastGlyph.glyph] ?? 'ended') : 'ended', catchUp: !!(lastRec && lastRec.catchUp === true) } : null,
    nextSlotMs: t ? t.nextSlotMs : null, armed: !!(t && t.armed), waiting: !!(t && t.waiting), lookProblem: t ? t.lookProblem ?? null : null, nowMs: now(),
    problem: startedNothing(latest) ? latest : null,
  });
}

/**
 * M9 am11: is a run of this job running now? The runs list's own rule (`isRunningNow`: no end row and the glyph `[▶]`), not a run waiting at its ask.
 * @param {{root: string, flow: string, catalogue: any, resumeAttempt?: (flow: string, runId: string) => any, startingRun?: (flow: string, runId: string) => boolean}} o
 */
function jobHasRunningRun({ root, flow, catalogue, resumeAttempt, startingRun }) {
  const flowDir = join(root, flow);
  for (const runId of listRunIds(flowDir)) {
    const run = resolveRunPath(root, flow, runId);
    if (!run.ok) continue;
    const ctx = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, resumeAttempt?.(flow, runId) ?? null, startingRun);
    if (isRunningNow(ctx, computeGlyph(ctx).glyph)) return true;
  }
  return false;
}

// borrowed-from: bareloop src/panel/server.js@v0.63.0 (7bc2719b): nowOf (the NOW row's words and its 30 s steps); fwd reads its own report-only `try-start` diary row, and the try ends at the first audit row written at or after it (an equal time counts as ended)
/**
 * M20 am1 item 8: the Run tab's NOW row, "AI working · M:SS", only while the run is live (`[▶]`, no end row) and a model step's try is running: the newest
 * `try-start` row has no audit row written at or after it. Anything else is null (nothing is made up between tries). The time moves in 30 s steps (`stepped`).
 * @param {any} ctx `loadRunContext`'s result @param {string} glyph `computeGlyph`'s sign @param {number} nowMs @returns {string|null}
 */
export function nowOf(ctx, glyph, nowMs) {
  if (!isRunningNow(ctx, glyph) || !ctx.tryStart) return null;
  const from = Date.parse(ctx.tryStart.at);
  if (!Number.isFinite(from)) return null;
  if (ctx.auditRows.some((r) => typeof r.at === 'string' && r.at >= ctx.tryStart.at)) return null;
  return `AI working \u00B7 ${mmss(stepped(nowMs - from))}`;
}

/**
 * M9 piece 6 (ladder M9 item 7): the summary block at the top of a run page, as data. Words come from `src/summary-words.js` only, built
 * from typed facts (the history row's outcome, the declared step's line, the signed trigger and its ledger). `ended` is null while the run
 * is live; `scheduled` is null when the job has no trigger; `canSchedule` (am3 item 1) is the trigger door's own `hasGreenRun` answer; `catchUp` is a fixed sentence when this run was started late (am2 item 1).
 * @returns {{ended: {reason: string, next: string}|null, scheduled: {text: string, next: string, nextRed: boolean}|null, schedule: {line1: string, line2: string|null, red: boolean}, canSchedule: boolean, catchUp: string|null, now: string|null}}
 */
function runSummary(ctx, glyph, { root, catalogue, triggerRead, now, home }) {
  const died = !ctx.historyRow && glyph === '[?]';
  const outcome = ctx.historyRow ? ctx.historyRow.outcome ?? null : null;
  let line = null;
  if (outcome !== null && outcome !== 'complete') {
    let emits = null;
    for (const r of ctx.auditRows) if (isBlockedVerdict(r.verdict)) emits = r.step;
    line = lineOfStep(ctx, emits);
  }
  const send = ctx.arbiter && Array.isArray(ctx.arbiter.sends) ? ctx.arbiter.sends.find((x) => x.target && typeof x.target.path === 'string') : undefined;
  const endedPlain = endedWords({
    outcome, died, line, destination: send ? send.target.path : null, canResume: ctx.resumable === true && ctx.sameJob === true, home, skipReason: ctx.historyRow?.skipReason, anywayOffered: newTicketScheduleOf(ctx.flowDir) !== null,
  });
  // M9 am7 item 1: ENDED opens with the run's local end date and time, then its outcome word, then today's reason (NEXT stays as it was)
  const ended = endedPlain === null ? null : {
    ...endedPlain, reason: endedLineWords(ctx.historyRow && typeof ctx.historyRow.at === 'string' ? ctx.historyRow.at : null, outcome === 'rerun' ? null : (SIGN_WORDS[glyph] ?? null), endedPlain.reason),
  };
  let scheduled = null;
  const t = typeof triggerRead === 'function' ? triggerRead(ctx.flowName) : null;
  if (t && t.trigger) {
    const nx = scheduledNextFor({
      trigger: t.trigger, armed: t.armed, waiting: t.waiting === true, lookProblem: t.lookProblem ?? null, nextSlotMs: t.nextSlotMs, lastOutcome: t.lastOutcome, waitingLine: jobWaitingLine(root, ctx.flowDir, ctx.flowName, catalogue), now: now(),
    });
    scheduled = { text: String(scheduledWords(t.trigger, home)), next: nx.text, nextRed: nx.red };
  }
  const rec = readTriggerRecord(ctx.runDir);
  // M9 am7 items 3-4: the SCHEDULE block replaces the SCHEDULED / NEXT rows. Words: src/summary-words.js, the same owner as the Job tab's Schedule field.
  const schedule = scheduleBlockOf({ root, flowDir: ctx.flowDir, flow: ctx.flowName, catalogue, t, home, now });
  return { ended, scheduled, schedule, canSchedule: !!(t && t.hasGreenRun), catchUp: catchUpWords(rec), now: nowOf(ctx, glyph, now()) };
}

/**
 * M13 am10: the job's schedule when it is a new-ticket one, else null. The one test for "the panel has Run it anyway here": the grid's `anyway` and the skipped run's next line both ask it.
 * @param {string} flowDir
 */
function newTicketScheduleOf(flowDir) {
  const sched = readSchedule(flowDir);
  return sched && sched.trigger?.kind === 'new-ticket' ? sched : null;
}

/**
 * `GET /api/runs/:flow/:runId` — the Run tab (M4a scope item 2): the step
 * map from `declaration.steps`, step cards -> attempts from `audit.jsonl`
 * (verdict, gap, cost, model, strike), and what the model wrote from
 * `log.json`. `null` when the flow/runId doesn't resolve to a real run
 * directory at all (caller renders 404); a `red` field names why a
 * sub-derivation couldn't fill (never invented).
 * @param {{root: string, flow: string, runId: string, catalogue: any, resumeAttempt?: (flow: string, runId: string) => any, startingRun?: (flow: string, runId: string) => boolean, triggerRead?: (flow: string) => any, now?: () => number, home?: string}} opts
 * @returns {any|null}
 */
export function getRunDetail({
  root, flow, runId, catalogue, resumeAttempt, startingRun, triggerRead, now = Date.now, home,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok) return null;
  if (!existsSync(run.runDir)) return null;

  const ctx = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, resumeAttempt?.(flow, runId) ?? null, startingRun);
  const { glyph, label } = computeGlyph({ ...ctx, now });

  // hamr's 2026-09-27 step-card review: the Run tab's step cards reuse the
  // EXACT SAME per-step group numbers (timeMs/cost/tokensTotal/tryMarks/
  // state) the Audit tab's own group headers show — computed here off the
  // SAME enriched rows `getRunAudit` builds (via the shared
  // `enrichAuditRows`/`deriveAuditGroups` pair), never a second, separately
  // summed copy. A step with no audit rows at all (never attempted) has no
  // entry here — its card falls back to "not started", same as before.
  const auditGroupsByStep = {};
  // M4d am29 items 5-6: the cards' marker and new line, and the summary's two lines, come from the SAME fold the Audit draws (src/audit-fold.js)
  const diaries = loadDiaries(run.runDir);
  for (const g of deriveAuditGroups(enrichAuditRows(ctx.auditRows))) {
    const fold = g.run ? null : deriveFold(g, diaries);
    auditGroupsByStep[g.step] = fold ? { ...g, fold } : g;
  }

  let steps = null;
  let stepsWhy = null;
  if (!ctx.flowRead.ok) {
    stepsWhy = jobUnreadableText(joinReds(ctx.flowRead.reds));
  } else {
    const declSteps = ctx.flowRead.declaration.steps;
    if (!Array.isArray(declSteps) || declSteps.length === 0) {
      stepsWhy = JOB_PLAN_NO_STEPS;
    } else {
      const byStep = {};
      const byStepAuditIdx = {}; // step -> this row's index in ctx.auditRows, parallel to byStep[step]
      ctx.auditRows.forEach((row, auditIdx) => {
        (byStep[row.step] ??= []).push({
          attempt: row.attempt,
          verdict: row.verdict,
          gap: row.gap,
          cost: row.usd,
          spendComplete: row.spendComplete,
          model: row.model,
          modelMatch: row.modelMatch,
          strike: row.strike,
          afterReject: null,
        });
        (byStepAuditIdx[row.step] ??= []).push(auditIdx);
      });
      // A step's own attempt numbers can repeat/restart in book order after
      // a human reject (src/runner.js's redo path numbers a redo from the
      // reject count, not the previous attempt counter — M4a piece 3 fix
      // #6). Never renumber or hide a row; instead name the boundary, but
      // ONLY on a non-ask step: an ask (`hitl`-classed) step's OWN rows
      // legitimately repeat the same attempt number for a paused row
      // followed by its own resolution (paused N, then red/green N) — that
      // pairing is the normal shape, never a restart, and must never be
      // mislabelled (coordinator's re-walk: labelling both rows of an ask
      // step's pause+reject pair was the exact bug this guards against). A
      // restart whose interleaved reject can't be found gets NO label at
      // all — a missing hint beats a wrong one.
      for (const s of declSteps) {
        if (s.close?.class === 'hitl') continue;
        const list = byStep[s.emits];
        const idxs = byStepAuditIdx[s.emits];
        if (!list) continue;
        for (let i = 1; i < list.length; i += 1) {
          if (list[i].attempt > list[i - 1].attempt) continue;
          let rejectRow = null;
          for (let j = idxs[i - 1] + 1; j < idxs[i]; j += 1) {
            const r = ctx.auditRows[j];
            if (r.class === 'hitl' && r.verdict === 'red') rejectRow = r;
          }
          if (rejectRow) list[i].afterReject = rejectRow.gap;
        }
      }
      steps = declSteps.map((s) => {
        const group = auditGroupsByStep[s.emits] ?? null;
        return {
          emits: s.emits,
          goal: s.goal,
          primitives: s.primitives ?? null,
          closeClass: s.close?.class ?? null,
          attempts: byStep[s.emits] ?? [],
          attemptsWhy: byStep[s.emits] ? null : 'no audit.jsonl rows yet for this step',
          tryCount: computeTryCount(s.close?.class ?? null, byStep[s.emits] ?? []),
          // The step card's own actions line (hamr's 2026-09-27 review):
          // `group` is `null` only for a step with no audit rows at all
          // (never attempted) — every field below stays `null`/empty rather
          // than a guessed 0, matching `deriveAuditGroups`'s own honesty
          // rules exactly (it's the SAME group object).
          // M4d am29 item 6: `[model]` / `[human · ask]` (null for a step with no record), and the one new line (`—` with no record); a human step's time is the page's
          who: group?.fold?.who ?? null,
          newLine: cardLine(group?.fold ?? null),
          lastAnswerAt: group?.fold?.lastAnswer?.at ?? null,
          groupState: group ? group.state : null,
          groupText: group ? group.stateText : null,
          ...stepSignWord(group ? group.state : null, group ? group.stateText : null),
          timeMs: group ? group.timeMs : null,
          durationText: durationText(group ? group.timeMs : null),
          cost: group ? group.cost : null,
          costWhy: group ? group.costWhy : null,
          tokensTotal: group ? group.tokensTotal : null,
          toolsTotal: group ? group.toolsTotal : null,
          toolsWhy: group ? group.toolsWhy : null,
          countsText: group?.fold?.countsText ?? null,
          ungranted: group ? group.ungranted : [],
          tryMarks: group ? group.tryMarks : [],
          tryTones: group ? group.tryTones : [],
          // Filled below, ONLY on the one step that actually stopped this
          // run (never guessed onto every step) — see stoppedStepEmits.
          stoppedReason: /** @type {string|null} */ (null),
        };
      });
    }
  }

  let modelWrote = null;
  let modelWroteWhy = null;
  if (!ctx.logJson) {
    modelWroteWhy = ctx.historyRow
      ? `run "${runId}" completed (history row present) but log.json is missing`
      : 'log.json has not been written yet (parked before any close, or still running)';
  } else {
    modelWrote = { artifacts: ctx.logJson.artifacts ?? null, attempts: ctx.logJson.attempts ?? null };
  }

  // A run that completed clean never shows a stop reason, full stop — an
  // earlier attempt on some step can carry a superseded not-done/red row
  // (a human rejected a draft, or a first pass missed the shape, and a
  // later attempt on the SAME step went on to pass) even though the run as
  // a whole finished clean. Checking `historyRow.outcome === 'complete'`
  // FIRST, before ever looking at `auditRows`, is what keeps a passed run
  // from reporting a stale, superseded failure as its own "why" (found live
  // against `flows/`, M4a piece 3 fix #1 — a real run, not a staged
  // fixture, is what caught this).
  //
  // hamr's 2026-09-27 browser-walk bug #1: the SAME staleness bug also hit a
  // run that's genuinely still PARKED (waiting on you) — an earlier step's
  // superseded gap (e.g. a first draft that missed the shape, redone and
  // accepted before the run went on to park on its own ask) was surfacing
  // as "why" even though the run hasn't stopped at all, it's just waiting.
  // Checked SECOND (right after the completed-clean case, before ever
  // looking at `auditRows` for a redRow): a run with an open, unanswered ask
  // (`askJson` present, no consumed answer — the same test `computeGlyph`
  // uses for "waiting on you") reports the ask's own question as its whole
  // "why", never an unrelated earlier attempt's gap.
  /** @type {string|null} */
  let stopReason = null;
  let stopReasonWhy = null;
  if (ctx.historyRow && ctx.historyRow.outcome === 'complete') {
    stopReasonWhy = STOP_REASON_CLEAN;
  } else if (ctx.historyRow && ctx.historyRow.outcome === 'rerun') {
    // M4b amendment 3: the human ended this run on purpose; an earlier redo's
    // audit row is not "why it stopped".
    stopReasonWhy = STOP_REASON_RERUN;
  } else if (ctx.historyRow && ctx.historyRow.outcome === 'stopped') {
    // M4e amendment 4: the human's Stop is not a failure on any step; no step card carries it.
    stopReasonWhy = typeof ctx.logJson?.red === 'string' && ctx.logJson.red.length > 0 ? ctx.logJson.red : auditSignWord('stopped').word;
  } else if (ctx.resume && (ctx.resume.state === 'starting' || ctx.resume.state === 'not-started')) {
    // M4b amendment 1: the human already answered — never "waiting on you".
    stopReasonWhy = ctx.resume.reason ? `${ctx.resume.label}: ${ctx.resume.reason}` : ctx.resume.label;
  } else if (!ctx.historyRow && ctx.askJson && !ctx.consumedAnswerExists) {
    stopReasonWhy = waitingOnYouText(typeof ctx.askJson.question === 'string' ? ctx.askJson.question : '');
  } else {
    // the log's red, else the LAST red audit row (`redWhyOf`, the one rule the Result tab asks too)
    const why = redWhyOf(ctx.logJson, ctx.auditRows);
    if (why !== null) {
      stopReason = why;
    } else {
      stopReasonWhy = STOP_REASON_NOT_STOPPED;
    }
  }

  // hamr's 2026-09-27 step-card review: which declared step is the one that
  // actually stopped the run, so exactly ONE card (never every card, never a
  // passed one) can show `stopReason`'s full text. This is safe to derive
  // even for the `logJson.red` branch above (not just the `redRow` fallback
  // branch): every halt path in src/runner.js's own step loop calls
  // `recordAudit` for its own step in the SAME return that produces the red
  // text which becomes either `logJson.red` or `redRow.gap` — so whenever
  // `stopReason` is non-null, the LAST blocked-verdict row in book order
  // names the real step, never a text-matched guess. Left `null` (no card
  // gets a reason) for a clean or still-waiting run, matching stopReason's
  // own `null` in both those cases.
  let stoppedStepEmits = null;
  if (stopReason !== null) {
    for (const r of ctx.auditRows) {
      if (isBlockedVerdict(r.verdict)) stoppedStepEmits = r.step;
    }
  }
  if (steps && stoppedStepEmits !== null) {
    const stoppedStep = steps.find((s) => s.emits === stoppedStepEmits);
    if (stoppedStep) stoppedStep.stoppedReason = stopReason;
  }

  // "took Xs" for a finished run (M4a piece 3 fix #5) — the run's WORKING time (M21 am13e, src/worktime.js: the waits for a person and a Stop's gap are not in it);
  // a died/parked run (no history row) or a run whose time was never recorded both say why rather than showing nothing.
  const wallMs = ctx.workMs;
  const wallMsWhy = wallMs !== null
    ? null
    : (ctx.historyRow ? TIME_NOT_RECORDED
      : isRunningNow(ctx, glyph) ? RUNNING_WHY : noEndingYetText('finished'));

  const spend = runSpendDisplay(ctx.historyRow, ctx.spendRows);

  // hamr's review #1 (Summary tab): model + spend.jsonl totals — read here
  // ONCE, off the same auditRows/spendRows this function already loaded, so
  // the Run tab's summary box and the step cards can never disagree about
  // what model ran or what spend.jsonl actually holds.
  const model = deriveRunModel(ctx.auditRows);
  const modelWhy = model === null ? MODEL_NOT_YET : null;
  const spendSummary = summarizeSpendRows(ctx.spendRows);
  const hasGrid = ctx.flowRead.ok && flowTypeOf(ctx.flowRead.declaration) === 'tickets';

  return {
    flow,
    runId,
    glyph,
    label,
    ...signParts(glyph, label, ctx.historyRow?.outcome === 'rerun', ctx.historyRow ? { outcome: ctx.historyRow.outcome } : null),
    tone: toneOf('glyph', glyph),
    // M21 am9 item 1 (SC6): a run is finished when its sign is [✓], [✗] or [■]; the page's poll and the header time ask this
    finished: finishedGlyph(glyph),
    pulse: glyphPulses({ glyph, label }),
    controls: runControls(ctx, glyph, label),
    // M11 am22: the Run tab's Reopen, the Ask tab's own `reopenOffer` answer (`{askId, waitMs, late, why}`), or null
    reopen: runReopenOffer(run.runDir, ctx),
    // M11 am11 item 3: where this run stands in Needs you now; the page shows Remove from Needs you only when `removable`
    needsYou: (({ tag, removable }) => ({ tag, removable }))(needsYouOf({
      runDir: run.runDir, ctx, glyph, controls: runControls(ctx, glyph, label), nowMs: now(), reopenAt: reopenableAt(run.runDir, ctx),
    })),
    // M10 am4 / M15 item 1: the Result tab shows for every job but a Tickets MCP one (that keeps the grid, and M10's cards when it reads a page); `checkType` is its distinct close classes (the tab's top card)
    hasResult: ctx.flowRead.ok && hasResultCards(ctx.arbiter, ctx.flowRead.declaration),
    // M13 am2 item 2: the ONE decider of the Result tab. The tab shows for a job that has M10's Result page (`hasResult`) or for a Tickets MCP job (the grid, `hasGrid`); a plain or MCP job keeps what it had before M13
    hasGrid,
    resultTab: (ctx.flowRead.ok && hasResultCards(ctx.arbiter, ctx.flowRead.declaration)) || hasGrid,
    checkType: ctx.flowRead.ok ? checkTypeOf(ctx.flowRead.declaration) : '\u2014',
    // M9 piece 6: the block at the top of the run page (ENDED / NEXT, SCHEDULED / NEXT), words set by code
    summary: runSummary(ctx, glyph, { root, catalogue, triggerRead, now, home }),
    resume: ctx.resume,
    outcome: ctx.historyRow ? ctx.historyRow.outcome : null,
    outcomeWhy: ctx.historyRow ? null : (isRunningNow(ctx, glyph) ? RUNNING_WHY : NO_HISTORY_ROW_WHY),
    capUsd: ctx.historyRow ? ctx.historyRow.capUsd : (ctx.arbiter ? ctx.arbiter.capUsd : null),
    capText: capText(ctx.historyRow ? ctx.historyRow.capUsd : (ctx.arbiter ? ctx.arbiter.capUsd : null)),
    spend,
    model,
    modelWhy,
    spendSummary,
    // M4d am29 item 5: `calls: …` and `checks: …` (`—` for a run with no diaries)
    runLines: summaryLines(diaries),
    wallMs,
    durationText: wallMs === null ? null : durationText(wallMs),
    wallMsWhy,
    steps,
    stepsWhy,
    // M4e amendment 7 item 2: the Draft is the run's first step on the Map and under it — one summary, read from the same function the Audit group uses
    draft: ((b) => ({ ...b.summary, rows: b.rows }))(getDraftBlock(ctx.flowDir, ctx.runDir)),
    modelWrote,
    modelWroteWhy,
    stopReason,
    stopReasonWhy,
    at: ctx.historyRow ? ctx.historyRow.at : null,
    // browser re-walk bug #4: same "the books hold a date, so never say
    // unknown" rule as listRuns above — a parked run's own ask.json
    // `askedAt` is a real timestamp, shown ahead of the generic `atWhy`.
    askedAt: (!ctx.historyRow && ctx.askJson && typeof ctx.askJson.askedAt === 'string')
      ? ctx.askJson.askedAt
      : null,
    startedAt: isRunningNow(ctx, glyph) ? ctx.startedAt : null,
    atWhy: (ctx.historyRow || (ctx.askJson && typeof ctx.askJson.askedAt === 'string'))
      ? null
      : isRunningNow(ctx, glyph)
        ? (ctx.startedAt ? null : RUN_START_NOT_RECORDED)
        : noEndingYetText('finished'),
  };
}

/** The words the Draft says for a flow with no `setup.jsonl` (M4e amendment 6 item 4; renamed Draft by amendment 7 item 2). */
export const NO_DRAFT_WORDS = 'no draft record';
/** M6: what the Job tab says for a run that started before runs kept a copy of their job. */
export const NO_JOB_COPY_WORDS = 'This run started before runs kept a copy of their job, so this shows the job as it is now.';

/**
 * What the Draft adds up to, ONE place (the Map box, the first step card and the Audit group all read it, so the three can never disagree).
 * M4e amendment 9: `timeMs` is the card row's `at` to the sign row's `at` (the whole drafting, human time included), `null` when either has no
 * usable `at`; never a sum of the model rows' `wallMs`. `calls` sums the rows' `calls`, a row with none counts 1 and sets `callsAtLeast`, so an
 * unknown never shows as a smaller exact number; no model rows = `null`. `humanChecks` = the note rows + the revise rows (each is the card the human edited and sent) + the sign row + the run's signed-values
 * rows (the card is not a check), given by the caller as `ctx.humanChecks`. Money follows `costDisplay` ("at least $X" for a floor).
 * @param {any[]} modelRows the draft and change rows (`kind` draft | change) of `setup.jsonl`
 * @param {{cardAt?: any, signAt?: any, humanChecks?: number|null}} [ctx]
 * @returns {{calls: number|null, callsAtLeast: boolean, timeMs: number|null, humanChecks: number|null, usd: number|null, spendComplete: boolean, cost: string|null, modelRows: number}}
 */
export function draftTotals(modelRows, ctx = {}) {
  const priced = modelRows.filter((r) => typeof r.costUsd === 'number');
  const usd = priced.length > 0 ? priced.reduce((a, r) => a + r.costUsd, 0) : null;
  const spendComplete = modelRows.length > 0 && priced.length === modelRows.length && modelRows.every((r) => r.spendComplete === true);
  const cd = usd === null ? null : costDisplay(usd, spendComplete);
  const t0 = typeof ctx.cardAt === 'string' ? Date.parse(ctx.cardAt) : NaN;
  const t1 = typeof ctx.signAt === 'string' ? Date.parse(ctx.signAt) : NaN;
  const timeMs = Number.isFinite(t0) && Number.isFinite(t1) && t1 >= t0 ? t1 - t0 : null;
  const calls = modelRows.length > 0 ? modelRows.reduce((a, r) => a + (typeof r.calls === 'number' ? r.calls : 1), 0) : null;
  return {
    calls, callsAtLeast: modelRows.some((r) => typeof r.calls !== 'number'), timeMs,
    humanChecks: typeof ctx.humanChecks === 'number' && Number.isInteger(ctx.humanChecks) ? ctx.humanChecks : null,
    usd, spendComplete, cost: cd && cd.ok ? cd.display : null, modelRows: modelRows.length,
  };
}

/**
 * M4e amendment 6 item 4 / amendment 7 item 2: the Draft of a run — the run's own `setup.jsonl` when its folder has one (M21 am13e), else the flow's (card, drafts, changes, notes, sign), then this
 * run's own signed-values rows (amendment 5: "Sign & run" for version 0, "Sign & resume" for a later version), every row in the SAME shape
 * as the run's audit rows so the page draws both with one row builder. Reads only through the safe gateways; never throws.
 * @param {string} flowDir @param {string} runDir
 * @returns {{present: boolean, why: string|null, rows: any[], summary: {present: boolean, why?: string, calls?: number|null, callsAtLeast?: boolean, humanChecks?: number|null, timeMs?: number|null, usd?: number|null, spendComplete?: boolean, cost?: string|null, modelRows?: number}}}
 */
export function getDraftBlock(flowDir, runDir) {
  // M21 am13e item 2: a run that drafted again keeps its own `setup.jsonl` in its run folder and shows that; every other run shows the job's (the plan it ran)
  const ownSetup = readSetup(runDir);
  const setup = ownSetup.present ? ownSetup : readSetup(flowDir);
  // M16 item 5: a plan with a list tags the rule a person's answer added `[you]` (a row's `by`), an older plan keeps `[you picked]`
  const youTag = (() => { try { const d = readFileInside(flowDir, 'declaration.json', 'job'); return d.ok && listLinesOf(JSON.parse(d.text)).size > 0 ? tagOf('you') : LABEL_PICKED; } catch { return LABEL_PICKED; } })();
  const rows = [];
  const human = (r, attempt, extra) => ({
    attempt, step: 'drafting', class: 'hitl', verdict: 'hitl', at: r.at ?? null, setup: true, blocked: false, action: 'human', tokensDisplay: { kind: 'no-model' }, ...extra,
  });
  const model = (r, attempt, label) => ({
    attempt, step: 'drafting', class: null, verdict: isDraftRowVerdict(r.verdict) ? r.verdict : 'not-done', gap: r.gap ?? '', at: r.at ?? null, setup: true, blocked: false,
    action: `${label} · ${r.model ?? 'model not recorded'}${r.hash ? ` · plan ${String(r.hash).slice(0, 8)}` : ''}`,
    usd: typeof r.costUsd === 'number' ? r.costUsd : undefined, spendComplete: r.spendComplete === true, tokensDisplay: { kind: 'no-model' },
    ...(typeof r.wallMs === 'number' ? { wallMs: r.wallMs } : {}),
  });
  // M4d am15 item 4: one row per try under the draft's plan row: `try N ✗|✓`, its plain reason (the first refusal, "and k more"), the raw checker text under it.
  // The free retry after a broken reply reads `try N again`. A flow signed before am15 recorded no tries: nothing is added.
  const tryRows = (r, n) => (Array.isArray(r.tries) ? r.tries : []).map((t, k) => {
    const reds = Array.isArray(t.reds) ? t.reds.map(String) : [];
    const gap = t.passed ? '' : (reds.length > 0 ? `${plainPlanCheck(pickPlanRed(reds)).reason}${reds.length > 1 ? ` (and ${reds.length - 1} more)` : ''}` : String(t.outcome ?? ''));
    return {
      attempt: `${n}.${k + 1}`, step: 'drafting', class: null, verdict: t.passed ? 'green' : 'red', gap, at: r.at ?? null, setup: true, blocked: false,
      action: `${t.label} ${t.passed ? '✓' : '✗'}`, tryRow: true, tokensDisplay: { kind: 'no-model' },
      ...(t.passed ? {} : { raw: reds.length > 0 ? reds : [String(t.rawOutcome ?? t.outcome ?? '')] }),
    };
  });
  // M4e amendment 8 item 1, line 4: one short phrase per Draft row, in order (the drafting card joins them with ` · `)
  const happened = [];
  const retry = (r) => (Number.isInteger(r.structureRetries) && r.structureRetries >= 1 ? ` (retry ${r.structureRetries} of ${MAX_STRUCTURE_RETRIES})` : '');
  if (setup.present) {
    setup.rows.forEach((r, i) => {
      const n = i + 1;
      if (r.kind === 'card') happened.push('your card');
      else if (r.kind === 'note') happened.push('your note');
      else if (r.kind === 'draft') happened.push(r.verdict === 'green' ? `drafting${retry(r)}` : 'draft red');
      else if (r.kind === 'change') happened.push(r.verdict === 'red' ? 'change red' : `changing${retry(r)}`);
      else if (r.kind === 'startover') happened.push(r.verdict === 'green' ? `starting over${retry(r)}` : 'start over red');
      else if (r.kind === 'revise') happened.push(r.verdict === 'red' ? 'revise red' : `revising${retry(r)}`);
      else if (r.kind === 'redraft') happened.push(r.verdict === 'red' ? 'redraft red' : `redrafting with your answers${retry(r)}`);
      else if (r.kind === 'human') happened.push('your answer');
      else if (r.kind === 'rowedit') happened.push(r.op === 'drop' ? 'you dropped a check' : 'you added a check');
      else if (r.kind === 'sign') happened.push(`signed (${r.signedBy ?? 'you'})`);
      if (r.kind === 'card') {
        const c = r.card && typeof r.card === 'object' ? r.card : {};
        const gap = [`flow ${c.flowName ?? '?'}`, `cap ${capCell(c.capUsd)}`, c.destination ? `destination ${c.destination}` : null, c.askWait ? `ask wait ${c.askWait}` : null,
          typeof c.inputs === 'string' && c.inputs.trim() ? `inputs: ${c.inputs.trim().replace(/\n+/g, ' / ')}` : null, `job: ${String(c.job ?? '').trim().replace(/\n+/g, ' / ')}`].filter(Boolean).join(' · ');
        rows.push(human(r, n, { action: 'card (you)', gap }));
      } else if (r.kind === 'note') rows.push(human(r, n, { action: 'note (you)', gap: String(r.text ?? '') }));
      // M10 am2 item 4: a question the page look raised and your answer, under the drafting step, in bareloop's words (`you were asked:` / `you said:`)
      // M17 am8: a button-picked answer reads what was decided (`agreed — ...`), never the question that quotes a replaced rule's old words
      else if (r.kind === 'human' && decidedWords(r) !== null) rows.push(human(r, n, { action: decidedWords(r), gap: '' }));
      else if (r.kind === 'human') rows.push(human(r, n, { action: `you were asked: ${panelQuestionText(r)}`, gap: `you said: ${r.answer}${r.source === 'look' && typeof r.rule === 'string' && r.rule !== '' ? ` ${youTag}` : ''}` }));
      // M16 item 5: a Drop or an Add on the card: a human row, $0, no model
      else if (r.kind === 'rowedit') rows.push(human(r, n, { action: r.op === 'drop' ? 'you dropped a check' : 'you added a check', gap: String(r.key ?? '') }));
      else if (r.kind === 'draft') { rows.push(model(r, n, 'draft')); rows.push(...tryRows(r, n)); }
      else if (r.kind === 'change') { rows.push(model(r, n, `change ${r.n}`)); rows.push(...tryRows(r, n)); }
      else if (r.kind === 'startover') { rows.push(model(r, n, 'start over')); rows.push(...tryRows(r, n)); }
      else if (r.kind === 'revise') { rows.push(model(r, n, `revise ${r.n}`)); rows.push(...tryRows(r, n)); }
      else if (r.kind === 'redraft') { rows.push(model(r, n, `answers redraft ${r.n}`)); rows.push(...tryRows(r, n)); }
      else if (r.kind === 'sign') rows.push(human(r, n, { action: `sign (${r.signedBy ?? 'you'})`, gap: `plan ${String(r.hash ?? '').slice(0, 12)}` }));
    });
  }
  const versions = listRunValues(runDir);
  for (const e of versions) {
    // M20 am3 item 6: the run's own parser read this file; a version it refuses shows as that refusal, never as a signed row
    if (!e.ok) { rows.push(human({ at: undefined }, rows.length + 1, { action: e.red, gap: '' })); continue; } // eslint-disable-line no-continue -- a refused version is not a signed one
    const { version, record: rec } = e;
    const v = rec.values;
    const waits = Object.entries(v.askWaits).map(([line, wait]) => { const waitMs = parseWaitMs(wait); return { line, wait: String(wait), waitMs, waitText: typeof waitMs === 'number' ? plainWaitText(waitMs) : String(wait) }; });
    const head = [`cap ${capCell(v.capUsd)}`, v.destination ? `destination ${v.destination}` : null].filter(Boolean);
    const gap = [...head, waits.length ? `ask waits ${waits.map((w) => `line ${w.line}: ${w.wait}`).join(', ')}` : null].filter(Boolean).join(' · ');
    happened.push(`${version === 0 ? 'signed to run' : 'signed to resume'} (${rec.signedBy ?? 'you'})`);
    rows.push(human({ at: rec.at }, rows.length + 1, { action: `${version === 0 ? 'Sign & run' : 'Sign & resume'} (${rec.signedBy ?? 'you'})`, gap, ...(waits.length ? { gapHead: head, gapWaits: waits } : {}) }));
  }
  const lastSign = setup.present ? [...setup.rows].reverse().find((r) => r.kind === 'sign') : undefined;
  const humanChecks = setup.present ? setup.rows.filter((r) => r.kind === 'note' || r.kind === 'sign' || r.kind === 'revise' || r.kind === 'redraft').length + versions.filter((e) => e.ok).length : null;
  const totals = setup.present
    ? draftTotals(setup.rows.filter((r) => r.kind === 'draft' || r.kind === 'change' || r.kind === 'revise' || r.kind === 'redraft' || r.kind === 'startover'), { cardAt: setup.rows.find((r) => r.kind === 'card')?.at, signAt: lastSign?.at, humanChecks })
    : null;
  // the group the Audit tab draws as a normal card (collapsed by default) and the box the Map and the first step card read
  // `ended` = how the drafting ended: `done` only with a sign row, else `not signed` (no `red` state: a red change shows on line 4 only)
  const ended = setup.present && setup.rows.some((r) => r.kind === 'sign') ? 'done' : 'not signed';
  // M21 am9 item 1 (SC7): the draft's sign, word and tone, ONE rule for the card, the Audit header and the Run tab map box: a sign row reads `[✓] passed`, a record without one reads `not signed`; no record: all null
  const summary = setup.present && totals
    ? { present: true, ...totals, ...(totals.timeMs === null ? {} : { durationText: durationText(totals.timeMs) }), ended, ...draftSignWord(true, ended), happened }
    : { present: false, why: NO_DRAFT_WORDS, sign: null, word: null, tone: null };
  return {
    present: setup.present, why: setup.present ? null : NO_DRAFT_WORDS, rows: rows.map((r) => ({ ...r, ...signWordOf(r), ...(typeof r.wallMs === 'number' ? { durationText: durationText(r.wallMs) } : {}) })), summary,
  };
}

// borrowed-from: bareloop src/panel/server.js@v0.65.0 (:407-443, `legDividersFor`; the stopped part's sign and word, src/panel/status.js:52, :112-119)
/**
 * M21 am13d (like bareloop v0.65.0, where each leg's part is its own fold): a step whose rows hold a Stop is one fold per leg in the Grouped Audit. A leg ends at a `stopped` row (that
 * row is its last); the rows after it, when the run went on, are the next leg. M21 am13f: a `cap-halt` row with later rows of the same step ends a leg the same way; its reason is the money cap's,
 * with the run's spend at that halt (the money owner `runMoney` on the run's `cap-halt` history row nearest the halt, `costDisplay` for the words; `at least` when not complete). Each leg is a group of its own (`auditGroupOf`: its own header state, cost, tries and marks, its own rows),
 * numbered by `leg`. A leg whose last row is `stopped` carries `stopReason` (the owner's words, shown after its figures); each leg after the first carries `dividerBefore`, the divider
 * words with the time of the pids.jsonl row that began that leg (the first resume or continue row starting at or after the Stop's own `at`; none readable: "at an unknown time").
 * A step with no Stop is returned as it is. `windows` maps each leg to its time window, so its fold reads only that leg's diary rows. The page draws what this hands it.
 * @param {any[]} groups `deriveAuditGroups`' groups @param {string} runDir @param {any[]} history the flow's history rows @param {string} runId
 * @returns {{groups: any[], windows: Map<any, [number, number]>}}
 */
function splitAtStops(groups, runDir, history, runId) {
  const legs = readPidRows(runDir).filter((r) => (r.leg === 'resume' || r.leg === 'continue') && typeof r.startedAt === 'string' && !Number.isNaN(Date.parse(r.startedAt)));
  /** @type {Map<any, [number, number]>} */
  const windows = new Map();
  const out = [];
  for (const g of groups) {
    const rows = g.rows;
    const cuts = g.run ? [] : rows.map((r, i) => i + 1).filter((end, i) => (isResumableEnding(rows[i].verdict) && !(rows[i].verdict === 'stopped' && rows[end]?.verdict === 'stopped'))
      && rows.slice(end).some((x) => x.verdict !== 'stopped' && !isStopNote(x.verdict)));
    const bounds = [0, ...cuts, rows.length];
    const legGroups = cuts.length === 0 ? [g] : bounds.slice(1).map((end, k) => auditGroupOf(g.step, rows.slice(bounds[k], end)));
    // why a leg ended: the person's Stop, or (only in a step that was cut) the money cap with the run's spend at that halt
    const reasonOf = (/** @type {any} */ last) => {
      if (last.verdict === 'stopped') return STOPPED_BY_YOU_REASON;
      if (last.verdict !== 'cap-halt' || cuts.length === 0) return null;
      const near = history.filter((x) => x.runId === runId && x.outcome === 'cap-halt').sort((a, b) => Math.abs(Date.parse(a.at) - Date.parse(last.at)) - Math.abs(Date.parse(b.at) - Date.parse(last.at)))[0];
      const money = runMoney(near ?? null, []);
      const cd = money.usd === null ? null : costDisplay(money.usd, money.complete);
      return moneyCapReachedReason(cd && cd.ok ? cd.display : COST_UNKNOWN);
    };
    legGroups.forEach((lg, k) => {
      const last = lg.rows[lg.rows.length - 1];
      const reason = reasonOf(last);
      if (reason !== null) lg.stopReason = reason;
      if (cuts.length === 0) return;
      lg.leg = k;
      const prev = k > 0 ? Date.parse(legGroups[k - 1].rows.at(-1).at) : NaN;
      if (k > 0) {
        const leg = Number.isNaN(prev) ? null : legs.find((l) => Date.parse(l.startedAt) >= prev);
        lg.dividerBefore = stopDividerText(/** @type {string} */ (legGroups[k - 1].stopReason), leg ? shortStamp(leg.startedAt) : null);
      }
      const end = Date.parse(last.at);
      windows.set(lg, [k === 0 || Number.isNaN(prev) ? -Infinity : prev, k === legGroups.length - 1 || Number.isNaN(end) ? Infinity : end]);
    });
    out.push(...legGroups);
  }
  return { groups: out, windows };
}

/** One leg's share of the run's diaries: the rows written after the leg's start, up to its end (a row with no readable time belongs to the first leg). @param {ReturnType<typeof loadDiaries>} d @param {[number, number]} w */
function diariesWithin(d, [from, to]) {
  const within = (/** @type {{at?: string}} */ x) => {
    const t = Date.parse(x.at ?? '');
    return Number.isNaN(t) ? from === -Infinity : t > from && t <= to;
  };
  return { ...d, calls: d.calls.filter(within), tools: d.tools.filter(within), checks: d.checks.filter(within) };
}

/**
 * M4d am29 items 4-6: put each step group's `fold` (src/audit-fold.js) on it, in place. An ask step's fold names the file it asks about
 * (the artifact its first `reads` entry made), read from the run's own saved job when it can be read; otherwise the Path shows `—`.
 * @param {any[]} groups @param {string} runDir @param {string} flowDir @param {{root: string, flow: string, catalogue?: any}} o @param {Map<any, [number, number]>} windows a Stop's legs: each leg's fold reads only its own diary rows
 */
function attachFolds(groups, runDir, flowDir, { root, flow, catalogue }, windows) {
  const d = loadDiaries(runDir);
  let steps = null;
  if (catalogue) {
    const job = readRunJob({ root, name: flow, catalogue, runDir }).read;
    if (job.ok) steps = job.declaration.steps ?? [];
  }
  // M14 am1 item 1: a rerun's own run.json holds the reason it started with; the Audit shows it on the first step, where that reason was handed
  const rerunWords = readRerunWords(runDir);
  let rerun = rerunWords !== null ? { words: rerunWords } : null;
  for (const g of groups) {
    if (g.run) continue;
    const decl = steps?.find((x) => x.emits === g.step);
    g.goal = typeof decl?.goal === 'string' ? decl.goal : null;   // M21 am13 item 2: the job line's goal, the name the Run tab card shows; the id stays `step`
    const read = Array.isArray(decl?.reads) ? decl.reads[0] : null;
    const w = windows.get(g);
    const fold = deriveFold(g, (w ? diariesWithin(d, w) : d), { about: typeof read === 'string' ? `artifacts/${read}.json` : null, rerun });
    rerun = null;
    if (fold) g.fold = fold;
  }
}

/**
 * `GET /api/runs/:flow/:runId/audit` — the Audit/logs tab (M4a scope item
 * 2): the raw `audit.jsonl` rows, scoped strictly to this run (each run's
 * own `audit.jsonl` file already carries only its own rows — there is no
 * shared-sidecar contamination risk here the way bareloop's gate-audit
 * sidecar had). `null` when the flow/runId doesn't resolve (404).
 * @param {{root: string, flow: string, runId: string, scheduleRead?: (flow: string) => any, home?: string, catalogue?: any, resumeAttempt?: (flow: string, runId: string) => any, startingRun?: (flow: string, runId: string) => boolean, now?: () => number}} opts
 * @returns {{flow:string, runId:string, rows:any[], groups:any[], draft:ReturnType<typeof getDraftBlock>, auditChecks: ReturnType<typeof auditChecksOf>, learnings: any[], needsLeft: string|null, schedule: ReturnType<typeof scheduleAuditWords>, empty:boolean, why:string|null}|null}
 */
export function getRunAudit({
  root, flow, runId, scheduleRead, home, catalogue, resumeAttempt, startingRun, now = Date.now,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok) return null;
  if (!existsSync(run.runDir)) return null;
  const loaded = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, null);
  const rawRows = loaded.auditRows;
  // hamr's review #6: the Audit tab's "Action" column is derived server-side
  // (never guessed client-side from partial data) — `action` is added to
  // each row here, off that SAME row's own fields, book order preserved.
  // hamr's 2026-09-27 review items (c)/(d): the Cost cell's token phrase
  // (`tokensDisplay`) and the new Time column's old-row "why" (`atWhy`) are
  // likewise derived here, off this same row, never client-side.
  const rows = enrichAuditRows(rawRows);
  // M4d am29 items 4 and 7: each step's fold is read off the run's files on disk ($0 replay); a step with no record (an older run) has none and draws as before
  // M21 am13d, am13f: a step with a Stop or a continued cap halt is one group (fold) per leg
  const { groups, windows } = splitAtStops(deriveAuditGroups(rows), run.runDir, loaded.historyRows, runId);
  attachFolds(groups, run.runDir, run.flowDir, { root, flow, catalogue }, windows);
  // M28 am5: a Flat row opens to its group's fold (`foldGroup`, `foldTry`) and each model try carries what the AI wrote (`said`)
  groups.forEach((g, gi) => { for (const r of g.rows) r.foldGroup = gi; });
  const working = isRunningNow(loaded, computeGlyph({ ...loaded, now }).glyph);
  saidOfRows(rawRows, loaded.logJson?.attempts, working).forEach((said, i) => { if (said) rows[i].said = said; });
  return {
    flow,
    runId,
    rows,
    // hamr's 2026-09-27 exit-check review #1: the Audit tab's grouped-by-
    // step header pieces, computed here off these SAME enriched rows —
    // never a second, client-side re-grouping.
    groups,
    draft: getDraftBlock(run.flowDir, run.runDir),
    // M16 item 5 (hamr ruling A, 2026-11-13): the card's own sections - Checks, Not checked, Always checked - each row with its tag and, after the run, its recorded result; null for a plan with no list
    auditChecks: (() => {
      if (!catalogue) return null;
      const job = readRunJob({ root, name: flow, catalogue, runDir: run.runDir }).read;
      if (!job.ok) return null;
      const setup = readSetup(run.flowDir);
      const sign = setup.present ? setup.rows.findLast((/** @type {any} */ r) => r.kind === 'sign') : undefined;
      return auditChecksOf(job.declaration, readChecks(run.runDir), sign?.notChecked ?? null, { lines: job.lines, csvRoles: csvRolesOf(job.arbiter) });
    })(),
    // M8 item 6: what the planner was told from earlier runs, READ-ONLY (borrowed-from: bareloop src/panel/server.js@v0.46.0:1854): the exact block as the run's record kept it, `hints` = the same text split
    // into fields by learn.js's parseHintBlock (the one reader). Empty (no box) when the run was handed nothing: no record, or a run that reused its plan.
    learnings: (() => { const rec = readLearningsRecord(run.runDir); return rec === null ? [] : [{ phase: rec.phase, text: rec.text, chars: rec.text.length, ids: rec.ids, hints: parseHintBlock(rec.text) }]; })(),
    // M11 am11 items 3-4: the one row that says why the card left Needs you (by your Remove, or after 7 days); words: src/summary-words.js
    needsLeft: catalogue ? needsLeftWords(getRunNeeds({
      root, flow, runId, catalogue, nowMs: now(), resumeAttempt,
    })?.left ?? null) : null,
    // M9 am9 / am11: the `schedule` section, one for every run of a job that has a schedule now (null otherwise); words: src/summary-words.js
    schedule: (() => {
      const t = typeof scheduleRead === 'function' ? scheduleRead(flow) : null;
      if (!t) return null;   // no schedule now: scheduleAuditWords still answers for a cancelled job that has am16 rows (M9 am18), else null
      const rec = readTriggerRecord(run.runDir);
      const at = firstPidStartedAt(run.runDir) ?? (rec && typeof rec.at === 'string' ? rec.at : null);   // the fire's own stamp when the run kept no pid row yet
      const sched = scheduleAuditWords({
        trigger: t.trigger, runId, from: t.from ?? null, rec, startMs: at === null || Number.isNaN(Date.parse(at)) ? null : Date.parse(at),
        block: scheduleBlockOf({ root, flowDir: run.flowDir, flow, catalogue, t, home, now }),
        running: jobHasRunningRun({ root, flow, catalogue, resumeAttempt, startingRun }),
        fires: Array.isArray(t.allFires) ? t.allFires : [],
      });
      return sched === null ? null : { ...sched, word: SIGN_WORDS[sched.sign] ?? null };   // M9 am23: the header's word, from the one sign->word table
    })(),
    empty: rows.length === 0,
    why: rows.length === 0 ? NO_ATTEMPT_YET : null,
  };
}

/**
 * M4e amendment 34: the signed plan as the Job tab shows it. One row per declared step: the job line it came from, what it reads, what it makes, the
 * primitives it may use (an ask step grants none), its check (the `checkedLines` sentences, the same words the human saw at sign) and, for the step a
 * signed ask binds to, that ask's wait. "Not checked" comes from the sign row of the flow's setup.jsonl: `recorded:false` (and no items) for a flow
 * signed before amendment 36, which the page says in words; never an empty list read as "nothing".
 * M6: a sign row that names another signing than the job being shown (`flowHash`) is not this job's record: `recorded:false`, never the new job's words.
 * @param {any} declaration @param {Array<{line:number, ttlMs?:number}>} asks @param {string} flowDir @param {string|null} [flowHash] the signature hash of the job being shown
 */
function buildJobPlan(declaration, asks, flowDir, flowHash = null, jobLines = /** @type {any[]|undefined} */ (undefined), csvRoles = /** @type {string[]} */ ([])) {
  const lines = checkedLines(declaration, { askLines: asks.map((x) => x.line), lines: jobLines, csvRoles });
  const onList = listLinesOf(declaration); // M16 P4c: a step on a list line carries its check rows apart (the page draws them under the job line, as bareloop's Job tab does)
  const declSteps = Array.isArray(declaration?.steps) ? declaration.steps : [];
  const steps = declSteps.map((st, i) => {
    const ak = asks.find((x) => x.line === st.fromLine);
    const listRows = onList.has(st.fromLine) ? listPartRows(declaration, st, { lines: Array.isArray(jobLines) ? jobLines : [] }).map((r) => ({ text: r.text, by: r.by, kind: 'truth' })) : null;
    return {
      step: i + 1,
      line: Number.isInteger(st.fromLine) ? st.fromLine : null,
      reads: Array.isArray(st.reads) ? st.reads : [],
      makes: typeof st.emits === 'string' ? st.emits : null,
      mayDo: Array.isArray(st.primitives) ? st.primitives : [],
      check: listRows ? lines[i].sentences.slice(0, lines[i].sentences.length - listRows.length) : lines[i].sentences,
      ...(listRows ? { listRows } : {}),
      checkClass: lines[i].class,
      sheet: lines[i].sheet ?? null,
      ask: !!ak,
      waitMs: ak && typeof ak.ttlMs === 'number' ? ak.ttlMs : null,
      waitText: ak && typeof ak.ttlMs === 'number' ? plainWaitText(ak.ttlMs) : null,
    };
  });
  const setup = readSetup(flowDir);
  // the signing of THIS job: the sign / trigger-only re-sign row carrying its flow hash; else the first sign row (which then reads as another signing)
  const signRow = setup.present
    ? (setup.rows.findLast((r) => (r.kind === 'sign' || r.kind === 'trigger-resign') && flowHash !== null && r.flowHash === flowHash) ?? setup.rows.find((r) => r.kind === 'sign'))
    : undefined;
  const ofThisJob = !!signRow && (typeof signRow.flowHash !== 'string' || flowHash === null || signRow.flowHash === flowHash);
  const nc = ofThisJob ? signRow?.notChecked : undefined;
  const recorded = !!nc && Array.isArray(nc.items);
  const view = recorded ? notCheckedView(nc.items, declaration) : { items: [], readNotes: [] };
  return {
    notCheckedWord: LOOK.notCheckedTail,   // M21 am9a 3e: `you judge these at Accept`, handed with the Not checked groups (the owner is src/checklook.js)
    steps, notChecked: { label: notCheckedLabelOf(declaration), items: view.items, readNotes: view.readNotes, recorded, ...(onList.size > 0 && nc?.by && typeof nc.by === 'object' ? { by: nc.by } : {}), ...(onList.size > 0 ? { rows: ncRowsOf(view.items, nc?.by && typeof nc.by === 'object' ? nc.by : {}) } : {}) },
    ...(onList.size > 0 ? { always: [...EVERY_STEP_TEXTS] } : {}),
  };
}

/**
 * M13 am4 item 2: the Job tab's MCP keys, read off the run's own declaration; `{}` for a plain job. The hint of a tool is the newest OK check of this server that names it
 * (`read-only` or null); no check, or a tool it does not name, is null (the page shows the name alone).
 * @param {any} declaration @param {(() => Map<string, any>)|undefined} mcpChecks
 */
function mcpJobFields(declaration, mcpChecks) {
  const flowType = flowTypeOf(declaration);
  if (flowType === 'plain') return {};
  const server = declaration.mcp?.server ?? null;
  /** @type {any|null} */
  let newest = null;
  for (const r of (mcpChecks ? mcpChecks().values() : [])) {
    if (r.server === server && r.ok === true && Array.isArray(r.tools) && (newest === null || String(r.at) > String(newest.at))) newest = r;
  }
  const names = Array.isArray(declaration.mcp?.tools) ? declaration.mcp.tools : [];
  const tools = names.map((/** @type {any} */ t) => {
    const name = typeof t === 'string' ? t : String(t?.name);
    const hit = newest?.tools.find((/** @type {any} */ x) => x?.name === name);
    return { name, hint: hit?.hint === 'read-only' ? 'read-only' : null };
  });
  return {
    flowType, mcp: server, tools,
    ...(flowType === 'tickets' ? { ticketFilter: declaration.ticketFilter ?? null, ticketWatch: declaration.ticketWatch ?? null } : {}),
  };
}

/**
 * `GET /api/runs/:flow/:runId/job` — the Job tab (hamr's 2026-09-27
 * exit-check review #5: bareloop-style one-field-per-piece layout,
 * replacing the old split asks/sends/sources/signed-lines blocks). Every
 * field is read straight off `readFlow`'s own signed declaration.json/
 * signature.json/prose lines — nothing invented; a piece the books can't
 * name carries its own why, never a blank or a guess. Field order (server
 * order matches the page's own render order): prose, asks, model, cap
 * (+redo cap), sources, sends, guardrails, plan (one row per step, amendment 34), signature.
 * M13 am4 item 2: an MCP or Tickets MCP job also carries `flowType`, `mcp` (the server) and `tools` (`{name, hint}`; the hint is the newest OK check's, else null);
 * a Tickets job adds `ticketFilter` and `ticketWatch`. A plain job's payload has none of these keys. `mcpChecks` reads the newest-check map (unsigned, config home).
 * @param {{root: string, flow: string, runId: string, catalogue: any, scheduleRead?: (flow: string) => any, home?: string, mcpChecks?: () => Map<string, any>}} opts
 * @returns {any|null}
 */
export function getRunJob({
  root, flow, runId, catalogue, scheduleRead, home, mcpChecks,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok) return null;
  if (!existsSync(run.runDir)) return null;

  // M6: the job THIS run ran is its own copy (`<run>/job/`, saved when it started). A run from before M6 has none: it shows the flow's job as it is
  // now and says so (`jobFrom: 'current'`, `jobFromWhy`). A copy that does not verify is refused by name, never swapped for the flow's job.
  const copy = readRunJobCopy(run.runDir, catalogue);
  if (copy.present && !copy.ok) {
    return {
      flow, runId, resolved: false, why: copyMismatchText(copy.reds),
    };
  }
  const flowRead = copy.present ? copy : readFlow({ root, name: flow, catalogue });
  if (!flowRead.ok) {
    return {
      flow, runId, resolved: false, why: jobUnreadableText(joinReds(flowRead.reds)),
    };
  }
  const sig = flowRead.signature;
  // hamr's review #7: the Job tab is missing the model name entirely — the
  // signed declaration/signature never record one (checked: no module in
  // `src/` writes a `model` field into either), so this reads the SAME
  // per-attempt `audit.jsonl` field the Run tab's summary uses
  // (`deriveRunModel`) and says so plainly when it does, rather than
  // pretending the signed prose named it.
  const auditRows = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, null).auditRows;
  const model = deriveRunModel(auditRows);
  // the run's own signed values (cap, send folder, ask waits) when it has them; the flow's own otherwise
  const applied = applyRunValues(flowRead.arbiter, flow, sig.flow, pickRunValues(run.runDir));
  const a = (applied.ok ? applied.arbiter : flowRead.arbiter) ?? {};
  const asks = a.asks ?? [];
  const sends = a.sends ?? [];
  const sources = a.sources ?? [];
  return {
    flow,
    runId,
    resolved: true,
    ...mcpJobFields(flowRead.declaration, mcpChecks),
    // M9 am6 items 1-2 / am7 item 5: how this run began and the workflow's schedule now; words from src/summary-words.js, the same owner as the Run tab's SCHEDULE block
    started: startedWords(readTriggerRecord(run.runDir), (() => { const at = firstPidStartedAt(run.runDir); return at === null ? null : Date.parse(at); })(), home),
    schedule: (() => {
      const f = typeof scheduleRead === 'function' ? scheduleRead(flow) : null;
      return scheduleFieldWords({
        trigger: f && f.trigger ? f.trigger : null, from: f?.from ?? null, model: f?.model ?? null, destination: f?.destination ?? null, inputs: f?.inputs ?? null, home,
      });
    })(),
    // M4d am28: the run's rule from its own run.json; a run with none (before am25) reads `—` (thinkingRuleWords(null)); the row always shows
    thinkingRule: thinkingRuleWords(readRunThinking(run.runDir)),
    jobFrom: copy.present ? 'run' : 'current',
    jobFromWhy: copy.present ? null : NO_JOB_COPY_WORDS,
    model,
    // `model` is read from this run's own audit.jsonl rows, never the signed
    // prose/declaration (neither records one) — the page says so in words
    // ("model used: X (from this run's rows)") rather than implying it came
    // from the signed job itself.
    modelWhy: model === null ? MODEL_NEVER_RECORDED : null,
    // review #5: "Job (prose)" — the signed lines WITHOUT their guardrail
    // mixed in (guardrails get their own field below).
    prose: flowRead.lines.map((l) => ({ line: l.n, text: l.text })),
    // review #5: "Ask" — one row per signed ask line; `waitMs` is the raw
    // signed ttlMs, formatted client-side by the SAME `duration()` every
    // other elapsed-time field on this page already uses.
    asks: asks.map((ak) => ({ line: ak.line, question: ak.question, waitMs: ak.ttlMs, waitText: plainWaitText(ak.ttlMs) })),
    capUsd: typeof a.capUsd === 'number' ? a.capUsd : null,
    capText: capText(typeof a.capUsd === 'number' ? a.capUsd : null),
    redoCap: typeof a.redoCap === 'number' ? a.redoCap : null,
    // review #5: "Inputs" — role -> the full signed path (a web address
    // shows its address), by hamr 2026-10-24.
    sources: sources.map((s) => ({
      role: s.role, kind: s.kind, path: s.path,
    })),
    // review #5: "Destination" — one row per send.
    sends: sends.map((s) => ({ line: s.line, kind: s.target?.kind ?? null, target: s.target?.path ?? null })),
    // review #5: "Guardrails" — ONE field, one row per NUMBERED-LINE
    // guardrail (never the separate "Arbiter guardrails" block, already
    // covered by cap/asks/sends/sources above); empty guardrails skipped.
    guardrails: flowRead.lines
      .filter((l) => typeof l.guardrail === 'string' && l.guardrail.length > 0)
      .map((l) => ({ line: l.n, guardrail: l.guardrail })),
    plan: buildJobPlan(flowRead.declaration, asks, run.flowDir, typeof sig?.flow === 'string' ? sig.flow : null, flowRead.lines, csvRolesOf(a)),
    signature: (sig && typeof sig.signedBy === 'string' && typeof sig.signedAt === 'string' && typeof sig.flow === 'string')
      ? { signedBy: sig.signedBy, signedAt: sig.signedAt, hash: sig.flow }
      : null,
    signatureWhy: (sig && typeof sig.signedBy === 'string' && typeof sig.signedAt === 'string' && typeof sig.flow === 'string')
      ? null
      : SIGNATURE_INCOMPLETE,
  };
}

/**
 * M10 am4: what `getRunResult` and `getRunDownload` both need of one run: its books and the signed job it ran. `null` = no such run, the job is
 * unreadable, or it is not an M10 job (the route answers 404 "no such run, or it has no result tab").
 * @param {{root: string, flow: string, runId: string, catalogue: any}} a
 */
function resultContext({
  root, flow, runId, catalogue,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok || !readdirInside(run.flowDir, 'runs').includes(runId)) return null; // the gateway lists real, non-symlink run folders only
  const ctx = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue);
  if (!ctx.flowRead.ok || !hasResultCards(ctx.arbiter, ctx.flowRead.declaration)) return null;
  return { run, ctx };
}

/**
 * M10 am5 item 2: does this run wait for the person's accept? The Ask tab's own rule (`answerControls` kind "doors"): the newest ask is open and either has no saved
 * answer or its saved answer could not be read. Read from `getRunAsks`, the Ask tab's one reader, so the two tabs can never disagree.
 * @param {ReturnType<typeof getRunAsks>} asks @returns {{askId: string, draftNo: number, changed?: string[], leftOut?: string[]}|null}
 */
function resultDoorOf(asks) {
  if (asks === null) return null;
  const block = asks.blocks.at(-1);
  const ask = block?.current;
  if (!ask || ask.open !== true) return null;
  if (ask.kind === 'action-stop') return null; // M13 am11: the stop before the action is answered on the Ask tab (Accept / Not now); the Result tab's Your call has Rerun, which the stop does not take
  if (asks.resume && asks.resume.askId === ask.askId && asks.resume.state !== 'broken') return null;
  return { askId: ask.askId, draftNo: block.draftNo, ...(ask.changed ? { changed: ask.changed } : {}), ...(ask.leftOut ? { leftOut: ask.leftOut } : {}) };
}

/**
 * `GET /api/runs/:flow/:runId/result` — the Result tab (M10 am4). The Not checked list is the Job tab's own (`buildJobPlan`), never a second spelling.
 * @param {{root: string, flow: string, runId: string, catalogue: any, resumeAttempt?: (flow: string, runId: string) => any, now?: () => number}} a
 * @returns {any|null}
 */
export function getRunResult({
  root, flow, runId, catalogue, resumeAttempt, now,
}) {
  const got = resultContext({
    root, flow, runId, catalogue,
  });
  if (!got) return null;
  const { run, ctx } = got;
  const sig = ctx.flowRead.signature;
  const plan = buildJobPlan(ctx.flowRead.declaration, ctx.arbiter.asks ?? [], run.flowDir, typeof sig?.flow === 'string' ? sig.flow : null, ctx.flowRead.lines, csvRolesOf(ctx.arbiter));
  const result = buildResult({
    flow, runId, runDir: run.runDir, root, flowRead: ctx.flowRead, arbiter: ctx.arbiter, historyRow: ctx.historyRow, auditRows: ctx.auditRows, logJson: ctx.logJson, notChecked: plan.notChecked.items, readNotes: plan.notChecked.readNotes,
    setupRows: (() => { const st = readSetup(run.flowDir); return st.present ? st.rows : []; })(),
    door: resultDoorOf(getRunAsks({
      root, flow, runId, catalogue, resumeAttempt, now,
    })),
  });
  // M12 piece 3 (item 9): the run a ticket schedule was set from also carries the ticket list (null for every other run)
  const tickets = getTicketList({
    root, flow, runId, catalogue,
  });
  return tickets === null ? result : { ...result, tickets };
}

/**
 * M12 piece 3: the ticket list of the run a ticket schedule was set from (the Result tab's, and `Run it anyway`'s check), or null.
 * @param {{root: string, flow: string, runId: string, catalogue: any}} a
 */
export function getTicketList({
  root, flow, runId, catalogue,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok) return null;
  return ticketListOf({
    flowDir: run.flowDir, runId, runIdsOf: listRunIds, glyphOf: (id) => getRunGlyph({ root, flow, runId: id, catalogue }), atOf: (id) => getRunEndedAt({ root, flow, runId: id, catalogue }),
  });
}

/**
 * M13 piece 6 (item 8): the Result tab's ONE grid of a job, all its runs (`buildJobGrid`, src/panel/jobgrid.js). Each run is read once through `loadRunContext`
 * (the glyph is `computeGlyph`'s, the money the history row's), a ticket run is named by the ticket number its `run.json` recorded. `Run it anyway` is offered
 * only for a ticket the ticket list (M12) puts in Skipped. `null` = the flow does not resolve.
 * @param {{root: string, flow: string, catalogue: any, now?: () => number}} a
 */
export function getJobGrid({
  root, flow, catalogue, now = Date.now,
}) {
  const fd = resolveFlowDir(root, flow);
  if (!fd.ok || !existsSync(fd.flowDir)) return null;
  const { flowDir } = fd;
  const runs = [];
  let flowType = null;
  for (const runId of listRunIds(flowDir)) {
    const run = resolveRunPath(root, flow, runId);
    if (!run.ok || !existsSync(run.runDir)) continue; // eslint-disable-line no-continue
    const ctx = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, null);
    if (flowType === null && ctx.flowRead.ok) flowType = flowTypeOf(ctx.flowRead.declaration);
    const g = computeGlyph(ctx);
    const inputs = readRunInputs(run.runDir);
    const entry = inputs.ok ? inputs.entries.find((e) => e && e.ticket && Number.isInteger(e.ticket.number)) : null;
    const at = typeof ctx.historyRow?.at === 'string' ? Date.parse(ctx.historyRow.at) : NaN;
    runs.push({
      runId, glyph: g.glyph, ticket: entry ? entry.ticket.number : null, title: entry && typeof entry.ticket.title === 'string' ? entry.ticket.title : null, unsure: filterUnsure(entry), at: Number.isFinite(at) ? at : null,
      history: ctx.historyRow ?? null, workMs: ctx.workMs, spendRows: ctx.spendRows, diary: readChecks(run.runDir),
      steps: ctx.flowRead.ok ? (ctx.flowRead.declaration?.steps ?? []) : [],
      reason: g.glyph === '[–]' ? g.label.replace(/^skipped — ?/, '') || null : null,
    });
  }
  const sched = newTicketScheduleOf(flowDir);
  const from = sched && typeof sched.from === 'string' ? sched.from : null;
  const list = from !== null && ticketScheduleOf(flowDir, from) !== null ? getTicketList({
    root, flow, runId: from, catalogue,
  }) : null;
  const numbers = new Set((list?.groups.find((x) => x.key === 'skip')?.rows ?? []).map((r) => r.number));
  return { flowType, ...buildJobGrid({ runs, anyway: from !== null ? { runId: from, numbers } : null, now: now() }) };
}

/**
 * `GET /api/runs/:flow/:runId/download?i=<n>` (M10 am4): one saved file, or why not.
 * @param {{root: string, flow: string, runId: string, catalogue: any, index: unknown}} a
 * @returns {ReturnType<typeof downloadOf>}
 */
export function getRunDownload({
  root, flow, runId, catalogue, index,
}) {
  const got = resultContext({
    root, flow, runId, catalogue,
  });
  if (!got) return { ok: false, code: 404, error: RESULT_TAB_NOT_FOUND };
  return downloadOf({
    index,
    ctx: {
      arbiter: got.ctx.arbiter, declaration: got.ctx.flowRead.declaration, runDir: got.run.runDir, root, flow, runId, auditRows: got.ctx.auditRows,
    },
  });
}

// ---------------------------------------------------------------------------
// M4a Amendment M4a-1 — the panel's Inbox/Ask surface (docs/wiki/the-module-
// ladder.md, "M4a" section, signed 2026-09-27). Every stop (parked ask) this
// panel can name is read through ONE reader per run —
// `listArchivedAsks(runDir)` (`src/ask.js`) for a run that has an `asks/`
// archive, or `legacyRunAsks` (below, THIS module's own reader) for a run
// that predates M4a-1 (no `asks/` directory at all) — never a third,
// ad-hoc reconstruction. Status vocabulary, used everywhere in the panel
// (Inbox list, Ask tab, both API responses), is exactly the words
// `listArchivedAsks` itself already returns from the books' own decision
// field: `accepted` / `redo` / `reran` / `expired` / `unanswered` (a
// parked, not-yet-expired ask with no consumed answer — this IS "open" in
// the UI) / `open` (the rare case `listArchivedAsks` falls back to when an
// archived ask.json itself fails to parse — no question/evidence can be
// read for it either). Nothing here invents a question, a draft, or a
// decision that no book actually recorded.
// ---------------------------------------------------------------------------

/**
 * An ask row is "open" (still waiting on a human, right now) exactly when
 * its book-derived status is `unanswered` (parked, not yet answered, not
 * expired — `listArchivedAsks` already applies the expiry check at read
 * time) or the rare unparseable-archive fallback `open`. Every other status
 * (`accepted`/`redo`/`reran`/`expired`, or an `unrecognised: X` decision
 * value) is a PAST stop.
 * @param {string} status
 * @returns {boolean}
 */
function isOpenStatus(status) {
  return status === 'unanswered' || status === 'open';
}

/**
 * `open` + `timeLeftMs` for one ask row — the ONE place both are computed,
 * shared by `listStops` (the Inbox) and `getRunAsks` (the Ask tab), so a
 * given ask can never read "open, no time-left" in one surface and
 * something else in the other (hamr's 2026-09-27 browser-walk bug #4: the
 * Ask tab's own asks never carried these fields at all — only `listStops`
 * computed them — so an open ask's Ask-tab header/body fell back to the raw
 * `status` word "unanswered" and no time-left, while the Inbox row for the
 * SAME ask correctly showed a dot and "time left: …").
 *  - `open`: this ask's own status reads as open (`isOpenStatus`) AND the
 *    run hasn't already ended (`!hasHistoryRow` — the same rule
 *    `legacyRunAsks` itself already applies when building the row, repeated
 *    here as the same belt-and-braces `listStops` already had).
 *  - `timeLeftMs`: only meaningful while `open` — the real ms remaining
 *    until `expiresAt`, floored at 0, `null` when not open or `expiresAt`
 *    can't be parsed (never a guessed number).
 * @param {any} ask one row from `runAsksInOrder`
 * @param {boolean} hasHistoryRow
 * @param {any} [resume] the run's `deriveResumeState` result, or null
 * @returns {{open: boolean, waiting: boolean, resume: any, timeLeftMs: number|null}}
 */
function deriveAskOpenFields(ask, hasHistoryRow, resume = null) {
  // M4c amendment 3: an ask past its deadline reads `expired`, but one whose answer was saved in time
  // (`resume` is null for a late/unreadable one, `deriveResumeState`) is still open: it can be carried on.
  const answerSaved = answerPickedUp(resume, ask.askId);
  const open = (isOpenStatus(ask.status) || (ask.status === 'expired' && answerSaved)) && !hasHistoryRow;
  // M4b fix: the ONE decision "is this ask waiting on the human". An open ask
  // whose answer is already saved (`resume` = `deriveResumeState` for THIS
  // ask, the run's own label) is open but not waiting: the human answered.
  const answered = open && answerPickedUp(resume, ask.askId);
  const waiting = open && !answered;
  const expiresMs = waiting && typeof ask.expiresAt === 'string' ? Date.parse(ask.expiresAt) : NaN;
  return {
    open,
    waiting,
    resume: answered ? resume : null,
    timeLeftMs: waiting && Number.isFinite(expiresMs) ? Math.max(0, expiresMs - Date.now()) : null,
  };
}

/**
 * M4c-fix amendment 1 (b): does this ask offer the human's "Reopen"? Only the run's current open ask (`ask.json`),
 * only once its deadline has passed with no usable answer waiting (`resume` is null for it: a late or unreadable saved
 * answer reads as none, an in-time one is resumed, not reopened), only while the run has not ended. `waitMs` is the
 * signed wait it repeats; `late` says an answer was saved but came after the deadline. The Run's end row is the caller's `openAskJson === null`.
 * @param {any} ask one row from `runAsksInOrder` @param {any} openAskJson `readAsk` of the run, or null (ended)
 * @param {any} resume the run's `deriveResumeState`
 * @returns {{waitMs: number, waitText: string, late: boolean, why: string}|null}
 */
function reopenOffer(ask, openAskJson, resume, lateAnswerSaved = false) {
  if (!openAskJson || openAskJson.askId !== ask.askId || ask.status !== 'expired') return null;
  if (answerPickedUp(resume, ask.askId)) return null;
  // `late`: an answer was saved but came after the deadline (the page says so, instead of "nobody answered");
  // `why` is that line, the one the Ask tab and the Inbox row both draw.
  return Number.isFinite(openAskJson.waitMs)
    ? { waitMs: openAskJson.waitMs, waitText: reopenWaitText(openAskJson.waitMs), late: lateAnswerSaved, why: lateAnswerSaved ? LATE_ANSWER_WHY : NO_ANSWER_WHY }
    : null;
}

/**
 * `readAskEvidence`'s own return shape (`src/ask.js`) carries the draft as
 * `{ text: string } | null` (never a bare string) so a caller can tell "no
 * draft" apart from "a draft with an empty string" — this panel's UI wants
 * a flat, renderable string instead. The ONE place that unwraps `.text`, so
 * every row this module produces (archived or legacy) carries the same
 * flat `{ draft: string|null, unjudged, why }` shape.
 * @param {ReturnType<typeof readAskEvidence>} evidence
 * @returns {{draft: string|null, unjudged: any[], why?: string}}
 */
function flattenEvidence(evidence) {
  return {
    draft: evidence.draft ? evidence.draft.text : null,
    unjudged: evidence.unjudged,
    why: evidence.why,
    ...(evidence.claims ? { claims: evidence.claims } : {}),
    ...(evidence.results ? { results: evidence.results } : {}),
  };
}

/**
 * Flattens one `listArchivedAsks` entry (its nested `answer` object) into
 * this module's own flat row shape, shared by both the archived and
 * pre-M4a-1 legacy paths so callers (the Inbox list, the Ask tab, both
 * routes) never have to branch on which reader produced a row.
 * @param {any} a one entry of `listArchivedAsks(runDir).asks`
 * @returns {any}
 */
function normalizeArchivedRow(a) {
  return {
    askId: a.askId,
    question: a.question ?? null,
    askedAt: a.askedAt ?? null,
    expiresAt: a.expiresAt ?? null,
    status: a.answer.status,
    reason: a.answer.reason ?? null,
    answeredAt: a.answer.answeredAt ?? null,
    archived: true,
    emits: typeof a.emits === 'string' ? a.emits : null,
    kind: typeof a.kind === 'string' ? a.kind : null, // M13 am11: 'action-stop' = the stop before the action (Accept / Not now)
    evidence: flattenEvidence(a.evidence),
  };
}

/** The line under an ask that ended expired though an answer was saved: the answer came too late. */
/** The line under an expired ask nobody answered. */

/**
 * The pre-M4a-1 fallback reader (M4a-1 scope item 1): for a run with no
 * `asks/` archive directory at all, reconstructs what the books STILL hold —
 * the current (single-slot, mutable) `ask.json`, if any, plus every
 * `answer.<askId>.consumed.json` marker still on disk. A past askId's own
 * question/draft can never be recovered (the single ask.json slot was
 * overwritten by the next park) — those fields come back `null` with the
 * fixed `why` the brief specifies, never guessed from the CURRENT ask.json
 * (which may name a completely different, later question).
 * hamr's 2026-09-27 live check: a run that has a history row has ENDED —
 * the single mutable `ask.json` slot left on disk is a stale leftover from
 * whatever it last held, and the answer to it (if any) is already
 * represented by its own `answer.<id>.consumed.json` marker, read above.
 * Never rebuilt as a second, "still open" row for an ended run — that
 * double-counts one real ask as two stops and inflates the Inbox's open
 * count with something no human can actually act on any more.
 * @param {string} runDir
 * @param {boolean} hasHistoryRow whether this run's flow-level history.jsonl
 *   already carries a row for it (the run ended, one way or another)
 * @returns {any[]}
 */
function legacyRunAsks(runDir, hasHistoryRow, now = Date.now) {
  const rows = [];
  // F48 round 3: `readdirInside` (`src/flow.js`) — a symlinked entry is
  // skipped, never followed, so a legacy consumed-answer row can never be
  // synthesised off a planted symlink's outside content.
  const names = readdirInside(runDir, '.');

  const askJson = readAsk(runDir);
  const currentAskId = askJson && typeof askJson.askId === 'string' ? askJson.askId : null;

  const consumedFiles = names.filter((n) => askIdOfConsumedName(n) !== null).sort();

  for (const file of consumedFiles) {
    const askId = /** @type {string} */ (askIdOfConsumedName(file));
    const fileRead = readFileInside(runDir, file, 'run');
    if (!fileRead.ok) {
      continue; // eslint-disable-line no-continue -- missing/symlink-refused, same as a torn write: skipped, never invented
    }
    let parsed;
    try {
      parsed = JSON.parse(fileRead.text);
    } catch {
      continue; // eslint-disable-line no-continue -- a torn write is skipped, never invented
    }
    if (parsed === null || typeof parsed !== 'object') continue; // eslint-disable-line no-continue -- valid JSON that is no answer (`null`, a number) is skipped like a torn write
    // A consumed legacy row never recovers question/askedAt/expiresAt from
    // the CURRENT ask.json, even when its askId happens to still match it —
    // the single mutable slot is not a reliable append log for a past ask
    // (a later park would silently overwrite it), so this deliberately
    // shows only what a consumed-answer marker itself can prove: askId,
    // decision, reason, answeredAt (brief, M4a-1 scope item 1).
    rows.push({
      askId,
      question: null,
      questionWhy: QUESTION_NOT_KEPT,
      askedAt: null,
      expiresAt: null,
      status: decisionStatus(parsed.decision) ?? unrecognisedAnswerText(parsed.decision),
      reason: typeof parsed.reason === 'string' ? parsed.reason : null,
      answeredAt: typeof parsed.answeredAt === 'string' ? parsed.answeredAt : null,
      archived: false,
      evidence: { draft: null, unjudged: [], why: DRAFT_NOT_KEPT },
    });
  }

  // The currently open ask, when its own askId has no consumed marker yet —
  // and only when the run hasn't already ended. A history row means the run
  // is over; the leftover `ask.json` slot is never rebuilt into a second
  // "still open" stop at that point, no matter what its own askId says.
  if (askJson && !hasHistoryRow) {
    const hasConsumed = currentAskId !== null
      && consumedFiles.includes(consumedAnswerName(currentAskId));
    if (!hasConsumed) {
      if (currentAskId === null) {
        // A genuine pre-M3 ask.json: no askId/expiresAt at all — cannot be
        // paired with a future answer or timed, shown for visibility only.
        rows.push({
          askId: null,
          question: askJson.question ?? null,
          askedAt: askJson.askedAt ?? null,
          expiresAt: null,
          status: 'unanswered',
          reason: null,
          answeredAt: null,
          archived: false,
          evidence: flattenEvidence(readAskEvidence(askJson)),
          why: OLD_ASK_WHY,
        });
      } else {
        const expired = askDeadlineState(askJson.expiresAt, now()) === 'past';
        rows.push({
          askId: currentAskId,
          question: askJson.question ?? null,
          askedAt: askJson.askedAt ?? null,
          expiresAt: askJson.expiresAt ?? null,
          status: expired ? 'expired' : 'unanswered',
          reason: null,
          answeredAt: null,
          archived: false,
          evidence: flattenEvidence(readAskEvidence(askJson)),
        });
      }
    }
  }

  return rows;
}

/**
 * Every ask (open or past) this run's own books can name, oldest first —
 * archived (`asks/<askId>.json`, M4a-1) when the run has that directory,
 * else the pre-M4a-1 fallback (`legacyRunAsks`). `listArchivedAsks` orders
 * its own entries by askId (a UUID, not chronological) — re-sorted here by
 * `askedAt` so the Ask tab reads as a real timeline; a row with no readable
 * `askedAt` (a legacy past entry — the field was never recoverable) sorts
 * after every row that has one, in the order `listArchivedAsks`/
 * `legacyRunAsks` themselves returned it.
 * @param {string} runDir
 * @param {boolean} hasHistoryRow whether this run's flow-level history.jsonl
 *   already carries a row for it — threaded into `legacyRunAsks` so an ended
 *   run's stale `ask.json` slot is never rebuilt into a fake "still open" row
 *   (hamr's 2026-09-27 live check).
 * @returns {any[]}
 */
function runAsksInOrder(runDir, hasHistoryRow, auditRows, endedExpired = false, jobEdited = false, now = Date.now) {
  const archivedResult = listArchivedAsks(runDir, now);
  const rows = archivedResult.archived
    ? archivedResult.asks.map(normalizeArchivedRow)
    : legacyRunAsks(runDir, hasHistoryRow, now);
  const ordered = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const am = typeof a.row.askedAt === 'string' ? Date.parse(a.row.askedAt) : NaN;
      const bm = typeof b.row.askedAt === 'string' ? Date.parse(b.row.askedAt) : NaN;
      const aKnown = Number.isFinite(am);
      const bKnown = Number.isFinite(bm);
      if (aKnown && bKnown) return am - bm;
      if (aKnown !== bKnown) return aKnown ? -1 : 1;
      return a.index - b.index;
    })
    .map(({ row }) => row);
  // M4c-fix amendment 1 (c): a run ended because its ask expired reads expired, never accepted. The late answer the
  // terminal resume consumed was refused, so the newest ask carries `expired` (and says why), not the answer's word.
  // amendment 17 1A: an ask a Stop set aside takes its words from its OWN place in the run: the step `deriveAskStepInfo` (the one
  // reader of which step each ask belongs to) names for it, matched to the `stopped at the ask of step N` row written for that step.
  // Never by counting those rows in order: a Stop that landed before any ask parked writes one too, with no ask behind it.
  if (ordered.some((a) => a.status === 'stopped')) {
    const words = stoppedAskWords(ordered, auditRows);
    for (let i = 0; i < ordered.length; i++) {
      if (ordered[i].status === 'stopped' && words[i] !== null) ordered[i] = { ...ordered[i], statusText: words[i] };
    }
    // am41 item 4: the newest stopped ask whose step the books cannot name says what the Runs label says (the same words), not a bare "stopped".
    const newest = ordered.length - 1;
    if (ordered[newest].status === 'stopped' && words[newest] === null) ordered[newest] = { ...ordered[newest], statusText: STOPPED_UNKNOWN_LINE };
    // M6 amendment 4: the job was edited since the stop, so no stopped ask promises a Resume
    if (jobEdited) for (let i = 0; i < ordered.length; i++) if (ordered[i].status === 'stopped') ordered[i] = { ...ordered[i], statusText: JOB_EDITED_LINE };
  }
  const last = ordered[ordered.length - 1];
  if (endedExpired && last && (last.status === 'accepted' || last.status === 'redo' || last.status === 'reran')) {
    ordered[ordered.length - 1] = { ...last, status: 'expired', reason: null, why: LATE_ANSWER_WHY };
  }
  return ordered;
}

/**
 * hamr's 2026-09-27 exit-check review #3: which declared step (and its
 * signed prose line) each ask in `orderedAsks` belongs to — no book field
 * names this directly (`ask.json`/the archive carry only question/evidence,
 * never a step id), so this is derived by POSITION, the same honest
 * correlation technique this module already uses for `afterReject`
 * (`getRunDetail`, above): `src/runner.js`'s `runAskSlot` writes exactly one
 * `verdict:'paused'` audit row per park, in the SAME real-time order the
 * asks themselves were parked in, and that row's own `step` field (set by
 * `makeAuditRow` from the step object's `emits`) names the real step. Paired
 * 1:1, in order, with `orderedAsks` (already sorted oldest-askedAt-first) —
 * NEVER when the counts disagree (a crash between the ask.json/archive write
 * and the audit-row write, or a pre-M4a-1 run with no paused rows at all
 * left to correlate): every entry gets `step:null, line:null` with a stated
 * why, rather than a guessed pairing. `line` is read off the matching
 * `declaration.steps` entry's own `fromLine` (`src/declaration.js`) — never
 * invented when no step matches the paused row's name.
 * @param {any[]} orderedAsks `runAsksInOrder`'s own return, oldest-first
 * @param {any[]} auditRows this run's own `audit.jsonl` rows, book order
 * @param {any[]|null} declSteps `readFlow(...).declaration.steps`, or null
 *   when the flow itself didn't resolve
 * @returns {Array<{step:string|null, line:number|null, why:string|null}>}
 */
export function deriveAskStepInfo(orderedAsks, auditRows, declSteps) {
  const pausedRows = auditRows.filter((r) => r.verdict === 'paused');
  if (pausedRows.length !== orderedAsks.length) {
    return orderedAsks.map(() => ({ step: null, line: null, why: ASK_STEP_UNKNOWN_WHY }));
  }
  return orderedAsks.map((ask, i) => {
    const stepEmits = typeof pausedRows[i].step === 'string' ? pausedRows[i].step : null;
    if (stepEmits === null) {
      return { step: null, line: null, why: ASK_STEP_UNKNOWN_WHY };
    }
    const declStep = Array.isArray(declSteps) ? declSteps.find((s) => s.emits === stepEmits) : undefined;
    if (!declStep || typeof declStep.fromLine !== 'number') {
      return { step: stepEmits, line: null, why: ASK_STEP_UNKNOWN_WHY };
    }
    return { step: stepEmits, line: declStep.fromLine, why: null };
  });
}

/**
 * M4c item 5 — the Ask tab's ONE grouping function: one block per signed ask
 * line. Key = the archive's recorded `emits`, else the step the ask's own "paused" audit row names (`stepName`,
 * `deriveAskStepInfo`); when the books cannot name a step (count mismatch, a
 * pre-M4a-1 run) the key falls back to the question text, then to one shared
 * "unknown" key — never a guessed pairing. Draft numbers are the ask's 1-based
 * position within its own block (how many times this line has parked).
 * `current` is the newest draft; `answers` is one row per draft that has a
 * recorded decision (the newest draft only when it is not itself open),
 * decision word via `DECISION_STATUS` (old `reject` files already read `redo`).
 * @param {any[]} asks rows as built by `getRunAsks` (oldest first)
 * @returns {any[]}
 */
export function groupAskBlocks(asks) {
  const decisionWord = (status) => Object.keys(DECISION_STATUS).find((k) => DECISION_STATUS[k] === status) ?? status;
  const byKey = new Map();
  for (const ask of asks) {
    let key = 'unknown';
    if (typeof ask.emits === 'string') key = `step:${ask.emits}`;
    else if (typeof ask.stepName === 'string') key = `step:${ask.stepName}`;
    else if (typeof ask.question === 'string') key = `q:${ask.question}`;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(ask);
  }
  return [...byKey.entries()].map(([key, drafts]) => {
    const current = drafts[drafts.length - 1];
    const answers = [];
    drafts.forEach((d, i) => {
      if (d === current && d.open) return;
      if (d.status === 'unanswered' || d.status === 'open') return;
      answers.push({
        draft: i + 1, askId: d.askId, decision: decisionWord(d.status), reason: d.reason ?? null, answeredAt: d.answeredAt ?? null,
      });
    });
    return {
      key,
      stepName: current.emits ?? current.stepName ?? null,
      stepLine: current.stepLine ?? null,
      question: current.question ?? null,
      questionWhy: current.questionWhy ?? null,
      draftNo: drafts.length,
      askIds: drafts.map((d) => d.askId),
      current,
      answers,
    };
  });
}

/**
 * The Result tab's facts line for the results an ask carries (`{quote, values}` each). The run's cited-check record (src/panel/result.js `readCitedChecks`) is the
 * source when one of its lines holds exactly these quotes: its facts, cells and proof are drawn. Without one (an old run, a record that does not read), the line is
 * built from the ask's own values: one fact per value name, no proof, never a guess.
 * @param {{quote: string, values: Record<string, unknown>}[]} results @param {ReturnType<typeof readCitedChecks>|null} record
 * @returns {{kind: 'facts', passed: boolean, facts: any[], rows: any[]}}
 */
function citedLineOfResults(results, record) {
  const quotes = results.map((r) => r.quote);
  const line = record && record.present && record.ok
    ? record.lines.find((l) => l.rows && l.rows.length === quotes.length && l.rows.every((w, i) => w.quote === quotes[i]))
    : undefined;
  if (line) return { kind: 'facts', passed: line.passed, facts: line.facts, rows: line.rows };
  const names = [...new Set(results.flatMap((r) => Object.keys(r.values)))];
  return {
    kind: 'facts',
    passed: false,
    facts: names.map((name) => ({ name, kind: 'value', sentence: `fact · ${name}` })),
    rows: results.map((r, i) => ({ n: i + 1, quote: r.quote, cells: names.map((k) => (r.values[k] === undefined ? '' : String(r.values[k]))) })),
  };
}

/**
 * `GET /api/runs/:flow/:runId/asks` — the Ask tab (M4a-1 scope item 1):
 * every ask this run's books can name, in order, each carrying full
 * evidence (`readAskEvidence`'s draft + unjudged, or the pre-M4a-1 `why`).
 * `null` when the flow/runId doesn't resolve (caller renders 404).
 *
 * hamr's 2026-09-27 exit-check review #3: each ask also carries `index`/
 * `total` (its own 1-based position among this run's own asks, e.g. "2 of
 * 3" — a plain array position, not derived from any book) and `stepName`/
 * `stepLine`/`stepWhy` (`deriveAskStepInfo`) so the Ask tab's header can
 * name which ask is open without the client re-deriving any of it.
 * M4b piece 4: also carries `resume` (the SAME `deriveResumeState` the run
 * detail carries, `null` for a finished run or nothing to say) so the Ask tab
 * can tell "open, answerable" from "answer saved" without a second fetch.
 * @param {{root: string, flow: string, runId: string, catalogue: any, resumeAttempt?: (flow: string, runId: string) => any, now?: () => number}} opts
 * @returns {{flow:string, runId:string, asks:any[], resume: any, blocks: any[], needsYou: {tag: string|null, removable: boolean}}|null}
 */
export function getRunAsks({
  root, flow, runId, catalogue, resumeAttempt, now = Date.now,
}) {
  const run = resolveRunPath(root, flow, runId);
  if (!run.ok) return null;
  if (!existsSync(run.runDir)) return null;
  const ctx = loadRunContext(root, run.flowDir, run.runDir, flow, runId, catalogue, null);
  const histRow = ctx.historyRow ?? undefined;
  const hasHistoryRow = !!histRow;
  // hamr's 2026-09-27 browser-walk bug #4: the Ask tab's own asks must carry
  // the SAME `open`/`timeLeftMs` fields listStops already computes for the
  // Inbox — otherwise an open ask's Ask-tab header/body falls back to the
  // raw status word "unanswered" and no time-left, disagreeing with the
  // Inbox row for that exact same ask.
  const flowRead = ctx.flowRead;
  const auditRows = ctx.auditRows;
  const ordered = runAsksInOrder(run.runDir, hasHistoryRow, auditRows, histRow?.outcome === 'ask-expired', ctx.jobEdited, now);
  const declSteps = flowRead.ok ? flowRead.declaration.steps : null;
  const stepInfo = deriveAskStepInfo(ordered, auditRows, declSteps);
  let resume = hasHistoryRow ? null : deriveResumeState({ savedAnswer: savedAnswerOf(run.runDir), attempt: resumeAttempt?.(flow, runId) ?? null, ask: readAsk(run.runDir), now });
  // M4c amendment 2: the Ask tab says what the run list says — stuck, by the one rule (`stuckState`).
  let runStuckNow = false;
  if (resume) {
    const st = runStuck(run.runDir, resume);
    if (st.stuck) {
      resume = {
        ...resume,
        label: st.label,
        ...(resume.reason === RESUME_REASON_UNKNOWN && st.why ? { reason: st.why } : {}),
        ...(st.reason === 'lock-no-holder' ? { lockPath: st.lockPath, lockWhy: st.why } : {}),
      };
      runStuckNow = true;
    }
  }
  const openAskJson = hasHistoryRow ? null : readAsk(run.runDir);
  // M10b am4: an ask whose evidence is a sheet step's claim boxes carries that step's block and answer (the Result tab's block), and loses the "unrecognised shape" line
  const sheetRecord = ordered.some((a) => a.evidence?.claims) ? readSheetChecks(run.runDir) : null;
  const sheetArbiter = flowRead.ok ? flowRead.arbiter : null;
  const withSheet = (/** @type {any} */ ask) => {
    const { claims, ...ev } = ask.evidence ?? {};
    if (!claims) return ask;
    const card = flowRead.ok ? askSheetCard({ claims, declaration: flowRead.declaration, lines: flowRead.lines, csvRoles: csvRolesOf(sheetArbiter), record: sheetRecord }) : null;
    if (card === null) return { ...ask, evidence: ev };
    const { why: _gone, ...rest } = ev;
    return { ...ask, evidence: { ...rest, sheet: card } };
  };
  // a cited step's ask: its results drawn by the Result tab's own line (the run's cited-check record, matched by the quotes; else the quotes and values alone)
  const cited = ordered.some((a) => a.evidence?.results) ? readCitedChecks(run.runDir) : null;
  const withCited = (/** @type {any} */ ask) => {
    const { results, ...ev } = ask.evidence ?? {};
    if (!results) return ask;
    return { ...ask, evidence: { ...ev, cited: citedLineOfResults(results, cited) } };
  };
  // M13 piece 7 (9.4): the same reader as the grid's mark (filterUnsure), so the ask page and the grid never disagree
  const runInputs = readRunInputs(run.runDir);
  const filterUnsureRun = runInputs.ok && runInputs.entries.some(filterUnsure);
  const asks = ordered.map(withSheet).map(withCited).map((ask, i) => ({
    ...ask,
    ...deriveAskOpenFields(ask, hasHistoryRow, resume),
    reopen: reopenOffer(ask, openAskJson, resume, savedAnswerOf(run.runDir)?.askId === ask.askId),
    stuck: runStuckNow && resume?.askId === ask.askId,
    index: i + 1,
    total: ordered.length,
    stepName: stepInfo[i].step,
    stepLine: stepInfo[i].line,
    stepWhy: stepInfo[i].why,
    ...(filterUnsureRun ? { filterUnsure: true } : {}),
  })).map((a) => ({ ...a, statusLine: statusLineOf(a, false) }));
  // M11 am11 item 3: the Ask tab of an expired-ask run offers Remove from Needs you when the card is in Needs you now
  const needs = getRunNeeds({
    root, flow, runId, catalogue, resumeAttempt, nowMs: now(),
  });
  // M26 am2 item 1: the file inputs are looked at only when an Ask waits for the person (`waiting`, deriveAskOpenFields' one decision), and only that Ask carries the sentences;
  // the key is absent when none waits or every file is the same. M26 am3: the Ask tab, the stop before the write, the Your call card and `fwdloop show` all read these, so each says "NOTE: "
  const changed = asks.some((a) => a.waiting) ? changedInputLines(run.runDir).map(changedInputNoteText) : [];
  if (changed.length > 0) for (const a of asks) if (a.waiting) a.changed = changed;
  // M28 am3 item 2: a left-out last row, in the written file's own sentence, on the Ask that waits; the key is absent otherwise
  const leftOut = asks.some((a) => a.waiting) ? lastRowNotesOfRun(run.runDir) : [];
  if (leftOut.length > 0) for (const a of asks) if (a.waiting) a.leftOut = leftOut;
  return {
    flow, runId, asks, resume, blocks: groupAskBlocks(asks), needsYou: { tag: needs?.tag ?? null, removable: needs?.removable === true },
  };
}

/**
 * `GET /api/inbox` — every stop (parked ask, open or past) across every
 * flow under `root` (M4a-1 scope item 1), read-only, no answer controls
 * (those are M4b). Sorted open-first (soonest-expiring first — the most
 * urgent), then every past stop newest-answered-first; a row with neither a
 * known time-left nor a known answeredAt sorts last within its group rather
 * than being guessed into either end.
 *
 * hamr's 2026-09-27 live check: a run that has ended (its flow's own
 * history.jsonl carries a row for it) never contributes an open/unanswered
 * stop, no matter what its own ask.json/archive says — `legacyRunAsks`
 * already refuses to rebuild a stale slot into one, but `open` is ALSO
 * force-`false` here as a second, independent check (belt-and-braces on the
 * one thing the brief calls out by name: "the Inbox tab's open count counts
 * only truly open asks — parked run, no history row, unexpired, unanswered").
 * @param {{root: string, resumeAttempt?: (flow: string, runId: string) => any, catalogue?: any}} opts
 * @returns {any[]}
 */
export function listStops({ root, resumeAttempt, catalogue }) {
  const rows = [];
  // M20 am9f item 3: a run that has ended and whose files did not change since the last call is answered from the last call's rows. The clock and a live process matter only to a run
  // with no end row (an ended run's leftover ask.json is never rebuilt into an open ask, `legacyRunAsks`), so those are read again every call. The key is the run's own files and its flow's.
  const memory = openRunMemory('stops', root, catalogue);
  for (const flowName of listFlowNames(root)) {
    const flowDir = join(root, flowName);
    const historySig = flowFilesSig(flowDir);
    const history = { rows: /** @type {any[]|null} */ (null) }; // M20 am9f item 1: each flow's history is read once per call (by the first run that needs it) and shared with its runs
    for (const runId of listRunIds(flowDir)) {
      const run = resolveRunPath(root, flowName, runId);
      if (!run.ok) continue;
      rows.push(...memory.answer(run.runDir, `${historySig}|${runFilesSig(run.runDir)}`, resumeAttempt?.(flowName, runId) != null, () => {
        const ctx = loadRunContext(root, flowDir, run.runDir, flowName, runId, catalogue, null, undefined, { history, jobOnlyIfResumable: true });
        const end = ctx.historyRow;
        const hasHistoryRow = end !== null;
        const resume = hasHistoryRow ? null : deriveResumeState({ savedAnswer: savedAnswerOf(run.runDir), attempt: resumeAttempt?.(flowName, runId) ?? null, ask: readAsk(run.runDir) });
        // M4c amendment 2: stuck by the ONE rule (`stuckState`), marked on the ask whose answer is saved.
        const st = runStuck(run.runDir, resume);
        const stuckAskId = !hasHistoryRow && st.stuck ? (resume?.askId ?? null) : null;
        const openAskJson = hasHistoryRow ? null : readAsk(run.runDir);
        const savedAskId = savedAnswerOf(run.runDir)?.askId;
        // M6 amendment 4: read the job only for a run that ended stopped / cap-halted (and only when the caller gave the catalogue to read it with)
        const jobEdited = end !== null && isResumableEnding(end.outcome) && catalogue !== undefined && ctx.jobEdited;
        const runAsks = runAsksInOrder(run.runDir, hasHistoryRow, ctx.auditRows, end?.outcome === 'ask-expired', jobEdited).map((ask) => ({
          flow: flowName,
          runId,
          ...ask,
          ...deriveAskOpenFields(ask, hasHistoryRow, resume),
          // an expired ask still open to Reopen says why, by the same offer (and line) its Ask tab draws
          ...(ask.why ? {} : { why: reopenOffer(ask, openAskJson, resume, savedAskId === ask.askId)?.why }),
          stuck: stuckAskId !== null && ask.askId === stuckAskId,
          stuckLabel: stuckAskId !== null && ask.askId === stuckAskId ? st.label : null,
          stuckLine: stuckAskId !== null && ask.askId === stuckAskId ? signParts('[II]', st.label ?? '').line : null,
        }));
        // M4c item 4: a run with no end row, no ask waiting on the human and no
        // saved-but-unresumed answer, whose newest pid row is alive, is "working
        // on your <decision>" — marked on that run's newest answered ask (the
        // one the live process took). `runLiveness` is the ONE liveness rule.
        const nothingWaiting = !runAsks.some((r) => r.waiting || r.resume);
        if (!hasHistoryRow && nothingWaiting && st.liveness === 'running') {
          const answered = runAsks.filter((r) => WORKING_WORD[r.status]);
          const newest = answered.reduce((best, r) => (best === null || sortMs(r.answeredAt) >= sortMs(best.answeredAt) ? r : best), null);
          if (newest) newest.working = WORKING_WORD[newest.status];
        }
        return { keep: hasHistoryRow, value: runAsks };
      }));
    }
  }
  memory.close();
  return orderStops(rows).map((r) => {
    const glyph = stopGlyph(r);
    const row = glyph === null ? r : { ...r, glyph, word: SIGN_WORDS[glyph] };
    return { ...row, tone: stopTone(row), statusLine: statusLineOf(row, true) };
  });
}

/** M21 am9a 3d: an Inbox row's colour, the class its dot (`amber`, `stuck`, `grey`) or its status badge (`green`, `red`, `grey`) takes; the page keeps the pulse @param {any} r @returns {string} */
function stopTone(r) {
  if (r.working) return 'amber';
  if (r.stuck) return 'stuck';
  if (r.waiting || r.resume) return 'grey';
  return r.status === 'accepted' ? 'green' : r.status === 'redo' ? 'red' : 'grey';
}

/**
 * M21 am9 item 1 (OW4): the ONE writer of an ask's status line, for the Inbox row (`inbox`) and the Ask tab: `time left: <duration>`, `working on your <word>…`, or
 * `<status> · reason: <reason> · answered <date> · <why>`; null when the line is said elsewhere (the Ask tab's header says the resume label of an open ask with a saved answer).
 * The page re-says only the duration of `time left` every 2 s.
 * @param {any} row @param {boolean} inbox @returns {string|null}
 */
export function statusLineOf(row, inbox) {
  if (row.waiting) return `time left: ${durationText(row.timeLeftMs)}`;
  if (inbox) {
    if (row.stuck) return row.stuckLine || row.stuckLabel || null;
    if (row.working) return `working on your ${row.working}…`;
    if (row.open && row.resume) return row.resume.label ?? null;
  } else if (row.open && row.resume) return null;
  const bits = [row.statusText || row.status];
  if (row.reason) bits.push(`reason: ${row.reason}`);
  if (row.answeredAt) { const d = new Date(row.answeredAt); bits.push(`answered ${Number.isNaN(d.getTime()) ? row.answeredAt : d.toLocaleString()}`); }
  if (row.why) bits.push(row.why);
  return bits.join(' · ');
}

/** M20 am9f: reader + root -> the last full call's per-run answers @type {Map<string, {catalogue: any, runs: Map<string, {sig: string, value: any}>}>} */
const runMemory = new Map();
/**
 * THE one memory of finished runs, read by the runs list, the flows list and the Inbox. `answer` gives the last call's value while the run's stamp is the same and nothing in memory
 * is working on it (`live`), else it builds; `keep` is true only for a value that read no clock and no process. `close` (a call that walked EVERY run of the root) makes this call's
 * answers the memory, so a removed run or flow leaves it; a call that walked only some never closes.
 * @param {string} reader @param {string} root @param {any} catalogue
 */
export function openRunMemory(reader, root, catalogue) {
  const key = `${reader}\0${root}`;
  const last = runMemory.get(key);
  const old = last !== undefined && last.catalogue === catalogue ? last.runs : new Map();
  /** @type {Map<string, {sig: string, value: any}>} */
  const seen = new Map();
  return {
    /** @param {string} runDir @param {string} sig stamped BEFORE `build` reads @param {boolean} live @param {() => {value: any, keep: boolean}} build @returns {any} */
    answer(runDir, sig, live, build) {
      const hit = old.get(runDir);
      if (!live && hit !== undefined && hit.sig === sig) { seen.set(runDir, hit); return hit.value; }
      const { value, keep } = build();
      if (keep) seen.set(runDir, { sig, value });
      return value;
    },
    close() { runMemory.set(key, { catalogue, runs: seen }); },
  };
}
/** the stamp of a job's own folder @param {string} flowDir */
export const flowFilesSig = (flowDir) => stampsInside(flowDir, ['.']);
/** the stamp of every file in a run's folder and its asks/ and job/ folders: any file written, replaced, renamed or removed changes it @param {string} runDir */
export const runFilesSig = (runDir) => stampsInside(runDir, ['.', ASKS_DIR, RUN_JOB_DIR]);

/** ask status -> the answer's own word, for "working on your <word>…". */
const WORKING_WORD = { accepted: 'accept', redo: 'redo', reran: 'rerun' };

/** ms for sorting; NaN when the stamp is absent/unparseable. */
function sortMs(iso) {
  return typeof iso === 'string' ? Date.parse(iso) : NaN;
}

/**
 * The ONE ordering of the Inbox (M4c item 4, hamr 2026-09-30); the page renders
 * in the order given and stamps each row's `section`:
 *  1 waiting on you — least time left first ("runs out first"); a stuck run
 *    (amendment 2: answer saved, nobody carrying it on) after the timed asks;
 *  2 working on an answer you gave (`working`), or answer saved and resume not
 *    started (`resume`) — newest answer first;
 *  3 answered and expired asks — newest first (answeredAt, else expiresAt).
 * A row with no known time sorts last within its section, ties by input order.
 * @param {any[]} rows
 * @returns {any[]}
 */
export function orderStops(rows) {
  const sectionOf = (r) => ((r.waiting || r.stuck) ? 1 : (r.working || r.resume) ? 2 : 3);
  const key = (r) => {
    const t = sectionOf(r) === 3 ? (sortMs(r.answeredAt) || sortMs(r.expiresAt)) : sortMs(r.answeredAt);
    return Number.isFinite(t) ? t : NaN;
  };
  return rows
    .map((row, index) => ({ row: { ...row, section: sectionOf(row) }, index }))
    .sort((a, b) => {
      const sa = a.row.section;
      const sb = b.row.section;
      if (sa !== sb) return sa - sb;
      if (sa === 1) {
        if (!!a.row.stuck !== !!b.row.stuck) return a.row.stuck ? 1 : -1;
        const at = typeof a.row.timeLeftMs === 'number' ? a.row.timeLeftMs : Infinity;
        const bt = typeof b.row.timeLeftMs === 'number' ? b.row.timeLeftMs : Infinity;
        return at !== bt ? at - bt : a.index - b.index;
      }
      const ak = key(a.row);
      const bk = key(b.row);
      const aKnown = Number.isFinite(ak);
      const bKnown = Number.isFinite(bk);
      if (aKnown && bKnown && ak !== bk) return bk - ak;
      if (aKnown !== bKnown) return aKnown ? -1 : 1;
      return a.index - b.index;
    })
    .map(({ row }) => row);
}

/**
 * N for `Inbox (N)` (M4c item 3): asks open and not expired, across every flow
 * and run, plus stuck runs (amendment 2: the human must act). An answered ask
 * whose resume is carried on is not `waiting`, so not counted; a crashed one
 * (answer taken, process gone) is not stuck and not counted;
 * an expired ask is not `open`. The page only shows this number.
 * @param {any[]} rows `listStops` rows
 * @returns {number}
 */
export function inboxOpenCount(rows) {
  return rows.filter((r) => r.waiting || r.stuck).length;
}
