// M20 am8a item 1: the words the page asks instead of spelling them itself, built from the modules that own the facts (the panel injects the constant like the schedule choices: src/schedule-choices.js).
// The page is a classic script and cannot import; its client-made states (phase "revising" set by the page itself) have no server data to carry a flag, so it asks this list.
import { TAG } from './checkwords.js';
import { REASON_DECISIONS } from './ask.js';
import { REVISE_PHASES, NOT_GREEN_PHASES } from './panel/author.js';
import * as W from './refusalwords.js';
import { GENERIC_SAY } from './plain-checks.js';

/** M21 am12 batch 9f: the sentences the page draws on its own (a failed load, an unreachable panel, a client-made note), injected as `__FWDLOOP_PAGE_SAY__` beside the handed list (whose keys a guard pins). Each value is the owner's word (src/refusalwords.js); a `{}` marks the one fact the page puts in, `fillSay` below. */
export const pageSay = () => ({
  loadOutsideRoot: W.LOAD_OUTSIDE_ROOT, loadNotRecognised: W.PANEL_NOT_RECOGNISED, loadRunGone: W.LOAD_RUN_GONE, loadFailed: W.LOAD_FAILED,
  costUnknown: W.COST_UNKNOWN, atLeast: W.AT_LEAST_LEAD, runCostNotRecorded: W.RUN_COST_NOT_RECORDED, costAndTimeNotRecorded: W.COST_AND_TIME_NOT_RECORDED, noPricedSpend: W.NO_PRICED_SPEND,
  reasonToRunAnyway: W.REASON_REQUIRED_SAY, notQueued: W.TICKET_NOT_QUEUED, unreachableNotStarted: W.PANEL_UNREACHABLE_NOT_STARTED, runNotStopped: W.RUN_NOT_STOPPED,
  notAllowed: W.NOT_ALLOWED_LEAD, notGrantedCalled: W.NOT_GRANTED_CALLED, closeNotRun: W.CLOSE_NOT_RUN,
  liveParked: W.LIVE_PARKED_AT_NEW_ASK, liveFinished: W.LIVE_RUN_FINISHED, liveRerun: W.LIVE_RERUN_STARTED, answerApplied: W.ANSWER_APPLIED, noOutcome: W.noOutcomeText('{}'),
  askExpiredNoDoors: W.ASK_EXPIRED_NO_DOORS, askNothingLeft: W.askNothingLeftText('{}'), answerStarting: W.ANSWER_SAVED_STARTING, unreachableNotConfirmed: W.PANEL_UNREACHABLE_NOT_CONFIRMED,
  reasons: { redo: W.askRefusalText('ask-reason-needed', { decision: 'redo' }), rerun: W.askRefusalText('ask-reason-needed', { decision: 'rerun' }) }, askDefault: W.ASK_REFUSAL_DEFAULT,
  answerBrokenAside: W.ANSWER_BROKEN_SET_ASIDE, answerSavedStopped: W.ANSWER_SAVED_RUN_STOPPED, filterUnsure: W.FILTER_UNSURE_HINT, planCheckGeneric: GENERIC_SAY,
  fixMarkedBoxes: W.FIX_MARKED_BOXES, requestFailedNotSent: W.REQUEST_FAILED_NOT_SENT, modelsRetry: W.MODELS_UNREADABLE_RETRY, modelsReload: W.MODELS_UNREADABLE_RELOAD, tickModel: W.TICK_A_MODEL,
  noRevisesLeft: W.NO_REVISES_LEFT, notDraftedPointer: W.NOT_DRAFTED_POINTER, unreachableNotSent: W.PANEL_UNREACHABLE_NOT_SENT, signedNotStarted: W.signedNotStartedText('{}'), startNotFound: W.START_NOT_FOUND,
  cannotResume: W.CANNOT_RESUME, finishCardResume: W.FINISH_CARD_THEN_RESUME, cannotReuse: W.CANNOT_REUSE, finishCardReuse: W.FINISH_CARD_THEN_REUSE,
  keysFolderNotOpened: W.keysFolderNotOpenedText('{}'), modelsFailedTypeName: W.MODELS_FAILED_TYPE_A_NAME, typeBaseUrl: W.typeBaseUrlText('{}'), typePathFirst: W.TYPE_A_PATH_FIRST,
});

/** @returns {{tags: Record<string,string>, reasonDecisions: string[], reviseRunning: string[], notGreen: string[]}} tags: origin -> tag word; reasonDecisions: the decisions that need a reason; reviseRunning: phases where a revise or redraft runs; notGreen: phases where the draft ended red or stopped */
export const pageWords = () => ({ tags: { ...TAG }, reasonDecisions: [...REASON_DECISIONS], reviseRunning: [...REVISE_PHASES], notGreen: [...NOT_GREEN_PHASES] });
