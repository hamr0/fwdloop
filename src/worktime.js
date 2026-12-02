// borrowed-from: bareloop src/legs.js@v0.65.0
// M21 am13e: a run's TIME is its WORKING time, the ONE owner (bareloop v0.65.0 `legsWallMs`: the sum of each leg's own window, the waits between legs nobody's).
// bareloop reads its legs off its spine's markers; fwd reads them off the two books it already keeps: a leg starts at its `pids.jsonl` row's `startedAt`, and its
// window ends at its first `paused` audit row (from there the run waits for a person), else at its last audit row that is not a click note (a try's result,
// a `stopped`, a cap halt ...). The time a person took to answer an Ask, and the gap between a Stop and its Resume, are in no leg. Nothing here writes.
import { readPidRows, isClickNote } from './books.js';

/**
 * The working time of a run, in ms, or `null` = not recorded (never 0, never a guess): no `pids.jsonl`, an unreadable `startedAt`, or a leg with no row of its own.
 * A row belongs to the leg whose `startedAt` is the latest at or before the row's `at`.
 * @param {string} runDir
 * @param {any[]} auditRows the run's audit rows, read by the caller through its own allowed reader (this module reads no audit: test/m20-a1-one-loader.test.js)
 * @returns {number|null}
 */
export function runWorkMs(runDir, auditRows) {
  const starts = readPidRows(runDir).map((p) => Date.parse(p.startedAt));
  if (starts.length === 0 || starts.some(Number.isNaN)) return null;
  const order = starts.map((_, i) => i).sort((a, b) => starts[a] - starts[b]);
  /** @type {any[][]} */
  const legs = starts.map(() => []);
  for (const r of auditRows) {
    const t = Date.parse(r.at);
    if (Number.isNaN(t)) continue; // eslint-disable-line no-continue -- a row with no time belongs to no leg
    const i = order.findLast((k) => starts[k] <= t);
    if (i !== undefined) legs[i].push({ ...r, t });
  }
  let ms = 0;
  for (let i = 0; i < starts.length; i += 1) {
    const rows = legs[i];
    const end = rows.find((r) => r.verdict === 'paused') ?? rows.findLast((r) => !isClickNote(r.verdict));
    if (!end) return null;
    ms += end.t - starts[i];
  }
  return ms;
}
