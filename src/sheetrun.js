// M10b piece 2 (docs/wiki/the-module-ladder.md "M10b scope" items 5-6 and amendment 1): a sheet check at RUN time.
//   - the lock: at run start each CSV input a step's `close.sheet` names gets its `tableSha` (bareguard's fingerprint of the table made from the run's frozen copy)
//     written down once with that run's inputs (`freezeInputs` takes it from `frozenTable` with bareguard's `tableSha` and makes the manifest, `runFlow` records it in run.json); here is how it is read back;
//   - the judge: `closeSheet` hands the signed checks, the step's typed answer and the run's table to bareguard's `checkStep`. No model grades.
// Third outcomes, each named, never green: a sheet the run recorded no fingerprint for, a frozen copy that is missing, a table that no longer gives the recorded
// `tableSha` (bareguard stops the check; the red names the input), any other stopped check.
// Throws away: bareguard's `full` (expected values, evidence) is not kept - the red keeps the gaps, which name rows and counts and never a cell's text.
import { createRubric, checkStep, runTableChecks, renderGaps, tableSha } from 'bareguard';
import { parseCsv, sheetTable } from './csv.js';
import { decodeInputBytes, readBytesInside } from './inside.js';
import { readRunInputs, frozenRel } from './runfile.js';
import { sheetCheckSentence, bareguardChecks, withDecimals } from './sheetchecks.js';
import { sheetCheckName, sheetFoundWords } from './sheetblock.js';
import { gradedChecks, sharedChecks, gradedIdOf } from './sheetclaims.js';
import { isRec } from './isrec.js';
import {
  inputsNotSavedText, inputUnknownText, inputTableMissingText, inputMissingText, inputsChangedText, CHECK_NO_SHEET, checkStoppedText, checkNotFinishedText,
  SHEET_STEP_NEEDS_OBJECT, NO_DETAIL, SHEET_CHECK_FAILED, tableCheckFailsOnInputText, emptyRowsText, ROWS_NAMED, rowsNotNamed,
} from './refusalwords.js';

/** The sheet inputs any step's `close.sheet` reads, once each, in order. @param {any[]} steps @returns {string[]} */
export function sheetRolesOf(steps) {
  const roles = [];
  for (const s of Array.isArray(steps) ? steps : []) {
    const list = s?.close?.class === 'green' && Array.isArray(s.close.sheet) ? s.close.sheet : [];
    for (const c of list) if (isRec(c) && typeof c.table === 'string' && !roles.includes(c.table)) roles.push(c.table);
  }
  return roles;
}

/**
 * The run's frozen CSV `<runDir>/inputs/<name>` as bareguard's table (src/csv.js `sheetTable`), read through the one safe gateway; null when the copy cannot be read.
 * @param {string} runDir @param {string} name the frozen file's name
 */
export function frozenTable(runDir, name) {
  const file = readBytesInside(runDir, frozenRel(name), 'run');
  return file.ok ? sheetTable(parseCsv(decodeInputBytes(file.bytes))) : null;
}

const SHA_RE = /^[0-9a-f]{64}$/;

/**
 * What a sheet check reads in a run: the run's OWN frozen copy of each sheet its checks name, as bareguard's table, and the `tableSha` recorded in `run.json` (inputs) at
 * the run's start. The table is NOT compared here: bareguard compares it to the recorded sha when it checks (and stops if it differs).
 * @param {string} runDir @param {any[]} checks the step's `close.sheet`
 * @returns {{ok: true, tables: Record<string, {header: string[], rows: any[]}>, inputs: Array<{name: string, sha256: string}>}|{ok: false, red: string}}
 */
export function readRunSheets(runDir, checks) {
  const manifest = readRunInputs(runDir);
  if (!manifest.ok) return { ok: false, red: manifest.code === 'missing' ? inputsNotSavedText(null) : manifest.red };
  const { entries } = manifest;
  /** @type {Record<string, any>} */
  const tables = {};
  const inputs = [];
  for (const c of checks) {
    const role = isRec(c) ? c.table : undefined;
    if (typeof role !== 'string' || role in tables) continue;
    const entry = Array.isArray(entries) ? entries.find((e) => e?.id === role) : undefined;
    if (!entry || typeof entry.frozen !== 'string') return { ok: false, red: inputUnknownText(role) };
    if (typeof entry.tableSha !== 'string' || !SHA_RE.test(entry.tableSha)) return { ok: false, red: inputTableMissingText(role) };
    const file = readBytesInside(runDir, frozenRel(entry.frozen), 'run');
    if (!file.ok) return { ok: false, red: file.missing ? inputMissingText(role) : file.red };
    tables[role] = sheetTable(parseCsv(decodeInputBytes(file.bytes)));
    inputs.push({ name: role, sha256: entry.tableSha });
  }
  return { ok: true, tables, inputs };
}

/**
 * THE ONE maker of the row list a person reads (M28 item 5): the rows, sorted, the first `ROWS_NAMED`; when there are more, one last entry says how many (`99,980 more`), so the sentence joins it like any list. The count
 * holds what is not listed: bareguard lists only the first items of a gap (`itemsTotal`), and an empty-row gap's table may leave blank lines out (`leftOut`, src/csv.js `sheetTable`).
 * @param {number[]} nums the gaps' row numbers @param {any[]} gaps each with `items` @param {number} [leftOut] @returns {(number|string)[]}
 */
// borrowed-from: bareloop src/sheetchecks.js@v0.70.0 (rowsToName)
function rowsToName(nums, gaps, leftOut = 0) {
  const rows = [...new Set(nums)].sort((x, y) => x - y);
  const unlisted = gaps.reduce((n, g) => n + (typeof g.itemsTotal === 'number' && Array.isArray(g.items) ? g.itemsTotal - g.items.length : 0) + (g.kind === 'empty-rows' ? leftOut : 0), 0);
  const rest = rows.length + unlisted - ROWS_NAMED;
  return rest > 0 && rows.length > 0 ? [...rows.slice(0, ROWS_NAMED), rowsNotNamed(rest)] : rows;
}

/** The row number a gap item starts with (the number before any `:`), NaN when it starts with none. @param {unknown} item */
const itemRow = (item) => Number.parseInt(String(item), 10);

/**
 * M25 am1f item 2: bareguard's `renderGaps`, except that an `empty-rows` gap (bareguard has no sentence for it) reads `emptyRowsText`, from the gap's typed row items. ONE reader of the sheet gaps' words, at draft time and run time.
 * @param {any[]} gaps @param {(g: any) => string} tableOf M27 item 2: the sheet a gap's check reads (a gap carries no table of its own) @param {number} [leftOut] blank lines the table holds no row for @returns {string}
 */
function gapWords(gaps, tableOf, leftOut = 0) {
  /** @type {string[]} */
  const parts = [];
  /** @type {any[]} */
  let run = [];
  const flush = () => { if (run.length) parts.push(renderGaps(run)); run = []; };
  for (const g of Array.isArray(gaps) ? gaps : []) {
    const rows = g?.kind === 'empty-rows' && Array.isArray(g.items) ? g.items.map(itemRow).filter(Number.isInteger) : [];
    if (rows.length > 0) { flush(); parts.push(emptyRowsText(rowsToName(rows, [g], leftOut), tableOf(g))); } else run.push(g);
  }
  flush();
  return parts.join('; ');
}

/**
 * The close of a green step that reads a sheet. `sheet` = `readRunSheets`' answer. `artifact` is the step's typed answer (its claim boxes). Gaps come from bareguard
 * (`renderGaps`: row numbers and counts, a data problem first); each signed check is also listed with its own pass or fail for the Checked list.
 * @param {any[]} checks the step's `close.sheet` @param {unknown} artifact @param {ReturnType<typeof readRunSheets>|null|undefined} sheet
 * @returns {Promise<import('./types.js').CloseVerdict>}
 */
export async function closeSheet(checks, artifact, sheet) {
  try {
    if (!sheet || sheet.ok !== true) {
      const red = sheet && sheet.ok === false ? sheet.red : CHECK_NO_SHEET;
      return /** @type {any} */ ({ verdict: 'unparseable', red });
    }
    if (!isRec(artifact)) return /** @type {any} */ ({ verdict: 'unparseable', red: SHEET_STEP_NEEDS_OBJECT });
    const rubric = createRubric({ schema: 1, goal: 'sheet', inputs: sheet.inputs, checkpoints: { sheet: { gating: true, checks: gradedChecks(checks, sheet.tables) } }, maxReds: 3 });
    const res = await checkStep(rubric, 'sheet', artifact, { tables: sheet.tables });
    if (res.verdict === 'stopped') {
      const moved = sheet.inputs.filter((i) => tableSha(sheet.tables[i.name]) !== i.sha256).map((i) => i.name);
      if (moved.length > 0) {
        return /** @type {any} */ ({ verdict: 'crash', red: inputsChangedText(moved) });
      }
      const fault = res.fault;
      return /** @type {any} */ ({ verdict: 'crash', red: checkStoppedText(fault?.id ?? 'sheet', fault?.kind ?? NO_DETAIL, fault?.detail) });
    }
    const gaps = res.verdict === 'red' ? res.gaps : [];
    const tableOf = (/** @type {any} */ g) => checks.find((c) => c.id === g.id)?.table;
    const shared = sharedChecks(checks);
    const rows = checks.map((c, i) => {
      // M24 am1 items 4-5: a sumIf / countIf row takes its mark from the graded rows check of its condition, its found words from the shared rows box, and its gap words under its own id (hamr: never the shared check's name)
      const gid = gradedIdOf(checks, c);
      const mine = gaps.filter((g) => g.id === gid);
      // M10b piece 4: the Audit / Checked row is `<short name> — <plain words>`, with what the step claimed (green) or bareguard's gap words (red) as its result
      return { id: c.id, text: `${sheetCheckName(c)} \u2014 ${sheetCheckSentence(c)}`, ok: mine.length === 0, result: mine.length === 0 ? sheetFoundWords(shared[i], artifact) : gapWords(gid === c.id ? mine : mine.map((g) => ({ ...g, id: c.id })), tableOf) };
    });
    const sheetRecord = { inputs: sheet.inputs, claims: artifact, checks: rows.map((r) => ({ id: r.id, text: r.text, ok: r.ok, result: r.ok ? null : r.result })) };
    if (res.verdict === 'red') {
      const red = gapWords(gaps, tableOf) || SHEET_CHECK_FAILED;
      return /** @type {any} */ ({ verdict: 'red', red, reds: [red], checks: rows, sheetRecord });
    }
    return /** @type {any} */ ({ verdict: 'green', red: null, reds: [], checks: rows, sheetRecord });
  } catch (err) {
    return /** @type {any} */ ({ verdict: 'crash', red: checkNotFinishedText(/** @type {any} */ (err).message) });
  }
}

// borrowed-from: bareloop src/sheetchecks.js@8325b66c (emptyRowSentences)
/**
 * M27: THE empty-row look, $0 and no model call: `noEmptyRows` run on each named sheet, its sentence once per bad sheet. A sheet bareguard cannot read as a table gives none.
 * @param {string[]} roles the sheets to look at @param {Record<string, {header: string[], rows: any[]}>} tables by input label @returns {string[]}
 */
export function emptyRowSentences(roles, tables) {
  return [...new Set(roles.flatMap((table) => tableCheckFailsOnInput({ id: 'noEmptyRows', rule: 'table', table, op: 'noEmptyRows' }, tables)?.what ?? []))];
}

/**
 * M10b am5: the `table` checks of a draft that already fail on the sheet the draft was made with. A table check judges the sheet itself, so bareguard's `runTableChecks`
 * (the same evaluation path as the run's `checkStep`) can run it before anything is spent: $0, no model call, no answer needed. Only `table` checks run; a cells check judges
 * the step's answer and never runs here. Each check is its own rubric, read by its id. Only a `red` verdict is a red here: a `stopped` check (bareguard could not read the
 * sheet) or a rubric bareguard refuses is not reported (the draft's own sheet look and sheetCheckReds have said so).
 * @param {any} declaration the draft @param {Record<string, {header: string[], rows: any[]}>} tables the draft-time table of each CSV input, by role
 * @returns {Promise<string[]>} one red per failing check, in plan order
 */
export async function tableChecksFailingOnInput(declaration, tables) {
  const reds = [];
  for (const s of Array.isArray(declaration?.steps) ? declaration.steps : []) {
    const list = s?.close?.class === 'green' && Array.isArray(s.close.sheet) ? s.close.sheet : [];
    for (const c of list) {
      const what = tableCheckWhatFailsOnInput(c, tables);
      // M25 am1f: an empty row reads its own sentence (the same one the run shows), not the "table check already fails" wrapper
      if (what !== null) reds.push(c.op === 'noEmptyRows' ? what : tableCheckFailsOnInputText(s.fromLine, sheetCheckName(c), c.table, what));
    }
  }
  return reds;
}

/**
 * M25 am1b: the one place a `table` check is run on the draft-time sheet (M10b am5): what failed in bareguard's words (for a rowMath: `rows where the result is wrong: 3`, the sheet's own row numbers), or null when it
 * passes, is no table check, or cannot be run (a `stopped` check, a rubric or sheet bareguard cannot read: the draft's own sheet look has said so). Bareguard names the failing rows only, not their cells.
 * M25 am1c: `rows` are the failing rows' numbers read from the gaps' typed `items` (the number before any `:`), sorted, none when a gap has no row items (a row count) or an item does not start with a number.
 * @param {any} c one sheet check @param {Record<string, {header: string[], rows: any[], blankRowsLeftOut?: number}>} tables @returns {{what: string, rows: (number|string)[]}|null} `rows` = the list a person reads (`rowsToName`)
 */
export function tableCheckFailsOnInput(c, tables) {
  if (!isRec(c) || c.rule !== 'table' || typeof c.table !== 'string' || !isRec(tables[c.table])) return null;
  const sha = tableSha(tables[c.table]);
  if (sha === null) return null;
  let row;
  try {
    const rubric = createRubric({ schema: 1, goal: 'sheet', inputs: [{ name: c.table, sha256: sha }], checkpoints: { sheet: { gating: true, checks: withDecimals(bareguardChecks([c]), tables) } }, maxReds: 3 });
    row = runTableChecks(rubric, 'sheet', { [c.table]: tables[c.table] }).find((r) => r.id === c.id);
  } catch { return null; }
  if (!row || row.verdict !== 'red') return null;
  const gaps = gapWords(row.gaps, () => c.table, tables[c.table].blankRowsLeftOut);
  const items = row.gaps.flatMap((/** @type {any} */ g) => (Array.isArray(g.items) ? g.items : []));
  const nums = items.map(itemRow);
  const rows = items.length > 0 && row.gaps.every((/** @type {any} */ g) => Array.isArray(g.items) && g.items.length > 0) && nums.every(Number.isInteger) ? rowsToName(nums, row.gaps, tables[c.table].blankRowsLeftOut) : [];
  return { what: gaps.startsWith(`${c.id}: `) ? gaps.slice(c.id.length + 2) : gaps, rows };
}

/** @param {any} c one sheet check @param {Record<string, {header: string[], rows: any[]}>} tables @returns {string|null} what failed in bareguard's words, or null (see `tableCheckFailsOnInput`) */
export function tableCheckWhatFailsOnInput(c, tables) {
  return tableCheckFailsOnInput(c, tables)?.what ?? null;
}
