// M8b item 1: `run.json`, the run's start record - one file in the run's folder with three sections: `model` (the model the run started on, M4d am33),
// `thinking` (the job's "Thinking on" box as it was at the start, M4d am25) and `inputs` (the manifest `freezeInputs` made, M3/M10). Written once, by
// `writeRunStart` and nothing else; every reader of those three goes through this file's readers (`readRunModel` is in src/flowmodel.js, which owns the provider's
// key-name check). Kept free of the provider on purpose: the learnings note code reads `inputs` and must reach no provider module.
import { isRec } from './isrec.js';
import { writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { readFileInside, resolveInside } from './inside.js';
import { runRecordText } from './refusalwords.js';

/** the file's name in the run's folder */
export const RUN_FILE = 'run.json';
/** the folder inside a run that holds the frozen copy of each input */
export const INPUTS_DIR = 'inputs';
/** where the frozen copy named `name` lives, relative to the run folder (a name only; any folder part is dropped) @param {string} name */
export const frozenRel = (name) => `${INPUTS_DIR}/${basename(name)}`;

/**
 * The record as parsed, or why not. `missing` = no file; `unreadable` = the gateway refused it (a symlink, outside the folder); `invalid` = not a JSON object.
 * @param {string|null} runDir @returns {{ok: true, rec: Record<string, any>}|{ok: false, code: 'missing'|'unreadable'|'invalid', red: string}}
 */
export function readRunRecord(runDir) {
  if (typeof runDir !== 'string') return { ok: false, code: 'missing', red: `no ${RUN_FILE}` };
  const r = readFileInside(runDir, RUN_FILE, 'run');
  if (!r.ok) return r.missing ? { ok: false, code: 'missing', red: `no ${RUN_FILE}` } : { ok: false, code: 'unreadable', red: r.red };
  try {
    const j = JSON.parse(r.text);
    return isRec(j) ? { ok: true, rec: j } : { ok: false, code: 'invalid', red: runRecordText('not-object') };
  } catch (err) { return { ok: false, code: 'invalid', red: runRecordText('invalid-json', /** @type {any} */ (err).message) }; }
}

/**
 * M21 am11 item 7: the time `run.json` was written (ISO text), read through the safe gateway; null when there is no such file or the gateway refuses it (a link, outside the folder).
 * @param {string|null} runDir @returns {string|null}
 */
export function runRecordTime(runDir) {
  if (typeof runDir !== 'string') return null;
  const r = resolveInside(runDir, RUN_FILE, 'run');
  return r.ok ? new Date(r.stat.mtimeMs).toISOString() : null;
}

/**
 * M20 am3 item 12: the ONE test for "this run began as a rerun": the human's words its `run.json` carries (`rerun.decision` is `rerun` and
 * `rerun.words` is a string), or null. The Audit's first step and the carry memo ask it. @param {string|null} runDir @returns {string|null}
 */
export function readRerunWords(runDir) {
  const rec = readRunRecord(runDir);
  const rr = rec.ok ? rec.rec.rerun : null;
  return rr && typeof rr === 'object' && rr.decision === 'rerun' && typeof rr.words === 'string' ? rr.words : null;
}

/**
 * M4d am26: the run's OWN record of the box (`thinking` in `<run>/run.json`) and nothing else: `true`/`false`, or `null` when the run has none (a run from before am25).
 * An unreadable record is box off, as `readJobThinking` has always read it. @param {string|null} runDir @returns {boolean|null}
 */
export function readRunThinking(runDir) {
  const got = readRunRecord(runDir);
  if (!got.ok) return got.code === 'invalid' ? false : null;
  return Object.hasOwn(got.rec, 'thinking') ? got.rec.thinking === true : null;
}

/**
 * M8b: the ONE reader of what a run froze at its start (`inputs` in `<run>/run.json`: the manifest `freezeInputs` made). `missing` = the run froze none (no record, or no
 * `inputs` section: a refusal at freeze leaves none); `unreadable` = the gateway refused the file; `invalid` = the section is not a list.
 * @param {string|null} runDir
 * @returns {{ok: true, entries: any[]}|{ok: false, code: 'missing'|'unreadable'|'invalid', red: string}}
 */
export function readRunInputs(runDir) {
  const got = readRunRecord(runDir);
  if (!got.ok) return got;
  if (!Object.hasOwn(got.rec, 'inputs')) return { ok: false, code: 'missing', red: runRecordText('no-inputs') };
  return Array.isArray(got.rec.inputs) ? { ok: true, entries: got.rec.inputs } : { ok: false, code: 'invalid', red: runRecordText('not-list') };
}

/**
 * M20 am3e item 16: the place-rule rows the run recorded at its start (`placeRules.rows`), or null when there are none to read (no record, a refused or torn file,
 * no `placeRules` section, rows that are not a list). Each caller maps null to its own none: the carry-forward reads it as no rows, a resume refuses by name.
 * @param {string|null} runDir @returns {any[]|null}
 */
export function readPlaceRows(runDir) {
  const got = readRunRecord(runDir);
  return got.ok && Array.isArray(got.rec.placeRules?.rows) ? got.rec.placeRules.rows : null;
}

/**
 * M8b item 1: the ONE writer of `run.json`, called once when a fresh run has frozen its inputs (`runFlow`); never over an existing record. `model` is the pick
 * the run started on (M4d am33; null = the section is left out), `thinking` the job's "Thinking on" box as it was at the start (M4d am25: written for every fresh
 * run, ticked or not), `inputs` the manifest `freezeInputs` returned. A fresh run always has `thinking` and `inputs`.
 * @param {string} runDir @param {{ model: { slot: string, model: string }|null, thinking: boolean, inputs: any[], rerun?: {decision: 'rerun', words: string, afterStep: string|null}|null, placeRules?: {rows: any[]}|null }} start
 */
export function writeRunStart(runDir, { model, thinking, inputs, rerun = null, placeRules = null }) {
  writeFileSync(join(runDir, RUN_FILE), `${JSON.stringify({
    ...(model ? { model: { slot: model.slot, model: model.model } } : {}), thinking, inputs,
    // M14 am1 item 1: a rerun keeps the reason it was started with (the decision, the human's words, the step the old run's ask followed); a fresh run has no such key
    ...(rerun ? { rerun: { decision: rerun.decision, words: rerun.words, afterStep: rerun.afterStep } } : {}),
    // M16 item 1 / am3 (3): the values the run read for its place-rule facts at its start (a resume rebinds them from here); a job with no place rule has no such key
    ...(placeRules ? { placeRules } : {}),
  }, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
}
