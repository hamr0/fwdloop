// M21 am10 items 1-2: the ONE owner of the lines `fwdloop run`, `resume` and `continue` print for a run's result, and of the exit code (the panel's resumer retries on 75, never on the words).
// Pure: a result in, `{lines: [{stream, text}], exitCode}` out; bin/fwdloop writes them. Each key=value line is machine-read (tests, scripts) and stays exactly as it is.
import { RESUME_LOCKED_EXIT } from './liveness.js';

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
    out(`parked: askId=${result.askId} expiresAt=${result.expiresAt} spentUsd=${result.spentUsd}`);
    out(`fwdloop answer ${result.askId} accept|redo "<reason>"|rerun "<reason>" --root ${rootArg}`);
    return { lines };
  }
  if (result.outcome === 'complete') {
    out(`complete: spentUsd=${result.spentUsd}`);
    return { lines };
  }
  if (result.outcome === 'rerun') {
    out(`rerun: oldRunId=${result.runId} newRunId=${result.newRunId} spentUsd=${result.spentUsd}`);
    const inner = runResultReport(result.newRun, { rootArg });
    lines.push(...inner.lines);
    return { lines, ...(inner.exitCode === undefined ? {} : { exitCode: inner.exitCode }) };
  }
  if (result.outcome === 'stopped') {
    out(`stopped: spentUsd=${result.spentUsd} — ${result.red}`);
    return { lines };
  }
  if (result.outcome === 'ask-expired') {
    err(`fwdloop: ask-expired — run cancelled, spentUsd=${result.spentUsd}`);
    return { lines, exitCode: 1 };
  }
  if (result.outcome === 'skipped') { // hamr 2026-10-30: a skip is a normal grey ending, not a failure
    out(`skipped: spentUsd=${result.spentUsd}`);
    return { lines };
  }
  err(`fwdloop: ${result.outcome}${result.red ? ` — ${result.red}` : ''}`);
  return { lines, exitCode: result.code === 'resume-locked' ? RESUME_LOCKED_EXIT : 1 };
}
