// M21 am12 batch 9c (signed 2026-12-01): every person-facing sentence of the panel doors and data files moves into an owner (src/refusalwords.js) with the SAME words.
// Red first: test/fixtures/m21-am12-9c-rows.json lists the 218 old file:line literals (HEAD c5064b62); this file fails while any of them stands in its old file.
// Must fail when: a listed literal still stands in its file; a moved sentence changes by a byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { wordlist } from '../scripts/wordlist.mjs';
import * as W from '../src/refusalwords.js';
import * as D from '../src/panel/data.js';
import * as T from '../src/panel/authortrigger.js';
import * as V from '../src/panel/authorvalues.js';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const OLD = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm21-am12-9c-rows.json'), 'utf8'));

test('9c: no old literal stands in its file (every sentence lives in an owner)', () => {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    const standing = [];
    for (const file of [...new Set(OLD.map((r) => r.file))]) {
      const now = new Set(wordlist([file]).map((r) => r.text));
      for (const r of OLD.filter((o) => o.file === file)) if (now.has(r.text)) standing.push(`${r.file}:${r.line} ${JSON.stringify(r.text).slice(0, 70)}`);
    }
    assert.deepEqual(standing, [], `${standing.length} old literals stand`);
  } finally { process.chdir(cwd); }
});

// the old texts that are not an owner row word for word: each is composed in the owner from a shared piece (a tail, a base sentence or a table), so it is asserted by its OUTPUT below.
// Every other old text must be a row of src/refusalwords.js (the word list reads it there, same bytes).
const COMPOSED = new Set([
  'src/panel/author.js\nYour settings file (config.json) cannot be read. Fix or remove it, then look again. {}', 'src/panel/author.js\nTick a model in Settings > Providers. {}',
  'src/panel/authorflows.js\nat most ', 'src/panel/authortrigger.js\nOnly a Tickets MCP job can start on a new ticket. Nothing was changed.',
  'src/panel/authortrigger.js\nThe input "{}" is a web page, not a file, so no file arrival can start a run from it. Nothing was changed.', 'src/panel/authortrigger.js\nThe run did not start. {}',
  'src/panel/authortrigger.js\nThe input "{}" is a web page, not a file, so no file arrival can start a run from it. {}', 'src/panel/authortrigger.js\nPick when it runs from the choices. {}',
  'src/panel/data.js\nstuck — your answer is saved; the run stopped before using it', 'src/panel/data.js\nstopped by you', 'src/panel/scheduler.js\n{} did not run: it changed before its turn; the new version arrives again.',
]);

test('9c: every old sentence not composed is a row of the owner, byte for byte', () => {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    const own = new Set(wordlist(['src/refusalwords.js']).map((r) => r.text));
    const lost = OLD.filter((o) => !own.has(o.text) && !COMPOSED.has(`${o.file}\n${o.text}`)).map((o) => `${o.file}:${o.line} ${JSON.stringify(o.text).slice(0, 70)}`);
    assert.deepEqual(lost, []);
  } finally { process.chdir(cwd); }
});

// each pair: what the owner says now, and the old sentence as the site built it (copied from HEAD c5064b62 with sample facts)
const PAIRS = [
  // the draft door
  [W.capBelowOneRoundText('Step 2', '$0.0500'), 'Step 2: not enough for one run round at its worst case, $0.0500. Raise Cap $.'],
  [W.draftNotGreenSignText('red'), 'This draft is red, not a finished plan, so it cannot be signed.'],
  [W.NO_FLOW_NAME_SAY, 'The draft has no readable flow name. Nothing was signed.'],
  [W.SETTINGS_UNREADABLE_SPENT, 'Your settings file (config.json) cannot be read. Fix or remove it, then look again. Nothing spent.'],
  [W.TICK_A_MODEL_SPENT, 'Tick a model in Settings > Providers. Nothing spent.'],
  [W.PICK_A_MODEL_SPENT, 'Pick a model. Nothing spent.'],
  [W.providerNotSetUpText('p1'), 'p1 is not set up: put its key in your keys file and type its Base URL in Settings > Providers. Nothing spent.'],
  [W.reuseNotSignedText('f1'), '"f1" is not a signed flow that reads, so it cannot be reused. Nothing spent.'],
  [W.NO_JOB_FIELD_CHANGED, 'No job field changed, so nothing needs drafting. Use Run or Sign & run. Nothing spent.'],
  [W.draftNotStartedText('EACCES'), 'The draft could not be started (EACCES). Nothing spent.'],
  [W.RUN_NAME_NOT_TYPED, 'This plan becomes the next run of its workflow by itself; a run name cannot be typed. Nothing was signed.'],
  [W.SCHEDULE_PLAN_UNREADABLE, 'The plan could not be read to check its schedule. Nothing was signed.'],
  [W.SIGN_CHECKS_FAILED, 'The draft did not pass the signing checks. Nothing was signed.'],
  [W.signedNotStartedText(undefined), 'The run did not start. The flow is signed; start it from "Run a signed flow".'],
  [W.signedNotStartedText('Too big.'), 'Too big. The flow is signed; start it from "Run a signed flow".'],
  [W.notRevisableText('signed'), 'This draft is signed, so it cannot be revised. Draft again from the card.'],
  [W.noRevisesLeftText(3), 'This draft has used its 3 revises. Start over: it keeps the fields and gives 3 new revises.'],
  [W.reviseNotStartedText('EPERM'), 'The revise could not be started (EPERM). Nothing spent.'],
  [W.PAGE_OUT_OF_DATE, 'This page is out of date. Reload it and answer again. Nothing was saved.'],
  [W.ANSWER_NOT_A_CHOICE, 'That answer is not one of the choices. Nothing was saved.'],
  [W.ANSWER_HAS_KEY, 'This answer contains an API key. Keys go in Settings only. Nothing was saved.'],
  [W.QUESTION_NOT_A_RULE, 'That question is about the job line, not one of your ~ rules, so there is nothing to drop. Agree, or type your own words. Nothing was saved.'],
  [W.ANSWER_LINE_GONE, 'An answer is about a job line the card no longer has. Draft again from the card. Nothing was signed.'],
  [W.redraftFailText('E2'), 'The plan could not be drafted again (E2). Your answer was not kept; answer again. Nothing spent.'],
  [W.checksNotChangeableText('red'), 'This draft is red, not a finished plan, so its checks cannot be changed.'],
  [W.changedPlanNotSavedText('E3'), 'The changed plan could not be saved (E3). Nothing was changed.'],
  [W.draftAlreadyText('signed'), 'This draft is already signed.'],
  [W.ANSWERS_NOT_DRAFTED_SAY, 'Your answers are saved, but the plan was not drafted again with them (the process did not start). Nothing was signed. Draft again from the card.'],
  [W.draftAlreadyRunningText('start'), 'A draft is already running. Wait for it, or abandon it, before starting another.'],
  [W.draftAlreadyRunningText('revise'), 'A draft is already running. Wait for it, or abandon it, before revising.'],
  [W.draftAlreadyRunningText('answer'), 'A draft is already running. Wait for it, or abandon it, before answering.'],
  // the New job card
  [W.inputPathProblemText('r', 'gone'), 'The path for "r" is not there (no file at that path, or a link that points at nothing).'],
  [W.inputPathProblemText('r', 'looked', 'EACCES'), 'The path for "r" cannot be looked at (EACCES).'],
  [W.inputPathProblemText('r', 'not-file'), 'The path for "r" is a folder or something that is not a plain file — type the path of one file.'],
  [W.inputPathProblemText('r', 'no-read'), 'The path for "r" is a file this panel is not allowed to read.'],
  [W.inputRoleFormText('R!'), 'The role "R!" must be lowercase letters, digits, "-" or "_", starting with a letter.'],
  [W.inputRoleTwiceText('r'), 'The role "r" is used twice. Each input needs its own role.'],
  [W.inputNoPathText('r'), 'The input "r" has a role but no path.'],
  [W.inputPathControlText('r'), 'The path for "r" has a character that cannot be in a path.'],
  [W.inputAddressFormText('r'), 'The address for "r" must be a full http:// or https:// address with no spaces.'],
  [W.inputPathNotFullText('r'), 'The path for "r" must be a full path starting with "/".'],
  [W.flowNameFormText('Bad name.'), 'Bad name. Use lowercase letters, digits, "-" or "_".'],
  [W.flowNameTakenText('f'), 'There is already a flow named "f" here. Pick a name that is not used yet.'],
  [W.mcpNotStartableText('m'), 'm is not an MCP fwdloop can start (Settings > MCP lists the ones found).'],
  // the flows, resume and start doors
  [W.leftThisMonthText(false, 3.5), '$3.50 left this month'],
  [W.leftThisMonthText(true, 3.5), 'at most $3.50 left this month'],
  [W.notARunNameStartedText('x'), '"x" is not a run name. Nothing was started.'],
  [W.flowHasNoRunText('f', 'run-9'), '"f" has no run "run-9".'],
  [W.editBlockedSay('run-2'), 'finish or stop run-2 first'],
  [W.notSignedFlowText('f', 'run'), '"f" is not a signed flow that passes its checks, so it will not run.'],
  [W.notSignedFlowText('f', 'resume'), '"f" is not a signed flow that passes its checks, so a run of it will not resume.'],
  [W.notSignedFlowText('f', 'trigger'), '"f" is not a signed flow that passes its checks, so its trigger cannot be set.'],
  [W.redNotStartedText('Bad cap'), 'Bad cap. Nothing was started.'],
  [W.signedResumeNotStartedText(undefined), 'The resume did not start. The new cap is signed; try Resume again.'],
  [W.signedResumeNotStartedText('Not now.'), 'Not now. The new cap is signed; try Resume again.'],
  [W.RUN_PROCESS_ENDED_SAY, 'The run process ended before it started. Nothing spent.'],
  [W.runNotOwnPlanText('run-1'), '"run-1" is not a run that holds its own plan. Nothing spent.'],
  [W.TRIGGER_NOT_SAVED_SAY, 'The reason this run started could not be saved. Nothing spent.'],
  [W.runNotStartedText('E4'), 'The run could not be started (E4). Nothing spent.'],
  [W.resumeSpawnFailText('E5'), 'The resume could not be started (E5). Nothing spent.'],
  [W.ALREADY_RESUMING_SAY, W.refusedSay('already-resuming')],
  // the trigger door
  [W.ticketInputNotListText('issues'), 'The input "issues" is not a ticket list (a GitHub issues list address), so no new ticket can start a run from it. Nothing was changed.'],
  [W.NEW_TICKET_ONLY_TICKETS_UNCHANGED, 'Only a Tickets MCP job can start on a new ticket. Nothing was changed.'],
  [W.ticketLookToolMissingText('list_issues'), "This job's signed tools do not include list_issues, the tool that looks for new tickets, so a new ticket cannot start a run. Draft the job again as a Tickets MCP job. Nothing was changed."],
  [W.nothingChangedText('Because.'), 'Because. Nothing was changed.'],
  [W.fileTriggerPageChangedText('page'), 'The input "page" is a web page, not a file, so no file arrival can start a run from it. Nothing was changed.'],
  [W.fileTriggerPageSignedText('page'), 'The input "page" is a web page, not a file, so no file arrival can start a run from it. Nothing was signed.'],
  [W.notARunNameChangedText('x'), '"x" is not a run name. Nothing was changed.'],
  [W.redNothingChangedText('It broke. Nothing was started.'), 'It broke. Nothing was changed.'],
  [W.planKeptUnreadableText('run-3'), 'The plan run-3 kept cannot be read. Nothing was changed.'],
  [W.planNoLongerSignedText('run-3'), 'The plan of run-3 is no longer the one that was signed, so nothing started. Set the schedule again.'],
  [W.noEarlierRunInputText('doc'), 'There is no earlier run of this job to take the input "doc" from. Run it by hand once with that input. Nothing started.'],
  [W.inputNotThereText('doc', '/a/b'), 'The input "doc" is not there (/a/b). Nothing started.'],
  [W.NO_MODEL_RECORDED_SAY, 'This job has no model recorded, so it cannot start by itself. Run it by hand once from the Chat card and pick a model. Nothing started.'],
  [W.scheduleNotSignedText('too soon'), 'The schedule was not signed: too soon. Nothing was changed.'],
  [W.MONTH_NO_ROOM_SAY, "This month's limit has no room for this job's cap. Nothing started."],
  [W.RUN_DID_NOT_START_SAY, 'The run did not start. Nothing started.'],
  [W.ticketStartedNowText(12), 'Ticket #12 started now; the schedule is still off until a green run.'],
  [W.ONE_TICKET_LIST_SAY, 'When a new ticket arrives needs exactly one ticket list in Inputs. Nothing was signed.'],
  [W.PICK_WHEN_IT_RUNS_SIGNED, 'Pick when it runs from the choices. Nothing was signed.'],
  [W.startedByTriggerText('every day', false), 'Started by the trigger: every day'],
  [W.startedByTriggerText('every day', true), 'Started by the trigger: every day (catch-up)'],
  // values, tickets, schedule, resume spawn
  [W.noAskOnLineText(4), 'This flow has no ask on line 4.'],
  [W.reasonTooLongText(300), 'Keep the reason under 300 characters. Nothing started.'],
  [W.ticketRunRowsNameText('a whole number from 1 to 99'), 'Name the job, the run and the ticket number (a whole number from 1 to 99). Nothing started.'],
  [W.ticketNotSkippedText(7), 'Ticket #7 is not a skipped ticket of this list. Nothing started.'],
  [W.TICKET_NOT_QUEUED_SAY, 'The ticket was not queued. Nothing started.'],
  [W.ticketQueuedText(7), 'Ticket #7 is queued; it runs when its turn comes.'],
  [W.noLiveTicketScheduleText('f'), 'Job "f" has no live ticket schedule, so Run it anyway has no queue to join. Nothing started.'],
  [W.atLeastText('$0.0412'), 'at least $0.0412'],
  [W.fileDidNotRunText('a.txt', 'it is gone'), 'a.txt did not run: it is gone.'],
  [W.fileDidNotRunText('a.txt', W.FILE_CHANGED_BEFORE_TURN_TEXT), 'a.txt did not run: it changed before its turn; the new version arrives again.'],
  [W.resumeSlowText(42, 5000, ''), 'the resume process (pid 42) had not taken over the answer within 5000 ms'],
  [W.resumeSlowText(42, 5000, 'locked'), 'the resume process (pid 42) had not taken over the answer within 5000 ms: locked'],
  [W.resumeExitedText(1, null), 'the resume exited (code 1) without taking over the answer and printed nothing'],
  [W.resumeExitedText(1, 'SIGTERM'), 'the resume exited (code 1, signal SIGTERM) without taking over the answer and printed nothing'],
  // the Result tab
  [W.citedPassedNotBoolText(2), 'line 2: "passed" is not true or false'],
  [W.citedFactsNotListText(2), 'line 2: "facts" is not a list'],
  [W.citedFactNeedsNameText(2), 'line 2: a fact needs a "name" and a "sentence"'],
  [W.citedFactKindBadText(2, 'n'), 'line 2: fact "n" has a "kind" that is not phrase or value'],
  [W.citedRowsNotListText(2), 'line 2: "rows" is not a list'],
  [W.citedRowNeedsFieldsText(2), 'line 2: a row needs an integer "n" and a "quote"'],
  [W.citedCellsText(2, 3, 4), 'line 2, result 3: "cells" must be one text per fact (4)'],
  // the data door
  [W.STUCK_LABEL, 'stuck — your answer is saved; the run stopped before using it'],
  [W.stoppedAtAskResumeText('stopped at the ask of step 2', true), 'stopped at the ask of step 2; Resume to go on'],
  [W.stoppedAtAskResumeText('stopped', false), 'stopped — Resume to go on'],
  [W.capHaltResumeLabel('capped'), 'capped — money cap; raise it and Resume'],
  [W.failedOutcomeLabel('red'), 'failed (red)'],
  [W.failedOutcomeLabel(null), 'failed (unknown outcome)'],
  [W.resumeToGoOnText('stopped'), 'stopped — Resume to go on'],
  [W.waitingOnYouText('Which?'), 'waiting on you: Which?'],
  [W.waitingOnYouText(''), 'waiting on you: no question recorded'],
  [W.copyMismatchText(['a', 'b']), `This run's saved copy of its job does not match its signature, so it is not shown: ${W.joinReds(['a', 'b'])}`],
  [W.unrecognisedAnswerText('maybe'), 'unrecognised: maybe'],
  [W.RESULT_TAB_NOT_FOUND, 'no such run, or it has no result tab'],
  // the panel server
  [W.portBadText('abc'), '--port must be a valid TCP port, got "abc"'],
  [W.portBadText(undefined), '--port must be a valid TCP port, got undefined'.replace('undefined', String(JSON.stringify(undefined)))],
  [W.panelStartedText('/r'), 'fwdloop panel — (root: /r) (Ctrl-C to stop)'],
  [W.portInUseText(8765), 'fwdloop panel: port 8765 is already in use — pass --port to use a different one (never picked automatically)'],
  [W.panelFailedText('boom'), 'fwdloop panel: failed to start — boom'],
];

test('9c: the composed and fact-carrying sentences read byte for byte as before', () => {
  for (const [now, old] of PAIRS) assert.equal(now, old);
});

test('9c: data.js and authortrigger.js and authorvalues.js still export the names other files import', () => {
  for (const k of ['RESUME_REASON_UNKNOWN', 'WAITING_LABEL', 'STUCK_LABEL', 'STUCK_LOCK_LABEL', 'BROKEN_ANSWER_WHY', 'CRASHED_LABEL']) assert.equal(D[k], W[k]);
  assert.equal(T.NO_GREEN_SAY, W.NO_GREEN_SAY);
  assert.equal(V.NEW_FLOW_SAY, W.NEW_FLOW_SAY);
  assert.equal(V.RESUME_ONLY_CAP_SAY, W.RESUME_ONLY_CAP_SAY);
});
