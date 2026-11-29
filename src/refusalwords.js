// M21 am2 item 2 / am4: one owner for the signed "Nothing ..." tails and for the money refusals that were typed at several sites.
// A site passes facts, never a sentence. Tails are exactly as signed.
export const TAIL = Object.freeze({
  spent: 'Nothing spent.',
  signed: 'Nothing was signed.',
  saved: 'Nothing was saved.',
  started: 'Nothing started.',
});

/** The monthly limit cannot be read: one sentence for the card, the schedule, the CLI. @param {string} problem */
export const monthlyUnreadableText = (problem) => `${problem} — refusing rather than guess the monthly limit. ${TAIL.spent}`;

/** A run's spend record cannot be written at start. */
export const SPEND_NOT_RECORDED = `This run's spend could not be recorded, so it did not start. ${TAIL.spent}`;

/** A run's spend record cannot be read on resume or continue. */
export const SPEND_RECORD_UNREADABLE = `This run's spend record cannot be read, so it will not be resumed. ${TAIL.spent}`;

/** The same on the Resume box, where nothing was signed rather than spent. */
export const SPEND_RECORD_UNREADABLE_BOX = `This run's spend record cannot be read. ${TAIL.signed}`;

/** A bad monthly limit typed in Settings. */
export const MONTHLY_LIMIT_BAD = `The monthly limit must be a number above 0, or empty for no limit. ${TAIL.saved}`;

/** No price to hold for a draft round. */
export const NO_PRICE_TO_HOLD = 'Tick a model in Settings > Providers with both prices first.';

/**
 * The smallest cap a Resume accepts: the next whole cent above what is spent, but never under the cap floor. ONE function for the
 * door's refusal and the page's note, so the "at least $X" it names is itself accepted.
 * @param {number} spentUsd @param {number} floorUsd
 */
export function leastResumeCapUsd(spentUsd, floorUsd) {
  const aboveSpent = Math.ceil(spentUsd * 100 + 1e-6) / 100;
  return Math.max(aboveSpent, Math.ceil(floorUsd * 100 - 1e-6) / 100);
}

/**
 * The one sentence for a cap that is not above what is already spent (a Resume's door and note, and the Cap note of a card that belongs to a draft, M4d am23).
 * @param {number} spentUsd @param {number} floorUsd
 */
export function capAboveSpentText(spentUsd, floorUsd) {
  return `The cap must be above what is already spent (at least $${leastResumeCapUsd(spentUsd, floorUsd).toFixed(2)}).`;
}

// M21 am4 item 4: the cost words. A cost that is not known is never $0 and always reads COST_UNKNOWN; a floor reads "at least $X".
export const COST_UNKNOWN = 'cost unknown';
export const NO_ROUND_PRICED = 'no model round has been priced yet';
export const NO_PRICED_SPEND = 'no priced spend yet';

/** Money to 4 places, trailing zeros kept to 2 (`0.05`, `0.0016`). @param {number} n */
export const usdText = (n) => `$${String(Math.round(n * 1e4) / 1e4).replace(/^(\d+)$/, '$1.00').replace(/^(\d+\.\d)$/, '$10')}`;

// M21 am5 item 1: the Ask line and its wait. One wait sentence for the card and the Run door; the three Ask-mark reds and the old "ask at line N" form.
export const ASK_WAIT_BAD = 'The ask wait must be a whole number with s, m or h, such as 30m or 1h.';
/** The card's refusal of an Ask line it cannot read (the `Line N ("...")` frame is the card's). */
export const ASK_FORM_BAD = 'is not an ask. Write it as "Ask: question" or "Ask 2h: question" (s for seconds, m for minutes, h for hours).';
/** @param {number} line */
export const askWaitMissingText = (line) => `The Ask on line ${line} has no wait. Write it like "Ask 30m:".`;
const ASK_MARK_WHY = Object.freeze({
  'no-words': 'there are no words after the mark',
  'wait-zero': 'the wait must be more than 0',
  'bad-mark': 'it is not "Ask:" or "Ask 30m:"',
});
/** A bad Ask mark. @param {number} line @param {'no-words'|'wait-zero'|'bad-mark'} why @param {string} text */
export const askMarkBadText = (line, why, text) => `Line ${line}: ${ASK_MARK_WHY[why]}: "${text}"`;
/** The retired `guardrail: ask at line N` form. @param {number} line */
export const askOldFormText = (line) => `Line ${line}: mark the line itself with "Ask:" (or "Ask 30m:") instead of writing an ask below.`;

// M21 am5 item 2: the answer, reopen and stop doors. A door returns `{ code, facts }`; this table is the only place a code becomes its sentence, for the panel and the CLI alike.
// The developer detail (askId, run path, file name, system error) stays in the door's own `detail` and the developer log, never in a sentence here.
/** A saved answer that cannot be read (the Ask tab's label and the resume's red say this one sentence). */
export const ANSWER_UNREADABLE = 'Your saved answer could not be read.';
/** The signed words for a resume lock with no holder (the resume red and the Resume offer). */
export const OLD_LOCK_SAY = 'An old resume lock is in the way.';
const ASK_SAY = Object.freeze({
  'ask-closed': 'This ask is no longer open.',
  'ask-answered': 'This ask was already answered.',
  'ask-deadline-unreadable': 'This ask\'s deadline could not be read.',
  'ask-stop-accept-only': 'This stop takes Accept only. Not now is Stop.',
  'ask-nothing-to-accept': 'There is no draft to accept.',
  'ask-decision-unknown': 'That answer is not recognised.',
  'answer-not-saved': 'Your answer could not be saved.',
  'ask-unreadable': 'This ask cannot be read.',
  'reopen-not-expired': 'This ask has not run out of time yet.',
  'reopen-answer-saved': 'Your answer is saved. Continue the run instead.',
  'reopen-late-not-cleared': 'Could not clear the late answer; nothing was reopened.',
  'reopen-already': 'This ask was already reopened.',
  // item 3: resume after an answer, the lock, and the stop
  'resume-not-waiting': 'This run is not waiting for an answer.',
  'resume-state-unreadable': 'This run\'s saved state cannot be read.',
  'resume-other-job': 'This run was waiting under a different job.',
  'resume-job-changed': 'The job saved with this run is not the job it was waiting under.',
  'resume-no-answer': 'No answer has been given yet.',
  'resume-answer-unreadable': ANSWER_UNREADABLE,
  'resume-answer-other-ask': 'The saved answer is for a different ask.',
  'resume-locked': 'This run is already being resumed by another process.',
  'resume-lock-old': OLD_LOCK_SAY,
  'resume-lock-failed': 'The resume could not start.',
  'stop-failed': 'The stop failed: the Ask could not be set aside.',
});
const REASON_SAY = Object.freeze({
  redo: 'Please write a reason for the redo.',
  rerun: 'Please write a reason for the rerun.',
});
/** What a person reads when a door gives no code, or one this table does not know. */
export const ASK_REFUSAL_DEFAULT = 'That did not go through. Reload the page to see where this run stands.';
/**
 * The sentence of an answer, reopen or stop refusal. `facts.decision` names a redo or rerun that needs a reason; `facts.reopen` is true on the panel, where an expired ask can be reopened (the CLI has no reopen verb).
 * @param {string|undefined} code @param {{ decision?: string, reopen?: boolean, reds?: string, id?: string, goal?: string }} [facts]
 */
export function askRefusalText(code, facts = {}) {
  if (code === 'ask-expired') return facts.reopen === true ? 'The time to answer ran out. Reopen it to give it more time.' : 'The time to answer ran out.';
  if (code === 'resume-job-unreadable') return `The job could not be read again: ${facts.reds ?? ''}.`;
  if (code === 'input-changed') return `The input "${facts.id}" changed while the run waited.`;
  if (code === 'input-missing') return `The input "${facts.id}" is missing.`;
  if (code === 'ask-nobody-answered') return `Step "${facts.goal}": nobody answered in time.`;
  if (code === 'ask-answer-unrecognised') return `Step "${facts.goal}": that answer is not recognised.`;
  if (code === 'ask-reason-needed') return REASON_SAY[facts.decision ?? 'redo'] ?? REASON_SAY.redo;
  return (typeof code === 'string' && Object.prototype.hasOwnProperty.call(ASK_SAY, code) ? ASK_SAY[/** @type {keyof typeof ASK_SAY} */ (code)] : undefined) ?? ASK_REFUSAL_DEFAULT;
}

// The refusals the panel server names (`refused`), as the page used to spell them. The server sends the sentence; the page prints it.
const REFUSED_SAY = Object.freeze({
  'already-resuming': 'This run is already carrying on. Wait a moment, then look again.',
  'no-saved-answer': 'There is no saved answer to continue from.',
  'run-ended': 'This run has already ended.',
  'lock-has-holder': 'Something is working on this run now, so the old lock was left alone. Look again in a moment.',
  'no-lock': 'The old lock is already gone. Continue the run instead.',
  'lock-outside-run': 'That run can\'t be found.',
  'flow-outside-root': 'That run can\'t be found.',
  'bad-flow': 'That run can\'t be found.',
  'bad-runId': 'That run can\'t be found.',
  'askid-required': 'That click was not understood. Reload the page and try again.',
  'body-not-json': 'That click was not understood. Reload the page and try again.',
  'body-too-large': 'That is too long to send. Please shorten your reason.',
  'origin-not-own': 'The panel does not recognise this page. Reload it.',
  'host-not-own-address': 'The panel does not recognise this page. Reload it.',
  internal: 'Something went wrong inside the panel. Nothing was changed.',
});
/** The sentence of a refusal the panel server names, or undefined when it names none of these. @param {string} name */
export const refusedSay = (name) => (Object.prototype.hasOwnProperty.call(REFUSED_SAY, name) ? REFUSED_SAY[/** @type {keyof typeof REFUSED_SAY} */ (name)] : undefined);

/** A run stopped by the person at its Ask: the red the run ends with (the recorded `where`, `stopped at the ask of step N`, is the ledger's own). @param {number} step the 1-based step */
export const stoppedAtAskText = (step) => `stopped by you at the ask of step ${step}`;

// M21 am5 item 4: the words shown for an Ask. The old-ask and evidence words (Ask tab), and the Audit gap lines NEW runs write (a stored row is never reworded).
export const QUESTION_NOT_KEPT = 'question not kept';
export const DRAFT_NOT_KEPT = 'draft not kept';
/** Evidence of an ask that cannot be read: one sentence for every cause (the cause goes to the developer, never here). */
export const NO_DRAFT_WHY = 'no draft on file';
export const OLD_ASK_WHY = 'an old ask that can no longer be answered; shown for the record';
export const ASK_STEP_UNKNOWN_WHY = 'The step for this ask could not be told.';
// The Audit gap lines. The caller passes each time already written `MM/DD HH:MM` (`shortStamp`, src/summary-words.js).
/** @param {string} at @param {string} was @param {string} now */
export const reopenedGapText = (at, was, now) => `reopened by you at ${at}; deadline ${was} -> ${now}`;
/** @param {string} at */
export const lockRemovedGapText = (at) => `removed by you at ${at}`;
/** @param {string} at */
export const stopAskedGapText = (at) => `stop asked by you at ${at}`;
export const STOP_NOT_HONOURED_GAP = 'not honoured: the run had already ended';

// M21 am5 item 5: the two reds after the signed stop before the write (src/send.js). The hashes go to the result's `detail`, never into the sentence.
export const NO_ACCEPT_RECORDED = 'No accepted result was recorded for this accept, so nothing was written.';
export const RESULT_CHANGED_AFTER_ACCEPT = 'The result changed after you accepted it, so nothing was written.';
