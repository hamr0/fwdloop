// A test helper: what `runFlow` does at a run's start for the inputs - freeze them (`freezeInputs`), then record the manifest in `run.json` with the ONE writer
// (`writeRunStart`, M8b) - for a test that calls the freezer on its own and then reads the run's inputs back through the readers.
import { basename } from 'node:path';
import { tableSha } from 'bareguard';
import { freezeInputs } from '../src/runner.js';
import { frozenTable } from '../src/sheetrun.js';
import { writeRunStart } from '../src/runfile.js';

/** @param {string} runDir @param {Parameters<typeof freezeInputs>[1]} sources @param {Parameters<typeof freezeInputs>[2]} [opts] */
export async function freezeAndRecord(runDir, sources, opts) {
  const r = await freezeInputs(runDir, sources, opts);
  if (r.ok) writeRunStart(runDir, { model: null, thinking: false, inputs: r.manifest });
  return r;
}

/**
 * A run frozen BEFORE the run-start empty-row look (M27 item 1), as a resumed run holds it: freeze with no sheet named, then add each named sheet's `tableSha` the way the freezer does and record it.
 * For tests of the look before a step, which only a resumed run can still reach with an empty row.
 * @param {string} runDir @param {Parameters<typeof freezeInputs>[1]} sources @param {{tableRoles: string[]}} opts
 */
export async function freezeAsBefore(runDir, sources, { tableRoles }) {
  const r = await freezeInputs(runDir, sources);
  if (!r.ok) return r;
  for (const e of r.manifest) if (tableRoles.includes(e.id)) e.tableSha = tableSha(frozenTable(runDir, basename(e.frozen)));
  writeRunStart(runDir, { model: null, thinking: false, inputs: r.manifest });
  return r;
}
