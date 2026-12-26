// borrowed-from: bareloop src/lastrow.js@v0.70.0 (lastRowOf, lastRowAnswers, the report's line)
// M28 items 1-3 (docs/wiki/the-module-ladder.md "M28 scope"): "Is the last row a total?". The ONE owner of it: which sheets are asked, the cut of the run's OWN copy, the record on the input's `run.json` entry
// (`lastRow`), the report's line, the answers of an earlier run and the flags a child is handed. No detection and no guess: the person says, per sheet. The person's file is never written.
// An answer is `{answer: 'yes'|'no', sha?}` by input name; `sha` is the sha256 of the file the question was asked about, and an answer for a file that is no longer that one is not used.
// What this throws away: a last row's text past `ROW_SHOWN` characters. Third outcomes: a sheet that cannot be read is not asked (the input checks refuse it by name).
import { basename, dirname } from 'node:path';
import { parseCsv } from './csv.js';
import { decodeInputBytes, readBytesInside } from './inside.js';
import { writeFileAtomic } from './writeatomic.js';
import { readInputBytes } from './input-facts.js';
import { redactSecrets } from './redact.js';
import { isCellsPath } from './closers.js';
import { readRunInputs } from './runfile.js';
import { isWebUrl } from './weburl.js';
import { isRec } from './isrec.js';
import { sha256Hex } from './sha256.js';
import { emptyRowSentences } from './sheetrun.js';
import {
  lastRowLeftOutText, noLastRowText, countLastRowRefusedText, lastRowQuestionText, LAST_ROW_YES, LAST_ROW_NO,
} from './refusalwords.js';

/** the most of a row's text that is shown */
const ROW_SHOWN = 200;

/** @typedef {{answer: 'yes'|'no', sha?: string}} Answer */
/** @typedef {Record<string, Answer>} Answers by input name */

/**
 * The last row of a sheet and the sheet without it, or null when there are fewer than 2 data rows (leaving the only one out would empty the sheet) or the last row's cells are all empty. The cut is made on the DECODED
 * text, just before the line the last record starts on, and written as UTF-8: never a slice of the bytes, whose encoding is chosen over the whole file (an odd byte in the dropped row alone would change how the rest reads).
 * @param {Buffer} buf the sheet's bytes
 * @returns {{row: number, from: number, to: number, text: string, kept: string}|null} `kept` = the sheet's text without that row; `row` = the line the dropped record starts on, `from` / `to` = the lines of the first and last data row left
 */
export function lastRowOf(buf) {
  const text = decodeInputBytes(buf);
  const { rows } = parseCsv(text);
  if (rows.length < 2) return null;
  const last = rows[rows.length - 1];
  // a row of empty cells is no total (asked of the empty-row stop's own check, on this row alone). That stop names it when it is as wide as the header; another width is not named
  if (emptyRowSentences(['r'], { r: { header: last.raw.map((_, i) => `${i}`), rows: [{ rowNumber: last.rowNumber, cells: last.raw }] } }).length > 0) return null;
  let at = 0;
  for (let line = 1; line < last.rowNumber; line += 1) at = text.indexOf('\n', at) + 1;
  const shown = redactSecrets(last.raw.join(', ')).replace(/[\r\n]+/g, ' ');
  return {
    row: last.rowNumber, from: rows[0].rowNumber, to: rows[rows.length - 2].rowNumber,
    text: shown.length > ROW_SHOWN ? `${shown.slice(0, ROW_SHOWN)}…` : shown,
    kept: text.slice(0, at),
  };
}

/** is this input one that can be asked about: a local .csv file (a web page and a ticket list are addresses) @param {unknown} path */
export const isAskPath = (path) => typeof path === 'string' && !isWebUrl(path) && isCellsPath(path);

/**
 * What an answer does to a sheet of these bytes: null when there is no answer, the file is not the one the question was about, or the sheet has no row to ask about.
 * @param {Buffer} buf @param {Answer|undefined} answer @returns {{answer: 'yes'|'no', found: NonNullable<ReturnType<typeof lastRowOf>>}|null}
 */
export function applyLastRow(buf, answer) {
  if (!answer || (answer.sha !== undefined && answer.sha !== sha256Hex(buf))) return null;
  const found = lastRowOf(buf);
  return found === null ? null : { answer: answer.answer, found };
}

/**
 * The draft's reading of a sheet under the person's answers: its text without the last row where the answer is yes, else null (the file as it is). Handed to `readInputFacts` (src/input-facts.js).
 * @param {Answers} answers @returns {(role: string, bytes: Buffer) => string|null}
 */
export const lastRowText = (answers) => (role, bytes) => {
  const got = applyLastRow(bytes, answers[role]);
  return got?.answer === 'yes' ? got.found.kept : null;
};

/**
 * Do what was answered to the run's own frozen copy of a sheet and give the record for its `run.json` entry (null = nothing to record). `yes`: the copy loses its last row, and the record keeps the line, its text and the
 * copy's own sha256 and size from before the cut (the person's file: what src/changedinput.js compares it with). `no`: only the answer.
 * @param {string} frozenPath @param {Answer|undefined} answer @returns {Record<string, any>|null}
 */
export function cutFrozen(frozenPath, answer) {
  if (!answer || !isCellsPath(frozenPath)) return null;
  const read = readBytesInside(dirname(frozenPath), basename(frozenPath), 'run');
  if (!read.ok) throw new Error(read.missing ? frozenPath : read.red);
  const before = read.bytes;
  const got = applyLastRow(before, answer);
  if (got === null) return null;
  if (got.answer !== 'yes') return { answer: 'no' };
  const { found } = got;
  writeFileAtomic(frozenPath, found.kept, { mode: 0o600 });
  return {
    answer: 'yes', row: found.row, from: found.from, to: found.to, text: found.text, sha256: sha256Hex(before), bytes: before.length,
  };
}

/** the sheets of these inputs that are asked about, read from the person's own files @param {{role: string, path: string}[]} rows @returns {{role: string, sha: string, text: string}[]} */
export function lastRowSheets(rows) {
  return (rows ?? []).filter((r) => isAskPath(r.path)).flatMap((r) => {
    let buf;
    try { buf = readInputBytes(r.path); } catch { return []; }
    const found = lastRowOf(buf);
    return found === null ? [] : [{ role: r.role, sha: sha256Hex(buf), text: found.text }];
  });
}

/**
 * The questions of a start a person can answer: the FIRST sheet with no answer for the file as it is now (`ask`), or every sheet's answer. `given` is what the page sends back; `kept` the answers already on record.
 * An answer for a sheet that is not asked, or for a file that changed since, is never used.
 * @param {{role: string, path: string}[]} rows @param {unknown} given @param {unknown} [kept]
 * @returns {{ask: {sheet: string, text: string, sha: string}} | {answers: Answers}}
 */
export function lastRowAsk(rows, given, kept = {}) {
  /** @type {Answers} */
  const answers = {};
  for (const s of lastRowSheets(rows)) {
    const good = (/** @type {any} */ from) => {
      const a = isRec(from) && Object.hasOwn(/** @type {any} */ (from), s.role) ? /** @type {any} */ (from)[s.role] : null;
      return isRec(a) && (a.answer === 'yes' || a.answer === 'no') && a.sha === s.sha ? { answer: a.answer, sha: s.sha } : null;
    };
    const answer = good(given) ?? good(kept);
    if (answer === null) return { ask: { sheet: s.role, text: s.text, sha: s.sha } };
    answers[s.role] = answer;
  }
  return { answers };
}

/**
 * `lastRowAsk` as a panel door's reply (M28 items 1-2): `reply` = the 409 that holds the question (the page shows it and sends the same request again with the answer), else `answers` for the child. No AI call, no start and no write before it.
 * @param {{role: string, path: string}[]} rows @param {unknown} given @param {unknown} [kept]
 * @returns {{reply: {status: number, body: Record<string, any>}}|{reply?: undefined, answers: Answers}}
 */
export function lastRowDoor(rows, given, kept) {
  const got = lastRowAsk(rows, given, kept);
  if (!('ask' in got)) return { answers: got.answers };
  const { sheet, text, sha } = got.ask;
  return {
    reply: {
      status: 409, body: {
        ok: false, refused: 'last-row', sheet, sha, say: lastRowQuestionText(sheet), row: text, yes: LAST_ROW_YES, no: LAST_ROW_NO,
      },
    },
  };
}

/** what a start nobody can answer uses (a schedule, "Run it anyway"): an earlier run's answers, for the sheets these inputs can still be asked about @param {{role: string, path: string}[]} rows @param {any[]} entries `inputs` of that run's run.json @returns {Answers} */
export function lastRowCarried(rows, entries) {
  const asked = new Set(lastRowSheets(rows).map((s) => s.role));
  return Object.fromEntries(Object.entries(lastRowAnswers(entries)).filter(([role]) => asked.has(role)));
}

/** what a run's inputs record says was answered, by input name, with no file tie: what a start nobody can answer uses @param {any[]} entries `inputs` of run.json @returns {Answers} */
export function lastRowAnswers(entries) {
  return Object.fromEntries((entries ?? []).filter((e) => e?.lastRow?.answer === 'yes' || e?.lastRow?.answer === 'no').map((e) => [e.id, { answer: e.lastRow.answer }]));
}

/** the written result's line for each sheet that had its last row left out; none otherwise @param {any[]} entries `inputs` of run.json @returns {string[]} */
export function lastRowNotes(entries) {
  return (entries ?? []).filter((e) => e?.lastRow?.answer === 'yes').map((e) => lastRowLeftOutText(e.id, e.lastRow.from, e.lastRow.to, e.lastRow.row, e.lastRow.text));
}

/** `lastRowNotes` of a run's own inputs record; none when there is no readable record @param {string} runDir @returns {string[]} */
export function lastRowNotesOfRun(runDir) { const got = readRunInputs(runDir); return got.ok ? lastRowNotes(got.entries) : []; }

/**
 * A command that names a sheet it cannot ask about (an unknown input, a web page, not a .csv, fewer than 2 data rows, an empty last row) is refused by name at $0; null when every named sheet can be asked.
 * @param {string} verb `draft` / `run` @param {{role: string, path: string}[]} rows the command's file inputs @param {Answers} answers @returns {string|null}
 */
export function lastRowRefusal(verb, rows, answers) {
  const asked = new Set(lastRowSheets(rows).map((s) => s.role));
  const bad = Object.entries(answers).find(([role]) => !asked.has(role));
  if (bad === undefined) return null;
  return bad[1].answer === 'yes' ? noLastRowText(bad[0]) : countLastRowRefusedText(verb, bad[0]);
}

/** the answers as a child's flags (`bin/fwdloop draft` / `run`) @param {Answers} answers @returns {string[]} */
export function lastRowArgv(answers) {
  return Object.entries(answers ?? {}).flatMap(([role, a]) => [a.answer === 'yes' ? '--leave-out-last-row' : '--count-last-row', role, ...(a.sha === undefined ? [] : ['--last-row-sha', `${role}=${a.sha}`])]);
}

/** the command flags, for `parseArgs` of `draft` and `run` */
export const LAST_ROW_FLAGS = Object.freeze({
  'leave-out-last-row': { type: /** @type {const} */ ('string'), multiple: true },
  'count-last-row': { type: /** @type {const} */ ('string'), multiple: true },
  'last-row-sha': { type: /** @type {const} */ ('string'), multiple: true },
});

/** the flags read back @param {Record<string, any>} values parsed flags @returns {Answers} */
export function lastRowFromFlags(values) {
  const leave = values['leave-out-last-row'] ?? [];
  const count = values['count-last-row'] ?? [];
  const sha = values['last-row-sha'] ?? [];
  const shaOf = new Map(sha.map((pair) => { const i = pair.indexOf('='); return [pair.slice(0, i), pair.slice(i + 1)]; }));
  const one = (/** @type {'yes'|'no'} */ answer) => (/** @type {string} */ role) => [role, { answer, ...(shaOf.has(role) ? { sha: shaOf.get(role) } : {}) }];
  return Object.fromEntries([...count.map(one('no')), ...leave.map(one('yes'))]);
}
