// M10b piece 2 (docs/wiki/the-module-ladder.md "M10b scope" item 5): what a step that reads a sheet is told and what box it answers in.
// A step answers each `cells` check's CLAIM in bareguard's typed box ({value}, {rows}, {days}, {bands}, ...), never a cite or a formula. The schema of every box is
// bareguard's `claimSchema` of the check; the box the step is TOLD is bareguard's own worked example for the op (`rubricVocabulary.rules.cells.ops.<op>.example`). Never hand-copied here. M27 item 3: the step is also told,
// in plain words, what each box holds; the check's own fields, ids and the answer never reach it (the construction test in test/m10b-sheet-run.test.js).
// Throws away: a check with no claim (a `table` check judges the sheet itself) adds no box; two checks with the same claim name share one box.
import { rubricVocabulary, claimSchema } from 'bareguard';
import { bareguardChecks, withDecimals, sheetCheckSentence } from './sheetchecks.js';
import { columnNumbers } from './sheetfind.js';
import { isRec } from './isrec.js';
import { claimRowsText, countOfText, totalOfText, totalNotComputedText, SHEET_CHECK_WORDS } from './refusalwords.js';

/**
 * The claim box of every `cells` check in the list: `[{claim, example}]`, one per claim name, in order. `example` is the op's worked-example answer (the box's shape
 * with example values). A check bareguard has no example for, and a `table` check, add nothing.
 * `holds` (M27 item 3; borrowed-from: bareloop src/sheetclaims.js@8325b66c, sheetBrief's `boxes`) is what the box holds, in plain words: the plan card's (`sheetCheckSentence`) plus what the card leaves out,
 * over the GRADED check (so a sum or a count reads as its rows box); code's own row count says WHAT to count and in which sheet. Two different checks on one box are both said. No answer is written.
 * @param {any[]} checks a step's `close.sheet` @returns {Array<{claim: string, example: Record<string, any>, ops: string[], holds: Set<string>}>}
 */
export function sheetClaims(checks) {
  /** @type {Map<string, {claim: string, example: Record<string, any>, ops: string[], holds: Set<string>}>} */
  const out = new Map();
  const ops = /** @type {any} */ (rubricVocabulary).rules?.cells?.ops ?? {};
  for (const c of gradedChecks(Array.isArray(checks) ? checks : [])) {
    if (!isRec(c) || c.rule !== 'cells' || typeof c.claim !== 'string' || typeof c.op !== 'string') continue;
    const ex = ops[c.op]?.example;
    const shape = isRec(ex) && isRec(ex.output) && isRec(ex.check) ? ex.output[ex.check.claim] : undefined;
    if (!isRec(shape)) continue;
    const words = c.op === 'rowCount' && c.range === undefined ? SHEET_CHECK_WORDS.ownRowCount(c.table) : sheetCheckSentence(c, { answer: true });
    const have = out.get(c.claim);
    if (have) { Object.assign(have.example, shape); have.ops.push(c.op); have.holds.add(words); } else out.set(c.claim, { claim: c.claim, example: { ...shape }, ops: [c.op], holds: new Set([words]) });
  }
  return [...out.values()];
}

/**
 * The `emit_artifact` tool's properties for a step that reads a sheet: one typed box per claim, each required, the box's schema bareguard's `claimSchema` of the check
 * (two checks that share a claim name share one box: their keys merge). `covers` is fwdloop's own and is stripped before bareguard reads the check. (`done` is added by the caller.)
 * @param {any[]} checks @returns {{properties: Record<string, any>, required: string[]}}
 */
export function sheetAnswerProps(checks) {
  /** @type {Record<string, any>} */
  const properties = {};
  for (const c of gradedChecks(Array.isArray(checks) ? checks : [])) {
    if (!isRec(c) || c.rule !== 'cells' || typeof c.claim !== 'string') continue;
    const box = /** @type {any} */ (claimSchema(bareguardChecks([c])[0]));
    if (box === null) continue;
    const have = properties[c.claim];
    properties[c.claim] = have === undefined ? box : { ...have, ...box, properties: { ...have.properties, ...box.properties }, required: [...new Set([...(have.required ?? []), ...(box.required ?? [])])] };
  }
  return { properties, required: Object.keys(properties) };
}

/**
 * What the step is told about its answer (one key of its request): the name and the shape of each box, with the worked example's values, and (M27 item 3) what each box holds in plain words. Never the answer.
 * @param {any[]} checks @returns {{answer: string, fields: Record<string, Record<string, any>>, boxes: string[], codeAdds?: string}}
 */
export function sheetBrief(checks) {
  const claims = sheetClaims(checks);
  return {
    answer: 'Answer with one field for each name in "fields", in the shape shown for it. Give the values themselves, worked out from the input - never a cell reference and never a formula. The values shown only illustrate the shape; use the real ones from the input and the job line.',
    fields: Object.fromEntries(claims.map(({ claim, example }) => [claim, example])),
    // M27 item 3: one plain line per box, `<claim>: <words>`
    boxes: claims.map(({ claim, holds }) => `${claim}: ${[...holds].join('; ')}`),
    // M24 am1 item 1: the tag's sentence (bareloop src/rubricstep.js:201 at v0.67.1), only when the step has a sumIf or countIf (the tag's `math`)
    ...((Array.isArray(checks) ? checks : []).some((c) => isRec(c) && ROW_MATH_OPS.includes(c.op)) ? { codeAdds: CODE_ADDS } : {}),
  };
}

/** the tag's exact sentence (bareloop src/rubricstep.js:201 at v0.67.1, fe2a38a9), for the AI only */
const CODE_ADDS = 'Do not write a total or a count for the rows you name, and do not add up their amounts yourself: code adds them up from the rows you name, because amounts can be in different currencies or number styles and adding them by hand can mix them. Write only the rows and their values.';

// borrowed-from: bareloop src/sheetclaims.js@v0.67.1 (f87fc10a) (sortedJson, conditionKey, rowsCheckOf, gradedChecks). M24 am1 item 3 named port: the tag shares the claim when it
// builds the part (`buildSheetPart`); fwd's signed plans keep one claim per check and are never rewritten, so the sharing is done here, when the signed checks are read: a sumIf / countIf takes the claim of the
// rows check of the same condition; one with no such rows check keeps its own claim.
const sortedJson = (/** @type {unknown} */ v) => JSON.stringify(v, (_k, x) => (isRec(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
/** the condition a check reads rows by, as one string @param {any} c @returns {string} */
const conditionKey = (c) => sortedJson([c.table, c.where ?? null, c.range ?? null, c.dateFormats ?? null]);

/** the signed checks with each sumIf / countIf given the claim of the rows check of its condition (same order, same length; nothing else changes) @param {any[]} checks @returns {any[]} */
export function sharedChecks(checks) {
  const list = Array.isArray(checks) ? checks : [];
  /** @type {Map<string, string>} */
  const owner = new Map();
  for (const c of list) if (isRec(c) && c.rule === 'cells' && c.op === 'rows' && typeof c.claim === 'string' && !owner.has(conditionKey(c))) owner.set(conditionKey(c), c.claim);
  return list.map((c) => (isRec(c) && c.rule === 'cells' && ROW_MATH_OPS.includes(c.op) && owner.has(conditionKey(c)) ? { ...c, claim: owner.get(conditionKey(c)) } : c));
}

/** bareguard's own `rows` check of the same condition as a sumIf/countIf check @param {any} c @returns {Record<string, any>} */
function rowsCheckOf(c) {
  return { id: c.id, rule: 'cells', table: c.table, claim: c.claim, op: 'rows', where: c.where, ...(c.range === undefined ? {} : { range: c.range }), ...(c.dateFormats === undefined ? {} : { dateFormats: c.dateFormats }) };
}

/**
 * The checks bareguard GRADES for a list of signed sheet checks: cleaned of `covers` / `row`, and a `sumIf` / `countIf` becomes bareguard's `rows` check of its condition (with the shared claim). A derived check
 * equal to a `rows` check already in the list (same claim, same condition) is not added twice. Every other check is graded as signed. @param {any[]} checks @param {Record<string, {header: string[], rows: {cells: string[]}[]}>} [tables] M24 am4: the sheet's tables by input label; given, a decimal-comma column's checks carry `decimals` (withDecimals) @returns {any[]}
 */
export function gradedChecks(checks, tables) {
  const clean = bareguardChecks(sharedChecks(checks).filter(isRec));
  const seen = new Set(clean.filter((c) => c.rule === 'cells' && c.op === 'rows').map((c) => `${c.claim}\u0000${conditionKey(c)}`));
  /** @type {any[]} */
  const out = [];
  for (const c of clean) {
    if (c.rule === 'cells' && ROW_MATH_OPS.includes(c.op)) {
      const d = rowsCheckOf(c);
      const key = `${d.claim}\u0000${conditionKey(d)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(d);
    } else out.push(c);
  }
  return tables === undefined ? out : withDecimals(out, tables);
}

/** the id of the graded check that judges one signed check: a sumIf / countIf is judged by the graded rows check of its condition and shared claim; any other check by itself @param {any[]} checks @param {any} c @returns {unknown} */
export function gradedIdOf(checks, c) {
  if (!isRec(c) || c.rule !== 'cells' || !ROW_MATH_OPS.includes(c.op)) return isRec(c) ? c.id : undefined;
  const s = sharedChecks(checks)[checks.indexOf(c)];
  return gradedChecks(checks).find((g) => g.rule === 'cells' && g.op === 'rows' && g.claim === s.claim && conditionKey(g) === conditionKey(s))?.id;
}

// borrowed-from: bareloop src/sheetclaims.js@v0.60.0 (sheetTotalLines, ROW_MATH_OPS, fmt; the F356 strict number test, now read by `columnNumbers`, M24 am4: the tag v0.67.1's fmtComma and its sheetTotalLines lines through columnNumbers, 1b76e35a). Adapted (M15 am3a): fwd's boxes are separate, so the rows come from the line's `rows` check of the same table and `where`; with no such check, from the check's own box (M28 am3).
export const ROW_MATH_OPS = Object.freeze(['sumIf', 'countIf']);

const fmt = (/** @type {number} */ n, /** @type {number} */ d) => Number(n.toFixed(d)).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
/** @param {number} n @param {number} d @returns {string} n in a comma column's own style: `.` thousands, `,` decimals (`1.239,50`) */
const fmtComma = (n, d) => fmt(n, d).replace(/[.,]/g, (m) => (m === ',' ? '.' : ','));
const sameWhere = (/** @type {any} */ a, /** @type {any} */ b) => a.table === b.table && JSON.stringify(a.where ?? null) === JSON.stringify(b.where ?? null);

/**
 * The plain lines the report carries for each sumIf / countIf check: `Count of rows 3, 5, 9: 3 (computed by code from the rows named)` and `Total of rows 3, 5, 9: 1,234.50 (computed by code from the rows named)`.
 * Computed from the FROZEN table and the rows the step named in the `rows` check of the same table and `where` (M15 am3a), else from the check's own box (M28 am3); never from a number the step wrote. A box that holds no list
 * of integers writes no line. A named row that is no row of the sheet adds nothing; a blank cell is skipped; a cell that is no strict number makes the total "not computed", naming the row and the column.
 * @param {any[]} checks the step's sheet checks as signed @param {any} claims the step's boxes by claim name @param {Record<string, {header: string[], rows: {rowNumber: number, cells: string[]}[]}>} tables by input label
 * @returns {string[]}
 */
export function sheetTotalLines(checks, claims, tables) {
  /** @type {string[]} */
  const out = [];
  for (const c of checks) {
    if (!isRec(c) || c.rule !== 'cells' || !ROW_MATH_OPS.includes(c.op)) continue;
    const rowsCheck = checks.find((x) => isRec(x) && x.rule === 'cells' && x.op === 'rows' && typeof x.claim === 'string' && sameWhere(x, c));
    const from = rowsCheck ? rowsCheck.claim : c.claim; // M28 am3 item 1: no rows check of the condition = the check's own answer names the rows
    const box = typeof from === 'string' && isRec(claims) && isRec(claims[from]) ? claims[from].rows : undefined;
    const table = tables[c.table];
    if (!table || !Array.isArray(box) || !box.every((/** @type {unknown} */ x) => Number.isInteger(x))) continue;
    const named = [...new Set(/** @type {number[]} */ (box))].sort((a, b) => a - b);
    const byRow = new Map(table.rows.map((r) => [r.rowNumber, r]));
    const rows = named.filter((n) => byRow.has(n));
    const list = claimRowsText(rows);
    if (c.op === 'countIf') { out.push(countOfText(list, rows.length)); continue; }
    const col = table.header.indexOf(c.column);
    const read = columnNumbers(table.rows.map((r) => String(r.cells[col] ?? '')));
    const valueOf = new Map(table.rows.map((r, i) => [r.rowNumber, read.values[i]]));
    const mark = read.style === 'comma' ? ',' : '.';
    let sum = 0;
    let decimals = 0;
    /** @type {number|null} */
    let bad = null;
    for (const n of rows) {
      const cell = String(byRow.get(n)?.cells[col] ?? '').trim();
      if (cell === '') continue;
      const v = valueOf.get(n) ?? null;
      if (v === null) { bad = n; break; }
      sum += v;
      decimals = Math.max(decimals, (cell.split(mark)[1] ?? '').length);
    }
    out.push(bad === null
      ? totalOfText(list, (read.style === 'comma' ? fmtComma : fmt)(sum, Math.min(decimals, 6)))
      : totalNotComputedText(list, bad, c.column));
  }
  return out;
}
