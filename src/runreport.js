// M21 am10 items 1-2: the ONE owner of the lines `fwdloop run`, `resume` and `continue` print for a run's result, and of the exit code (the panel's resumer retries on 75, never on the words).
// Pure: a result in, `{lines: [{stream, text}], exitCode}` out; bin/fwdloop writes them. Each key=value line is machine-read (tests, scripts) and stays exactly as it is.
import { RESUME_LOCKED_EXIT } from './liveness.js';
import { endingWord } from './books.js';
import { endedWords } from './summary-words.js';
import { TAIL, cliStoppedLine, cliEndedLine, cliAskExpiredLine, cliWordLine, cliWordRedLine } from './refusalwords.js';
import { WAITING_LABEL, goalMet } from './panel/data.js';

/** the ended-run sentence of the panel's Summary, for an ending that has no line and no destination @param {string} outcome */
const endedReason = (outcome) => (endedWords({ outcome, line: null, destination: null, canResume: false })?.reason ?? '');

/**
 * @param {any} result the `runFlow`/`resumeRun` result
 * @param {{rootArg: string}} f
 * @returns {{lines: Array<{stream: 'out'|'err', text: string}>, exitCode?: number}}
 */
export function runResultReport(result, { rootArg }) {
  /** @type {Array<{stream: 'out'|'err', text: string}>} */
  const lines = [];
  const out = (/** @type {string} */ text) => lines.push({ stream: 'out', text });
  const err = (/** @type {string} */ text) => lines.push({ stream: 'err', text });
  if (result.outcome === 'paused') {
    out(WAITING_LABEL);
    out(`parked: askId=${result.askId} expiresAt=${result.expiresAt} spentUsd=${result.spentUsd}`);
    out(`fwdloop answer ${result.askId} accept|redo "<reason>"|rerun "<reason>" --root ${rootArg}`);
    return { lines };
  }
  if (result.outcome === 'complete') {
    out(`${endingWord('complete')} — ${goalMet('[✓]', { word: endingWord('complete'), line: null }).line}`);
    out(`complete: spentUsd=${result.spentUsd}`);
    return { lines };
  }
  if (result.outcome === 'rerun') {
    out(endedReason('rerun'));
    out(`rerun: oldRunId=${result.runId} newRunId=${result.newRunId} spentUsd=${result.spentUsd}`);
    const inner = runResultReport(result.newRun, { rootArg });
    lines.push(...inner.lines);
    return { lines, ...(inner.exitCode === undefined ? {} : { exitCode: inner.exitCode }) };
  }
  if (result.outcome === 'stopped') {
    out(`${endingWord('stopped')} — ${result.red}`);
    out(cliStoppedLine(result.spentUsd, result.red));
    return { lines };
  }
  if (result.outcome === 'ask-expired') {
    err(cliEndedLine(endingWord('ask-expired'), endedReason('ask-expired')));
    err(cliAskExpiredLine(result.spentUsd));
    return { lines, exitCode: 1 };
  }
  if (result.outcome === 'skipped') { // hamr 2026-10-30: a skip is a normal grey ending, not a failure
    out(`${endingWord('skipped')} — ${TAIL.spent}`);
    out(`skipped: spentUsd=${result.spentUsd}`);
    return { lines };
  }
  // M21 am10 item 2: the panel's word for the code (`refused` is a resume that was refused, not an ending: its words are the Resume box's reason, so it stays; a code the table does not know prints as it is).
  // `cap-halt`'s red already begins with the word `capped`, so it stands alone.
  const word = result.outcome === 'refused' ? 'refused' : endingWord(result.outcome) ?? result.outcome;
  if (result.outcome === 'cap-halt' && result.red) err(cliWordLine(result.red));
  else err(cliWordRedLine(word, result.red));
  return { lines, exitCode: result.code === 'resume-locked' ? RESUME_LOCKED_EXIT : 1 };
}
