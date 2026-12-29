// M21 am2 item 2 / am4: one owner for the signed "Nothing ..." tails and for the money refusals that were typed at several sites.
// A site passes facts, never a sentence. Tails are exactly as signed.
import { ASK_FILE } from './runnames.js';
import { plural } from './plural.js';

export const TAIL = Object.freeze({
  spent: 'Nothing spent.',
  signed: 'Nothing was signed.',
  saved: 'Nothing was saved.',
  started: 'Nothing started.',
});

/** The monthly limit cannot be read: one sentence for the card, the schedule, the CLI. @param {string} problem */
export const monthlyUnreadableText = (problem) => `${problem} — refusing rather than guess the monthly limit. ${TAIL.spent}`;

/** M21 am10 item 6: a model price that cannot be read, for a run (`start`) or a draft (`draft`): one sentence for the CLI and the Model box. @param {string} problem @param {'start'|'draft'} word */
export const priceUnreadableText = (problem, word) => `${problem} — refusing to ${word} rather than guess the price. ${TAIL.spent}`;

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
/** M21 am11 item 2: the ONE four-decimal money text (server side): `$0.0016`, `at least $0.0016` (a floor: `spendComplete` false), `cost unknown` for anything that is not a number (never `$0`). @param {unknown} n @param {boolean} [spendComplete] */
export const costText = (n, spendComplete = true) => {
  if (typeof n !== 'number') return COST_UNKNOWN;
  return spendComplete === false ? `at least $${n.toFixed(4)}` : `$${n.toFixed(4)}`;
};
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
/** A run's saved state record that cannot be read (resume and continue). */
export const STATE_UNREADABLE = 'This run\'s saved state cannot be read.';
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
  'resume-state-unreadable': STATE_UNREADABLE,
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
  if (code === 'input-missing') return inputMissingText(String(facts.id));
  if (code === 'ask-nobody-answered') return `Step "${facts.goal}": nobody answered in time.`;
  if (code === 'ask-answer-unrecognised') return `Step "${facts.goal}": that answer is not recognised.`;
  if (code === 'ask-reason-needed') return REASON_SAY[facts.decision ?? 'redo'] ?? REASON_SAY.redo;
  return (typeof code === 'string' && Object.prototype.hasOwnProperty.call(ASK_SAY, code) ? ASK_SAY[/** @type {keyof typeof ASK_SAY} */ (code)] : undefined) ?? ASK_REFUSAL_DEFAULT;
}

/** the page's own load failure for a 403 the server did not name, and the server's origin and host refusals */
export const PANEL_NOT_RECOGNISED = 'The panel does not recognise this page. Reload it.';
// The refusals the panel server names (`refused`), as the page used to spell them. The server sends the sentence; the page prints it.
/** a run that a resume has already taken over: the server's refusal word and the Resume door's own */
export const ALREADY_RESUMING_SAY = 'This run is already carrying on. Wait a moment, then look again.';
const REFUSED_SAY = Object.freeze({
  'already-resuming': ALREADY_RESUMING_SAY,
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
  'origin-not-own': PANEL_NOT_RECOGNISED,
  'host-not-own-address': PANEL_NOT_RECOGNISED,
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

// M21 am7 (signed 2026-11-30): a run's red, stop and ending reasons. A site passes a code and the facts; the sentence comes out here. Only the developer words leave a sentence
// (run-folder file names, hash, frozen, primitive, catalogue, arbiter, preflight, function, class and field names); every name, number, kind and system message stays.

// item 1: the job will not run
/** A verb this version cannot run. @param {string} verb @param {number|null} [line] the job line, when the caller has one */
export const verbCannotRunText = (verb, line = null) => (line === null ? `The job uses "${verb}", which this version cannot run yet.` : `Line ${line} uses "${verb}", which this version cannot run yet.`);
/** @param {string} verb */
export const verbUnknownText = (verb) => `The job uses "${verb}", which this version does not know.`;
/** @param {string} message the system's own message */
export const fileScopeBadText = (message) => `The files this step may use could not be set up: ${message}.`;
/** @param {number} line @param {string} tool @param {string} server */
export const toolNotListedText = (line, tool, server) => `Line ${line} uses the tool "${tool}", which this job does not list for "${server}".`;
/** @param {string} server */
export const noToolUsedText = (server) => `No line of this job uses a tool of "${server}".`;
/** A run id used before. @param {string} runId @param {string} file `ask.json` is a question, anything else an answer */
export const runIdUsedText = (runId, file) => `The run "${runId}" already holds ${file === ASK_FILE ? 'a question' : 'an answer'} from an earlier run. Use a new run id.`;
/** @param {string} tool @param {string} server */
export const toolNotSetUpText = (tool, server) => `The tool "${tool}" of "${server}" could not be set up for this run.`;

// item 2: the run's inputs
/** am5's sentence, one writer. @param {string} id */
export const inputMissingText = (id) => `The input "${id}" is missing.`;
/** @param {string|null} role the input, when the caller knows it */
export const inputsNotSavedText = (role) => (role === null ? 'This run saved no inputs.' : `The input "${role}" cannot be read: this run saved no inputs.`);
/** @param {string} role */
export const inputUnknownText = (role) => `This run has no input called "${role}".`;
/** @param {string} role */
export const inputTableMissingText = (role) => `The run did not record the table of the input "${role}" when it started.`;
/** @param {string[]} ids one or several inputs that changed after the run started */
export const inputsChangedText = (ids) => (ids.length === 1 ? `The input "${ids[0]}" changed after this run started.` : `The inputs ${ids.map((i) => `"${i}"`).join(', ')} changed after this run started.`);
/** @param {string} role */
export const checkNoSourceText = (role) => `The check could not read the input "${role}": the run kept no copy of it.`;
export const CHECK_NO_SHEET = 'The check could not read the table of this run\'s inputs: the run kept no copy of it.';
/** @param {string} id @param {string} path */
export const inputUnreadableText = (id, path) => `The input "${id}" cannot be read at ${path}.`;
/** @param {string} id */
export const inputNotTableText = (id) => `The input "${id}" is not a proper table: a row has more or fewer cells than the header, or a column name repeats. Fix the sheet.`;
/**
 * A .docx input that cannot be read. `fault` is docx.js's typed fault.
 * @param {string} role @param {{code: string, message?: string, name?: string, method?: number, expected?: number, got?: number, bytes?: number, limit?: number}} fault
 */
export function docxFaultText(role, fault) {
  const d = `The .docx input "${role}"`;
  switch (fault.code) {
    case 'read': return `The input "${role}" could not be read: ${fault.message}.`;
    case 'not-zip': return `The input "${role}" is not a valid .docx file (its zip directory is missing or damaged).`;
    case 'no-part': return `${d} has no ${fault.name} part.`;
    case 'truncated': return `${d} is cut short (truncated).`;
    case 'unpack': return `${d} could not be unpacked: ${fault.message}.`;
    case 'method': return `${d} uses a compression this version cannot read (method ${fault.method}; it reads stored and deflate).`;
    case 'size': return `${d} does not unpack to its stated size (expected ${fault.expected} bytes, got ${fault.got}).`;
    case 'crc': return `${d} is damaged: its content does not match its checksum.`;
    case 'no-data': return `${d} holds no text data.`;
    case 'too-large': return `${d} is too large to read (${fault.bytes} bytes; the limit is ${fault.limit}).`;
    default: return `${d} unpacks to more than the limit of ${fault.limit} bytes.`;
  }
}

// item 3: a run's saved records
/** @param {'invalid-json'|'not-object'|'no-inputs'|'not-list'} defect @param {string} [message] the parse message */
export function runRecordText(defect, message = '') {
  const why = { 'invalid-json': `it is not valid JSON — ${message}`, 'not-object': NOT_A_JSON_OBJECT, 'no-inputs': 'it has no inputs', 'not-list': 'its inputs are not a list' }[defect];
  return `This run's record of its inputs cannot be read: ${why}.`;
}
/** @param {number} spent */
export const spendBelowZeroText = (spent) => `This run's saved spend is below zero (${spent}), so it cannot be resumed.`;
/** @param {unknown} value */
export const deadlineBadText = (value) => `This run's saved ask deadline ("${value}") is not a date, so it cannot be resumed.`;
export const STOP_RECORD_NO_STEP = 'This run\'s saved stop record names no step number, so it cannot be continued.';
/** @param {number} step @param {number} steps */
export const stopRecordPastText = (step, steps) => `This run's saved stop record names step ${step}, but the job has only ${steps} steps.`;
/** @param {string} id @param {string} message */
export const resultNotJsonText = (id, message) => `The saved result "${id}" of this run cannot be read: it is not valid JSON — ${message}.`;
/** A saved result a resume or continue needs. @param {string} id @param {'resumed'|'continued'} verb @param {string|null} reason null = missing */
export const savedResultText = (id, verb, reason) => (reason === null ? `The saved result "${id}" of this run is missing, so it cannot be ${verb}.` : `The saved result "${id}" of this run cannot be read (${reason}), so it cannot be ${verb}.`);
/** @param {string} id @param {string} goal @param {string|null} reason */
export const askResultText = (id, goal, reason) => (reason === null ? `The result "${id}" that the Ask of step "${goal}" shows is missing.` : `The result "${id}" that the Ask of step "${goal}" shows cannot be read (${reason}).`);
/** @param {string} id @param {string} goal @param {string|null} reason */
export const wholeJobResultText = (id, goal, reason) => (reason === null ? `The saved result "${id}" of step "${goal}" is missing, so the whole job cannot be shown.` : `The saved result "${id}" of step "${goal}" cannot be read (${reason}), so the whole job cannot be shown.`);
/** @param {string} reason */
export const reportSheetUnreadableText = (reason) => `The report cannot read the saved sheet of this run: ${reason}.`;
// M21 am8 item 12: the ONE reader of a file inside a folder (src/inside.js) says it by the kind of folder its caller passed (never guessed from the path).
// A run's own folder keeps am7's four sentences (its file names are developer words); a job's own folder says the part by role; any other read names the file.
export const JOB_PART = Object.freeze({ 'prose.txt': 'text', 'declaration.json': 'plan', 'signature.json': 'signature' });
/**
 * @param {'run'|'job'|'named'} kind @param {'link'|'outside'|'not-found'|'not-read'} why @param {string} rel the file, relative to the folder it was read in @param {string} [message] the system's message
 */
export function fileRefusedText(kind, why, rel, message = '') {
  const part = kind === 'job' ? JOB_PART[/** @type {keyof typeof JOB_PART} */ (rel.split('/').pop() ?? '')] : undefined;
  if (kind === 'run') {
    if (why === 'link') return 'A file of this run is a link, so it was not read.';
    if (why === 'outside') return 'A file of this run is outside its folder, so it was not read.';
    return why === 'not-found' ? `A file of this run could not be found: ${message}.` : `A file of this run could not be read: ${message}.`;
  }
  if (part !== undefined) {
    if (why === 'link') return `The job's ${part} is a link, so it was refused.`;
    if (why === 'outside') return `The job's ${part} is outside its folder, so it was refused.`;
    return `The job's ${part} could not be read: ${message}.`;
  }
  if (why === 'link') return `"${rel}" is a link, so it was not read.`;
  if (why === 'outside') return `"${rel}" is outside its folder, so it was not read.`;
  return why === 'not-found' ? `"${rel}" could not be found: ${message}.` : `"${rel}" could not be read: ${message}.`;
}
/** @param {string} a @param {string} b @param {string} emits */
export const acceptedTwiceText = (a, b, emits) => `This run has more than one accepted answer (${a}, ${b}) for the step "${emits}", so it cannot tell which result to write.`;

// item 4: checks and the answers they judge
/** @param {unknown} what the fault or the system message */
export const checkNotFinishedText = (what) => `A check of this step could not finish: ${what}.`;
/** @param {string} id @param {string} kind @param {string|undefined} detail */
export const checkStoppedText = (id, kind, detail) => checkNotFinishedText(`the ${id} check stopped (${kind}${detail ? `: ${detail}` : ''})`);
/** @param {number|string} lines */
export const quotesMissingText = (lines) => `The quotes of line ${lines} are not available to this run, so its numbers could not be checked.`;
export const ANSWER_SHAPE_CITED = 'The answer must be an object shaped {results: [{quote, values}]}.';
export const ANSWER_SHAPE_ITEMS = 'The answer must be an object shaped {results: [...]}.';
/** @param {string} got @param {boolean} [forNumbers] */
export const answerShapeTextText = (got, forNumbers = false) => (forNumbers ? `The answer must be an object shaped {text: string} so its numbers can be read, got ${got}.` : `The answer must be an object shaped {text: string}, got ${got}.`);
/** @param {string[]} keys the quoted keys @param {number} more */
export const extraKeysText = (keys, more) => `The answer has key(s) ${keys.map((k) => `"${k}"`).join(', ')}${more > 0 ? ` and ${more} more` : ''} besides "text"; the check reads "text" only, so put the whole answer in "text".`;
export const NO_INVOICE_LINES = 'The text has no non-empty lines to check against the lines per invoice.';
/** @param {number} n @param {number} per */
export const invoiceLinesText = (n, per) => `The text has ${n} non-empty line(s), not a multiple of the ${per} lines per invoice.`;
export const CHECK_RETIRED_CITE = 'This step\'s check is the retired cell cite, which no longer runs. Draft the job again.';
/** @param {string} kind */
export const checkUnknownText = (kind) => `This step has an unknown kind of check ("${kind}").`;
/** @param {string} goal */
export const stepNotDoneText = (goal) => `Step "${goal}" did not say whether it finished.`;
/** M21 am13c item 3: the plain phrase for each tool a step can call, shown in the Rounds table's Action column; a tool not on this table (an MCP tool) keeps its own name. The one table; the page holds none. */
const ACTION_WORDS = Object.freeze({
  // borrowed-from: bareloop src/refusalwords.js@v0.67.0 (ee2bf367) (M23 piece H: a0ac918d, the read tool is `read`, because it also lists folders; fwd's tool name is `read`, the tag's second key `shell_read` is bareloop's name and no fwd row carries it)
  read: 'read', grep: 'searched a file', write: 'wrote a file', edit: 'changed a file', readDocx: 'read a Word file', addressCells: 'read as a sheet',
  recall: 'searched the files', get: 'read back a part', impact: 'found what uses it', related: 'found linked files', recent: 'listed recent changes',
  compress: 'read a function\'s outline', stash: 'set text aside', peek: 'glanced at set-aside text',
});
/** @param {string} tool */
export const actionWords = (tool) => (Object.hasOwn(ACTION_WORDS, tool) ? /** @type {Record<string, string>} */ (ACTION_WORDS)[tool] : tool);
/** M21 am13c item 1: the step's top-bar totals, `2 AI calls · 4 actions` (one form: `1 AI call`, `1 action`). @param {number} calls @param {number} actions */
export const actionTotalsText = (calls, actions) => `${plural(calls, 'AI call', 'AI calls')} · ${plural(actions, 'action', 'actions')}`;
// borrowed-from: bareloop src/refusalwords.js@v0.65.0 (:2146, `leg-stop/you-stopped`)
/** M21 am13 item 1 (copied from bareloop v0.65.0 src/refusalwords.js `leg-stop/you-stopped`): why a step's try ended when the person pressed Stop; the words of the Grouped Audit's stopped row. */
export const STOPPED_BY_YOU_REASON = 'you pressed Stop';
// borrowed-from: bareloop src/panel/server.js@v0.65.0 (:439, `legDividersFor`)
/** M21 am13 item 1 (bareloop v0.65.0 src/panel/server.js `legDividersFor`): the Grouped Audit's divider between a stopped try and the next; `resumedAt` is already written `MM/DD HH:MM`, or null (`resumed at an unknown time`). @param {string} reason @param {string|null} resumedAt */
export const stopDividerText = (reason, resumedAt) => `stopped: ${reason} · resumed ${resumedAt ? resumedAt : 'at an unknown time'}`;
// borrowed-from: bareloop src/refusalwords.js@v0.65.0 (:2142, `leg-stop/money-cap`)
/** M21 am13f item 1 (copied from bareloop v0.65.0 src/refusalwords.js `leg-stop/money-cap`): why a step's try ended when the money cap was reached; the words of the capped fold's header and of the divider after it. @param {string} money the run's spend at that halt, already written (`at least $0.0125`) */
export const moneyCapReachedReason = (money) => `money cap reached (${money})`;
/** @param {string} goal @param {string} blocker */
export const stepSaysNotDoneText = (goal, blocker) => `Step "${goal}" says it did not finish: ${blocker}${blocker.endsWith('.') ? '' : '.'}`;
/** @param {string} goal @param {'nothing'|'string'|'text'|'fields'|'object'} what */
export const stepProducedText = (goal, what) => `Step "${goal}" produced ${{ nothing: 'nothing', string: 'an empty string', text: 'empty text', fields: 'no fields', object: 'an empty object' }[what]}.`;

// item 5: the model's own failures
/** @param {string} out @param {string} thinking @param {string} limit the three facts, already said */
export const modelCutOffText = (out, thinking, limit) => `The model's answer was cut off at the output limit before it saved an answer: ${out}, ${thinking}; ${limit}.`;
/** @param {number|string} tokens */
export const modelCutOffShortText = (tokens) => `The model's answer was cut off at the output limit (${tokens} tokens) before it saved an answer.`;
/** @param {string} error @param {string|undefined} raw */
export const modelBadJsonText = (error, raw) => `The model's answer was not valid JSON twice in a row (${error})${raw === undefined ? '' : `; raw: ${raw}`}.`;
/** @param {unknown} stop @param {boolean} twice @param {string} textJson */
export const modelTextOnlyText = (stop, twice, textJson) => `The model ended its round (${stop}) with text and did not save its answer, ${twice ? 'twice in a row' : 'even when it was made to save and when it was asked again without being made to'}. Text: ${textJson}`;
export const MODEL_ROUND_UNPRICED = 'A model round was not priced: cost unknown.';
/** @param {string} goal @param {number} attempt */
export const stepRoundUnpricedText = (goal, attempt) => `Step "${goal}", try ${attempt}: a model round was not priced: cost unknown (never counted as $0).`;
export const MODEL_USED_ALL_ROUNDS = 'The model used all its rounds without giving a clean answer.';
export const MODEL_NO_ANSWER = 'The model gave no answer.';
/** @param {string} goal @param {number} attempt @param {string|undefined} red the provider's sentence */
export const stepProviderFailedText = (goal, attempt, red) => `Step "${goal}", try ${attempt}: ${red ?? 'the AI call failed twice in a row'}.`;
/** @param {string} message */
export const providerFailedText = (message) => `The AI call failed: ${message}`;
/** @param {string} message */
export const modelTimedOutText = (message) => `The model did not answer in time: ${message}`;

// item 6: how a step ends, redo, write and resume
/** @param {string} goal @param {unknown} red */
export const stepRanOutText = (goal, red) => `Step "${goal}" ran out of tries: ${red}`;
/** @param {string} goal @param {unknown} red */
export const stepSameAgainText = (goal, red) => `Step "${goal}" had the same problem again, so it stopped: ${red}`;
/** @param {string} goal @param {unknown} red @param {string} verdict the closer's verdict */
export const stepCheckCouldNotJudgeText = (goal, red, verdict) => `Step "${goal}": a check could not judge the answer: ${red} (${verdict === 'unparseable' ? 'the answer could not be read' : 'the check crashed'})`;
/** @param {string} goal @param {unknown} red */
export const stepRedText = (goal, red) => `Step "${goal}": ${red}`;
/** @param {string} id */
export const rerunExistsText = (id) => `The new run "${id}" for this rerun already exists.`;
/** @param {number} line */
export const noDestinationSignedText = (line) => `Line ${line} has no destination signed for it, so nothing was written.`;
/** @param {string} goal */
export const noStepToWriteText = (goal) => `The write step "${goal}" has no earlier step to write out, so nothing was written.`;
/** @param {string} id @param {string} goal @param {string|null} reason */
export const writeResultText = (id, goal, reason) => (reason === null ? `The saved result "${id}" for step "${goal}" is missing, so nothing was written.` : `The saved result "${id}" for step "${goal}" cannot be read (${reason}), so nothing was written.`);
export const ACCEPTED_NOT_WHOLE = 'The accepted answer is not the whole job\'s text, so nothing was written.';
/** @param {string} path */
export const wroteZeroBytesText = (path) => `The file "${path}" was written with 0 bytes.`;
export const NO_RESULT_TO_WRITE = 'There is no result to write (it is missing, or reading it was refused), so nothing was written.';
/** @param {string} json */
export const resultNotObjectText = (json) => `The result to write is not an object (got ${json}), so nothing was written.`;
export const NO_REPORT_TO_WRITE = 'There is no report to write, so nothing was written.';
/** @param {string} job @param {number} max */
export const reportNamesTakenText = (job, max) => `Every name for today's report of "${job}" is taken (up to -${max}), so nothing was written.`;
export const NOTHING_TO_RESUME = 'This run did not stop at its cap or by Stop (no stop record was kept), so there is nothing to resume. Start a new run instead.';
/** @param {string} was @param {string} asked */
export const stoppedUnderOtherJobText = (was, asked) => `This run was stopped under the job "${was}", not under "${asked}".`;
export const STOP_JOB_CHANGED = 'The job saved with this run is not the job it was stopped under.';

// item 7: the destination
/** @param {string} target */
export const destinationNotFileText = (target) => `The destination "${target}" is not a "file:<path>" destination.`;
/** @param {string} target @param {string} dir */
export const destinationNoFullPathText = (target, dir) => `The destination "${target}" has no full path, so it must stay inside the fwdloop folder, and it does not (${dir}).`;
/** @param {string} target @param {string} real */
export const destinationLinkOutsideText = (target, real) => `The destination "${target}" is a link that points outside the fwdloop folder (${real}).`;
/** @param {string} target @param {string} dir */
export const destinationNotFolderText = (target, dir) => `The destination "${target}" is not an existing folder (${dir}).`;
/** @param {string} target @param {string} real */
export const destinationFlowRootText = (target, real) => `The destination "${target}" is the flow root (${real}), which fwdloop keeps for its own files.`;
/** @param {string} target @param {string} what the kept folder, in words @param {string} real */
export const destinationKeptText = (target, what, real) => `The destination "${target}" is ${what} (${real}), which fwdloop keeps for its own files.`;
/** @param {string} dir @param {string} code */
export const destinationNotWritableText = (dir, code) => `The destination folder "${dir}" is not writable (${code}).`;

// item 8: the run id, the job copy, signatures and signed values
export const RUN_ID_NOT_TEXT = 'A run id must be text.';
export const RUN_ID_EMPTY = 'A run id cannot be empty.';
/** @param {number} n */
export const runIdLengthText = (n) => `A run id has ${n} characters; it must have 1 to 128.`;
/** @param {string} id @param {string} ch */
export const runIdStartText = (id, ch) => `The run id "${id}" must start with a letter or digit; it starts with "${ch}".`;
/** @param {string} id @param {number} i @param {string} ch */
export const runIdCharText = (id, i, ch) => `In the run id "${id}", character ${i} ("${ch}") is not a letter, a digit, ".", "-" or "_".`;
/** @param {string} id */
export const runIdDotsText = (id) => `The run id "${id}" must not contain "..".`;
/** @param {string} id */
export const runIdOutsideText = (id) => `The run id "${id}" points outside the job's runs folder, so it was refused.`;
/** @param {string} real */
export const runsFolderLinkText = (real) => `The "runs" folder of this job is a link that points outside the job's folder (${real}), so it was refused.`;
/** @param {string} id @param {string} real */
export const runIdLinkText = (id, real) => `The run id "${id}" is a link that points outside the runs folder (${real}), so it was refused.`;
/** @param {string} path @param {string} message */
export const folderNotFoundText = (path, message) => `The folder "${path}" could not be found: ${message}.`;
/** @param {number} tries */
export const runNameTriesText = (tries) => `A name for the new run could not be reserved after ${tries} tries.`;
/** @param {string} message */
export const runNameNotReservedText = (message) => `A name for the new run could not be reserved: ${message}.`;
/** @param {string} message */
export const jobCopyUnreadText = (message) => `The job could not be copied into this run: a job file could not be read (${message}).`;
export const JOB_COPY_EXISTS = 'This run already has its own copy of the job (never overwritten).';
/** @param {string} message */
export const jobCopyUnwrittenText = (message) => `The job could not be copied into this run: it could not be written (${message}).`;
export const SIGNATURE_NOT_JSON = 'The job\'s signature is not valid JSON.';
/** @param {string} why */
export const jobNotSignedText = (why) => `The job does not match its signature (${why}).`;
export const JOB_TEXT_CHANGED = 'The job text does not match what was signed.';
export const JOB_PLAN_CHANGED = 'The job\'s plan does not match what was signed.';
export const VALUES_NOT_MATCHING = 'The values you signed do not match their record, so nothing was written.';
/** @param {number} version */
export const valuesExistText = (version) => `Signed values version ${version} of this run already exist (never overwritten).`;
/** @param {string} code */
export const valuesNotSavedText = (code) => `The values you signed could not be saved (${code}).`;
/** @param {string} cause */
export const valuesUnreadableText = (cause) => `The values signed for this run cannot be read (${cause}).`;
export const VALUES_CHANGED = 'The values signed for this run were changed after you signed them.';
export const VALUES_OTHER_JOB = 'The values signed for this run belong to another job or another signature of this job.';
export const VALUES_DESTINATION_BAD = 'The signed destination does not fit this job (it has no single send folder to change).';
export const VALUES_WAITS_BAD = 'The signed ask waits do not name this job\'s Asks.';

// item 9: the resume child, the schedule
/** @param {string} message */
export const resumeNotStartedText = (message) => `The resume could not start: ${message}.`;
/** @param {string} message */
export const lookNotSavedText = (message) => `The ticket look could not save its result: ${message}.`;
/** @param {string} id */
export const ledgerRowWrittenText = (id) => `The schedule's record ${id} was already written.`;

// item 10: thrown reds a real input can trigger
/** @param {string} message */
export const askNotSavedText = (message) => `The Ask could not be saved: ${message}.`;
/** @param {string} id */
export const resultSavedTwiceText = (id) => `The result "${id}" of this run was already saved, so it was not written again.`;

/**
 * hamr 2026-11-30 (M21 am7, pick A): reds joined with "; " lose one trailing "." on every part but the last, so a sentence part reads `... per invoice; next part.`. Only the dot goes.
 * @param {string[]} parts
 */
export const joinReds = (parts) => parts.map((p, i) => (i < parts.length - 1 ? String(p).replace(/\.$/, '') : String(p))).join('; ');

// ---------------------------------------------------------------------------
// M21 am8 (am1 batch 4): card and draft refusals. A site passes facts, never a sentence.
/** One trailing "." goes (a reason said inside brackets or joined). @param {unknown} s */
export const withoutEndDot = (s) => String(s).replace(/\.$/, '');

// item 1: sign and draft refusals (src/authoring.js)
export const DRAFT_INPUTS_NOT_JSON = 'The draft\'s record of its inputs is not valid JSON.';
export const DRAFT_TARGET_NOT_JSON = 'The draft\'s record of its target is not valid JSON.';
/** @param {string} file @param {string} code */
export const jobTextUnreadableText = (file, code) => `The job text file "${file}" could not be read: ${code}.`;
/** @param {string} file */
export const jobTextEmptyText = (file) => `The job text file "${file}" is empty.`;
export const DRAFT_ROOT_REQUIRED = '--root <flows dir> is required.';
/** @param {string} dir @param {string} root */
export const draftInsideFlowsText = (dir, root) => `The draft folder "${dir}" is inside the flows folder "${root}", where an unsigned draft would show as a job. Use a --out outside the flows folder.`;
export const JOB_TEXT_HAS_KEY = 'The job text contains an API key value, so it was refused.';
/** @param {string} dir */
export const draftFolderTakenText = (dir) => `The draft folder "${dir}" already exists (never overwritten). Use a new folder.`;
/** @param {string} dir @param {string} code */
export const draftFolderNotCreatedText = (dir, code) => `The draft folder "${dir}" could not be created: ${code}.`;
/** @param {string} code */
export const spendNotBookedText = (code) => `The spend of this draft could not be recorded before the call (${code}). ${TAIL.spent}`;
/** @param {string} code */
export const draftNotWrittenText = (code) => `The draft could not be written after the paid round (${code}); the draft folder is incomplete and can never be signed.`;
/** @param {number} n */
export const draftKeyLeakText = (n) => `${n} file(s) of the draft contain a key value, so it can never be signed.`;
/** @param {string} dir */
export const draftHoldsKeyText = (dir) => `The draft "${dir}" holds a key value, so it can never be signed.`;
/** @param {string} dir */
export const draftContainsKeyText = (dir) => `The draft "${dir}" contains a key value. ${TAIL.signed}`;
/** An open question at sign: the CLI keeps the signed sentence (L4095); the panel does not say "in the panel" on the panel itself. */
export const OPEN_QUESTION_CLI = `A question the plan raised is still open. Answer it in the panel (fwdloop panel), then sign the plan it drafts after your answers. ${TAIL.signed}`;
export const OPEN_QUESTION_PANEL = `A question the plan raised is still open. Answer it first, then sign the plan it drafts after your answers. ${TAIL.signed}`;
export const ANSWERED_QUESTION = `This plan raised questions, and your answers went into a newer plan. Sign the newest plan, not this one. ${TAIL.signed}`;
export const APPROVE_REQUIRED = '--approve <hash> is required.';
export const APPROVE_MISMATCH = `--approve does not match the draft as it is now (it was edited since it was drafted, or the wrong hash was given). ${TAIL.signed}`;
export const DRAFT_CHECK_RECORD_BAD = `The draft's own check record does not match its files. ${TAIL.signed}`;
/** A part of a draft that is missing (`reason` null) or cannot be read; `part` is the person's word for it (the caller names it, so this file names no draft file). @param {string} dir @param {string} part @param {string|null} reason */
export const draftNotGreenText = (dir, part, reason) => `The draft "${dir}" is not a finished green draft: its ${part} ${reason === null ? 'is missing' : `cannot be read (${withoutEndDot(reason)})`}.`;
/** @param {string} message */
export const draftFileNotJsonText = (message) => `A file of the draft is not valid JSON (${message}). ${TAIL.signed}`;
/** @param {string} reasons */
export const toolsListUnreadableText = (reasons) => `The list of tools could not be read: ${reasons}.`;
/** @param {string} reasons */
export const toolsListUnreadableSignText = (reasons) => `${toolsListUnreadableText(reasons)} ${TAIL.signed}`;
/** @param {string} role @param {string} path */
export const inputMissingAtText = (role, path) => `The input "${role}" is missing at ${path}.`;
/** @param {string} a @param {string} b */
export const draftNamedOtherText = (a, b) => `This draft is named "${a}", not "${b}", the workflow it was drafted as a run of. ${TAIL.signed}`;
/** @param {string} b @param {string} reason */
export const workflowNotReadableText = (b, reason) => `The workflow "${b}" is not a signed flow that can be read (${withoutEndDot(reason)}). ${TAIL.signed}`;
/** @param {string} b */
export const jobNotJobOfText = (b) => `The job in this plan is not the job of "${b}", so it cannot be a run of it (a changed job is a new workflow). ${TAIL.signed}`;

// item 2: the draft's own reds (src/drafter.js, src/input-facts.js). The model's own failures read as am7 item 5 says them.
/** @param {string} shown the flag's value as the person typed it, quoted */
export const actionFlagBadText = (shown) => `--action must be check or known, got ${shown}.`;
export const PAGE_NEEDS_FOLDER = 'A web page input needs a folder to keep its drafting copy.';
export const DRAFT_MONEY_USED_UP = 'The money for this draft was used up.';
export const DRAFT_ANSWER_CUT_OFF = 'The model\'s answer was cut off at the output limit before it saved an answer.';
export const DRAFT_ANSWER_IN_TEXT = 'The model replied in text and did not save its answer.';
/** @param {string} error */
export const draftAnswerNotJsonText = (error) => `The model's answer was not valid JSON (${error}).`;
/** @param {string} role */
export const inputPageNotFetchedText = (role) => `The input "${role}" could not be read: the web page was not fetched.`;
/** @param {string} role @param {string} message */
export const inputNotReadText = (role, message) => `The input "${role}" cannot be read: ${message}.`;
/** @param {string} role @param {string} file */
export const inputEmptyText = (role, file) => `The input "${role}" ("${file}") is empty.`;

// item 3: the job's files, the flow name and the signature (src/flow.js, src/signature.js), in the form of the run id of am7 item 8
export const FLOW_NAME_NOT_TEXT = 'A flow name must be text.';
export const FLOW_NAME_EMPTY = 'A flow name cannot be empty.';
/** @param {number} n */
export const flowNameLengthText = (n) => `A flow name has ${n} characters; it must have 1 to 64.`;
/** @param {string} ch */
export const flowNameStartText = (ch) => `A flow name must start with a letter or digit; this one starts with "${ch}".`;
/** @param {number} i @param {string} ch */
export const flowNameCharText = (i, ch) => `In a flow name, character ${i} ("${ch}") is not a lowercase letter, a digit, "-" or "_".`;
/** A job's own file (the part said by role: text, plan, signature). @param {string} part @param {'missing'|'link'|'not-file'|'not-read'|'empty'} why @param {string} [message] */
export function jobFileText(part, why, message = '') {
  if (why === 'missing') return `The job's ${part} is missing.`;
  if (why === 'link') return `The job's ${part} is a link, so it was refused.`;
  if (why === 'not-file') return `The job's ${part} is not a regular file.`;
  if (why === 'empty') return `The job's ${part} is empty.`;
  return `The job's ${part} could not be read: ${message}.`;
}
export const JOB_PLAN_NOT_JSON = 'The job\'s plan is not valid JSON.';
/** @param {string} name @param {string} message */
export const flowNotCheckedText = (name, message) => `The flow "${name}" could not be checked: ${message}.`;
/** @param {string} name @param {string} where */
export const flowExistsText = (name, where) => `The flow "${name}" already exists at ${where}.`;
/** @param {string} dir @param {string} message */
export const folderNotCreatedText = (dir, message) => `The folder ${dir} could not be created: ${message}.`;
/** @param {string} message */
export const jobFileNotWrittenText = (message) => `A job file could not be written: ${message}.`;
/** @param {string} name */
export const noSignedToReplaceText = (name) => `Nothing signed to replace: "${name}" has no folder here.`;
/** @param {string} dir */
export const notPlainFolderText = (dir) => `"${dir}" is not a plain folder, so it was refused.`;
/** @param {string} name */
export const noReadableSignatureText = (name) => `Nothing signed to replace: "${name}" has no readable signature.`;
/** @param {string} name */
export const signedAgainText = (name) => `"${name}" was signed again since you opened it for editing, so this edit is out of date. Nothing was changed. Open the job again and redo the edit.`;
/** @param {string} reason @param {string} message @param {string} dir */
export const notPutBackText = (reason, message, dir) => `${withoutEndDot(reason)}; the old job could not be fully put back (${message}) \u2014 its files are in ${dir}.`;
/** @param {string} message */
export const filesNotPreparedText = (message) => `The new files could not be prepared: ${message}. Nothing was changed.`;
/** @param {string} message */
export const jobNotReplacedText = (message) => `The job could not be replaced: ${message}.`;
/** @param {string} why */
export const replacedNotVerifyText = (why) => `The replaced job does not verify (${withoutEndDot(why)}).`;
/** @param {string} name */
export const noWorkflowForPlanText = (name) => `"${name}" has no signed workflow here, so a plan cannot be signed as a run of it.`;
/** @param {string} message */
export const planNotWrittenOutText = (message) => `The job's plan could not be written out: ${message}.`;
/** @param {string} message */
export const runPlanNotWrittenText = (message) => `The run's plan could not be written: ${message}. ${TAIL.signed}`;
/** @param {string} why */
export const runPlanNotVerifyText = (why) => `The run's plan does not verify (${withoutEndDot(why)}).`;
/** @param {string} dir */
export const folderMissingText = (dir) => `The folder "${dir}" is missing.`;
/** @param {string} dir */
export const folderLinkText = (dir) => `The folder "${dir}" is a link, so it was refused.`;
/** @param {string} dir */
export const notFolderText = (dir) => `"${dir}" is not a folder.`;
/** @param {string} dir @param {string} code */
export const folderNotReadableText = (dir, code) => `The folder "${dir}" is not readable (${code}).`;
export const SIGNATURE_NO_SIGNER = 'The job\'s signature has no signer.';
export const SIGNATURE_NO_TIME = 'The job\'s signature has no valid signing time (an ISO-8601 date and time).';
export const SIGNATURE_NOT_OBJECT = 'The job\'s signature is not an object.';
/** @param {string} got @returns {string} */
export const signatureVersionText = (got) => `The job's signature has an unknown version (expected 2, got ${got}).`;
/** @param {string} got @returns {string} */
export const signatureKindText = (got) => `The job's signature has an unknown checksum kind (expected "sha256", got ${got}).`;
export const SIGNATURE_NO_FILES = 'The job\'s signature does not list the job text and the plan.';
const SIGNED_FILE_ROLE = Object.freeze({ 'prose.txt': 'job text', 'declaration.json': 'plan' });
/** @param {string} file */
export const signatureNotListedText = (file) => `The job's signature does not list the ${SIGNED_FILE_ROLE[/** @type {keyof typeof SIGNED_FILE_ROLE} */ (file)] ?? file}.`;
/** @param {string} file */
export const signatureDamagedFileText = (file) => `The job's signature holds a damaged checksum for the ${SIGNED_FILE_ROLE[/** @type {keyof typeof SIGNED_FILE_ROLE} */ (file)] ?? file}.`;
/** @param {string} list */
export const signatureExtraFilesText = (list) => `The job's signature lists unexpected files: ${list}.`;
export const SIGNATURE_DAMAGED_OVERALL = 'The job\'s signature holds a damaged overall checksum.';
export const SIGNATURE_CHANGED = 'The job\'s signature was changed after signing (it does not match its signer, its time and the checksums of the files).';

// item 4: the job text's own refusals (src/signed-text.js). A code and the facts in, the sentence out; the typed forms are quoted as the person writes them (they are the facts).
/**
 * @param {'unknown-line'|'number-order'|'guardrail-no-line'|'guardrail-second'|'neither'|'cap-bad'|'cap-zero'|'cap-twice'|'redo-bad'|'redo-range'|'redo-twice'|'send-bad'|'send-no-line'|'send-twice'|'send-kind'|'send-path'|'skills-bad'|'skill-name'|'skills-twice'|'source-joined'|'source-bad'|'source-role-twice'|'source-page'|'source-kind'|'source-path'|'trigger-bad'|'trigger-twice'|'round-bad'|'round-twice'} code
 * @param {{line: number, text?: string, n?: number, last?: number, value?: unknown, kind?: string, name?: string, role?: string, why?: string}} f
 */
export function jobTextRedText(code, f) {
  const L = `Line ${f.line}: `;
  switch (code) {
    case 'unknown-line': return `${L}"${f.text}" is not a form this version reads.`;
    case 'number-order': return `${L}the number ${f.n} must be higher than the one before (${f.last}).`;
    case 'guardrail-no-line': return `${L}a "guardrail:" line needs a numbered line above it.`;
    case 'guardrail-second': return `${L}a second "guardrail:" for line ${f.n}; a line takes one.`;
    case 'neither': return `${L}"${f.text}" is neither a numbered line nor a guardrail.`;
    case 'cap-bad': return `${L}the cap must read "cap $<amount> per run": "${f.text}"`;
    case 'cap-zero': return `${L}the cap must be more than 0, got ${f.value}.`;
    case 'cap-twice': return `${L}the cap is written twice; it is allowed once.`;
    case 'redo-bad': return `${L}the redo cap must read "redo cap <number>": "${f.text}"`;
    case 'redo-range': return `${L}the redo cap must be 1 to 3, got ${f.value}.`;
    case 'redo-twice': return `${L}the redo cap is written twice; it is allowed once.`;
    case 'send-bad': return `${L}the send must read "send at line <number> to <target>": "${f.text}"`;
    case 'send-no-line': return `${L}the send names line ${f.n}, which is not one of the numbered lines.`;
    case 'send-twice': return `${L}a second send at line ${f.n}; a line takes one.`;
    case 'send-kind': return `${L}the destination kind "${f.kind}" is not available yet.`;
    case 'send-path': return `${L}the destination path is empty.`;
    case 'skills-bad': return `${L}skills must read "skills <name>[, <name>...]": "${f.text}"`;
    case 'skill-name': return `${L}the skill name "${f.name}" must be lowercase letters, digits, "_" or "-", starting with a letter.`;
    case 'skills-twice': return `${L}skills are written twice; they are allowed once.`;
    case 'source-joined': return `${L}one source per line (not joined by ";" or ","): "${f.text}"`;
    case 'source-bad': return `${L}a source must read "source <role> = file:<path>": "${f.text}"`;
    case 'source-role-twice': return `${L}the role "${f.role}" is used twice.`;
    case 'source-page': return `${L}a page address must be a full http:// or https:// address: "${f.text}"`;
    case 'source-kind': return `${L}the source kind "${f.kind}" is not available yet.`;
    case 'source-path': return `${L}the source path is empty.`;
    case 'trigger-bad': return `${L}the trigger ${f.why}: "${f.text}"`;
    case 'trigger-twice': return `${L}the trigger is written twice; it is allowed once.`;
    case 'round-bad': return `${L}the round time must read "round budget <number>s", "m" or "h": "${f.text}"`;
    default: return `${L}the round time is written twice; it is allowed once.`;
  }
}
export const JOB_NO_CAP_HEADING = 'The job has no cap. A job text file needs the heading "Arbiter guardrails" and a line "cap $<amount> per run" (the card sets the cap in its Cap box).';
export const JOB_NO_CAP = 'The job has no cap: add a line "cap $<amount> per run" (the card sets it in its Cap box).';
/** @param {string} role @param {string} roles */
export const triggerInputUnknownText = (role, roles) => `The trigger names the input "${role}", which is not one of the job's inputs (${roles}).`;
export const TRIGGER_FORMS = 'is not one of the trigger forms: "daily HH:MM", "weekdays HH:MM", "weekly <day> HH:MM", "file-updated <role> = file:<path>", "new-file <role> = file:<path>"';

// item 5: the card and its doors (src/panel/author*.js, src/planrebuild.js, src/learnstore.js)
export const DRAFT_RED_SAY = 'The plan the AI drafted did not pass the checks. Nothing was signed and nothing was sent. Fix the job and draft again; this draft is kept on disk and is never reused.';
export const SHOWN_PLAN_CHANGED = `The plan on disk is not the one you were shown. ${TAIL.signed} Reload and read the plan again.`;
export const SHOWN_CARD_CHANGED = `What you were shown is not what is on the card now. ${TAIL.signed} Look again, then sign.`;
export const SHOWN_DISK_CHANGED = `What you were shown is not what is on disk now. ${TAIL.signed} Look again, then sign.`;
export const TOOLS_UNREADABLE = 'The list of tools could not be read.';
/** The heading the person typed in the job text, quoted back as they wrote it. @param {string} heading */
export const jobHasHeadingText = (heading) => `The job contains the heading "${heading}". The cap, the destination and the inputs go in their own boxes, not in the job text.`;
/** @param {string} file */
export const ledgerNotV1Text = (file) => `The learnings file ${file} is not a version 1 learnings ledger. Fix or remove it.`;
/** @param {string} file @param {string} message */
export const ledgerNotJsonText = (file, message) => `The learnings file ${file} is not readable JSON (${message}). Fix or remove it.`;
/** @param {string} tail */
export const valuesNotSavedSay = (tail) => `The values you signed could not be saved. ${tail}`;

// item 6: check rows (src/sheetbuild.js, shapebuild.js, shapemenu.js, shaperows.js, blockpick.js, blockdraft.js, rubricstep.js): the reason alone, in plain words
/** @param {string} t */
export const sheetNotOneOfText = (t) => `"${t}" is not one of the line's sheets.`;
/** @param {string} fields @param {string} rule */
export const notFieldOfCheckText = (fields, rule) => `${fields} is not a field of a ${rule} check.`;
/** @param {string} column @param {string} role */
export const notColumnOfText = (column, role) => `'${column}' is not a column of "${role}".`;
/** @param {string} kind @param {string} value */
export const notInYourWordsText = (kind, value) => `${kind} ${value} is not in your words.`;
export const NO_ANSWER_BOX = 'This check has no answer box.';
export const TABLE_CHECK_FAILS = 'The table check already fails on the sheet.';

// a shape bound said in words (the code names minChars, maxWords ... are the code's own)
const BOUND_WORDS = Object.freeze({
  minChars: 'the fewest characters', maxChars: 'the most characters', minWords: 'the fewest words', maxWords: 'the most words', minEntries: 'the fewest entries', maxEntries: 'the most entries',
  min: 'the least', max: 'the most', gt: 'the value above', lt: 'the value below', ignoreCase: 'ignoring case', fromText: 'taken from the text', unique: 'all different',
});
/** @param {string} key */
const boundWords = (key) => BOUND_WORDS[/** @type {keyof typeof BOUND_WORDS} */ (key)] ?? key;
/** @param {string} key */
const boundWordsCap = (key) => { const w = boundWords(key); return `${w.charAt(0).toUpperCase()}${w.slice(1)}`; };
export const BOUND_VALUES_BAD = 'Values must be 1 to 50 different words.';
/**
 * @param {'whole'|'number'|'text'|'boolean'|'not-bound'|'needs-rule'|'no-rule'|'not-in-rule'|'range'} code
 * @param {string} key the bound's code name @param {string} [x] the kind, the value or the lower bound
 */
export function boundWhyText(code, key, x = '') {
  switch (code) {
    case 'whole': return `${boundWordsCap(key)} must be a whole number, 0 or more.`;
    case 'number': return `${boundWordsCap(key)} must be a number.`;
    case 'text': return `${boundWordsCap(key)} must be written as text for a ${x}.`;
    case 'boolean': return `"${boundWords(key)}" must be true or false.`;
    case 'not-bound': return `"${boundWords(key)}" is not a bound of a ${x} field.`;
    case 'needs-rule': return `"${boundWords(key)}" needs a rule of your own on this field.`;
    case 'no-rule': return `${boundWordsCap(key)} ${x} is not in a rule of yours for this field.`;
    case 'not-in-rule': return `${boundWordsCap(key)} ${x} is not in your rule for this field.`;
    default: return `${boundWordsCap(key)} is below ${boundWords(x)}.`;
  }
}
export const FIELD_NAME_NEEDED = 'A field needs a name.';
/** @param {number} n */
export const fieldNameLongText = (n) => `A field name has at most ${n} characters.`;
/** @param {string} c */
export const fieldNameCharText = (c) => `A field name cannot hold "${c}".`;
/** @param {string} w */
export const fieldNameReservedText = (w) => `"${w}" is a word the checker uses itself, so it cannot name a field.`;
export const ITEMS_RANGE_BAD = 'The most items is below the fewest items.';
/** @param {string} why */
export const shapeCannotBeUsedText = (why) => `This shape cannot be used: ${withoutEndDot(why)}.`;
export const PICK_UNREADABLE = 'The suggestion could not be read.';
/** @param {string} rule */
export const ruleUnknownText = (rule) => `The rule "${rule}" is not one this version knows.`;
/** @param {string} rule */
export const ruleNotOfferedText = (rule) => `The rule "${rule}" is known but not offered here.`;
/** @param {string} reds */
export const buildFaultText = (reds) => `The plan built from your checks did not pass its own checks (${reds}). That is a fault in the build, not in your job: nothing was spent on running a check.`;
/** @param {string} keys */
export const rowPointsNowhereText = (keys) => `a row points at a check the plan does not run: ${keys}`;
/** @param {string} lines */
export const checkHasNoRowText = (lines) => `a check in the plan has no row: line ${lines}`;
/** @param {string} parts */
export const listNotMatchText = (parts) => `The list of checks does not match the plan's checks (${parts}). Nothing was signed - draft again.`;

// item 7: keys (src/provider.js)
/** @param {string} slot @param {string} rule */
export const keyProviderUnknownText = (slot, rule) => `The provider "${slot}" is not known: ${rule}`;
/** @param {string} name */
export const keyNotSetText = (name) => `${name} is not set. Export it before running.`;
/** @param {string} name */
export const keyNewlineText = (name) => `${name} contains a newline. Export only the first line of the pass entry.`;
/** @param {string} name */
export const keySpacesText = (name) => `${name} contains spaces or control characters. Export only the first line of the pass entry.`;

// item 9: the same words typed in several doors, written once (src/panel/author*.js, src/planrebuild.js)
export const FLOWS_FOLDER_MISSING = 'The flows folder this panel serves does not exist.';
/** @param {unknown} id */
export const runExistsText = (id) => `There is already a run "${id}" of this flow. Use a new run id.`;
/** @param {'start'|'revise'|'answer'} before the kind of request that was refused */
export const draftAlreadyRunningText = (before) => `A draft is already running. Wait for it, or abandon it, before ${DRAFT_BEFORE[before]}.`;
const DRAFT_BEFORE = Object.freeze({ start: 'starting another', revise: 'revising', answer: 'answering' });
export const RUN_ALREADY_STARTING = 'A run of this flow is already starting. Wait for it.';
/** @param {string} role */
export const inputNeededText = (role) => `This flow needs an input named "${role}". Add it.`;
/** @param {string} role @param {string} takes the input names the flow takes, joined */
export const inputNotTakenText = (role, takes) => `This flow has no input named "${role}" (it takes: ${takes}).`;
/** @param {string} flow @param {'run'|'resume'|'trigger'} what the door that was refused */
export const notSignedFlowText = (flow, what) => `"${flow}" is not a signed flow that passes its checks, so ${NOT_SIGNED_SO[what]}.`;
const NOT_SIGNED_SO = Object.freeze({ run: 'it will not run', resume: 'a run of it will not resume', trigger: 'its trigger cannot be set' });
export const CAP_NOT_ABOVE_ZERO = 'The cap must be a number above 0 (dollars per run).';
export const STALE_QUESTION = 'That is not the question now open. Reload and answer the one shown.';
export const CHOICE_NOT_OFFERED = `That choice is not offered for this question. ${TAIL.saved}`;
export const DRAFT_STILL_FINISHING = 'The draft process is still finishing. Try again in a moment.';
export const PLAN_UNREADABLE = 'This plan could not be read. Nothing was changed.';

// M21 am9 item 3 and 4 (the page's signs and colours, batch 5): the words the server hands for "not recorded" and "no ending yet", written once.
// A developer word (pid record, history row, books, a file or field name) never reaches the person; every number, kind and name stays.
export const NOT_RECORDED = 'not recorded';
export const TIME_NOT_RECORDED = 'time not recorded';
export const RUN_PROCESS_GONE = 'the process working on this run is gone (no ending was written)';
export const RUN_PARKED_UNKNOWN = 'running or died: unknown (parked, with no open ask and no ending recorded)';
export const RUN_UNKNOWN_OLD = 'running or died: unknown (no record of its process, records older than 10 minutes)';
export const RUN_FRESH_NO_PROCESS = 'running (no record of its process; its records changed in the last 10 minutes)';
export const RUN_START_NOT_RECORDED = 'running — start time not recorded (no record of its process)';
/** @param {'listed'|'finished'} kind the Runs list says "before one was written"; the Run tab and its counters say "before it finished" */
export const noEndingYetText = (kind) => `no ending recorded yet (parked or died before ${kind === 'listed' ? 'one was written' : 'it finished'})`;
export const MODEL_NOT_YET = 'no model step has run yet';
export const MODEL_NEVER_RECORDED = 'no model has ever been recorded for this run';
export const NO_ATTEMPT_YET = 'no attempt has been made yet';
export const SIGNATURE_INCOMPLETE = 'the signer, the signing time or the checksum is missing from the signature';
/** @param {string} reds the reasons, already plain sentences, joined */
export const jobUnreadableText = (reds) => `The job could not be read: ${reds}`;
export const JOB_PLAN_NO_STEPS = `The job's plan has no steps.`;
/** @param {string} runDir */
export const runPlanNoCopyText = (runDir) => `${runDir} is marked as running its own plan but holds no copy of its job.`;
/** @param {string} red */
export const runPlanKeptRedText = (red) => `this run's kept plan — ${red}`;
export const SIGNED_BEFORE_COPIES = '(signed before copies were kept: no copy to compare)';
export const SIGNATURE_ITSELF_CHANGED = 'the files match the saved copy; the signature itself was changed';

// ---- M21 am12 batch 9b (signed 2026-12-01): the sentences of the check-building files, moved here with the SAME words. A site passes facts, never a sentence.

// -- the check pick and its Ask (src/checkpick.js, blockasks.js, blockpick.js, blockassemble.js)
/** @param {number} line @param {string} rule @param {string} words @param {string} how */
export const proposeQuestionText = (line, rule, words, how) => `Line ${line}, guardrail "${rule}": I propose ${words}. ${how}`;
export const CANT_CHECK_WORDS = "I can't check this. Your own words, or Not checked?";
/** @param {number} line @param {string} rule @param {string} how */
export const cantCheckQuestionText = (line, rule, how) => `Line ${line}, guardrail "${rule}": ${CANT_CHECK_WORDS} ${how}`;
// borrowed-from: bareloop src/refusalwords.js@v0.67.0 (ee2bf367) (M23 piece A: e70c5ddf, wordsDisagreeQuestion; the words are the tag's)
/** @param {number} n @param {string} rule @param {string} codeWords @param {string} aiWords a words rule the AI read the other way (bareloop wordsDisagreeQuestion): both readings, said plainly */
export const wordsDisagreeQuestion = (n, rule, codeWords, aiWords) => `Line ${n}, rule "${rule}": I read this as ${codeWords}; the AI read it as ${aiWords}.`;
export const NO_ENTRY_WHY = 'no entry';
/** M17 am5 item 2 (D3): the reason a `~` rule on a signed Ask line is Not checked, the signed words */
export const ASK_LINE_REASON = 'you judge it at the Ask';
export const NOT_CHECKED_WORDS = 'not checked';
/** the Not checked list line of a `~` rule @param {string} rule @param {string} reason */
export const notCheckedLineText = (rule, reason) => `not checked · "${rule}" — ${reason}`;
/** @param {string} rule @param {string} k */
export const pickNotTakenText = (rule, k) => `${rule} does not take ${k}`;
/** @param {string} k @param {unknown} v @param {number} floor */
export const pickNotWholeText = (k, v, floor) => `${k} ${JSON.stringify(v)} is not a whole number >= ${floor}`;
/** @param {string} k @param {unknown} v @param {number[]} named */
export const pickNumberNotNamedText = (k, v, named) => `${k} ${v} is not a number the guardrail names (${named.join(', ') || 'it names none'})`;
// borrowed-from: bareloop src/refusalwords.js@v0.67.0 (ee2bf367) (M23 piece A: ab96edef, `check-drop/wrong-way`; the words are the tag's)
/** @param {string} k @param {unknown} v @param {string} asks the check the guardrail's own words ask for, in plain words (bareloop 'check-drop/wrong-way') */
export const pickWrongWayText = (k, v, asks) => `${k} ${v} points the wrong way: the guardrail asks for ${asks}`;
/** @param {string} k */
export const pickNotWordsText = (k) => `${k} is not a list of words`;
/** @param {string} k @param {string} s */
export const pickWordsNotInText = (k, s) => `${k} "${s}" is not in the guardrail's words`;
/** @param {string} k @param {string} t */
export const pickTokenNotInText = (k, t) => `${k} word "${t}" is not a word of the guardrail`;
/** @param {number} want @param {number} have */
export const pickSectionCountText = (want, have) => `the guardrail says ${want} sections; the check has ${have}`;

// -- a check in plain words, and the rows of the plan card (src/checkwords.js, checkrows.js, checked.js, checklist.js)
/**
 * The check in plain words, one fixed phrase per rule: the ask, the `~` line an agree writes, the plan card and the Audit all read this one function.
 * @param {{rule: string, value?: number, size?: number, wordsPerSection?: number, names?: string[], phrases?: string[]}} c @returns {string}
 */
export function plainCheckText(c) {
  const listOf = (/** @type {string[]} */ xs) => xs.join(', ');
  switch (c.rule) {
    case 'nonEmpty': return 'the answer is not empty';
    case 'maxWords': return `at most ${c.value} words`;
    case 'minWords': return `at least ${c.value} words`;
    case 'maxLines': return `at most ${c.value} lines`;
    case 'listItems': return `exactly ${c.value} list items`;
    case 'maxListItems': return `at most ${c.value} list items`;
    case 'minListItems': return `at least ${c.value} list items`;
    case 'sections': return `sections named ${listOf(c.names ?? [])}`;
    case 'sectionOrder': return `sections named ${listOf(c.names ?? [])}, in that order`;
    case 'sectionWords': return `sections named ${listOf(c.names ?? [])}, each about ${c.wordsPerSection} words`;
    case 'mustCarry': return `the answer carries ${listOf(c.phrases ?? [])}`;
    case 'blockLines': return `blocks of ${c.size} lines, each carrying ${listOf(c.phrases ?? [])}`;
    default: return `a ${c.rule} check`;
  }
}
/** am7 item 3: the numbers tie's words, `on line 1, 2` for several @param {number[]} from */
export const numbersTieWords = (from) => `every number in the text is in a quote checked on line ${from.join(', ')}`;
/** @param {number} n */
export const cardDiffersText = (n) => `The card shows different checks from the plan on line ${n}. Nothing was signed - draft again.`;
/** the quote check's lead sentence (one writer: both the listed and the unlisted line) @param {string} source */
export const citedLeadText = (source) => `Each result must be quoted word for word from the saved page "${source}", and the machine checks every quote, every value and the count against that copy.`;
/** @param {number} n */
export const softUnderWordsText = (n) => `The whole output is under ${n} words.`;
/** @param {string} list */
export const softSectionsText = (list) => `These section headings are there, in this order: ${list}.`;
/** @param {number} n */
export const softEachSectionText = (n) => `Each of those sections is about ${n} words.`;
/** @param {number} n */
export const softBlocksText = (n) => `The output comes in blocks of ${n} lines.`;
/** @param {string} list */
export const softCarriesText = (list) => `Every block carries: ${list}.`;
/** @param {string} words @param {string} kept */
export const youPickedText = (words, kept) => `You picked: ${words}.${kept}`;
/** the reason a check on a version or a date goes under Not checked: it is true only for the input as it is today */
export const WEEK_ONLY_WORDS = 'It names a version or a date from the input, true only for the input as it is today, so you judge it at Accept.';
/** the reason the empty list is logged with */
export const EMPTY_LIST_WORDS = 'empty list: nothing to check';
/** @param {string} quoted the words, each in quotes */
export const oneOfTheWordsText = (quoted) => `one of the words ${quoted}`;
/** @param {string} role @param {string} file */
export const quoteSourceKindText = (role, file) => `input "${role}": a quote can be checked against a web page, a text file or a .docx here, not "${file}"`;

// -- the check card's rows and its answers (src/checkblock.js)
export const NOT_YET_MATCHED = 'not yet matched';
/** @param {number} line @param {number} rule */
export const ruleAlreadySaysNumberText = (line, rule) => `a ~ rule already says it: line ${line} rule ${rule} names the number`;
// borrowed-from: bareloop src/refusalwords.js@v0.67.0 (ee2bf367) (M23 piece G: 73eff9ba, `card-count`, the tag's checkblock.js `countWords`; the words are the tag's)
/** a line's result count in plain words, the ONE spelling the card reads ("at least 1 item", "between 1 and 3 items", "exactly 3 items", "at most 5 items") @param {{min?: number, max?: number}} c */
export const countWords = (c) => {
  const items = (/** @type {number} */ n) => plural(n, 'item', 'items');
  if (c.min !== undefined && c.max !== undefined) return c.min === c.max ? `exactly ${items(c.min)}` : `between ${c.min} and ${items(c.max)}`;
  return c.min !== undefined ? `at least ${items(c.min)}` : `at most ${items(Number(c.max))}`;
};
/** M23 am2: the words of a result count row everywhere a person reads it (the card, Not checked, the Audit's Checks fold, the Job tab): the tag's card words `result count at least 1 item` @param {{min?: number, max?: number}} c */
export const countRowWords = (c) => `result count ${countWords(c)}`;
// borrowed-from: bareloop src/refusalwords.js@v0.67.0 (ee2bf367) (M23 piece G: 73eff9ba, `check-edit/count-not-said`; the words are the tag's)
export const countNotSaidText = () => 'the job line says no number of results, so there is no count to add';
export const BOUND_NOT_OWN_WORDS = 'a bound in the rule is not written in your own words';
export const OTHER_CURRENCY_WHY = 'the amount in your rule is in another currency than the page\'s prices, so it is not checked.';
/** @param {string|undefined|null} ownWhy */
export const lookNoLimitText = (ownWhy) => `the look tied a fact to this rule but gave no limit, and ${ownWhy ? `in your words ${ownWhy}` : 'your own words give none code can read'}, so you judge it at Accept.`;
/** @param {string} quoted the words, each in quotes, comma-joined */
export const wordsNotInInputText = (quoted) => `the words ${quoted} are not in the input`;
/** @param {string} rule */
export const ruleSaysNotNeededText = (rule) => `your rule ${rule} says it is not needed`;
/** @param {string} detail */
export const pickNotLegalText = (detail) => `the pick is not a legal check: ${detail}`;
/** @param {string} why */
export const noLegalCheckBuiltText = (why) => `code could not build a legal check from it: ${why}`;
/** @param {string} detail */
export const noFactPartBuiltText = (detail) => `code could not build the line's fact part: ${detail}`;
/** @param {string} detail */
export const noShapePartBuiltText = (detail) => `code could not build the line's shape part: ${detail}`;
/** @param {number} n */
export const sheetChecksOfLineText = (n) => `the checks of line ${n} on the sheet`;
/** @param {number} n */
export const itemsOfLineText = (n) => `the items of line ${n}`;
/** @param {string} name */
export const nameUsedTwiceOnLineText = (name) => `the name "${name}" is used twice on this line`;
export const NUMBERS_IN_CHECKED_QUOTE = 'every number in the text is in a checked quote';
/** @param {number} n */
export const noteAskFailedText = (n) => `could not ask whether line ${n} also wants a note`;
export const ANSWER_OUT_OF_DATE = 'out of date';
export const CARD_CHOICE_NOT_OFFERED = 'that choice is not offered for this question';
export const NOT_A_COLUMN_OFFERED = 'that is not one of the columns offered';
export const ANSWER_NEEDED = 'an answer is needed';
export const NOT_ONE_OF_CHOICES = 'not one of the choices';
/** @param {string} message */
export const editUnreadableText = (message) => `the edit could not be read: ${message}`;
/** @param {string} word @param {string} rule @param {number} line */
export const alreadyTiedToRuleText = (word, rule, line) => `already on the list: the look's fact "${word}" is tied to your rule ${rule} on line ${line}`;
/** @param {number} line @param {number} rule */
export const alreadySaidByRuleText = (line, rule) => `already on the list: a ~ rule says it (line ${line} rule ${rule})`;
export const ALREADY_ON_LIST = 'already on the list';
/** @param {string} kind @param {string} words @param {string} reason */
export const suggestedNotBuiltText = (kind, words, reason) => (words ? `A suggested check was not built (${kind} ${words}): ${reason}` : `A suggested ${kind} check was not built: ${reason}`);
export const NO_SUCH_CHECK = 'there is no such check on the list';
export const CHECK_ALREADY_ON_CARD = 'that check is already on the card';
export const CHECK_ALREADY_DROPPED = 'that check is already dropped';
export const CHECK_FROM_YOUR_RULE = 'that check comes from a rule you wrote; edit the job to change it';
export const CHECK_IS_CODES_OWN = 'that check is code\'s own and stays';
export const ONLY_ON_CARD_CAN_DROP = 'only a check that is on the card can be dropped';
export const ONLY_DROPPED_CAN_ADD_BACK = 'only a dropped check can be added back';
/** @param {number} line */
export const dropLeavesNoCheckText = (line) => `Dropping that check would leave line ${line} with no check, so it stays.`;
export const ONLY_SUGGESTED_CAN_ADD = 'only a suggested check can be added';

// -- the closers' check reds and list words (src/closers.js)
/** @param {string[]} keys @param {number} more */
export const extraKeysRedText = (keys, more) => `extra key(s): ${keys.join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
/** @param {string} name */
export const headingMissingText = (name) => `no line is exactly the heading "${name}" (a heading is a line that is only that text, optionally after #)`;
/** @param {string} name */
export const headingOutOfOrderText = (name) => `section heading "${name}" is out of order`;
/** @param {number} n */
export const sectionsMoreMissingText = (n) => `${n} more section(s) are missing or out of order`;
/** @param {number} line @param {string} word */
export const invoiceBlockMissingText = (line, word) => `invoice block starting at line ${line} is missing "${word}"`;
/** @param {number} n */
export const moreMissingWordsText = (n) => `${n} more missing word(s)`;
/** @param {string} words @param {unknown} measured */
export const pickNotMetText = (words, measured) => `not met: ${words}${typeof measured === 'number' ? ` (found ${measured})` : ''}`;
/** @param {string} check @param {string|undefined} kind */
export const checkFailedText = (check, kind) => `the ${check} check failed (${kind ?? NO_DETAIL})`;
/** @param {number} n */
export const sectionsOutsideRangeText = (n) => `${n} more section(s) are outside the range`;
/** @param {number} n */
export const listWordsAtMostText = (n) => `at most ${n} words`;
/** @param {string[]} names */
export const listSectionsThereText = (names) => `the sections are there, in order: ${names.join(', ')}`;
/** @param {number} n */
export const listEachSectionText = (n) => `each section is about ${n} words`;
/** @param {number|undefined} size @param {string[]} phrases */
export const listBlockLinesText = (size, phrases) => `${size ?? 'its'} lines per block, each carrying: ${phrases.join(', ')}`;
export const OBJECT_UNREADABLE = '[an object that cannot be read]';
/** @param {number[]} gone @param {number} line */
export const numbersNotTiedYetText = (gone, line) => `line ${gone.join(', ')}'s answer is not there yet, so the numbers in line ${line}'s text cannot be tied to it`;
/** @param {number} line @param {Array<string|number>} missing @param {number[]} from */
export const numbersNotInQuotesText = (line, missing, from) => `line ${line}: "text" has number(s) ${missing.join(', ')} that no checked quote of line ${from.join(', ')} holds - use only numbers from those quotes, written as they write them`;
export const NO_TEXT_TO_CHECK = 'no text: the answer has no "text" for your checks to read';

// -- a fact's words against the input (src/factwords.js); `who` is `fact "<name>"`, `src` the input's name, `seen` the count as "N time(s)" text
/** @param {string} who @param {string} what @param {string} word @param {string} why */
export const factWordDroppedText = (who, what, word, why) => `${who}: the ${what} ${JSON.stringify(word)} cannot be used. ${why}`;
/** @param {string} who @param {string} label @param {string} src @param {string} some */
export const factLabelOffMapText = (who, label, src, some) => `${who}: the label ${JSON.stringify(label)} is not one of the labels the page words for "${src}" kept. A label is picked from those, never typed${some ? `: ${some}` : ' (there are none - leave the label out)'}.`;
/** @param {string} who @param {string} label @param {string} src */
export const factLabelMissingText = (who, label, src) => `${who}: the label ${JSON.stringify(label)} is not in the input "${src}".`;
/** @param {string} who @param {string} label @param {string} src @param {string} seen @param {number} n */
export const factLabelRarePageText = (who, label, src, seen, n) => `${who}: the label ${JSON.stringify(label)} is in the input "${src}" only ${seen}, but this line asks for ${n} results, so a label that sits in each result must be there at least ${n} times. Pick a label that is counted ${n} or more times.`;
/** @param {string} who @param {string} label @param {string} src @param {string} shape @param {string} some */
export const factLabelOffListText = (who, label, src, shape, some) => `${who}: the label ${JSON.stringify(label)} is not one of the labels the input "${src}" holds before a ${shape === 'text' ? 'text value' : shape}. A label is picked from that list, never typed${some ? `: ${some}` : ' (the list is empty - leave the label out)'}.`;
/** @param {string} who @param {string} label @param {string} src @param {string} seen @param {number} n */
export const factLabelRareListText = (who, label, src, seen, n) => `${who}: the label ${JSON.stringify(label)} is in the input "${src}" only ${seen}, but this line asks for ${n} results, so a label that sits in each result must be there at least ${n} times. Pick a label from the list that is counted ${n} or more times.`;
/** @param {number|string} line @param {string} name @param {string} field @param {unknown} value */
export const factFormUnsignedText = (line, name, field, value) => `line ${line}: the fact ${JSON.stringify(name)} must sign ${field} ${JSON.stringify(value)}, as the page look found. ${TAIL.signed}`;
export const CLOSING_LABEL_WORD = 'closing label';
/** @param {string} who @param {string} word @param {string} src */
export const factClosingMissingText = (who, word, src) => `${who}: ${JSON.stringify(word)} is not in the input "${src}". Copy the closing words from the input, or leave them out.`;
/** @param {string} who @param {string} shown the words, in quotes @param {string} src */
export const factPhraseMissingText = (who, shown, src) => `${who}: ${shown} is not in the input "${src}". Copy the words the input really uses, or remove the check.`;
/** @param {string} who @param {string} shown @param {string} src @param {string} seen @param {number} n */
export const factPhraseRareText = (who, shown, src, seen, n) => `${who}: the words ${shown} are in the input "${src}" only ${seen}, but this line asks for ${n} results - each result's own quote must say them. Pick words every result says, or drop this check.`;
/** @param {string} who @param {string} unit @param {string} src */
export const factUnitMissingText = (who, unit, src) => `${who}: the unit ${JSON.stringify(unit)} is not in the input "${src}". Copy the words the input really uses.`;
/** @param {string} who @param {string} sign @param {string} src */
export const factCurrencyMissingText = (who, sign, src) => `${who}: the currency ${JSON.stringify(sign)} is not in the input "${src}". Copy the sign the input really uses.`;

// -- the Ask and its answers (src/pageask.js); borrowed-from: bareloop src/pagemap.js@0a34846 (readingQuestion words), src/draftspend.js@v0.58.0 (decidedWords)
/** the answer that drops a `~` rule the page cannot check: the person types it (any case, a closing full stop allowed) */
export const DROP_IT = 'drop it';
// borrowed-from: bareloop src/questionbox.js@v0.60.0 (CHOICE_SAYS.pickColumn)
/** M17 am9 item 3: the door's refusal of a wrong answer to a column tie (signed words) */
export const TIE_PICK_SAY = `This question has a list to choose from: pick one of the columns, or Drop it. ${TAIL.saved}`;
/** the words of a reading ask: the ONE spelling, and pageask `readingOfQuestion` reads it back (the Result tab's "(you confirmed)") */
export const READING_HEAD = ' I read it as: ';
const READING_ASKED = '. Agree?';
/** the part of a reading ask that tells the CLI's typed words (M10 am29: the panel shows the question without it) */
export const READING_ANSWER = ' Answer "agree"';
export const READING_TAIL = `${READING_ASKED}${READING_ANSWER}`;
/** @param {number} n @returns {string} the rest of a reading ask after its answer words */
export const readingRest = (n) => `, or type your own reading (your answer replaces that ~ rule on line ${n}).`;
/** @param {number} n @returns {string} the answer words a can't-check ask ends with (said once, here, and cut in the panel) */
export const cantCheckTail = (n) => ` Answer "${DROP_IT}", or type how to check it (your answer replaces that ~ rule on line ${n}).`;
/** @param {number} n @param {string} rule @param {string} reading @returns {string} */
export const readingQuestion = (n, rule, reading) => `Your line ${n} says "${rule}".${READING_HEAD}${reading}${READING_TAIL}${readingRest(n)}`;
/** the words of a rule's bound, by operator (src/pageask.js `ruleWords`) */
export const BOUND_OP_WORDS = Object.freeze({ lt: 'under', lte: 'at most', gt: 'over', gte: 'at least' });
export const CANT_CHECK_ON_PAGE = "I can't check this on the page";
/** @param {number} n @param {string} list @returns {string} the stop words when a job has more asks than the cap (the caller masks a secret) */
export const manyAsksText = (n, list) => `Your job has ${n} rules I can't check or had to guess. Please rewrite it so each one says what to look for. My readings: ${list}.`;
/** @param {string} words */
export const agreedDecidedText = (words) => `agreed — ${words}`;
/** @param {string} words */
export const youWroteDecidedText = (words) => `you wrote — ${words}`;
export const DROPPED_DECIDED = 'dropped — Not checked';
/** how every answer is told, once (am2 item 2's words) @param {number} line @param {boolean} agree */
export const HOW_TO_ANSWER = (line, agree) => `${agree ? 'Answer "agree" to use it, or type your own words' : 'Type your own words'} (your answer replaces that ~ rule on line ${line}), or answer "drop it" to leave it Not checked.`;

// -- the line-checks record and the minimum-rule gate (src/line-checks.js, minrule.js)
export const RECORD_NOT_OBJECT = 'not a JSON object';
export const RECORD_NOT_JSON = 'not valid JSON';
/** @param {string} file @param {string} section */
export const sectionNoLinesText = (file, section) => `${file}: "${section}" has no list of "lines"`;
export const MIN_RULE_REFUSAL = 'Add at least one rule (~) for this job — for example what the result must include, or what must stay true.';

// -- why a word, fact or rule of the page look was left out, and the look calls' stops (src/pagedropwords.js, pagemap.js, pagelook.js, shapelook.js, sheetlook.js)
// borrowed-from: bareloop src/pagedropwords.js@b56f177, @v0.56.0 (3383cce), @c550dc8
/** @param {string|undefined} word */
export const dropNotOnPageText = (word) => `"${word}" is not written on the page.`;
/** @param {string|undefined} word */
export const dropNoValueText = (word) => `The page never shows a number right after or right before "${word}".`;
/** @param {string|undefined} word */
export const dropReadsNoAmountText = (word) => `The page never shows an amount next to "${word}", so it was not used to write the price.`;
/** @param {string|undefined} word */
export const dropN2Text = (word) => `"${word}" is written more than once inside one line of the page, so one result cannot show it once.`;
/** @param {string|undefined} word @param {string|undefined} other */
export const dropR1Text = (word, other) => `"${word}" does not show the same values as "${other}", so it was not used as a second way to read it.`;
/** @param {string|undefined} word @param {string} kind */
export const dropSignTwiceText = (word, kind) => `"${word}" was listed twice, as a unit and as a currency; it is used once, as the ${kind}.`;
/** @param {string|undefined} word */
export const dropSignTwiceFirstText = (word) => `"${word}" was listed twice, as a unit and as a currency; it is used once, as the first way to write the price.`;
/** @param {string|undefined} word @param {string|undefined} other */
export const dropR1lText = (word, other) => `"${word}" does not show the same amounts as "${other}", so it was not used as a second way to write the price.`;
export const DROP_S1_NAME = 'One result is one record; ask for N results instead.';
/** @param {string|undefined} fact @param {string|undefined} other */
export const dropS1Text = (fact, other) => `"${fact}" would read the same value as "${other}". The page gives no second label for it.`;
// borrowed-from: bareloop src/refusalwords.js@v0.66.0 (57c735ad) (the s1-twice sentence)
/** @param {string|undefined} fact */
export const dropS1TwiceText = (fact) => `"${fact}" was listed twice; it is checked once.`;
/** @param {string|undefined} fact */
export const dropNoLabelText = (fact) => `No word on this page reads "${fact}" safely.`;
/** @param {string|undefined} word */
export const dropLimitCurrencyText = (word) => `Only the first 3 currencies are used; "${word}" was left out.`;
/** @param {string|undefined} word */
export const dropLimitUnitText = (word) => `Only the first 10 units are used; "${word}" was left out.`;
/** @param {string|undefined} word */
export const dropUnitTooLongText = (word) => `"${word}" is longer than 100 characters, so it was not used.`;
export const DROP_READS_NO_RESULT = "the price rule could not read a price in the page's results, so it is not checked.";
/** @param {string|undefined} other */
export const dropReadsNoTimeText = (other) => `the page never shows a time right after "${other}", so it is not checked.`;
/** @param {string|undefined} lang the language's name */
export const dropLangNotOnPageText = (lang) => `the page shows no month name in ${lang}, so the date is not checked.`;
export const DROP_DECIMAL_NOT_ON_PAGE = 'the page shows no amount written with a comma before the decimals, so it is not checked.';
/** @param {string|undefined} other */
export const dropPhraseNoResultText = (other) => `"${other}" is on the page but in none of its results, so it is not checked.`;
/** @param {string|undefined} fact */
export const dropNoColumnText = (fact) => `there is no column '${fact}'`;
/** @param {string|undefined} fact */
export const dropNoFitText = (fact) => `no column fits '${fact}'`;
/** @param {string|undefined} fact */
export const dropColumnTieText = (fact) => `two columns fit '${fact}' equally`;
/** @param {string|undefined} fact */
export const dropWordNotYoursText = (fact) => `the sheet look named '${fact}', which is not a word in your job, so it was not used.`;
export const DROP_COLUMN_DECLINED = "you didn't take the offered column";
/** @param {string|undefined} fact */
export const dropNoHeadingText = (fact) => `there is no heading '${fact}'`;
/** @param {string|undefined} fact */
export const dropBadShapeText = (fact) => `The AI named a kind of value for "${fact}" that a check cannot read.`;
/** @param {string|undefined} word */
export const dropLeftOutText = (word) => `"${word}" was left out.`;
/** what each look is about, in words: the look kind (`page`, `sheet` or `shape`) is the fact a site passes */
const LOOK_OF = Object.freeze({ page: 'the page', sheet: 'the sheet', shape: 'the shape of the answer' });
/** a look's call failed @param {'page'|'sheet'|'shape'} look @param {string} error */
export const lookCallFailedText = (look, error) => `the call about ${LOOK_OF[look]} failed: ${error}`;
/** the plain-word stop when a look's answer was not readable twice (no Resume: a draft is not a run); `look` as above @param {'page'|'sheet'|'shape'} look */
export const lookUnreadableText = (look) => `The AI's answer about ${LOOK_OF[look]} was not readable twice. ${TAIL.signed}`;
export const SHAPE_LOOK_NO_MONEY = "the AI's look at the shape of the answer was not made: the money for this draft was used up";

// -- a shape line: its builder's reasons, its fields in words, its reds and its Result tab (src/shapebuild.js, shaperows.js, shaperesult.js)
/** why a `~` rule no field holds is Not checked, when no field named it (judged at Accept, not at an Ask) */
export const NO_FIELD_WHY = 'No field was picked for it, so you judge it at Accept.';
/** why a rule whose field carries no limit from its own words stays Not checked: a field with no bound checks nothing the person asked for (hamr 2026-11-19) */
export const NO_BOUND_WHY = 'The field picked for it has no limit from your words, so it checks nothing; you judge it at Accept.';
export const SHAPE_ENTRY_IS_LIST = 'a list entry cannot be a list';
/** @param {readonly string[]} kinds */
export const shapeEntryKindsText = (kinds) => `a list holds ${kinds.join(', ')} entries`;
/** @param {string} x */
export const shapeNotInRuleText = (x) => `"${x}" is not in your rule for this field`;
/** @param {string} listName */
export const shapeEntryNotObjectText = (listName) => `an entry of ${listName} is not an object`;
/** @param {string} name */
export const shapeNameUsedTwiceText = (name) => `the name "${name}" is used twice`;
export const SHAPE_NESTED_NOT_OFFERED = 'a nested object field is not offered yet';
/** @param {string} kind */
export const shapeKindNotOnMenuText = (kind) => `${kind} is not a field kind on the menu`;
/** @param {string} name */
export const shapeNoLimitText = (name) => `${name}: no limit from your rule`;
/** @param {string} quoted the labels, each in quotes, comma-joined */
export const shapeNotInputText = (quoted) => `${quoted} is not an input of this job`;
export const SHAPE_COUNT_NOT_IN_WORDS = 'the count is not in your words (say "per" or "each" and the input, e.g. "one summary per resume")';
export const SHAPE_NONE_SUGGESTED = 'no shape was suggested for the line';
export const SUGGESTION_NOT_OBJECT = 'a suggestion is not an object';
/** @param {unknown} line */
export const shapeNotAShapeLineText = (line) => `line ${String(line)} is not a line a shape can be offered for`;
export const SHAPE_MORE_THAN_ONE = 'more than one shape was suggested for the line; the first is used';
/** the words of a bound, by its kind: `at least 3`, `at most 10`, `over 3`, `under 10` @param {unknown} x */
export const atLeastText = (x) => `at least ${x}`;
/** @param {unknown} x */
export const atMostText = (x) => `at most ${x}`;
/** @param {unknown} x */
export const overText = (x) => `over ${x}`;
/** @param {unknown} x */
export const underText = (x) => `under ${x}`;
/** @param {string} items the count as `N item(s)` */
export const shapeListsExactlyText = (items) => `the answer lists exactly ${items}`;
/** @param {string} parts the bound parts, joined */
export const shapeListsText = (parts) => `the answer lists ${parts}`;
/** an upper bound `n` as the person's own form: "under N unit" when their words say under (so the signed N is "under N+1"), else "at most N unit" @param {number} n @param {string} unit @param {boolean} under */
export const upperBoundText = (n, unit, under) => {
  const u = unit ? ` ${unit}` : '';
  return under ? `under ${n + 1}${u}` : `at most ${n}${u}`;
};
/** @param {number} n */
export const atLeastCharsText = (n) => `at least ${n} characters`;
/** @param {number} n */
export const atLeastWordsText = (n) => `at least ${n} words`;
/** @param {number} n */
export const atLeastEntriesText = (n) => `at least ${n} entries`;
/** @param {string[]} values */
export const shapeOneOfText = (values) => `one of: ${values.join(', ')}`;
/** @param {string} inner */
export const shapeListOfText = (inner) => `a list of ${inner}`;
export const SHAPE_FIELDS_BAD = 'a non-empty list of fields: {name, spec, rule?, row?}';
/** @param {string} name */
export const shapeFieldNameTwiceText = (name) => `the field name "${name}" is used twice`;
/** @param {string} name */
export const shapeNameIsFactKeyText = (name) => `"${name}" is a key of the fact results on this line, so it cannot name a shape field`;
/** @param {string[]} kinds */
export const shapeKindOneOfText = (kinds) => `one of ${kinds.join(' | ')}`;
export const SHAPE_RULE_NUMBER_BAD = 'the number of the ~ rule the field comes from (an integer, 1 or more)';
export const SHAPE_RULES_BAD = 'the numbers of the ~ rules the field comes from (two or more integers, 1 or more; one rule is `rule`)';
export const SHAPE_ROW_BAD = '"agent" (the tag of a field code made its own row) or absent';
export const SHAPE_ITEMS_WHOLE = 'a whole number of items';
/** @param {string} at @param {number|string} n @param {string} unit @param {string} bound */
export const shapeItemTooLongText = (at, n, unit, bound) => `${at} is too long (${n} ${unit}, ${bound})`;
/** @param {string} at @param {number|string} n @param {string} unit @param {string} min */
export const shapeItemTooShortText = (at, n, unit, min) => `${at} is too short (${n} ${unit}, at least ${min})`;
/** @param {string} at */
export const shapeItemEmptyText = (at) => `${at} is empty`;
/** @param {string} at @param {string|null} shown the value in quotes, or null when it is not text @param {string[]} values */
export const shapeItemNotOneOfText = (at, shown, values) => `${at} is ${shown ?? 'not a word'}, not one of: ${values.join(', ')}`;
/** @param {string} at */
export const shapeItemMissingText = (at) => `${at} is missing`;
/** @param {string} at @param {boolean|null} value null when the value is not yes or no @param {boolean} wantYes */
export const shapeItemWrongValueText = (at, value, wantYes) => `${at} is ${value === null ? 'not what the job asks for' : (value ? 'yes' : 'no')}, not ${wantYes ? 'yes' : 'no'}`;
/** @param {string} head @param {string} why */
export const shapeNotCheckedText = (head, why) => `Not checked: ${head} (${why})`;
/** @param {unknown} line */
export const notASheetLineText = (line) => `line ${String(line)} is not a sheet line`;

// -- the plain words of a shape gap and its item reds (src/shapewords.js; borrowed-from: bareloop src/shapewords.js@v0.61.0 (fc56e1f3)). `shapeItemOfPlain` reads them back through the same tables.
export const AT_MOST = 'at most';
export const AT_LEAST = 'at least';
/** the kinds of value a reader names in a red, in a person's words */
export const SHAPE_READS = Object.freeze({ 'bad-number': 'a number', 'bad-money': 'a money amount', 'bad-date': 'a date', 'bad-time': 'a time', 'bad-url': 'a web address' });
/** the words of a `not-a-list` gap's measured value (bareguard's `type:<kind>`); any other measured value is printed as it came */
export const MEASURED_WORDS = Object.freeze({ 'type:string': 'plain text', 'type:number': 'a number', 'type:boolean': 'true or false', 'type:object': 'an object', 'type:null': 'empty' });
export const MEASURED_SOMETHING_ELSE = 'something else';
/** the words that end an item red about a field, by reason (the reader of a plain sentence inverts this table) */
export const SHAPE_ITEM_TAILS = Object.freeze({
  'missing': 'is missing', 'wrong-type': 'is not the kind of value the job asks for', 'not-one-of': 'is not one of the allowed values', 'wrong-value': 'does not have the value the job asks for',
  'under': 'is below the lowest value allowed', 'over': 'is above the highest value allowed', 'not-a-list': 'is not a list', 'unreadable': 'could not be read', 'duplicate': 'repeats an earlier entry',
  'bad-number': `is not ${SHAPE_READS['bad-number']} as written`, 'bad-money': `is not ${SHAPE_READS['bad-money']} as written`, 'bad-date': `is not ${SHAPE_READS['bad-date']} as written`,
  'bad-time': `is not ${SHAPE_READS['bad-time']} as written`, 'bad-url': `is not ${SHAPE_READS['bad-url']} as written`,
});
/** @param {string} at */
export const itemNotObjectText = (at) => `${at} is not an object with named fields`;
/** @param {string} at */
export const itemUnreadableText = (at) => `${at} ${SHAPE_ITEM_TAILS.unreadable}`;
/** @param {string} at @param {string} key */
export const itemUnknownFieldText = (at, key) => `${at} has a field "${key}" that the job does not ask for`;
/** @param {string} at @param {string} f @param {string|number} n @param {string} unit @param {string|number} bound */
export const itemFieldTooLongText = (at, f, n, unit, bound) => `${at}: ${f} is too long (${n} ${unit}, ${AT_MOST} ${bound})`;
/** @param {string} at @param {string} f @param {string|number} n @param {string} unit @param {string|number} bound */
export const itemFieldTooShortText = (at, f, n, unit, bound) => `${at}: ${f} is too short (${n} ${unit}, ${AT_LEAST} ${bound})`;
/** @param {string} at @param {string} f @param {string|number} n @param {string|number} bound */
export const itemEntriesAtMostText = (at, f, n, bound) => `${at}: ${f} has ${n} entries, ${AT_MOST} ${bound} are allowed`;
/** @param {string} at @param {string} f @param {string|number} n @param {string|number} bound */
export const itemEntriesAtLeastText = (at, f, n, bound) => `${at}: ${f} has ${n} entries, ${AT_LEAST} ${bound} are required`;
/** @param {string} at @param {string} f @param {string|number} n @param {string|number} cap */
export const itemTooManyText = (at, f, n, cap) => `${at}: ${f} has too many entries to check (${n} against a limit of ${cap})`;
/** @param {string} at @param {string} f @param {string} key */
export const itemFieldUnknownText = (at, f, key) => `${at}: ${f} has a field "${key}" that the job does not ask for`;
/** @param {string} at @param {string} f @param {string} tail one of SHAPE_ITEM_TAILS */
export const itemFieldTailText = (at, f, tail) => `${at}: ${f} ${tail}`;
/** @param {string} at @param {string} reason */
export const itemReasonText = (at, reason) => `${at}: ${reason}`;
/** @param {string} at @param {string} f @param {string} reason */
export const itemFieldReasonText = (at, f, reason) => `${at}: ${f} ${reason}`;
/** @param {string} at @param {string} file @param {string} f */
export const gapMissingText = (at, file, f) => `${at}: ${file} has no ${f} list — give a list of items, one object per item`;
/** @param {string} at @param {string} f @param {string} file */
export const gapUnreadableText = (at, f, file) => `${at}: ${f} in ${file} could not be read`;
/** @param {string} at @param {string} f @param {string} file @param {string} measured */
export const gapNotAListText = (at, f, file, measured) => `${at}: ${f} in ${file} is not a list (it is ${measured}) — give a list of items`;
/** @param {string} at @param {string} f @param {unknown} measured @param {unknown} limit */
export const gapTooManyText = (at, f, measured, limit) => `${at}: ${f} lists too many items to check (${measured} against a limit of ${limit})`;
// borrowed-from: bareloop src/refusalwords.js@v0.68.0 (94765b43) (NAMED PORT: the tag's row 'shape-gap/too-many-entries' of refusalWords, here a named function like gapTooManyText)
/** @param {string} at @param {string} f @param {unknown} measured @param {unknown} limit */
export const gapTooManyEntriesText = (at, f, measured, limit) => `${at}: ${f} holds too many list entries to check (${measured} against a limit of ${limit})`;
/** @param {string} at @param {string} f @param {unknown} measured @param {unknown} limit */
export const gapCountUnderText = (at, f, measured, limit) => `${at}: ${f} lists ${measured} item(s), ${AT_LEAST} ${limit} are required`;
/** @param {string} at @param {string} f @param {unknown} measured @param {unknown} limit */
export const gapCountOverText = (at, f, measured, limit) => `${at}: ${f} lists ${measured} item(s), ${AT_MOST} ${limit} are allowed`;
/** @param {string} at @param {number} more */
export const gapMoreProblemsText = (at, more) => `${at}: and ${more} more problem(s) in the items`;
/** @param {string} at @param {string} kind */
export const gapCannotCheckText = (at, kind) => `${at}: the items cannot be checked (${kind})`;

// -- the three relations between the fields of one item (M22 piece B; bareloop v0.66.0 `shape-relation/*` and `shape-item/*` rows, bareguard compare / requiredWhen / uniqueBy): the check row as the person reads it, and the red as one sentence.
// src/shaperows.js writes the row, src/shapewords.js reads the red and picks the sentence.
/** how each compare op reads, as [when it holds, when it fails]: numbers and money; dates and times say `is after`, `is before`. ONE table for the check row, the worker's brief and the red */
const COMPARE_WORDS = Object.freeze({
  '=': ['equals', 'does not equal'], '!=': ['differs from', 'is the same as'], '<': ['is less than', 'is not less than'], '<=': ['is at most', 'is not at most'], '>': ['is more than', 'is not more than'], '>=': ['is at least', 'is not at least'],
});
const COMPARE_WHEN_WORDS = Object.freeze({
  ...COMPARE_WORDS, '<': ['is before', 'is not before'], '<=': ['is on or before', 'is not on or before'], '>': ['is after', 'is not after'], '>=': ['is on or after', 'is not on or after'],
});
/** @param {unknown} op @param {unknown} kind the kind of the compared fields @param {boolean} failed @returns {string} one compare op as words (an op this table does not know is printed as it came) */
const compareWords = (op, kind, failed) => {
  const t = /** @type {Record<string, string[]>} */ (kind === 'date' || kind === 'time' ? COMPARE_WHEN_WORDS : COMPARE_WORDS);
  return Object.hasOwn(t, String(op)) ? t[String(op)][failed ? 1 : 0] : failed ? `does not satisfy "${op}" with` : String(op);
};
/** @param {unknown} name @returns {string} a field's name as a person says it: `end_km` is `end km` */
const fieldWords = (name) => String(name).replace(/[_-]+/g, ' ');
/** @param {unknown} list names or values @param {string} last `and` / `or` @param {(x: unknown) => string} [each] @returns {string} `a`, `a and b`, `a, b and c` (a string is kept as it came) */
const listWords = (list, last, each = String) => {
  if (!Array.isArray(list)) return each(list);
  const xs = list.map(each);
  return xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${last} ${xs[xs.length - 1]}`;
};
/** a number field that reads the number standing right before its unit words (bareguard 0.41 `quantity`): the check row's words (the tag's row 'shape-field-words/quantity') @param {unknown} unit one unit or a list of them */
export const quantityWordsText = (unit) => `a number followed by ${listWords(unit, 'or')}`;
/** @param {{field: unknown, op: unknown, to: unknown, kind?: unknown}} f */
export const relationCompareText = (f) => `${fieldWords(f.field)} ${compareWords(f.op, f.kind, false)} ${fieldWords(f.to)}`;
/** @param {{trigger: unknown, values: unknown, target: unknown}} f */
export const relationRequiredWhenText = (f) => `if ${fieldWords(f.trigger)} is ${listWords(f.values, 'or')}, ${fieldWords(f.target)} is given`;
/** @param {{fields: unknown}} f */
export const relationUniqueText = (f) => `no two items share ${listWords(f.fields, 'and', fieldWords)}`;
/** @param {string} at @param {unknown} field @param {unknown} op @param {unknown} to @param {unknown} kind */
export const itemCompareFailedText = (at, field, op, to, kind) => `${at}: ${fieldWords(field)} ${compareWords(op, kind, true)} ${fieldWords(to)}`;
/** @param {string} at @param {unknown} field @param {unknown} [to] undefined when the red does not name the other field */
export const itemCompareUnlikeText = (at, field, to) => (to === undefined ? `${at}: ${fieldWords(field)} is read in a different currency than the field it is compared with` : `${at}: ${fieldWords(field)} and ${fieldWords(to)} use different currencies`);
/** @param {string} at @param {unknown} field @param {unknown} trigger @param {unknown} [values] undefined when the signed part is not at hand */
export const itemMissingWhenText = (at, field, trigger, values) => `${at}: ${fieldWords(field)} is missing (${values === undefined ? `${fieldWords(trigger)} says it is needed` : `${fieldWords(trigger)} is ${listWords(values, 'or')}`})`;
/** @param {string} at @param {number} first the first holder's item number, 1-based @param {unknown} [fields] undefined when the signed part is not at hand */
export const itemDuplicateOfText = (at, first, fields) => (fields === undefined ? `${at} has the same values as item ${first} in the fields that must differ` : `${at} has the same ${listWords(fields, 'and', fieldWords)} as item ${first}`);
/** why a rule a relation carries is Not checked when the person dropped a field the relation names */
export const RELATION_FIELD_DROPPED_WHY = 'A field this check needs was dropped, so it is Not checked and you judge it at Accept.';
/** the reds of a shape part's relations and of a field only a relation names (src/shaperows.js shapeShapeReds): part-shape details, named by their path */
export const SHAPE_REL_BAD = 'true (a field only a relation names, which has no row or rule of its own) or absent';
export const SHAPE_RELATIONS_BAD = 'a list of {rule, kind, ...} relations or absent';
export const SHAPE_RELATION_RULE_BAD = 'the number of the ~ rule the relation comes from (an integer, 1 or more)';
/** @param {readonly string[]} kinds */
export const shapeRelationFormText = (kinds) => `{rule, kind: ${kinds.join(' | ')}, ...}`;
/** the red of a shape part whose relation names a field the part does not hold @param {string} names */
export const relationFieldAbsentText = (names) => `a relation names ${names}, which the shape does not hold`;
/** the sentence a rule's own row says when its relation was refused @param {string} why */
export const relationRefusedText = (why) => `The check it asks for could not be built (${why}), so you judge it at Accept.`;
/** the plain reasons code refuses a relation for (bareloop `shape-build/relation-*`) */
export const RELATION_ONLY_RULE_WHY = 'this rule says what is not wanted, so it can be checked only as a relation between fields, not as a field of its own';
export const RELATION_NOT_OBJECT = 'a relation is not an object';
export const RELATION_NO_RULE = 'a relation names no rule of this line';
/** @param {string} kind */
export const relationKindText = (kind) => `${kind} is not a relation between fields that can be checked`;
/** @param {string} names */
export const relationFieldText = (names) => `${names} cannot be used as a field here`;
/** @param {string} field */
export const relationSelfText = (field) => `${field} is compared with itself`;
/** @param {string} op */
export const relationOpText = (op) => `${op} is not a way to compare`;
/** @param {string} field @param {string} to */
export const relationKindsText = (field, to) => `${field} and ${to} are not both numbers, amounts of money, dates or times of one kind`;
/** @param {string} field */
export const relationSameFieldText = (field) => `${field} is both the field to give and the field that decides`;
/** @param {string} field @param {string} kind */
export const relationTriggerText = (field, kind) => `${field} is a ${kind} field, not text or one of a list`;
/** @param {string} field */
export const relationValuesText = (field) => `a value to wait for is not in your rule or in the values of ${field}`;
/** @param {number} max @param {string} names */
export const relationKeyCountText = (max, names) => `a key needs 1 to ${max} different fields (${names})`;
/** @param {string} message */
export const relationUnsignableText = (message) => `it cannot be signed: ${message}`;

// -- the sheet checks' words and the ticket list's (src/sheetblock.js, sheetclaims.js, sheetfind.js, sheetrun.js, ticket-shape.js)
export const SHEET_CHECK_NAME_FALLBACK = 'a check';
export const SHEET_GAP_FALLBACK = 'did not pass';
export const SHEET_STEP_NEEDS_OBJECT = 'a sheet step must answer with an object, one field per check named in its job';
export const SHEET_CHECK_FAILED = 'a sheet check failed';
/** @param {number} line @param {string} name @param {string} table @param {string} what */
export const tableCheckFailsOnInputText = (line, name, table, what) => `line ${line}: the table check "${name}" already fails on the input "${table}" (${what}), so this step could never pass. A table check judges the input sheet itself; to check what the step gives, use a cells check.`;
// borrowed-from: bareloop src/refusalwords.js@v0.70.0 ('sheet-build/unclear-numbers', 'sheet-build/unclear-mark', 'sheet-build/two-decimal-styles', ROWS_NAMED, rowsNotNamed)
/**
 * M25 am1c item 1, M28 item 5: a check that reads a column as numbers, and the column's cells do not say which mark is the decimal. The cell's own two readings are said.
 * @param {string} column @param {string} cell @param {number} whole the mark read as thousands @param {number} other the mark read as the decimal @param {string} english `whole` as 1,250.00 @param {string} european `whole` as 1.250,00
 */
export const unclearNumbersText = (column, cell, whole, other, english, european) => `The ${column} column has numbers like "${cell}" that could mean ${whole} or ${other}, so code can't check it as numbers. Write them without the mark (${whole}) or with decimals (${english} or ${european}), then draft again.`;
/** M28 item 5: the same, for a cell only one style can read @param {string} column @param {string} cell */
export const unclearMarkText = (column, cell) => `The ${column} column has numbers like "${cell}" that don't say which mark is the decimal, so code can't check it as numbers. Write them without thousands marks or with two decimals (1,250.00 or 1.250,00), then draft again.`;
/** M28 item 5: the same, for a column whose clear cells use both styles @param {string} column @param {string} first @param {string} second one cell of each style */
export const twoDecimalStylesText = (column, first, second) => `The ${column} column writes decimals in two ways, like "${first}" and "${second}", so code can't check it as numbers. Write them all one way, then draft again.`;
// borrowed-from: bareloop src/refusalwords.js@v0.70.0 (the total-row question, its two buttons and the report's line; the words are M28 items 1 and 3)
/** M28 item 1: the question, over the row itself @param {string} sheet the input's name */
export const lastRowQuestionText = (sheet) => `About sheet "${sheet}": Is the last row a total?`;
export const LAST_ROW_YES = 'Yes, leave it out';
export const LAST_ROW_NO = 'No, count it';
/** M28 item 3: the written result's line @param {string} sheet @param {number} from @param {number} to @param {number} row @param {string} text the row left out, already masked and clipped */
export const lastRowLeftOutText = (sheet, from, to, row, text) => `Sheet "${sheet}": rows ${from} to ${to} were read. Row ${row} was left out: ${text}`;
/** M28 am1 item 1: `--leave-out-last-row` names an input that has no last row to leave out (`draft` and `run`) @param {string} name the input */
export const noLastRowText = (name) => `The input "${name}" has no last row to leave out. It must be a .csv file with 2 or more data rows, and its last row must not be empty. ${TAIL.spent}`;
/** M28: the same for `--count-last-row`, the panel's own flag: no sentence is signed for it, so only the command's words @param {string} verb @param {string} name */
export const countLastRowRefusedText = (verb, name) => `${verb}: --count-last-row ${name}. ${TAIL.spent}`;
// borrowed-from: bareloop src/refusalwords.js@v0.70.0 ('sheet-table/too-big')
/** M28 item 4: a sheet over bareguard's cell cap (src/sheetchecks.js `sheetTooBigWords`, the one caller) @param {string} table @param {number} cells @param {number} most */
export const sheetTooBigText = (table, cells, most) => `The sheet "${table}" is too big to check: ${Number(cells).toLocaleString('en-US')} cells, and the most is ${Number(most).toLocaleString('en-US')}.`;
/** M28 item 5: how many of a sheet's row numbers a sentence names; the others are counted */
export const ROWS_NAMED = 20;
/** @param {number} count rows not named @returns {string} the last entry of a shortened row list: `99,980 more` */
export const rowsNotNamed = (count) => `${count.toLocaleString('en-US')} more`;
/**
 * M25 am1b, am1c item 2: a file check your rule holds already fails on the sheet the draft was made with. `rows` are the sheet's own row numbers (header = row 1): `Row 3 breaks your rule "..." (line 1). Fix row 3 in the sheet and draft again.`
 * With no row (a row count has none) the sentence keeps bareguard's words, `what`.
 * @param {number} line @param {string} rule @param {string} table @param {string} what @param {(number|string)[]} rows a long list ends with `rowsNotNamed` (src/sheetrun.js)
 */
export const ruleFileCheckFailsText = (line, rule, table, what, rows) => {
  if (rows.length === 0) return `line ${line}: your rule "${rule}" is a file check, and it already fails on the sheet "${table}" (${what}). Fix the sheet and draft again.`;
  const at = `${rows.length === 1 ? 'row' : 'rows'} ${listWords(rows, 'and')}`;
  return `${rows.length === 1 ? 'Row' : 'Rows'} ${listWords(rows, 'and')} ${rows.length === 1 ? 'breaks' : 'break'} your rule "${rule}" (line ${line}). Fix ${at} in the sheet and draft again.`;
};
// borrowed-from: bareloop src/refusalwords.js@8325b66c ('sheet-rule/empty-rows')
/**
 * M27 item 2: an empty row between rows (bareguard `noEmptyRows`, which has no sentence of its own), naming the sheet. One owner: draft, run start, resume and close all use it.
 * @param {(number|string)[]} rows the sheet's own row numbers (header = row 1), a long list ending with `rowsNotNamed` @param {string} table the input label of the sheet
 */
export const emptyRowsText = (rows, table) => (rows.length === 1
  ? `Two tables detected in the sheet "${table}": row ${rows[0]} is empty. A sheet holds one table. Delete the empty row, or put the second table on its own sheet.`
  : `More than one table detected in the sheet "${table}": rows ${listWords(rows, 'and')} are empty. A sheet holds one table. Delete the empty rows, or put each table on its own sheet.`);
// borrowed-from: bareloop src/refusalwords.js@8325b66c (the 'sheet-check/*' words: row math, the cells ops, the row range, the blank cells)
/** M27 items 4-6: the words of a sheet check, one function per kind, from typed fields only (`scope` = the row range and the condition words, or ""). Read by src/sheetchecks.js alone. */
export const SHEET_CHECK_WORDS = Object.freeze({
  aiRowCount: () => "AI's row count",
  /** bareguard's row-math functions in words (`pct`: a as a percent of b); a test fails when bareguard gains one this does not name */
  rowMathFns: Object.freeze({ add: 'plus', sub: 'minus', mul: 'times', div: 'divided by', pct: 'as a percent of' }),
  /** @param {{from: number, to: number}} r the sheet's own row numbers */
  range: (r) => ` from row ${r.from} to row ${r.to}`,
  /** @param {{result: string, a: string, op: string, b: string|number, range: string, where: string, notes: string}} f `notes` = the check's one bracket (`notes`), or "" */
  rowMath: (f) => `${f.result} is ${f.a} ${f.op} ${f.b} on every row${f.range}${f.where}${f.notes}`,
  /** a check's one bracket, read by the plan card and the written result: ` (within 100; a blank Qty counts as 0)`, or "" @param {string[]} list */
  notes: (list) => (list.length ? ` (${list.join('; ')})` : ''),
  /** @param {number} tolerance */
  within: (tolerance) => `within ${tolerance}`,
  blankAllowed: () => 'blank cells are allowed',
  /** @param {string[]} columns */
  blankZero: (columns) => `a blank ${listWords(columns, 'or')} counts as 0`,
  /** @param {string} column */
  blankLeftOut: (column) => `rows with a blank ${column} are left out`,
  countBlank: (/** @type {string} */ column, /** @type {string} */ scope) => `count of blank ${column} cells${scope}`,
  median: (/** @type {string} */ column, /** @type {string} */ scope) => `the median of ${column}${scope}`,
  smallest: (/** @type {string} */ column, /** @type {string} */ scope) => `the smallest ${column}${scope}`,
  largest: (/** @type {string} */ column, /** @type {string} */ scope) => `the largest ${column}${scope}`,
  /** @param {string} needle quoted by the caller when the check reads it as text */
  found: (column, needle, /** @type {string} */ scope) => `whether any ${column} cell is exactly ${needle}${scope}`,
  lookup: (/** @type {string} */ column, /** @type {string} */ keyColumn, /** @type {string} */ keyValue, /** @type {string} */ scope) => `${column} on the row where ${keyColumn} is "${keyValue}"${scope}`,
  /** @param {{n: number, smallest: boolean, column: string, allTied: boolean, scope: string}} f */
  top: (f) => `${f.n === 1 ? 'row' : 'rows'} with the ${f.n === 1 ? '' : `${f.n} `}${f.smallest ? 'smallest' : 'largest'} ${f.column}${f.scope}${f.allTied ? ' (every row tied for last place included)' : ''}`,
  uniqueCount: (/** @type {string} */ column, /** @type {string} */ scope) => `count of different ${column} values${scope}${SHEET_CHECK_WORDS.blankNotCounted()}`,
  duplicates: (/** @type {string} */ column, /** @type {string} */ scope) => `${column} values that appear more than once${scope}`,
  groupTotals: (/** @type {string} */ column, /** @type {string} */ group, /** @type {string} */ scope) => `total of ${column} for each ${group}${scope}`,
  percentOfTotal: (/** @type {string} */ column, /** @type {string} */ range, /** @type {string} */ where) => `percent of the ${column} total${range} that is in rows${where}`,
  daysBetween: (/** @type {string} */ from, /** @type {string} */ to) => `days from ${from} to ${to}`,
  dateCell: (/** @type {string} */ column, /** @type {number} */ row) => `the ${column} on row ${row}`,
  earliest: (/** @type {string} */ column, /** @type {string} */ scope) => `the earliest ${column}${scope}`,
  latest: (/** @type {string} */ column, /** @type {string} */ scope) => `the latest ${column}${scope}`,
  // M27 item 3: what only the AI step's box line adds (the plan card leaves these out)
  /** @param {{name: string, gt?: number, gte?: number, lt?: number, lte?: number}} b one band with its limits */
  bandLimits: (b) => {
    const low = b.gt === undefined ? (b.gte === undefined ? undefined : { word: 'at', n: b.gte }) : { word: 'over', n: b.gt };
    const high = b.lt === undefined ? (b.lte === undefined ? undefined : { word: 'at', n: b.lte }) : { word: 'under', n: b.lt };
    if (low && high) return low.word === 'at' && high.word === 'at' ? `${b.name} (${low.n} to ${high.n})` : `${b.name} (${low.word === 'at' ? `${low.n} or more` : `over ${low.n}`} and ${high.word === 'at' ? `${high.n} or less` : `under ${high.n}`})`;
    if (low) return `${b.name} (${low.word === 'at' ? `${low.n} or more` : `over ${low.n}`})`;
    return high ? `${b.name} (${high.word === 'at' ? `${high.n} or less` : `under ${high.n}`})` : String(b.name);
  },
  bandDays: (/** @type {string} */ column, /** @type {string} */ asOf) => ` (the numbers are days from ${column} to ${asOf}, below 0 when ${column} is later)`,
  blankNotCounted: () => ' (blank cells are not counted)',
  // M28 item 5, borrowed-from: bareloop src/refusalwords.js@v0.70.0 ('sheet-check/later-below-zero')
  laterBelowZero: (/** @type {string} */ column) => ` (below 0 when ${column} is later)`,
  dateAsWritten: () => ', written as the sheet writes it',
  /** code's own row count, which no job line explains @param {string} table */
  ownRowCount: (table) => `how many data rows the sheet "${table}" has, not counting the header.`,
});
/** the rows a claim names, in words @param {number[]} rows */
export const claimRowsText = (rows) => (rows.length > 0 ? `rows ${rows.join(', ')}` : 'no rows');
/** M25 am1d: the written result's line for a passed file check that holds your rule. M27 item 6, M28 item 5: `blank` is the check's bracket ` (…)` (its allowed difference, what it does with blank cells), or "" @param {string} rule @param {number} n the sheet's data rows @param {string} [blank] */
export const ruleCheckedOnAllRowsText = (rule, n, blank = '') => `${rule}: checked on all ${n} rows${blank} \u2713`;
/** M25 am1h: the same line for a check of only some rows @param {string} rule @param {{from: number, to: number}|null} range the sheet's own row numbers @param {string} where the condition words (" where ...", or "") @param {string} [blank] */
export const ruleCheckedOnlyOnText = (rule, range, where, blank = '') => `${rule}: checked only on ${range === null ? 'rows' : range.from === range.to ? `row ${range.from}` : `rows ${range.from} to ${range.to}`}${where}${blank} \u2713`;
/** @param {string} list @param {number} n */
export const countOfText = (list, n) => `Count of ${list}: ${n} (computed by code from the rows named)`;
/** @param {string} list @param {string} sum */
export const totalOfText = (list, sum) => `Total of ${list}: ${sum} (computed by code from the rows named)`;
/** @param {string} list @param {number} row @param {string} column */
export const totalNotComputedText = (list, row, column) => `Total of ${list}: not computed (row ${row} has no number in the column "${column}")`;
/** the answer words a column question ends with (M10 am29: the panel cuts exactly this); `tied`: the question is about one of the person's `~` rules (M17 ruling 1) @param {number} line @param {boolean} [tied] */
export const columnTail = (line, tied = false) => (tied ? ` Answer "agree", or type your own words (your answer replaces that ~ rule on line ${line}).` : ` Answer "agree", or type your own words (your answer becomes the agent's check on line ${line}).`);
/** @param {string} word @param {string} column @param {number} numbers @param {number} rows @param {number} line @param {boolean} [tied] */
export const columnQuestion = (word, column, numbers, rows, line, tied = false) => `no column '${word}'; '${column}' has numbers in ${numbers} of ${rows} rows. Use it?${columnTail(line, tied)}`;
// borrowed-from: bareloop src/sheetfind.js@v0.60.0 (columnTieQuestion; the tail is fwd's signed M17 am9 item 1, a closed question: no `Answer "agree"`)
/** @param {string} word @param {string[]} columns @param {number} line */
export const columnTieQuestion = (word, columns, line) => `I found ${columns.length} columns matching '${word}': ${columns.join(', ')}. Choose one. (your answer replaces that ~ rule on line ${line}).`;
/** @param {unknown} listUrl */
export const ticketListBadText = (listUrl) => `${listUrl} is not a GitHub issues address (the issues page of one repository)`;
/** @param {number} max */
export const ticketNumberWordsText = (max) => `a whole number from 1 to ${max.toLocaleString('en-US')}`;
export const NO_DETAIL = 'no detail';

// ---- M21 am12 batch 9c (signed 2026-12-01): the sentences of the panel doors and data files, moved here with the SAME words. A site passes facts, never a sentence.

// -- the draft door (src/panel/author.js)
export const DRAFT_STOPPED_SAY = 'The draft process ended before it finished (it was stopped from outside). Nothing was signed and nothing was sent. Draft again.';
export const ANSWERS_NOT_DRAFTED_SAY = `Your answers are saved, but the plan was not drafted again with them (the process did not start). ${TAIL.signed} Draft again from the card.`;
export const REDRAFT_RED_SAY = 'The plan drafted with your answers did not pass the checks. Nothing can be signed until a plan is green. Your answers are kept in the card: change it and draft again.';
export const BLANK_ANSWER_SAY = 'Write an answer. A question can\'t be skipped; the plan waits for it.';
export const LOOK_BLANK_ANSWER_SAY = 'An answer is needed here — there is no skip. Type it in the box below and press Send.';
export const ONE_LINE_ANSWER_SAY = 'Write the answer on one line. It is added to your job as one guardrail line.';
export const REVISE_RED_SAY = 'The revised plan did not pass the checks. Nothing can be signed until a plan is green. Your edits are kept: change the card and draft again.';
/** M28 am4 item 1: the card's three lines when a draft's AI call failed, in place of the "did not pass the checks" sentences. The error is kept whole, on its one line.
 *  @param {string} error the provider's own error @param {'answers'|'revise'|undefined} after */
export const draftCallFailedText = (error, after) => {
  const last = after === undefined ? 'This draft is kept on disk and is never reused.'
    : `${after === 'answers' ? 'Your answers are kept in the card.' : 'Your edits are kept.'} Nothing can be signed until a plan is green.`;
  return `The AI call failed before a usable plan came back. Nothing was signed and nothing was sent.\nWhat it said: ${error.replace(/\s*[\r\n]\s*/g, ' ')}\nWhat to do: draft again. ${last}`;
};
/** @param {string} line @param {string} floor */
export const capBelowOneRoundText = (line, floor) => `${line}: not enough for one run round at its worst case, ${floor}. Raise Cap $.`;
/** @param {string} phase */
export const draftNotGreenSignText = (phase) => `This draft is ${phase}, not a finished plan, so it cannot be signed.`;
export const NO_FLOW_NAME_SAY = `The draft has no readable flow name. ${TAIL.signed}`;
export const SETTINGS_UNREADABLE = 'Your settings file (config.json) cannot be read. Fix or remove it, then look again.';
export const SETTINGS_UNREADABLE_SPENT = `${SETTINGS_UNREADABLE} ${TAIL.spent}`;
export const TICK_A_MODEL = 'Tick a model in Settings > Providers.';
export const TICK_A_MODEL_SPENT = `${TICK_A_MODEL} ${TAIL.spent}`;
export const PICK_A_MODEL_SPENT = `Pick a model. ${TAIL.spent}`;
/** @param {string} provider */
export const providerNotSetUpText = (provider) => `${provider} is not set up: put its key in your keys file and type its Base URL in Settings > Providers. ${TAIL.spent}`;
/** @param {string} flow */
export const reuseNotSignedText = (flow) => `"${flow}" is not a signed flow that reads, so it cannot be reused. ${TAIL.spent}`;
export const NO_JOB_FIELD_CHANGED = `No job field changed, so nothing needs drafting. Use Run or Sign & run. ${TAIL.spent}`;
export const STARTED_OVER_FROM_BAD = 'startedOverFrom must be the id of an earlier draft (a string).';
/** @param {string} code */
export const draftNotStartedText = (code) => `The draft could not be started (${code}). ${TAIL.spent}`;
export const RUN_NAME_NOT_TYPED = `This plan becomes the next run of its workflow by itself; a run name cannot be typed. ${TAIL.signed}`;
export const SCHEDULE_PLAN_UNREADABLE = `The plan could not be read to check its schedule. ${TAIL.signed}`;
export const SIGN_CHECKS_FAILED = `The draft did not pass the signing checks. ${TAIL.signed}`;
export const RUN_DID_NOT_START = 'The run did not start.';
/** a run that did not start right after its flow was signed @param {unknown} say the start's own sentence, if it gave one */
export const signedNotStartedText = (say) => `${say ?? RUN_DID_NOT_START} The flow is signed; start it from "Run a signed flow".`;
export const REVISE_NOTE_REFUSED = 'A revise takes the card only; a note is not accepted. Edit the card fields and draft again. Nothing was sent.';
export const PLAN_BEING_DRAFTED = 'A plan is already being drafted. Wait for it.';
export const QUESTION_STILL_OPEN = 'A question the plan raised is still open. Answer it first; it is not a revise.';
/** @param {string} phase */
export const notRevisableText = (phase) => `This draft is ${phase}, so it cannot be revised. Draft again from the card.`;
/** @param {number} max */
export const noRevisesLeftText = (max) => `This draft has used its ${max} revises. Start over: it keeps the fields and gives ${max} new revises.`;
/** @param {string} code */
export const reviseNotStartedText = (code) => `The revise could not be started (${code}). ${TAIL.spent}`;
export const NO_QUESTION_WAITING = 'This draft has no question waiting for an answer.';
export const PAGE_OUT_OF_DATE = `This page is out of date. Reload it and answer again. ${TAIL.saved}`;
export const ANSWER_NOT_A_CHOICE = `That answer is not one of the choices. ${TAIL.saved}`;
export const ANSWER_HAS_KEY = `This answer contains an API key. Keys go in Settings only. ${TAIL.saved}`;
export const QUESTION_NOT_A_RULE = `That question is about the job line, not one of your ~ rules, so there is nothing to drop. Agree, or type your own words. ${TAIL.saved}`;
export const ANSWER_LINE_GONE = `An answer is about a job line the card no longer has. Draft again from the card. ${TAIL.signed}`;
export const ANSWER_EXISTS = 'That question already has an answer.';
export const ANSWER_NOT_SAVED = 'The answer could not be saved. Nothing was sent.';
/** @param {string} code */
export const redraftFailText = (code) => `The plan could not be drafted again (${code}). Your answer was not kept; answer again. ${TAIL.spent}`;
/** @param {string} phase */
export const checksNotChangeableText = (phase) => `This draft is ${phase}, not a finished plan, so its checks cannot be changed.`;
export const NOT_A_CHOICE_NOTHING_CHANGED = 'That is not one of the choices. Nothing was changed.';
export const CHECK_NOT_ON_LIST = 'That check is not on the list. Nothing was changed.';
/** @param {string} code */
export const changedPlanNotSavedText = (code) => `The changed plan could not be saved (${code}). Nothing was changed.`;
/** @param {string} phase */
export const draftAlreadyText = (phase) => `This draft is already ${phase}.`;
export const CANNOT_TELL_RUNNING = 'The panel cannot tell whether the draft process is still running, so it did not stop anything.';
export const DRAFT_DID_NOT_STOP = 'The draft process did not stop. Nothing was marked abandoned.';

// -- the New job card's checks (src/panel/authorcard.js)
export const TILDE_NO_STEP_ABOVE = 'starts with ~ but no step is above it. A ~ line belongs to the step above, so put a step first.';
export const TILDE_ALONE = 'is only a ~. Write the guardrail after it.';
export const ASK_WAIT_ZERO = 'has an ask wait of 0. The wait must be above 0.';
export const ASK_NO_QUESTION = 'is an ask with no question after the colon.';
export const CARD_HAS_NO_BOX = 'This job has a setting the card has no box for, so it cannot be opened for editing here.';
/** what is wrong with an input file's path: `gone` (no file or a dead link), `looked` (the look failed, with its code), `not-file`, `no-read` @param {string} role @param {'gone'|'looked'|'not-file'|'no-read'} kind @param {string} [code] */
export function inputPathProblemText(role, kind, code) {
  const tail = kind === 'gone' ? 'is not there (no file at that path, or a link that points at nothing).'
    : kind === 'looked' ? `cannot be looked at (${code}).`
      : kind === 'not-file' ? 'is a folder or something that is not a plain file — type the path of one file.'
        : 'is a file this panel is not allowed to read.';
  return `The path for "${role}" ${tail}`;
}
export const INPUT_NO_COLON = 'write it as name: path (for example resume: /home/me/resume.md).';
export const INPUT_ROW_EMPTY = 'This input row is empty. Fill it in or remove it.';
export const INPUT_NO_ROLE = 'This input has a path but no role. Give it a name such as "resume".';
/** @param {string} role */
export const inputRoleFormText = (role) => `The role "${role}" must be lowercase letters, digits, "-" or "_", starting with a letter.`;
/** @param {string} role */
export const inputRoleTwiceText = (role) => `The role "${role}" is used twice. Each input needs its own role.`;
/** @param {string} role */
export const inputNoPathText = (role) => `The input "${role}" has a role but no path.`;
/** @param {string} role */
export const inputPathControlText = (role) => `The path for "${role}" has a character that cannot be in a path.`;
/** @param {string} role */
export const inputAddressFormText = (role) => `The address for "${role}" must be a full http:// or https:// address with no spaces.`;
/** @param {string} role */
export const inputPathNotFullText = (role) => `The path for "${role}" must be a full path starting with "/".`;
export const DESTINATION_CONTROL_CHAR = 'The destination folder has a character that cannot be in a path.';
/** @param {string} red the name check's own red */
export const flowNameFormText = (red) => `${red} Use lowercase letters, digits, "-" or "_".`;
/** @param {string} name */
export const flowNameTakenText = (name) => `There is already a flow named "${name}" here. Pick a name that is not used yet.`;
export const JOB_EMPTY = 'The job is empty. Write one step per line.';
export const DESTINATION_EMPTY = 'Destination is empty. Name the folder the accepted result is sent to, at the last step.';
export const FLOW_TYPE_BAD = 'Flow type must be plain, MCP or Tickets MCP.';
export const PICK_AN_MCP = 'Pick an MCP.';
/** @param {string} server */
export const mcpNotStartableText = (server) => `${server} is not an MCP fwdloop can start (Settings > MCP lists the ones found).`;
export const TICKETS_NEED_LIST = 'Tickets needs the ticket list address as an Inputs line (for example issues: https://github.com/owner/repo/issues).';
export const NEW_TICKET_ONLY_TICKETS = 'Only a Tickets MCP job can start on a new ticket.';
export const PICK_WHEN_IT_RUNS = 'Pick when it runs from the choices.';
export const TIME_BAD = 'The time must be an hour 0-23 and a minute 0-59, like 09:00.';
export const BOX_HAS_KEY = 'This box contains an API key. Keys go in Settings only. Nothing was saved.';

// -- the flows door (src/panel/authorflows.js)
/** M6 amendment 1: the sentence the page shows and the sign route refuses with, for a job with a run running or waiting at its ask. @param {string} runId */
export const editBlockedSay = (runId) => `finish or stop ${runId} first`;
/** M6 amendment 3: the sentence for a job with a start still alive (its start folder in phase `starting`). */
export const EDIT_STARTING_SAY = 'a run is starting';
export const SETTINGS_FILE_UNREADABLE_SAY = 'The Settings file cannot be read.';
export const MONTHLY_LIMIT_UNREADABLE_SAY = 'The monthly limit cannot be read.';
/** what is left of the monthly limit, as a courtesy line @param {boolean} atLeast the spend is only a lower bound, so the left is an upper bound @param {number} left */
export const leftThisMonthText = (atLeast, left) => `${atLeast ? `${AT_MOST} ` : ''}$${left.toFixed(2)} left this month`;
/** @param {string} run */
export const notARunNameStartedText = (run) => `"${run}" is not a run name. Nothing was started.`;
export const SAY_WHICH_FLOW = 'Say which flow to run again.';
export const SAY_WHICH_RUN = 'Say which run to run again.';
/** @param {string} flow @param {string} run */
export const flowHasNoRunText = (flow, run) => `"${flow}" has no run "${run}".`;
export const NEEDS_SIGN_SAY = 'This run changes the destination, the cap or an ask wait, so it has to be signed: use Sign & run (two clicks). Nothing was started.';

// -- the Resume door and the start door (src/panel/authorresume.js, authorstart.js)
export const NO_SUCH_RUN_SAY = 'There is no such run.';
export const RUN_STILL_RUNNING_SAY = 'This run is still running. Stop it first, or wait for it to end; a Resume is for a run that stopped.';
export const NOT_RESUMABLE_SAY = 'This run did not stop at its cap or by Stop, so there is nothing to resume. Start a new run instead.';
export const NOT_RESUMED_FIX_BOX = 'Not resumed. Fix the marked box.';
/** @param {string} red the refusal's own sentence, already scrubbed */
export const redNotStartedText = (red) => `${red}. Nothing was started.`;
export const RESUME_DID_NOT_START = 'The resume did not start.';
/** a resume that did not start right after its new cap was signed @param {unknown} say the start's own sentence, if it gave one */
export const signedResumeNotStartedText = (say) => `${say ?? RESUME_DID_NOT_START} The new cap is signed; try Resume again.`;
export const RUN_PROCESS_ENDED_SAY = `The run process ended before it started. ${TAIL.spent}`;
/** @param {string} run */
export const runNotOwnPlanText = (run) => `"${run}" is not a run that holds its own plan. ${TAIL.spent}`;
export const PLAN_TO_REUSE_UNREADABLE = 'The plan to reuse cannot be read.';
export const TRIGGER_NOT_SAVED_SAY = `The reason this run started could not be saved. ${TAIL.spent}`;
/** @param {string} code */
export const runNotStartedText = (code) => `The run could not be started (${code}). ${TAIL.spent}`;
/** @param {string} code */
export const resumeSpawnFailText = (code) => `The resume could not be started (${code}). ${TAIL.spent}`;
export const ONLY_REFUSED_CLEARABLE = 'Only a refused start can be cleared.';
export const REFUSAL_NOT_CLEARED = 'The refusal could not be cleared.';

// -- the trigger door (src/panel/authortrigger.js)
export const NO_GREEN_SAY = 'This job has not had a good run yet. Run it once by hand and get it right first; then you can set when it runs. Nothing was changed.';
/** a refusal of the trigger door, then the tail that says nothing was written @param {string} say */
export const nothingChangedText = (say) => `${say} Nothing was changed.`;
/** @param {string} role */
export const ticketInputNotListText = (role) => `The input "${role}" is not a ticket list (a GitHub issues list address), so no new ticket can start a run from it. Nothing was changed.`;
export const NO_MCP_SERVER_SAY = 'This job names no MCP server, so the ticket list cannot be looked at. Nothing was changed.';
export const NEW_TICKET_ONLY_TICKETS_UNCHANGED = nothingChangedText(NEW_TICKET_ONLY_TICKETS);
/** @param {string} tool */
export const ticketLookToolMissingText = (tool) => `This job's signed tools do not include ${tool}, the tool that looks for new tickets, so a new ticket cannot start a run. Draft the job again as a Tickets MCP job. Nothing was changed.`;
/** @param {string} role */
const fileTriggerPageText = (role) => `The input "${role}" is a web page, not a file, so no file arrival can start a run from it.`;
/** @param {string} role */
export const fileTriggerPageChangedText = (role) => nothingChangedText(fileTriggerPageText(role));
/** @param {string} role */
export const fileTriggerPageSignedText = (role) => `${fileTriggerPageText(role)} ${TAIL.signed}`;
export const NO_SEND_STEP_SAY = 'This flow has no send step, so there is no destination to schedule. Nothing was changed.';
/** @param {string} run */
export const notARunNameChangedText = (run) => `"${run}" is not a run name. Nothing was changed.`;
/** a plan-reuse red, said as a trigger refusal: nothing was changed, not nothing started @param {string} red */
export const redNothingChangedText = (red) => red.replace('Nothing was started.', 'Nothing was changed.');
/** @param {string} run */
export const planKeptUnreadableText = (run) => `The plan ${run} kept cannot be read. Nothing was changed.`;
/** @param {string} run */
export const planNoLongerSignedText = (run) => `The plan of ${run} is no longer the one that was signed, so nothing started. Set the schedule again.`;
/** @param {string} role */
export const noEarlierRunInputText = (role) => `There is no earlier run of this job to take the input "${role}" from. Run it by hand once with that input. ${TAIL.started}`;
/** @param {string} role @param {string} path */
export const inputNotThereText = (role, path) => `The input "${role}" is not there (${path}). ${TAIL.started}`;
export const NO_MODEL_RECORDED_SAY = `This job has no model recorded, so it cannot start by itself. Run it by hand once from the Chat card and pick a model. ${TAIL.started}`;
/** @param {string} why */
export const scheduleNotSignedText = (why) => `The schedule was not signed: ${why}. Nothing was changed.`;
export const MONTH_NO_ROOM_SAY = `This month's limit has no room for this job's cap. ${TAIL.started}`;
export const RUN_DID_NOT_START_SAY = `${RUN_DID_NOT_START} ${TAIL.started}`;
/** @param {number|string} number */
export const ticketStartedNowText = (number) => `Ticket #${number} started now; the schedule is still off until a green run.`;
export const ONE_TICKET_LIST_SAY = `When a new ticket arrives needs exactly one ticket list in Inputs. ${TAIL.signed}`;
export const PICK_WHEN_IT_RUNS_SIGNED = `${PICK_WHEN_IT_RUNS} ${TAIL.signed}`;
/** the reason a trigger's run records @param {string} desc the trigger in words @param {boolean} catchUp */
export const startedByTriggerText = (desc, catchUp) => `Started by the trigger: ${desc}${catchUp ? ' (catch-up)' : ''}`;

// -- the per-run values door, ticket queue, Needs you, schedule file and resume spawn (src/panel/authorvalues.js, tickets.js, needsyou.js, jobgrid.js, scheduler.js, resume.js)
export const NEW_FLOW_SAY = 'Only the files, the destination, the money cap and an ask\'s wait can change from one run to the next. A change to a job line, an ask\'s words or the steps is a new flow: use New job.';
export const RESUME_ONLY_CAP_SAY = 'A resume changes only the cap. New files or a new destination or ask wait is a new run of this flow (Run a signed flow); a change to a job line or an ask is a new flow (New job).';
export const DESTINATION_FULL_PATH_SAY = 'The destination must be the full path of a folder.';
export const NO_SEND_NO_DESTINATION_SAY = 'This flow has no send step, so it has no destination to change. A destination needs a new flow (New job).';
/** @param {number|string} line */
export const noAskOnLineText = (line) => `This flow has no ask on line ${line}.`;
export const REASON_REQUIRED_SAY = 'Please write a reason to run it anyway.';
/** @param {number} max */
export const reasonTooLongText = (max) => `Keep the reason under ${max} characters. ${TAIL.started}`;
/** @param {string} words the ticket number, in words */
export const ticketRunRowsNameText = (words) => `Name the job, the run and the ticket number (${words}). ${TAIL.started}`;
/** @param {number|string} number */
export const ticketNotSkippedText = (number) => `Ticket #${number} is not a skipped ticket of this list. ${TAIL.started}`;
export const TICKET_NOT_QUEUED_SAY = `The ticket was not queued. ${TAIL.started}`;
/** @param {number|string} number */
export const ticketQueuedText = (number) => `Ticket #${number} is queued; it runs when its turn comes.`;
/** @param {string} flow */
export const noLiveTicketScheduleText = (flow) => `Job "${flow}" has no live ticket schedule, so Run it anyway has no queue to join. ${TAIL.started}`;
export const NEEDS_NO_SUCH_RUN = 'there is no such run';
export const NEEDS_NOT_REMOVABLE = 'this run is not in Needs you with a card that can be removed';
/** @param {string} name @param {string} why */
export const fileDidNotRunText = (name, why) => `${name} did not run: ${why}.`;
export const FILE_CHANGED_BEFORE_TURN_TEXT = 'it changed before its turn; the new version arrives again';
/** the resume process was still not past the answer when the window ended @param {number|string} pid @param {number} windowMs @param {string} text the process's own words, cut, or empty */
export const resumeSlowText = (pid, windowMs, text) => `the resume process (pid ${pid}) had not taken over the answer within ${windowMs} ms${text ? `: ${text}` : ''}`;
/** @param {number|string|null} code @param {string|null|undefined} sig */
export const resumeExitedText = (code, sig) => `the resume exited (code ${code}${sig ? `, signal ${sig}` : ''}) without taking over the answer and printed nothing`;

// -- the Result tab's file and cited-record words (src/panel/result.js)
export const RESULT_FILE_GONE = 'the saved file is gone';
export const RESULT_FILE_CHANGED = 'the saved file changed after the run';
/** M24 am5 item 2: the head of a failed run's note on the Result tab (the page types none of it; the note's <line> part is the check's own first gap) */
export const RESULT_WHY_HEAD = 'Why it failed:';
export const RESULT_NO_SUCH_FILE = 'this run saved no such file';
export const CITED_LINE_NEEDS_FIELDS = 'a line needs an integer "n" and a "source"';
/** @param {number} n */
export const citedPassedNotBoolText = (n) => `line ${n}: "passed" is not true or false`;
/** @param {number} n */
export const citedFactsNotListText = (n) => `line ${n}: "facts" is not a list`;
/** @param {number} n */
export const citedFactNeedsNameText = (n) => `line ${n}: a fact needs a "name" and a "sentence"`;
/** @param {number} n @param {unknown} name */
export const citedFactKindBadText = (n, name) => `line ${n}: fact "${name}" has a "kind" that is not phrase or value`;
/** @param {number} n */
export const citedRowsNotListText = (n) => `line ${n}: "rows" is not a list`;
/** @param {number} n */
export const citedRowNeedsFieldsText = (n) => `line ${n}: a row needs an integer "n" and a "quote"`;
/** @param {number} n @param {number} row @param {number} facts */
export const citedCellsText = (n, row, facts) => `line ${n}, result ${row}: "cells" must be one text per fact (${facts})`;

// -- the data door: the labels and whys of a run, its resume and its ask (src/panel/data.js)
/** What the `resume` field says when the panel has no attempt record for a run (it restarted since the answer was saved) — said so, never blank. */
export const RESUME_REASON_UNKNOWN = 'reason unknown: the panel restarted, so it has no record of the resume attempt';
export const ANSWER_PICKING_UP_LABEL = 'your answer is saved; the run is picking it up';
export const ANSWER_SAVED_STOPPED_LABEL = 'your answer is saved; the run stopped before using it';
export const RESUME_TOOK_OVER_LABEL = 'resume took over the answer';
export const WAITING_LABEL = 'waiting on you (parked, unanswered)';
export const STUCK_LABEL = `stuck — ${ANSWER_SAVED_STOPPED_LABEL}`;
export const STUCK_LOCK_LABEL = 'stuck — an old resume lock is in the way';
export const BROKEN_ANSWER_WHY = 'Please answer again; the broken one is kept aside.';
export const CRASHED_LABEL = 'crashed after taking your answer — start a fresh run';
/** a stopped run's line, then what to do; `;` after a stop that names its step, a dash after any other @param {string} stoppedAtAsk @param {boolean} namesStep */
export const stoppedAtAskResumeText = (stoppedAtAsk, namesStep) => `${stoppedAtAsk}${namesStep ? ';' : ' —'} Resume to go on`;
export const STOPPED_AFTER_STEP_LABEL = 'stopped — after the step that was running; Resume to go on';
/** @param {string|null} word the ending word of a cap halt */
export const capHaltResumeLabel = (word) => `${word} — money cap; raise it and Resume`;
export const RERUN_STOPPED_LABEL = 'stopped by you (rerun), a fresh run was started';
export const ASK_EXPIRED_LABEL = 'ask expired — nobody answered in time';
/** @param {string|null|undefined} outcome */
export const failedOutcomeLabel = (outcome) => `failed (${outcome ?? 'unknown outcome'})`;
export const ASK_EXPIRED_NOT_RESUMED_LABEL = 'ask expired, not resumed yet';
export const ANSWERED_NOT_RESUMED_LABEL = 'answered, not resumed yet';
/** The whole line (Runs, Ask and Inbox alike) of a stopped run whose job was edited since: no Resume is offered. */
export const JOB_EDITED_LINE = 'stopped — the job was edited; start a new run';
export const NOT_READ_CANNOT_RESUME = 'not read: this run cannot be resumed';
/** @param {string} base */
export const resumeToGoOnText = (base) => `${base} — Resume to go on`;
export const RUNNING_WHY = 'still running — not finished yet';
export const FLOW_NO_RUNS_WHY = 'this flow has no runs yet';
export const RUNNING_NO_SPEND_WHY = 'running — no priced spend yet';
export const STOP_REASON_CLEAN = 'run completed clean — there is no stop reason to show';
export const STOP_REASON_RERUN = 'stopped by you (rerun), a fresh run was started — there is no failure to show';
/** @param {string} question the ask's question, or empty when none was recorded */
export const waitingOnYouText = (question) => `waiting on you: ${question.length > 0 ? question : 'no question recorded'}`;
export const STOP_REASON_NOT_STOPPED = 'run has not stopped on a red/not-done step (still parked, waiting, or clean so far)';
export const NO_HISTORY_ROW_WHY = 'no history row (parked or died before completion)';
/** @param {string[]} reds */
export const copyMismatchText = (reds) => `This run's saved copy of its job does not match its signature, so it is not shown: ${joinReds(reds)}`;
/** the Result tab's 404 words: the run is not there, or it has no Result tab */
export const RESULT_TAB_NOT_FOUND = 'no such run, or it has no result tab';
/** The line under an ask that ended expired though an answer was saved: the answer came too late. */
export const LATE_ANSWER_WHY = 'Your answer came after the deadline.';
/** The line under an expired ask nobody answered. */
export const NO_ANSWER_WHY = 'Nobody answered in time.';
/** @param {unknown} decision */
export const unrecognisedAnswerText = (decision) => `unrecognised: ${decision}`;

// -- the panel server's words (src/panel/server.js)
export const OUTSIDE_ROOT_WORDS = '<outside root>';
/** The two words of a refused Stop (bareloop's texts, M4e amendment 4 item 4). */
export const STOP_NOT_RUNNING_SAY = 'This run is not running, so there is nothing to stop.';
export const STOP_STARTING_SAY = 'The run is still starting — it has not written its log yet. Try again in a moment.';
export const INTERNAL_ERROR_RED = 'internal error';
export const VERSION_UNKNOWN = 'version unknown';
/** @param {unknown} value the `--port` value as given */
export const portBadText = (value) => `--port must be a valid TCP port, got ${JSON.stringify(value)}`;
/** @param {string} root */
export const panelStartedText = (root) => `fwdloop panel — (root: ${root}) (Ctrl-C to stop)`;
/** @param {number|string} port */
export const portInUseText = (port) => `fwdloop panel: port ${port} is already in use — pass --port to use a different one (never picked automatically)`;
/** @param {string} why */
export const panelFailedText = (why) => `fwdloop panel: failed to start — ${why}`;

// -- M21 am12 9d: the run path, records and the smaller src files (same words as before; a site passes a code and facts)
/** The asked question's words (signed, M13 am11 rule 2). @param {string} line */
export const suggestionQuestionText = (line) => `Your job has no last step that writes it out. I suggest: "${line}". `;
export const STOP_CHANGED = 'This changed since you accepted it.';
export const STOP_UNSEEN = 'You have not seen this yet.';
export const NOT_A_JSON_OBJECT = 'it is not a JSON object';
/**
 * Why a saved answer file is broken (the ask door's gap, the Needs you card).
 * @param {'not-json'|'not-object'|'other-ask'|'no-time'} code @param {unknown} [otherAskId] the ask the file names, for 'other-ask'
 */
export function answerBrokenWhy(code, otherAskId) {
  if (code === 'not-json') return 'it is not valid JSON';
  if (code === 'not-object') return NOT_A_JSON_OBJECT;
  if (code === 'other-ask') return `it names another ask ("${otherAskId}")`;
  return 'it carries no readable saved time';
}
/** @param {string} archivePath */
export const askArchiveExistsText = (archivePath) => `writeAskArchive: "${archivePath}" already exists — refusing to overwrite an archived ask`;
/** @param {string} where the consumed answer file's path @param {string} message the parse message */
export const consumedAnswerNotJsonText = (where, message) => `${where} is not valid JSON — ${message}`;
export const PICK_MCP_FOR_TYPE_SAY = 'pick an MCP for this flow type';
/** The part names a draft refusal says (the second word of "the draft's <part> ..."). */
export const DRAFT_PART = Object.freeze({ job: 'job text', plan: 'plan', inputs: 'input record', readout: 'readout', check: 'check record', target: 'target' });
export const FLOW_DOES_NOT_READ_WHY = 'the flow does not read';
/** @param {string} flow @param {string} red */
export const willNotRunText = (flow, red) => `"${flow}" will not run: ${red}`;
/** @param {number} line */
export const retiredCellCiteSay = (line) => `This flow will not run: Line ${line}'s check cannot cite cells any more. Draft it again to run it.`;
/**
 * M4e amendment 23: the ONE function that turns "this step's check cannot be built" into a plain sentence (re-exported by src/canrun.js). It reads the shape, never
 * bareguard's wording, so no `spec.` path or `checks[` index can reach a human. The steps are numbered by the job line they came from.
 * @param {number|undefined} n the step's job line
 * @param {Record<string, any>} shape
 * @returns {string}
 */
export function unbuildableSay(n, shape) {
  /** bareguard refuses a signed name or phrase past this many characters (rubric MAX_SIGNED_LEN). */
  const MAX_ENTRY_CHARS = 1000;
  const SIGN_AGAIN = 'and sign the job again';
  const clipText = (/** @type {string} */ t, n = 40) => (t.length > n ? `${t.slice(0, n)}...` : t);
  const head = `This flow will not run: step ${n}'s`;
  const lists = [['sections', 'section name', 'section list'], ['mustCarry', 'required phrase', 'required-phrase list']];
  for (const [key, one, whole] of lists) {
    const list = shape[key];
    if (!Array.isArray(list)) continue;
    if (list.length === 0) return `${head} ${whole} is empty. Name at least one, or remove the list, ${SIGN_AGAIN}.`;
    for (const entry of list) {
      if (typeof entry !== 'string') continue;
      if (entry.trim() === '') return `${head} ${one} is blank. Fill it in or remove it, ${SIGN_AGAIN}.`;
      if (entry.length > MAX_ENTRY_CHARS) return `${head} ${one} "${clipText(entry)}" is ${entry.length} characters, and the most one may be is ${MAX_ENTRY_CHARS}. Shorten it ${SIGN_AGAIN}.`;
      if (key === 'sections' && entry.trim().endsWith(':')) return `${head} ${one} "${entry}" ends in ':'. Remove the ':' ${SIGN_AGAIN}.`;
    }
  }
  const noSections = !Array.isArray(shape.sections) || shape.sections.length === 0;
  if (shape.wordsPerSection !== undefined && noSections) return `${head} check sets a size for each section but names no sections. Name the sections or remove the size, ${SIGN_AGAIN}.`;
  if ((shape.linesPerInvoice === undefined) !== (shape.mustCarry === undefined)) {
    const have = shape.linesPerInvoice === undefined ? 'the words each invoice must carry' : 'the lines in each invoice';
    return `${head} invoice check has ${have} but not the other half. Add the missing half or remove this one, ${SIGN_AGAIN}.`;
  }
  return `This flow will not run: step ${n}'s check cannot be built. Draft the job again.`;
}

// -- config.json's words (src/config.js)
export const PROVIDER_FIELD_WHY = Object.freeze({
  model: 'must be a model id: 1 to 200 characters, no spaces',
  legacyMaxTokens: 'must be true or false',
  baseUrl: 'must be empty (the default) or an http(s) address',
  unknown: 'is not a provider field',
});
/** @param {readonly string[]} ids */
export const providerShapeWhy = (ids) => `must be one of ${ids.join(', ')}`;
export const MCP_PATH_WHY = Object.freeze({
  empty: 'must be a path to an MCP config file',
  long: 'must be one line of at most 500 characters',
  start: 'must start with / or ~/',
});
export const MODELS_WHY = Object.freeze({
  notList: 'The model list must be a list of lines.',
  lineNotObject: 'Each model line must be an object.',
  useNotBool: 'Use must be on or off.',
  bothPrices: 'Fill both price boxes or clear both.',
  priceNumber: 'A price must be a number, 0 or more.',
  tickNeedsPrices: 'Fill both prices to tick this model.',
});
/** @param {string} bad the model-name problem */
export const modelNameBadText = (bad) => `The model name ${bad}.`;
/** @param {string} model */
export const modelListedTwiceText = (model) => `The model "${model}" is listed twice.`;
/** @param {string} key */
export const modelLineNoFieldText = (key) => `A model line has no "${key}" field.`;
export const MONTHLY_LIMIT_CONFIG_BAD = 'monthlyLimitUsd must be a number above 0 (remove the limit to have none)';
export const LEARNING_HINTS_BAD = 'learningHints must be true or false';
export const MCP_PATHS_NOT_LIST = 'mcpPaths must be a list of paths';
export const MCP_PATHS_TWICE = 'mcpPaths holds a path twice';
/** @param {'models'|'providers'|'prices'} group */
export const configSlotsMustBeObjectText = (group) => `${group} must be an object of provider slots`;
/** @param {string} group @param {string} slot */
export const configSlotNameBadText = (group, slot) => `${group}: "${slot}" is not a provider slot name`;
/** @param {string} group @param {string} slot */
export const configSlotRowNotObjectText = (group, slot) => `${group}.${slot} must be an object`;
/** @param {string} group @param {string} slot @param {string} field @param {'provider'|'price'} kind @param {readonly string[]} allowed */
export const configFieldNotKnownText = (group, slot, field, kind, allowed) => `${group}.${slot}.${field} is not a ${kind} field (${allowed.join(', ')})`;
/** @param {string} slot @param {string} field */
export const configPriceBadText = (slot, field) => `prices.${slot}.${field} must be a number above 0 (USD per 1M tokens)`;
/** @param {string} file @param {string} code */
export const configFileUnreadableText = (file, code) => `${file} could not be read (${code}) — fix or remove it`;
/** @param {string} file */
export const configFileNotJsonText = (file) => `${file} is not readable JSON — fix or remove it`;
/** @param {string} file */
export const configFileNotObjectText = (file) => `${file} must hold a JSON object — fix or remove it`;
/** @param {string[]} paths */
export const configHoldsKeyText = (paths) => `config.json never holds a key value — a secret-shaped string at ${paths.join(', ')} was refused (keys live in the keys file)`;

// -- the Word reader's reds (src/docx.js)
export const DOCX_RED = Object.freeze({
  noEocd: 'no End Of Central Directory record (0x06054b50) found',
  truncated: 'compressed data runs past end of file (truncated)',
  crc: 'CRC-32 mismatch: decompressed data does not match stored checksum',
  noData: 'no data decoded',
});
/** @param {number} i */
export const docxCentralEntryText = (i) => `central directory entry ${i} missing signature (0x02014b50)`;
/** @param {string} part */
export const docxNotFoundText = (part) => `${part} not found in zip central directory`;
/** @param {number} declared @param {number} cap */
export const docxTooLargeText = (declared, cap) => `entry too large: declared ${declared} bytes exceeds cap ${cap}`;
/** @param {number} offset */
export const docxLocalHeaderText = (offset) => `local file header missing signature (0x04034b50) at offset ${offset}`;
/** @param {number} cap */
export const docxInflateCapText = (cap) => `inflate exceeded cap ${cap} bytes`;
/** @param {string} message */
export const docxInflateFailedText = (message) => `inflate failed: ${message}`;
/** @param {number} method */
export const docxMethodText = (method) => `unsupported compression method ${method} (only 0=stored, 8=deflate)`;
/** @param {number} expected @param {number} got */
export const docxSizeMismatchText = (expected, got) => `size mismatch: expected ${expected} bytes, got ${got}`;
/** @param {string} message */
export const docxCannotReadText = (message) => `cannot read file: ${message}`;

// -- the draft's own words (src/draft-steps.js, src/drafter.js, src/draftspend.js)
/** What the draft line names when no model id was recorded (one word for the draft and the revise lists). */
export const NO_MODEL_ID_WORD = 'the AI';
export const REPLY_BROKEN_RETRY_OUTCOME = 'the reply came back broken; one free retry';
/** @param {number} capUsd @param {number} priorUsd @param {number} leftUsd @param {string} modelId @param {number} ceiling */
export const capLeftTooSmallText = (capUsd, priorUsd, leftUsd, modelId, ceiling) => `Cap ${usdText(capUsd)} less ${usdText(priorUsd)} already spent on drafting leaves ${usdText(leftUsd)}, below one drafting round's worst case for ${modelId}, $${ceiling.toFixed(4)}. Raise Cap $ or pick another model.`;
/** @param {string} first the too-many-asks sentence @param {string} spent */
export const tooManyAsksSpentText = (first, spent) => `${first} Spent so far: ${spent}.`;
/** @param {string} reason */
export const shapeLookSkippedLine = (reason) => `the shape look did not complete: ${reason}; going on without a shape`;
/** Why a drafting round gave no usable answer (the draft log). @param {'cut'|'json'|'text'} code @param {string} [error] the parse error, for 'json' */
export function draftRoundWhy(code, error) {
  if (code === 'cut') return 'truncated: the round hit the output cap with no completed tool call';
  if (code === 'json') return `the tool call's arguments were not valid JSON (${error})`;
  return 'no usable tool call (text instead of the tool)';
}
/** @param {string} line */
export const sheetLineUnplacedWhy = (line) => `line ${line} has no green step that reads a sheet`;
/** @param {string[]} fields the ticket fields the draft carried */
export const carriedFieldsRed = (fields) => `declaration: the draft carries ${fields.map((f) => `"${f}"`).join(' and ')}, which code sets from the check on the list. Remove the field from the draft`;
export const CARRIED_SHEET_RED = 'declaration: the draft carries "close.sheet", which code builds from the checks suggested on the list. Remove the field from the draft';
/** The card's Cap line at Sign & run. @param {number} capUsd @param {{usd: number, notPriced: number}} spent @param {number} leftUsd */
export const potSplitLine = (capUsd, spent, leftUsd) => {
  const drafting = spent.notPriced > 0
    ? `drafting spent at most ${usdText(spent.usd)} (${plural(spent.notPriced, 'round', 'rounds')} not priced)`
    : `drafting spent ${usdText(spent.usd)}`;
  return `Cap ${usdText(capUsd)} · ${drafting} · this run up to ${usdText(leftUsd)}`;
};
/** @param {string} time */
export const soFarText = (time) => `${time} so far`;
/** @param {string} time */
export const draftingSoFarText = (time) => `Drafting so far: ${time}`;
/** @param {string} time @param {boolean} complete @param {string} usd */
export const draftedInText = (time, complete, usd) => `Drafted in ${time} · ${complete ? '' : 'at least '}${usd}`;

// -- the signed-job copy words (src/flow.js)
export const CHANGED_PREFIX = 'changed since signing: ';
/** The plain "what changed" sentences of a readFlow refusal, joined for a sentence a human reads; '' when there are none. @param {string[]} changed */
export const whatChangedSentence = (changed) => (changed.length > 0 ? ` What changed: ${changed.join('; ')}.` : '');
/** @param {string} runId @param {string} why */
export const planKeptMismatchText = (runId, why) => `The plan ${runId} kept does not match its signature (${why}), so it cannot be reused. Nothing was started.`;
/** @param {string} runId */
export const planKeptNotThereText = (runId) => `The plan ${runId} kept is not there or does not verify, so it cannot be reused.`;
/** @param {string} runId @param {string} file */
export const planKeptFileUnreadableText = (runId, file) => `The plan ${runId} kept cannot be read (${file}).`;
/** @param {string} why */
export const planNotCopiedText = (why) => `The plan could not be copied into the new run (${why}). Nothing was started.`;
export const JOB_REPLACED_AT_START = 'the job was replaced while this run was starting';
export const NO_RUN_FOLDER_COPY_REDS = 'this run has no saved copy of its job (no such run folder)';
export const NO_RUN_COPY_REDS = 'this run has no saved copy of its job (it started before runs kept one), so it cannot carry on; start a new run';
/** @param {string} red */
export const runCopyRedText = (red) => `this run's saved copy of its job — ${red}`;
export const COPY_INCOMPLETE_REDS = "the saved copy of the signed files is incomplete, so it can't be trusted to compare";
export const COPY_MISMATCH_REDS = "the saved copy of the signed files does not match the signature, so it can't be trusted to compare";

// -- the keys file (src/keysfile.js)
/** The one wording of the 1A refusal (ruling 1A, hamr 2026-10-05). @param {string} shown the keys file's path as shown */
export const chmodText = (shown) => `Your keys file can be read by other users. Run: chmod 600 ${shown}`;
/** @param {string} file */
export const keysFileNotRegularText = (file) => `Your keys file ${file} is not a regular file.`;
/** @param {string} file @param {string} code */
export const keysFileUnreadableText = (file, code) => `Your keys file ${file} could not be read (${code}).`;

// -- learnings and the carry memo (src/learn.js, src/learnstore.js, src/memo.js)
export const LEDGER_PARSE_ERROR_WORD = 'parse error';
export const MEMO_HEADING = 'What happened so far in this run (written by code, from the record)';
export const MEMO_CUT_NOTE = '(older lines cut to fit)';
export const MEMO_START_WORD = 'the start';
export const MEMO_EARLIER_TRY = 'earlier try';
export const MEMO_EARLIER_FAILURE = 'earlier failure';
/** @param {string} words */
export const memoUserSaysText = (words) => ` — user says "${words}"`;
/** @param {number} n @param {string} after @param {string} decision @param {string} saysText */
export const memoAskLineText = (n, after, decision, saysText) => `ask ${n} (after step ${after}): ${decision}${saysText}`;
/** @param {string} label @param {string} gap */
export const memoLastTryText = (label, gap) => `last try: ${label}${gap}`;

// -- the lock, the MCP pick and the model step (src/liveness.js, src/mcp-pick.js, src/mcp-sources.js, src/model-step.js)
/** The words the runner's refusal uses for a lock it cannot clear; the panel reads the same constant (M4c amendment 3 (e)). */
export const LOCK_NO_HOLDER = 'with no recorded holder';
/** the one refusal for an MCP nobody has checked (or whose check never succeeded) */
export const NEVER_CHECKED_SAY = 'press check tools in Settings > MCP first';
/** @param {string} server */
export const notInAnyMcpConfigText = (server) => `${server} is not in any MCP config (Settings > MCP lists the ones found)`;
export const MCP_PATHS_SETTINGS_UNREADABLE = 'Your settings file (config.json) cannot be read, so added paths are not shown.';
/** Ruling A (hamr 2026-11-03): the fixed say on the audit row of a try whose forced call was refused with no usage returned; it books $0. */
export const FORCED_REFUSED_SAY = 'refused, no bill returned';
/** @param {unknown} n */
export const cutOffOutputText = (n) => (Number.isFinite(n) ? `${n} output tokens` : 'an output size that was not reported');
/** @param {unknown} n */
export const cutOffThinkingText = (n) => (Number.isFinite(n) ? `${n} of them thinking` : 'thinking tokens not reported');
/** @param {unknown} n */
export const cutOffLimitText = (n) => (Number.isFinite(n) ? `the limit was ${n}` : 'no limit was reported');
export const STOPPED_BY_YOU = 'stopped by you';

// -- the ledger words the code matches on (src/monthly.js) and the page reader's reds (src/pagefetch.js)
export const PROCESS_GONE_WHY = 'process gone';
export const OVER_MONTHLY_LIMIT_WHY = 'over the monthly limit';
/** @param {string} role @param {string} signed */
export const pageAddressRefusalText = (role, signed) => `the input "${role}" is a web page signed as ${signed}; a run cannot name a different address (a changed address is a changed job, a new workflow). ${TAIL.started}`;
/** @param {string} version */
export const pageReaderTooOldText = (version) => `the page reader (barebrowse ${version}) is too old: a web page needs 0.30.0 or newer, which keeps the browser private, off the local network, closed when the run ends, and says whether the page loaded`;
/** @param {string} message */
export const pageReaderNotLoadedText = (message) => `the page reader (barebrowse) could not be loaded: ${message}`;
/** @param {string} url */
export const notWebAddressText = (url) => `${url} is not a web address fwdloop can read`;
/** @param {string} url */
export const notHttpText = (url) => `${url} is not an http or https address`;
export const PAGE_ADDRESS_HAS_SECRET = 'the web address carries a known secret shape - secrets never enter a job';
export const PAGE_ADDRESS_HAS_CREDENTIALS = 'a web address with a user name or password in it is refused - fwdloop reads a page with no credentials at all';
/** @param {string} href */
export const pageNoStatusText = (href) => `${href} did not say whether it loaded (no HTTP status), so it is not read`;
/** @param {string} href @param {number} status */
export const pageErrorStatusText = (href, status) => `${href} came back as an error page (HTTP ${status}), so there is nothing to read`;
/** @param {number} seconds */
export const pageNoAnswerText = (seconds) => `no answer inside ${seconds} seconds`;
/** @param {string} href */
export const pageNotTextText = (href) => `${href} did not come back as text`;
/** @param {string} href */
export const pageBotBlockedText = (href) => `${href} asked for a human check (a bot challenge), so the page could not be read`;
/** @param {string} href @param {number} size @param {number} least */
export const pageTooLittleText = (href, size, least) => `${href} came back with ${size === 0 ? 'no text' : `only ${size} characters of text`} (less than ${least}) - the page did not load, or holds nothing to read`;
/** @param {string} href */
export const pageOnlyChromeText = (href) => `${href} came back with only the site's own header and menus - the page did not load its content, so there is nothing to read`;
/** @param {string} href @param {string} message */
export const pageCouldNotReadText = (href, message) => `${href} could not be read: ${message}`;

// -- the plan rebuild's, provider's and report's words (src/planrebuild.js, src/provider.js, src/report.js, src/runvalues.js)
/** what a person is told when the saved inputs no longer give the saved list: nothing is written */
export const REBUILD_CHANGED_SAY = 'The inputs of this plan have changed since it was drafted, so its checks cannot be changed here. Draft again from the card. Nothing was changed.';
/** a plan that has no list (drafted before M16) */
export const NO_LIST_SAY = 'This plan has no list of checks to change. Nothing was changed.';
/** @param {string} first the first red of the plan's checks */
export const changedListFailedText = (first) => `The changed list did not pass the plan's checks (${first}). Nothing was changed.`;
/** A refused row edit: the reason, first letter up, one full stop, then the tail. @param {string} why */
export const rowRefusalNothingChangedText = (why) => `${why[0].toUpperCase()}${why.slice(1)}${/[.!?]$/.test(why) ? '' : '.'} Nothing was changed.`;
export const PLAN_NOT_HASHED = 'The changed plan could not be hashed. Nothing was changed.';
/** @param {string} slot @param {string} rule the key-name rule's sentence */
export const unknownProviderText = (slot, rule) => `unknown provider "${slot}" — a provider is the name of a key in your keys file; ${rule}`;
/** @param {string} asked @param {string} served */
export const modelServedWarning = (asked, served) => `asked for model "${asked}" but the provider served "${served}" `;
export const MODEL_SERVED_WARNING_TAIL = '— what you signed records the request, not what ran';
/** @param {string} slot */
export const typeBaseUrlText = (slot) => `Type a Base URL for ${slot} in Settings.`;
/** an Ask line, in M13 am9's words @param {number} n */
export const askLineAcceptedText = (n) => `Line ${n}: you accepted this at the Ask.`;
/** the Result tab's note for a report saved under a new name (code-owned; the page types no words) @param {string} taken */
export const reportRenamedText = (taken) => `saved under a new name because ${taken} was already taken`;
/** @param {string} message */
export const valuesNotJsonText = (message) => `not valid JSON — ${message}`;
export const VALUES_NOT_SIGNED_FORM = 'not in the form of a signed values record';

// -- the schedule shape, the setup record and the typed sign confirm (src/schedule-shape.js, src/schedule.js, src/setup.js, src/sign-confirm.js)
export const PICK_WHEN_TYPED_TEXT_SAY = `${PICK_WHEN_IT_RUNS} A schedule is not typed as text. Nothing was changed.`;
/** @param {string} kind @param {string} where 'folder' or 'path' @param {string} extra the field that is not allowed */
export const scheduleTriggerTakesText = (kind, where, extra) => `A "${kind}" trigger takes a kind, a role and a ${where}, not "${extra}". Nothing was changed.`;
/** @param {string} role @param {string[]} roles the inputs the job takes */
export const scheduleNoInputNamedText = (role, roles) => `This job has no input named "${role}" (it takes: ${roles.join(', ') || 'none'}). Pick one of those. Nothing was changed.`;
/** M22 piece I: why ticked days make no schedule (`clockTriggerOfTicks`, src/trigger-clock.js), by its code. Bareloop's words (`SCHEDULE_DAYS_SAY`@v0.66.0). @param {'none'|'bad'|'time'} why */
export const scheduleDaysText = (why) => (why === 'none' ? 'Tick at least one day' : why === 'bad' ? 'The days ticked are not days of the week' : 'The time must be a whole hour 0-23 and minute 0-59');
/** @param {string} kind @param {string} field the field that is not allowed */
export const scheduleExtraFieldText = (kind, field) => `A ${kind} schedule takes no "${field}". Nothing was changed.`;
/** @param {string} where 'folder' or 'path' */
export const scheduleFullPathText = (where) => `The ${where} must be a full path on one line, like /home/you/inbox. Nothing was changed.`;
/** @param {string} extra */
export const newTicketTriggerTakesText = (extra) => `A "new-ticket" trigger takes a kind and a role, not "${extra}". Nothing was changed.`;
/** @param {readonly string[]} watchable */
export const ticketWatchOnlyText = (watchable) => `A ticket schedule can watch only ${watchable.join(' and ')}. Nothing was changed.`;
/** The words of the am16 row (also for a Cancel): signed text, M9 am16. @param {string} name */
export const droppedWaitingText = (name) => `${name} was waiting when the schedule changed, so it will not run. Drop it in again to run it.`;
export const PLAN_NO_PASS_GAP = 'the plan did not pass the checks';
export const NO_RESULT_GAP = 'no result was recorded';
/** @param {string} file the setup record's file name */
export const setupExistsText = (file) => `setup: ${file} already exists — never overwritten`;
/** @param {string} file @param {string} why */
export const setupNotWrittenText = (file, why) => `setup: could not write ${file} (${why})`;
export const NEEDS_TTY = 'sign needs an interactive terminal — run it yourself';
export const NAME_MISMATCH = 'typed name does not match';
export const nameMismatchNoAnswerText = () => `${NAME_MISMATCH} (no answer)`;
/** @param {string} name */
export const signingFlowPromptText = (name) => `Signing flow "${name}". Type the flow name to confirm: `;

// -- what changed since signing (src/signed-diff.js): plain sentences, each says one difference
export const CHANGE = Object.freeze({
  cannotCompare: 'the signed text could not be compared with the saved copy',
  skills: 'the skills changed',
  wordingOnly: 'the job text changed in wording or spacing (no job line, guardrail or signed setting differs)',
  plan: 'the plan changed',
});
/** @param {string} why */
export const jobTextNotSignedJobText = (why) => `the job text no longer reads as a signed job (${why})`;
/** @param {number} n */
export const lineRemovedText = (n) => `line ${n} was removed`;
/** @param {number} n */
export const lineChangedText = (n) => `line ${n} changed`;
/** @param {number} n */
export const lineGuardrailChangedText = (n) => `line ${n}'s guardrail changed`;
/** @param {number} n */
export const lineAddedText = (n) => `line ${n} was added`;
/** @param {string} from @param {string} to */
export const capChangedText = (from, to) => `the cap changed (from ${from} to ${to})`;
/** @param {number} from @param {number} to */
export const redoCapChangedText = (from, to) => `the redo cap changed (from ${from} to ${to})`;
/** @param {string} from @param {string} to */
export const roundTimeChangedText = (from, to) => `the round time changed (from ${from} to ${to})`;
/** @param {number} line */
export const askRemovedText = (line) => `the ask at line ${line} was removed`;
/** @param {number} line @param {string} from @param {string} to */
export const askWaitChangedText = (line, from, to) => `the wait of the ask at line ${line} changed (from ${from} to ${to})`;
/** @param {number} line */
export const askQuestionChangedText = (line) => `the question of the ask at line ${line} changed`;
/** @param {number} line */
export const askAddedText = (line) => `an ask was added at line ${line}`;
/** @param {number} line */
export const sendRemovedText = (line) => `the send at line ${line} was removed`;
/** @param {number} line */
export const sendDestinationChangedText = (line) => `the send destination at line ${line} changed`;
/** @param {number} line */
export const sendAddedText = (line) => `a send was added at line ${line}`;
/** @param {string} role */
export const inputRemovedText = (role) => `the input "${role}" was removed`;
/** @param {string} role */
export const inputChangedText = (role) => `the input "${role}" changed`;
/** @param {string} role */
export const inputAddedText = (role) => `an input "${role}" was added`;

// -- the thinking words (src/thinking.js)
export const THINKING_FIXED_SAY = "can't change this for this model";
export const THINKING_UNVERIFIED_SAY = 'thinking off (not verified for this model)';
/** The ✗ line for a thinking status that did not go as asked; null for any other status. @param {string|null} status @returns {string|null} */
export function thinkingSayWords(status) {
  if (status === 'ignored') return 'thinking on (the model thought anyway)';
  if (status === 'unsupported') return "thinking on (this model can't change it)";
  if (status === 'unknown') return 'thinking off (not confirmed)';
  return null;
}
/** @param {unknown} asked 'on' or 'off' */
export const thinkingNoReplyText = (asked) => `thinking ${asked} (no reply)`;

// -- tickets and file triggers (src/ticket-draft.js, src/ticket-labels.js, src/ticket-next.js, src/trigger-files.js, src/trigger-line.js, src/trigger-tickets.js)
export const TICKETS_NEED_LIST_ADDRESS = 'Tickets needs the ticket list address as an Inputs line (for example issues: https://github.com/owner/repo/issues)';
/** @param {string} server @param {string[]} servers the servers fwdloop can start */
export const mcpNotServerWeCanStartText = (server, servers) => `the MCP "${server}" is not a server fwdloop can start (${servers.join(', ') || 'none found'})`;
export const TICKET_TEXT_UNREADABLE_UNSURE = 'the ticket text is not readable as fields, so no label could be checked';
export const PRIORITY_OFF_SCALE_UNSURE = 'a priority label is not on the P0-P3 scale, or two priorities are present';
/** @param {string} listUrl */
export const noOpenTicketText = (listUrl) => `No open ticket at ${listUrl}.`;
/** @param {number} newest */
export const nothingNewTicketText = (newest) => `Nothing new: no ticket newer than #${newest} has come in.`;
export const WATCH_FOLDER_GONE = 'its folder is gone';
export const WATCH_DELETED = 'it was deleted';
export const WATCH_NOT_REGULAR = 'it is no longer a regular file (a link is refused)';
export const REFUSED_LINK = 'a link is refused';
export const REFUSED_NOT_REGULAR = 'not a regular file';
/** @param {string} target */
export const watchFileIsLinkText = (target) => `the file to watch ${target} is a link, which is refused`;
/** @param {string} target */
export const watchNotFileText = (target) => `${target} is not a file`;
/** @param {string} target */
export const watchFolderMissingText = (target) => `the folder to watch ${target} does not exist`;
/** @param {string} target */
export const watchNotFolderText = (target) => `${target} is not a folder`;
/** @param {string} path */
export const triggerFolderMissingText = (path) => `The folder of ${path} does not exist.`;
export const TRIGGER_EMPTY_PATH = 'has an empty path';
/** @param {string} label */
export const labelAddedText = (label) => `label added: ${label}`;
/** @param {string} label */
export const labelRemovedText = (label) => `label removed: ${label}`;
export const NO_TICKET_LIST_CAUSE = 'no ticket list in the answer';
export const NO_TICKET_LIST_EMPTY_CAUSE = 'no ticket list in the answer (it was empty)';
/** @param {string} firstLine */
export const noTicketListCauseText = (firstLine) => `no ticket list in the answer: ${firstLine}`;
/** @param {string} listUrl */
export const ticketListEmptyText = (listUrl) => `the list at ${listUrl} came back empty; an empty list is unreadable, not "no new tickets"`;
/** @param {number} max */
export const tooManyPagesText = (max) => `more than ${max} pages of new tickets in one look`;
export const LOOK_UNREADABLE_WHY = 'it could not read the list';
/** @param {number} count @param {number} max @param {unknown[]} firstFew */
export const ignoredTicketsText = (count, max, firstFew) => `ignored ${plural(count, 'ticket number', 'ticket numbers')} over ${max.toLocaleString('en-US')}: ${firstFew.join(', ')}`;
/** @param {number} number */
export const ticketAlreadyQueuedText = (number) => `Ticket #${number} is already queued. Nothing more was queued.`;

// -- the run path's reds and stop words (src/runner.js)
export const NO_RECORDED_TIME = 'an unrecorded time';
export const NO_BLOCKER_GIVEN = 'no blocker given';
/** @param {string} id @param {string} why */
export const freezeInputRedText = (id, why) => `freeze: input "${id}": ${why}`;
export const FREEZE_NO_MCP_TOOLS = 'the job lists no MCP tools';
export const DEST_REFUSED_RUN_FOLDER = "the run's own folder (its records and inputs)";
export const DEST_REFUSED_CONFIG_FOLDER = 'the fwdloop config folder';
export const DEST_REFUSED_FLOW_FOLDER = 'a flow folder';
export const DEST_REFUSED_DRAFTS_FOLDER = 'the panel drafts folder';
export const DEST_REFUSED_STARTS_FOLDER = 'the panel starts folder';
/** @param {number} turns @param {number} tryNo @param {number} stepNo */
export const stoppedAfterTurnText = (turns, tryNo, stepNo) => `stopped after turn ${turns} of try ${tryNo} of step ${stepNo}`;
/** @param {number} tryNo @param {number} stepNo */
export const stoppedAfterTryText = (tryNo, stepNo) => `stopped after try ${tryNo} of step ${stepNo}`;
/** @param {number} stepNo */
export const stoppedAfterStepText = (stepNo) => `stopped after step ${stepNo}`;
export const STOPPED_BEFORE_STEP_1 = 'stopped before step 1';
/** @param {string} where */
export const stoppedByYouWhereText = (where) => `stopped by you — ${where}`;
/** @param {string} goal @param {number} attempt @param {string} cap @param {string} spent */
export const cappedStepText = (goal, attempt, cap, spent) => `capped — money cap: step "${goal}" try ${attempt} could not fit under the cap (${cap}; ${spent} spent so far)`;
export const TRANSPORT_FAULT_TWICE = 'transport fault twice';
/** @param {number} stepNo */
export const stoppedAtAskWhereText = (stepNo) => `stopped at the ask of step ${stepNo}`;
/** @param {number} cap @param {string} goal @param {number} redone */
export const redoCapReachedText = (cap, goal, redone) => `redo cap ${cap} reached at step "${goal}" after ${redone} redos`;
/** @param {number} stepNo @param {string} goal */
export const stoppedByYouBeforeStepText = (stepNo, goal) => `stopped by you before step ${stepNo} ("${goal}")`;
/** @param {string} red */
export const resumeRedText = (red) => `resume: ${red}`;
/** @param {string} runId @param {string} red */
export const resumeRunRedText = (runId, red) => `resume: run "${runId}" — ${red}`;
export const STOP_BEFORE_ACTION_QUESTION = 'stop before the action';
/** @param {string} red */
export const continueRedText = (red) => `continue: ${red}`;
/** @param {string} red */
export const stopRedText = (red) => `stop: ${red}`;
/** @param {string} runId */
export const runNotWaitingText = (runId) => `run "${runId}" is not waiting at an ask`;
/** @param {string} runId */
export const runAlreadyTookAnswerText = (runId) => `run "${runId}" already took its answer`;
/** @param {string} runId */
export const runHasEndedText = (runId) => `run "${runId}" has ended`;
/** @param {unknown} usd the row's `usd` as read */
export const auditUsdNotNumberText = (usd) => `audit.jsonl carries a row whose "usd" is not a finite number (got ${JSON.stringify(usd)}) — refusing to sum past an unpriced round`;
/** @param {string} runId */
export const stepIndexNotStepText = (runId) => `run "${runId}" state.json field "stepIndex" is not a step number`;

// -- the run report's CLI lines (src/runreport.js): the `key=value` text stays as it was
/** @param {unknown} spentUsd @param {string} red */
export const cliStoppedLine = (spentUsd, red) => `stopped: spentUsd=${spentUsd} — ${red}`;
/** @param {string|null} word @param {string|null} reason */
export const cliEndedLine = (word, reason) => `fwdloop: ${word} — ${reason}`;
/** @param {unknown} spentUsd */
export const cliAskExpiredLine = (spentUsd) => `fwdloop: ask-expired — run cancelled, spentUsd=${spentUsd}`;
/** @param {string} words */
export const cliWordLine = (words) => `fwdloop: ${words}`;
/** @param {string} word @param {string|undefined|null} red */
export const cliWordRedLine = (word, red) => `fwdloop: ${word}${red ? ` — ${red}` : ''}`;

// -- records read back (src/books.js)
export const TOKENS_NOT_RECORDED_WHY = 'not recorded (before M4a-2)';
/** @param {string} message the parse message */
export const notValidJsonText = (message) => `is not valid JSON — ${message}`;

// -- M21 am12 9e: the CLI (bin/fwdloop, src/launcher.js). Same words as before; a site passes a code and facts. The `key=value` and `key: value` lines the CLI prints for scripts stay at their sites.
/** One CLI refusal: the verb, then the words (`run: ...`). @param {string} verb @param {string} words */
export const cliVerbText = (verb, words) => `${verb}: ${words}`;
/** The line the CLI prints on stderr for a failure. @param {string} message */
export const cliFailLine = (message) => `fwdloop: ${message}\n`;
export const NO_CONFIG_HOME_REFUSAL = `NODE_ENV=test is set without FWDLOOP_CONFIG_HOME, so the keys file, prices and monthly limit would be skipped. ${TAIL.spent} Unset NODE_ENV, or set FWDLOOP_CONFIG_HOME.`;
/** What a root problem names: the jobs folder when no --root was given, else the --root. @param {string|undefined} given @param {string|undefined} errPath */
export const rootNamedText = (given, errPath) => (given === undefined ? `the jobs folder "${errPath ?? '~/.config/fwdloop/flows'}"` : `--root "${given}"`);
/** @param {string} cmd @param {string} what @param {string} detail the error code or message, for a root that cannot be resolved; '' when it does not exist */
export const rootProblemText = (cmd, what, detail) => (detail === '' ? `${cmd}: ${what} does not exist` : `${cmd}: ${what} cannot be resolved: ${detail}`);
/** @param {string} cmd */
export const rootNeedsFolderText = (cmd) => `${cmd}: --root needs a folder`;
/** A resume cannot change the model a run started on, nor --model a signed one. @param {boolean} continuing @param {{model: string, slot: string}} runModel */
export const runModelKeptText = (continuing, runModel) => (continuing
  ? `This run started on ${runModel.model}; a resume keeps it. ${TAIL.spent}`
  : `This run was signed with its model (${runModel.slot} · ${runModel.model}); --model cannot change it.`);
export const NO_MODEL_RECORDED = 'This job has no model recorded. Name one with --model <id>, a model ticked in Settings > Providers with both prices.';
/** @param {string} entry */
export const sourceNotPairText = (entry) => `--source "${entry}" is not "role=path"`;
/** @param {string} entry */
export const sourceEmptyPathText = (entry) => `--source "${entry}" has an empty path`;
// run
export const RUN_NEEDS_FLOW = 'run: a flow name is required — fwdloop run <flow> [--root <dir>] --source <role>=<path> ...';
/** @param {string} flow @param {string} role */
export const runRoleUndeclaredText = (flow, role) => `run: flow "${flow}" declares source role "${role}" — pass --source ${role}=<path>`;
/** @param {string} role @param {string} flow @param {string[]} known */
export const runRoleUnknownText = (role, flow, known) => `run: --source role "${role}" is not declared by flow "${flow}" (known roles: ${known.join(', ') || '(none)'})`;
/** @param {string} flow @param {string[]} roles */
export const runManyTicketListsText = (flow, roles) => `run: flow "${flow}" has more than one ticket list (${roles.join(', ')}); a run reads one. ${TAIL.started}`;
export const RUN_ANYWAY_NEEDS_TICKET = `run: --anyway belongs with --ticket <number>. ${TAIL.started}`;
/** @param {string} ticket @param {string} flow */
export const runNoTicketListText = (ticket, flow) => `run: --ticket ${ticket}, but flow "${flow}" has no ticket-list input. ${TAIL.started}`;
/** @param {string} flow @param {string} tool */
export const runNoLookToolText = (flow, tool) => `run: flow "${flow}" does not list ${tool} among its signed tools, so the newest ticket cannot be found. ${TAIL.started}`;
/** @param {string} say the look's own sentence */
export const runNewestTicketRedText = (say) => `run: ${say.replace(/\.?$/, '.')} ${TAIL.started}`;
/** @param {string} ticket @param {string} numberWords */
export const runBadTicketText = (ticket, numberWords) => `run: --ticket "${ticket}" is not a ticket number (${numberWords}). ${TAIL.started}`;
/** @param {string} id @param {string} where */
export const runSourceUnreadableText = (id, where) => `run: source "${id}" is unreadable at ${where}`;
// inbox, show, answer
export const SHOW_NEEDS_ASKID = 'show: an askId is required — fwdloop show <askId> [--root <dir>]';
/** @param {string} askId @param {string} root */
export const showNoOpenAskText = (askId, root) => `show: no open ask found for askId "${askId}" under ${root}`;
/** @param {string} why */
export const noEvidenceOnAskText = (why) => `\n(no evidence recorded on this ask — ${why})\n`;
export const ANSWER_NEEDS_ASKID = 'answer: an askId is required — fwdloop answer <askId> accept|redo "<reason>"|rerun "<reason>"';
/** @param {string} askId */
export const answerNeedsDecisionText = (askId) => `answer: a decision (accept|redo|rerun) is required for askId "${askId}"`;
/** @param {string} askId @param {string} root */
export const answerNoOpenAskText = (askId, root) => `answer: no open ask found for askId "${askId}" under ${root}`;
// resume, continue
/** @param {'resume'|'continue'} verb */
export const runIdRequiredText = (verb) => `${verb}: a runId is required — fwdloop ${verb} <runId> --flow <name> [--root <dir>]`;
/** @param {'resume'|'continue'} verb */
export const flowRequiredText = (verb) => `${verb}: --flow <name> is required`;
/** @param {'resume'|'continue'} verb @param {string} runId @param {string} flow */
export const noRunDirText = (verb, runId, flow) => `${verb}: no run dir for runId "${runId}" under flow "${flow}"`;
/** @param {'resume'|'continue'} verb @param {string} runId @param {string} red */
export const runInputsRedText = (verb, runId, red) => `${verb}: run "${runId}": ${red}`;
// draft
/** @param {string} got */
export const draftActionText = (got) => `draft: --action takes check or known, got "${got}"`;
/** @param {string} got */
export const draftFlowTypeText = (got) => `draft: --flow-type takes plain, mcp or tickets, got "${got}"`;
export const DRAFT_MCP_WITH_TYPE = 'draft: --mcp goes with --flow-type mcp or tickets';
/** @param {string} flowType */
export const draftTypeNeedsMcpText = (flowType) => `draft: --flow-type ${flowType} needs --mcp <server>`;
export const DRAFT_NEEDS_PROSE = 'draft: a prose file is required — fwdloop draft <prose.txt> --out <draftDir> --root <flowsDir> --name <flow>';
/** @param {string} option */
export const draftOptionRequiredText = (option) => `draft: --${option} is required`;
/** @param {string} got */
export const draftLeftText = (got) => `draft: --left takes <line>.<rule> pairs like 1.2,3.1, got "${got}"`;
export const DRAFT_COLUMNS_SHAPE = 'draft: --columns takes a JSON list of {line, word, column}';
export const DRAFT_PICKS_SHAPE = 'draft: --picks takes a JSON list of {line, rule, check|null, added?, own?}';
// sign, learn, verbs
export const SIGN_NEEDS_DIR = 'sign: a draft dir is required — fwdloop sign <dir> --approve <hash>';
/** @param {string} why */
export const signRefusedText = (why) => `sign refused — ${why}`;
export const LEARN_EXPECTS_SEED = 'learn: expected "seed" — fwdloop learn seed --root <flows folder>';
export const LEARN_SEED_VERB = 'learn seed';
export const LEARN_SEED_NO_HOME = 'learn seed: a test process has no config home (set FWDLOOP_CONFIG_HOME)';
/** @param {string} problem */
export const learnSeedStoppedText = (problem) => `learn seed: stopped, the ledger is not usable — ${problem}`;
/** @param {string} verb */
export const unknownVerbText = (verb) => `unknown verb "${verb}" — expected draft | sign | run | inbox | show | answer | resume | continue | panel | learn | start | stop | restart | status | install | update (or none, for the menu)`;

// the launcher (src/launcher.js): the menu, start, stop, status, install, update
export const UPDATE_LATER = 'Not updated. To update later: npm install -g fwdloop@latest';
/** Why the install check is not satisfied: the one reason per code, as the menu header and `status` print it. @param {'no-folder'|'no-settings'|'settings-unreadable'|'no-keys'|'keys-open'|'keys-unreadable'|'node'} code @param {number} [nodeMajor] */
export function installProblemText(code, nodeMajor) {
  return {
    'no-folder': 'no fwdloop folder yet',
    'no-settings': 'no settings file yet',
    'settings-unreadable': 'config.json cannot be read',
    'no-keys': 'no keys file yet',
    'keys-open': 'the keys file is readable by other users',
    'keys-unreadable': 'the keys file cannot be read',
    node: `node ${nodeMajor} or newer is needed`,
  }[code];
}
/** @param {string} version the panel's @param {string} mine this fwdloop's */
export const panelVersionHintText = (version, mine) => ` (version ${version} — stop and start to use ${mine})`;
/** @param {string} prefix the painted label */
export const runListUnreadableText = (prefix) => `${prefix} the run list could not be read`;
/** @param {number} major @param {string} have */
export const nodeTooOldText = (major, have) => `fwdloop needs node ${major} or newer; this is node ${have}. Nothing was changed.`;
/** What install made, one line each. @param {'folder'|'keys'|'keys-locked'|'settings'} what @param {string} where */
export function installMadeText(what, where) {
  return {
    folder: `${where} (only you can open it)`,
    keys: `${where} (the keys file, only you can read it)`,
    'keys-locked': `${where} set so only you can read it`,
    settings: `${where} (your settings)`,
  }[what];
}
/** @param {string} message the settings error */
export const installUntouchedText = (message) => `${message}. Install did not touch it.`;
export const NPM_UNREACHABLE = 'Could not reach npm to check. Try again later.';
/** @param {string} mine */
export const haveNewestText = (mine) => `You have the newest fwdloop (${mine}).`;
/** @param {string} latest @param {string} mine */
export const newerOutText = (latest, mine) => `fwdloop ${latest} is out. You have ${mine}.`;
export const UPDATE_NOT_FINISHED = 'The update did not finish. Run it yourself: npm install -g fwdloop@latest';
/** @param {string} latest @param {boolean} shown the menu's header was shown (pick 3) or the typed sub-command ran */
export const updatedToText = (latest, shown) => (shown ? `Updated to ${latest}. Then pick 3 restart.` : `Updated to ${latest}. Then run fwdloop restart.`);
/** @param {string} said @param {boolean} opened */
export const openingPageText = (said, opened) => (opened ? `${said} — opening the page.` : `${said} — open it in your browser.`);
/** @param {string} url the (painted) address */
export const panelAlreadyRunningText = (url) => `Panel already running at ${url}`;
/** @param {string} theirs @param {string} mine */
export const panelOtherVersionText = (theirs, mine) => `It is version ${theirs}; this fwdloop is ${mine}. Run fwdloop stop, then fwdloop start, to use ${mine}.`;
/** @param {number} port */
export const portSilentText = (port) => `Port ${port} is taken and not answering. To see what holds it: lsof -i :${port}. If it is a stuck fwdloop, end it: kill <pid>`;
/** @param {number} first @param {number} last */
export const portsAllTakenText = (first, last) => `Every port from ${first} to ${last} is taken by something else, so the panel was not started.`;
/** @param {number} first @param {number} chosen */
export const portTakenUsingText = (first, chosen) => `${first} is taken, using ${chosen}.`;
/** @param {string} message */
export const panelNotStartedText = (message) => `Could not start the panel: ${message}`;
/** @param {number} seconds @param {string} logFile */
export const panelNoAnswerText = (seconds, logFile) => `The panel did not answer within ${seconds} seconds. See ${logFile}.`;
/** @param {string} option @param {string} verb */
export const unknownOptionText = (option, verb) => `Unknown option ${option} — fwdloop ${verb} takes only --yes. It stops every panel it finds.`;
/** @param {number} drafts */
export const draftsLostText = (drafts) => `${drafts === 1 ? '1 draft is' : `${drafts} drafts are`} open in the panel and will be lost.`;
/** @param {string} url */
export const panelNoPidText = (url) => `The panel at ${url} reported no usable pid, so it was not stopped.`;
/** @param {string} url @param {number} pid @param {string} message */
export const panelStopFailedText = (url, pid, message) => `Could not stop the panel at ${url} (pid ${pid}): ${message}`;
/** @param {string} url @param {number} pid */
export const panelStoppedText = (url, pid) => `The panel at ${url} (pid ${pid}) stopped.`;
/** @param {string} url @param {number} pid */
export const panelNotStoppedText = (url, pid) => `The panel at ${url} (pid ${pid}) did not stop.`;
/** @param {string} url @param {number} seconds @param {number} pid */
export const panelStillAnswersText = (url, seconds, pid) => `The panel at ${url} still answers after ${seconds} seconds (pid ${pid}).`;
/** @param {number} count */
export const panelsStoppedText = (count) => `${count} panels stopped.`;
/** @param {string} choice the JSON-quoted choice */
export const unknownChoiceText = (choice) => `unknown choice ${choice} — one of: 1, 2, 3, 4, 5, 6, q`;

// M21 am12 batch 9f: the page's refusal-like sentences. src/page-words.js hands them to the page (`say`); the page draws them and types none. A `{}` in a template is where the page puts the one fact it holds.
export const LOAD_OUTSIDE_ROOT = 'This flow is outside the panel\'s folder.';
export const LOAD_RUN_GONE = 'This run is no longer there.';
export const LOAD_FAILED = 'Could not load this; reload the page.';
export const AT_LEAST_LEAD = `${AT_LEAST} `;
export const RUN_COST_NOT_RECORDED = ' a run, cost not recorded';
export const COST_AND_TIME_NOT_RECORDED = ' · cost and time not recorded';
export const TICKET_NOT_QUEUED = 'Not queued. Nothing started.';
export const PANEL_UNREACHABLE_NOT_STARTED = 'Could not reach the panel. Nothing started.';
export const RUN_NOT_STOPPED = 'The run could not be stopped.';
export const NOT_ALLOWED_LEAD = 'not allowed: ';
export const NOT_GRANTED_CALLED = 'not granted, called anyway';
export const CLOSE_NOT_RUN = 'not run (first-red-wins stopped the close)';
export const LIVE_PARKED_AT_NEW_ASK = 'the run is parked at a new ask — the doors above are for it';
export const LIVE_RUN_FINISHED = 'run finished [✓] — the sent artifact is in the Run tab';
export const LIVE_RERUN_STARTED = 'rerun: this run ended and a fresh run was started — find it in Runs';
export const ANSWER_APPLIED = 'answer applied';
/** @param {number|string} minutes */
export const noOutcomeText = (minutes) => `no outcome after ${minutes} minutes of watching — reload the page to check the run's records`;
export const ASK_EXPIRED_NO_DOORS = 'no answer doors: this ask expired — reopen it to answer';
/** @param {string} status */
export const askNothingLeftText = (status) => `This ask is ${status}. There is nothing left to answer.`;
export const ANSWER_SAVED_STARTING = 'Your answer is saved; the run is starting up.';
export const PANEL_UNREACHABLE_NOT_CONFIRMED = 'Could not reach the panel, so nothing is confirmed. Check it is still running; the header above shows what its records say.';
export const ANSWER_BROKEN_SET_ASIDE = 'your earlier saved answer was broken; it is kept aside. This answer is saved.';
export const ANSWER_SAVED_RUN_STOPPED = 'Your answer is saved; the run stopped before using it.';
export const FILTER_UNSURE_HINT = 'the filter was unsure about this ticket';
export const FIX_MARKED_BOXES = 'Not started. Fix the marked boxes. Nothing spent.';
export const REQUEST_FAILED_NOT_SENT = 'The request failed. Nothing was sent.';
export const MODELS_UNREADABLE_RETRY = 'Could not read your models. Trying again\u2026';
export const MODELS_UNREADABLE_RELOAD = 'Could not read your models. Reload the page.';
export const NO_REVISES_LEFT = 'No revises left: Start over keeps the fields and gives 2 new ones.';
export const NOT_DRAFTED_POINTER = 'Not drafted: fix the red line above.';
export const PANEL_UNREACHABLE_NOT_SENT = 'Could not reach the panel. Nothing was sent.';
export const START_NOT_FOUND = 'The panel could not find this start. Look in the Runs tab to see whether the run began.';
export const CANNOT_RESUME = 'This run cannot be resumed.';
export const FINISH_CARD_THEN_RESUME = 'Finish or clear what is on the card first, then Resume.';
export const CANNOT_REUSE = 'This run cannot be reused.';
export const FINISH_CARD_THEN_REUSE = 'Finish or clear what is on the card first, then Reuse workflow.';
/** @param {string} path */
export const keysFolderNotOpenedText = (path) => `Could not open it here. Your keys folder: ${path}`;
export const MODELS_FAILED_TYPE_A_NAME = 'failed — type a name';
export const TYPE_A_PATH_FIRST = 'Type a path first.';

// M26 item 2 and item 5: the three sentences about a file input that is not the one the run froze (src/changedinput.js is the one caller)
/** @param {string} name @param {string} time */
export const fileChangedSinceStartText = (name, time) => `The file ${name} changed since this run started. These results are from the copy taken at ${time}.`;
/** @param {string} name @param {string} path @param {string} time */
export const fileGoneSinceStartText = (name, path, time) => `The file ${name} is no longer at ${path}. These results are from the copy taken at ${time}.`;
/** @param {string} name */
export const fileNotCheckedText = (name) => `The file ${name} could not be checked for changes.`;
// M26 am3 items 1-3: what a person is shown in front of any of the three; the record and the Audit keep the sentence alone, so it is put on only where a person reads it
/** @param {string} line one of the three sentences above */
export const changedInputNoteText = (line) => `NOTE: ${line}`;
