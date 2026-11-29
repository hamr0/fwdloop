// M21 item 9: the ONE reader of a run id's number. A leaf file (no imports): the readers that only need a run's number (placerule, mcp-use) must not import src/flow.js, which would close an import loop.
// `checkRunId` (src/flow.js) says whether an id is a legal folder name; this says what number it carries.
/**
 * M21 item 9: the ONE reader of a run id's number. `run-<n>` is run n; a rerun id `run-<n>-rerun-<m>` (and a rerun of a rerun) has the number of the run it
 * reran and the ordinal of each rerun. Any other id is not a run id of ours: null.
 * @param {string} runId @returns {{n: number, reruns: number[]}|null}
 */
export function readRunId(runId) {
  const m = /^run-(\d+)((?:-rerun-\d+)*)$/.exec(String(runId));
  return m === null ? null : { n: Number(m[1]), reruns: [...m[2].matchAll(/\d+/g)].map((x) => Number(x[0])) };
}

/** the run number when the run id reads exactly `run-N`, else null (a rerun id `run-1-rerun-1` has none) @param {string} runId @returns {number|null} */
export function runNumberOf(runId) {
  const r = readRunId(runId);
  return r !== null && r.reruns.length === 0 ? r.n : null;
}

