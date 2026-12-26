// M10b piece 1 (docs/wiki/the-module-ladder.md "M10b scope" item 4 and amendment 1): the signed checks of a sheet live in the job, in the step's close
// (`close.sheet`). Each entry is a bareguard `cells` / `table` check object, kept as DATA exactly as bareguard defines it (src/primitives/rubric.js
// `rubricVocabulary`); fwdloop has no check language of its own. Three things live here, each once:
//   - `sheetCheckColumns`  every column name a check holds, read from bareguard's vocabulary (`columnAt` on each field; the code proves each is an exact header of the sheet);
//   - `sheetCheckReds`     the $0 sign-time test: bareguard's `checkTables` judges the checks over the drafting copy's tables, and each problem it returns comes back
//                          as a red naming the job line, in fwdloop's words;
//   - `sheetCheckSentence` the plain words of one check, written from its typed fields, for the plan card and the readout.
// Throws away: nothing is stored here; the sentence leaves out fields that do not change what the check says (id, claim; a cells check's tolerance).
// Third outcomes, each named, never silently fine: a sheet bareguard cannot read as a table (`tableSha` null: a row with another cell count than the header,
// a repeated header), a role with no drafting copy, a refusal by `createRubric`.

import { plural } from './plural.js';
import { checkTables, tableSha, groundedLiterals, rubricVocabulary } from 'bareguard';
import { wordsSaidOn, lineRules } from './pagebits.js';
import { isRec } from './isrec.js';
import { columnNumbers } from './sheetfind.js';
import { SHEET_CHECK_WORDS, unclearNumbersText, unclearMarkText, twoDecimalStylesText, sheetTooBigText } from './refusalwords.js';

/** the bareguard rules a sheet check may use (`diff` is out of scope for M10b) */
export const SHEET_RULES = Object.freeze(['cells', 'table']);
/** most checks one step may carry */
export const MAX_SHEET_CHECKS = 20;

const V = /** @type {any} */ (rubricVocabulary);

/**
 * Every column name one check holds, read from bareguard's own vocabulary: each field of the check's rule that carries `columnAt` ("self": a name; "self.column": a cell
 * `{column, row}`; "each.column": a list of `{column}`; "each": a list of names). A row-math `b` of `{const}` is no column. bareguard owns which fields these are.
 * @param {any} check @returns {string[]}
 */
export function sheetCheckColumns(check) {
  if (!isRec(check)) return [];
  const out = [];
  for (const [k, f] of Object.entries(V.rules[check.rule]?.fields ?? {})) {
    const at = /** @type {any} */ (f).columnAt;
    const v = check[k];
    if (!at || v === undefined) continue;
    if (at === 'self') { if (typeof v === 'string') out.push(v); } else if (at === 'self.column') { if (isRec(v) && typeof v.column === 'string') out.push(v.column); } else if (Array.isArray(v)) for (const e of v) { if (at === 'each.column' ? isRec(e) && typeof e.column === 'string' : typeof e === 'string') out.push(at === 'each.column' ? e.column : e); }
  }
  return out;
}

const CMP_WORDS = Object.freeze({
  gt: '>', gte: '>=', lt: '<', lte: '<=', eq: '=', before: 'before', after: 'after', dateOn: 'on', equals: 'is',
});

/** @param {any} w one `where` condition @returns {string} */
function conditionWords(w) {
  if (!isRec(w)) return '?';
  const col = String(w.column);
  const v = (/** @type {unknown} */ x) => (typeof x === 'string' ? `"${x}"` : String(x));
  if (w.cmp === 'between' || w.cmp === 'dateBetween') return `${col} between ${v(w.lo)} and ${v(w.hi)}`;
  if (w.cmp === 'empty') return `${col} is empty`;
  if (w.cmp === 'notEmpty') return `${col} is not empty`;
  const sym = /** @type {Record<string, string>} */ (CMP_WORDS)[w.cmp];
  return `${col} ${sym ?? String(w.cmp)} ${v(w.value)}`;
}

/** @param {any} check @returns {string} " where A > 1 and B is empty", or "" */
const whereWords = (check) => (Array.isArray(check.where) && check.where.length > 0 ? ` where ${check.where.map(conditionWords).join(' and ')}` : '');

/**
 * THE ONE decision of whether a check is limited to some rows (M25 am1h): its signed `range` (the sheet's own row numbers, header = row 1) and its condition words. Limited = `range` is not null or `where` is not "" (an empty `where` list is not a limit).
 * The written result's line (src/report.js) and the plan card's words (`sheetCheckSentence`) both read it. Rows are not counted here: bareguard alone judges them.
 * @param {any} check @returns {{range: {from: number, to: number}|null, where: string}}
 */
export function rowLimit(check) {
  return { range: isRec(check.range) ? /** @type {any} */ (check.range) : null, where: whereWords(check) };
}

/** @param {any} b one band @returns {string} */
const bandName = (b) => (isRec(b) ? String(b.name) : '?');

// borrowed-from: bareloop src/sheetchecks.js@8325b66c (blankCellWords, bracketed, rowMathWords, rangeWords, cellWords, opWords, sheetCheckSentence)
/**
 * THE ONE owner of what a check with `allowEmpty` does with a blank cell (M27 item 6), read by the plan card and the written result; "" for a check that does not allow blanks. bareguard gives `allowEmpty` to these
 * ops only (a test fails when it gains another). @param {any} check @returns {string} the phrase in its brackets, ` (…)`, or ""
 */
export function blankCellWords(check) {
  if (check.allowEmpty !== true) return '';
  const words = blankPhrase(check);
  return words === '' ? '' : SHEET_CHECK_WORDS.notes([words]);
}

// borrowed-from: bareloop src/refusalwords.js@v0.70.0 (checkNotes)
/** THE ONE maker of a check's bracket: a row-math check's signed allowed difference, then what it does with blank cells; "" for neither. Read by the plan card and the written result. @param {any} check @returns {string} */
export const checkNotes = (check) => SHEET_CHECK_WORDS.notes([...(check.tolerance === undefined ? [] : [SHEET_CHECK_WORDS.within(check.tolerance)]), ...(check.allowEmpty === true ? [blankPhrase(check)].filter(Boolean) : [])]);

/** @param {any} check a check with `allowEmpty` @returns {string} the phrase without brackets */
function blankPhrase(check) {
  switch (check.op) {
    case 'allNumbers':
    case 'allDates': return SHEET_CHECK_WORDS.blankAllowed();
    // a blank operand reads as 0; a constant `b` has no cell
    case 'rowMath': return SHEET_CHECK_WORDS.blankZero([check.a, ...(isRec(check.b) ? [] : [check.b])]);
    case 'band':
    case 'daysSince': return SHEET_CHECK_WORDS.blankLeftOut(typeof check.column === 'string' ? check.column : '');
    default: return '';
  }
}

/** @param {any} check @returns {string} " from row 2 to row 9", or "" */
const rangeWords = (check) => (isRec(check.range) ? SHEET_CHECK_WORDS.range(/** @type {any} */ (check.range)) : '');

/** @param {any} c a date cell `{column, row}` @returns {string} */
const cellWords = (c) => SHEET_CHECK_WORDS.dateCell(c?.column, c?.row);

/** @param {any} check a row-math check with a known `fn` @returns {string} `Total is Qty times Price on every row` */
function rowMathWords(check) {
  return SHEET_CHECK_WORDS.rowMath({
    result: check.result, a: check.a, op: /** @type {Record<string, string>} */ (SHEET_CHECK_WORDS.rowMathFns)[check.fn], b: isRec(check.b) ? check.b.const : check.b, range: rangeWords(check), where: whereWords(check),
    notes: checkNotes(check),
  });
}

/** the words of one check's op, its row range and `where` included (`scope`: the ONE place they are said, so no caller adds them again), or "" for an op with no sentence @param {any} check @param {boolean} answer @returns {string} */
function opWords(check, answer) {
  const col = typeof check.column === 'string' ? check.column : '';
  const asOf = typeof check.asOf === 'string' ? ` as of ${check.asOf}` : '';
  const scope = `${rangeWords(check)}${whereWords(check)}`;
  const W = SHEET_CHECK_WORDS;
  const bandWords = (/** @type {any} */ b) => (answer && isRec(b) ? W.bandLimits(/** @type {any} */ (b)) : bandName(b));
  switch (check.op) {
    case 'rows': return `rows${scope}`;
    case 'countIf': return `count of rows${scope}`;
    case 'count': return `count of ${col}${scope}`;
    case 'sumIf':
    case 'sum': return `sum of ${col}${scope}`;
    case 'averageIf':
    case 'average': return `average of ${col}${scope}`;
    case 'band': return `band on ${col}${asOf}: ${(Array.isArray(check.bands) ? check.bands : []).map(bandWords).join(', ')}${scope}`;
    case 'daysSince': return `days since ${col || (answer && isRec(check.cell) ? cellWords(check.cell) : 'a date cell')}${asOf}${scope}`;
    case 'noDuplicates': return `no duplicate ${col}${scope}`;
    case 'noEmpty': return `no empty ${col}${scope}`;
    case 'allNumbers': return `every ${col} is a number${scope}`;
    case 'allDates': return `every ${col} is a date${scope}`;
    case 'rowMath': return Object.hasOwn(SHEET_CHECK_WORDS.rowMathFns, check.fn) ? rowMathWords(check) : '';
    // M25 am1f: bareguard 0.44.0's cells `rowCount` is a claim (no n), the table `rowCount` of old plans keeps its words
    case 'rowCount': return check.rule === 'cells' ? `count of rows${scope}` : `the sheet has ${check.n} rows${scope}`;
    case 'noEmptyRows': return `no empty rows${scope}`;
    case 'countEmpty': return W.countBlank(col, scope);
    case 'median': return W.median(col, scope);
    case 'min': return W.smallest(col, scope);
    case 'max': return W.largest(col, scope);
    case 'found': return W.found(col, check.valueKind === 'number' ? String(check.needle) : `"${check.needle}"`, scope);
    case 'lookup': return W.lookup(col, check.keyColumn, check.keyValue, scope);
    case 'topN': return W.top({ n: check.n, smallest: check.order === 'asc', column: col, allTied: check.ties === 'all', scope });
    case 'uniqueCount': return W.uniqueCount(col, scope);
    case 'duplicates': return W.duplicates(col, scope);
    case 'groupTotals': return W.groupTotals(col, check.groupColumn, scope);
    case 'percentOfTotal': return W.percentOfTotal(col, rangeWords(check), whereWords(check));
    case 'daysBetween': return W.daysBetween(cellWords(check.from), cellWords(check.to));
    case 'earliest': return W.earliest(col, scope);
    case 'latest': return W.latest(col, scope);
    default: return '';
  }
}

/**
 * The plain words of ONE sheet check, written from its typed fields (never from model text). The ONE function; the plan card, the readout and the Checked
 * list all call it. A row range and a `where` are always said, and so is what an `allowEmpty` check does with a blank cell (`blankCellWords`). An op with no sentence
 * of its own reads `<rule> <op> on <column>` plus its row range and conditions, so a check can never be shown as nothing. `answer` (M27 item 3) is the AI step's box line: it also says each band's limits,
 * the date cell, which way a band's days count, that a count skips blank cells and that a date is written as the sheet writes it (src/sheetclaims.js `sheetBrief`).
 * @param {any} check a bareguard cells / table check object @param {{answer?: boolean}} [opts] @returns {string}
 */
export function sheetCheckSentence(check, opts) {
  if (!isRec(check)) return 'a check that is not readable';
  const col = typeof check.column === 'string' ? check.column : '';
  const answer = opts?.answer === true;
  const words = opWords(check, answer);
  if (words === '') return `${check.rule} ${check.op}${col ? ` on ${col}` : ''}${rangeWords(check)}${whereWords(check)}`;
  // row math says its blanks inside its own notes (`rowMathWords`); every other check says them once, here
  const blank = check.op === 'rowMath' ? '' : blankCellWords(check);
  // M28 item 5: which way a days count runs below 0 (the column of the count, the single-cell form included)
  const later = check.op === 'daysSince' ? SHEET_CHECK_WORDS.laterBelowZero(col || (isRec(check.cell) ? String(check.cell.column) : '')) : '';
  if (!answer) return `${words}${later}${blank}`;
  const days = check.op === 'band' && typeof check.asOf === 'string' ? SHEET_CHECK_WORDS.bandDays(col, check.asOf) : '';
  const counted = check.op === 'count' ? SHEET_CHECK_WORDS.blankNotCounted() : '';
  const date = check.op === 'earliest' || check.op === 'latest' || (check.op === 'lookup' && check.valueKind === 'date') ? SHEET_CHECK_WORDS.dateAsWritten() : '';
  return `${words}${later}${days}${counted}${blank}${date}`;
}

/**
 * M10b piece 4: a signed check may carry fwdloop's own `covers` (the numbers of the job line's `~` rules the drafter tagged it to; signed, so the person sees it).
 * bareguard does not know it, so the checks are cleaned HERE, the ONE place, on the way into bareguard (`createRubric` at sign time and at run time).
 * M17 am3: `row` (fwdloop's own typed tag of a check code made an `[agent]` row) is cleaned here too.
 * @param {any[]} checks @returns {any[]} a copy without `covers` and `row`
 */
export function bareguardChecks(checks) {
  return checks.map((c) => { if (!isRec(c) || !('covers' in c || 'row' in c)) return c; const { covers: _kept, row: _row, ...rest } = c; return rest; });
}

// borrowed-from: bareloop src/sheetchecks.js@v0.68.0 (94765b43) (M25 E: NUMBER_COLUMN_OPS, KIND_COLUMN_OPS, commaNumberColumns. NAMED PORTS: NUMBER_COLUMN_OPS keeps fwd's 'sumIf' (M25 item 4: sum, sumIf and countIf as built), so a signed sumIf here keeps the
// summed column's decimals where the tag's does not, and fwd's graded rows check (src/sheetclaims.js rowsCheckOf) already drops `column`; the decimals are put on at hand-over by `withDecimals`, not stored in the signed check as the tag's builder does)
/** the ops whose `column` bareguard reads as numbers */
const NUMBER_COLUMN_OPS = Object.freeze(['sum', 'sumIf', 'average', 'averageIf', 'median', 'min', 'max', 'percentOfTotal', 'groupTotals', 'topN', 'allNumbers']);
/** the ops whose `column` is read as numbers only with valueKind 'number' */
const KIND_COLUMN_OPS = Object.freeze(['found', 'lookup', 'uniqueCount']);

/**
 * THE ONE list of the columns a check makes bareguard read as numbers, in reading order (M25 E; M25 am1c reads it too).
 * Number columns: the op's own column (NUMBER_COLUMN_OPS; found / lookup / uniqueCount with valueKind number; a band with no asOf), a row-math a / b / result, a `rows` keyColumn with valueKind number, and a `where` column under a number cmp.
 * @param {any} check @returns {string[]} a name the check carries (not checked against a header)
 */
export function numberReadColumns(check) {
  if (!isRec(check)) return [];
  /** @type {string[]} */
  const read = [];
  if (NUMBER_COLUMN_OPS.includes(check.op)) read.push(check.column);
  if (KIND_COLUMN_OPS.includes(check.op) && check.valueKind === 'number') read.push(check.column);
  if (check.op === 'band' && !check.asOf) read.push(check.column);
  if (check.op === 'rows' && check.valueKind === 'number') read.push(check.keyColumn);
  if (check.op === 'rowMath') read.push(check.a, check.b, check.result);
  const numberCmps = V.rules[check.rule]?.fields?.where?.cmpKinds?.number ?? [];
  if (Array.isArray(check.where)) for (const w of check.where) if (isRec(w) && numberCmps.includes(w.cmp)) read.push(w.column);
  return read.filter((n) => typeof n === 'string');
}

/**
 * THE ONE decision of which columns of a check bareguard reads as numbers while the sheet writes them with a decimal comma (`columnNumbers(...).style === 'comma'`, src/sheetfind.js), once each, in reading order.
 * @param {any} check @param {{header: string[], rows: {cells: string[]}[]}} table @returns {string[]}
 */
export function commaNumberColumns(check, table) {
  if (!isRec(check) || !isRec(table)) return [];
  /** @type {string[]} */
  const out = [];
  for (const name of numberReadColumns(check)) {
    const at = table.header.indexOf(name);
    if (at !== -1 && !out.includes(name) && columnNumbers(table.rows.map((r) => String(r.cells[at] ?? ''))).style === 'comma') out.push(name);
  }
  return out;
}

// borrowed-from: bareloop src/sheetchecks.js@v0.70.0 (readingsOf, unclearNumberColumn, unclearNumberWords)
/**
 * The two numbers an unclear cell (`12,500`) could be, the mark read as thousands first, then as the decimal; one number when only one style can read it (`1,250,000`). Read by `columnNumbers` (the one reader) beside a
 * clear cell of each style. @param {string} cell @returns {number[]}
 */
function readingsOf(cell) {
  const read = [columnNumbers([cell, '1.5']).values[0], columnNumbers([cell, '1,5']).values[0]];
  return /** @type {number[]} */ ([...new Set(read.filter((v) => v !== null))]).sort((a, b) => Math.abs(b) - Math.abs(a));
}

/**
 * M25 am1c, M28 item 5: the first column a check reads as numbers that `columnNumbers` (the one reader) says is no number column. When its clear cells use both styles, `ways` is the first clear cell and the first of
 * the other style; else (only unclear cells like `1,250`) `cell` is the first one that could be two numbers, or the first one when none could.
 * @param {any} check @param {{header: string[], rows: {cells: string[]}[]}} table
 * @returns {{column: string, ways: [string, string]}|{column: string, cell: string, readings: number[]}|null}
 */
export function unclearNumberColumn(check, table) {
  if (!isRec(table)) return null;
  for (const name of numberReadColumns(check)) {
    const at = table.header.indexOf(name);
    if (at === -1) continue;
    const cells = table.rows.map((r) => String(r.cells[at] ?? '').trim());
    if (columnNumbers(cells).style !== null) continue;
    // a comma cell reads as one on its own; a dot cell is one that will not stand beside a comma cell
    const comma = cells.find((c) => columnNumbers([c]).style === 'comma');
    const dot = cells.find((c) => columnNumbers([c, '1,5']).style === null && columnNumbers([c]).style === 'dot');
    if (comma !== undefined && dot !== undefined) return { column: name, ways: cells.indexOf(comma) < cells.indexOf(dot) ? [comma, dot] : [dot, comma] };
    const unclear = cells.filter((c) => columnNumbers([c]).style === null);
    const cell = unclear.find((c) => readingsOf(c).length === 2) ?? unclear[0] ?? '';
    return { column: name, cell, readings: readingsOf(cell) };
  }
  return null;
}

/**
 * THE ONE owner of which sentence says `unclearNumberColumn`'s finding. The examples are the thousands reading of the cell, written without a mark and with two decimals in each style.
 * @param {NonNullable<ReturnType<typeof unclearNumberColumn>>} u @returns {string}
 */
export function unclearNumberWords(u) {
  if ('ways' in u) return twoDecimalStylesText(u.column, u.ways[0], u.ways[1]);
  if (u.readings.length < 2) return unclearMarkText(u.column, u.cell);
  const [whole, other] = u.readings;
  const english = whole.toLocaleString('en-US', { minimumFractionDigits: 2 });
  return unclearNumbersText(u.column, u.cell, whole, other, english, english.replace(/[.,]/g, (m) => (m === ',' ? '.' : ',')));
}

// borrowed-from: bareloop src/sheetchecks.js@v0.70.0 (sheetTooBigWords)
/**
 * M28 item 4: THE ONE owner of "bareguard gives this sheet no table because it is over its cell cap": the person's sentence, with the sheet's cells (rows x columns) and bareguard's own limit; null for a sheet within it
 * (its `tableSha` is then null for its shape, and the caller says that). The run start and the line checks ask when `tableSha` is null or bareguard says `unreadable-table`; the drafting start look (src/drafter.js) asks
 * of every CSV input. bareguard tests the size before the shape.
 * @param {{header: string[], rows: any[]}} table @param {string} name the sheet's input label @returns {string|null}
 */
export function sheetTooBigWords(table, name) {
  const most = /** @type {any} */ (rubricVocabulary).cells.tableMaxCells;
  const cells = Math.max(table.header.length * table.rows.length, table.header.length); // a header alone can be over the cap
  return cells > most ? sheetTooBigText(name, cells, most) : null;
}

/**
 * M24 decimal-comma half, M25 E: each check that reads a column as a number whose decimal mark `columnNumbers` decided is `,` signs `decimals: [{column, decimal: ','}]` for exactly those columns (bareguard 0.43.0, `commaNumberColumns`).
 * A `decimals` the check already carries (an AI-sent one) is dropped first: code's alone. A dot column, a mixed column and any other check are returned as they are (no `decimals`, so their rubricSha stays).
 * @param {any[]} checks bareguard-clean checks @param {Record<string, {header: string[], rows: {cells: string[]}[]}>} tables by input label @returns {any[]}
 */
export function withDecimals(checks, tables) {
  return checks.map((c) => {
    if (!isRec(c) || (c.rule !== 'cells' && c.rule !== 'table')) return c;
    const { decimals: _own, ...own } = c;
    if (typeof c.table !== 'string' || !isRec(tables[c.table])) return own;
    const cols = commaNumberColumns(own, tables[c.table]);
    return cols.length === 0 ? own : { ...own, decimals: cols.map((column) => ({ column, decimal: ',' })) };
  });
}

/**
 * M10b piece 4: `covers`, when a check has it, is a list of rule numbers of its job line (counted from 1 over the line's `~` rules). A check without it is fine (an old draft).
 * @param {any[]} checks @param {{n: number, rule?: string, rules?: string[]}} jobLine @returns {string[]} reds, each naming the line and the check
 */
export function sheetCoversReds(checks, jobLine) {
  const reds = [];
  const nRules = lineRules(jobLine).length;
  for (const c of checks) {
    if (!isRec(c) || c.covers === undefined) continue;
    if (!Array.isArray(c.covers) || c.covers.some((x) => !Number.isInteger(x) || x < 1 || x > nRules)) {
      reds.push(`declaration: line ${jobLine.n}: the sheet check${typeof c.id === 'string' ? ` '${c.id}'` : ''} "covers" must list rule numbers of line ${jobLine.n}'s guardrail (it has ${plural(nRules, 'rule', 'rules')}, counted from 1)`);
    }
  }
  return reds;
}

/** The rows for a step's `close.sheet`, one per check, in order. @param {unknown} sheet @returns {string[]} */
export function sheetCheckRows(sheet) {
  return Array.isArray(sheet) ? sheet.map((c) => sheetCheckSentence(c)) : [];
}

/**
 * The $0 sign-time test of one step's sheet checks (M10b item 4): bareguard's `checkTables` is given the checks and the signed fingerprint of each sheet they read
 * (`tableSha` of the drafting copy's table) and returns every problem; each becomes a red that names the job line (and the check) in fwdloop's words. A sheet with no
 * saved copy, a sheet bareguard cannot read as a table, or a column that is no header of its sheet is reported first; a check bareguard refuses only when none of those is.
 * Never throws.
 * @param {any[]} checks the step's `close.sheet` (already known to be a list of objects) @param {number} line the job line the step comes from
 * @param {Record<string, {header: string[], rows: any[]}>} tables the drafting copy's table of each sheet role @returns {string[]} reds, each naming the line
 */
export function sheetCheckReds(checks, line, tables) {
  const at = `declaration: line ${line}:`;
  /** @type {Map<string, string>} */
  const shas = new Map();
  for (const c of checks) if (isRec(c) && typeof c.table === 'string' && !shas.has(c.table)) shas.set(c.table, (tables[c.table] ? tableSha(tables[c.table]) : null) ?? '0'.repeat(64));
  const inputs = [...shas].map(([name, sha256]) => ({ name, sha256 }));
  const problems = checkTables({ schema: 1, goal: `line ${line}`, inputs, checkpoints: { sheet: { gating: true, checks: withDecimals(bareguardChecks(checks), tables) } }, maxReds: 3 }, tables);
  const reds = [];
  const seen = new Set();
  /** @param {string} name @param {string} table */
  const columnRed = (name, table) => `${at} '${name}' is not a real column of "${table}" (its columns: ${tables[table].header.map((h) => `'${h}'`).join(', ')}). Copy a column name exactly.`;
  for (const p of problems) {
    const key = `${p.kind}\u0000${p.table}`;
    if (p.kind === 'no-table' && !seen.has(key)) reds.push(`${at} the sheet check reads "${p.table}", which has no saved copy to test against`);
    else if (p.kind === 'unreadable-table' && !seen.has(key)) {
      const big = tables[String(p.table)] ? sheetTooBigWords(tables[String(p.table)], String(p.table)) : null;
      reds.push(big === null ? `${at} bareguard cannot read "${p.table}" as a table (a row with more or fewer cells than the header, or a repeated column name); fix the sheet` : `${at} ${big}`);
    }
    else if (p.kind === 'not-a-column') reds.push(columnRed(String(p.column), String(p.table)));
    else if (p.kind === 'refused' && typeof p.index === 'number' && isRec(checks[p.index]) && tables[checks[p.index].table]) {
      // bareguard names no column of a check it refuses; the person is told the wrong column first, as before
      for (const name of sheetCheckColumns(checks[p.index])) if (!tables[checks[p.index].table].header.includes(name)) reds.push(columnRed(name, checks[p.index].table));
    }
    seen.add(key);
  }
  if (reds.length > 0) return reds;
  const refused = problems.find((p) => p.kind === 'refused' || p.kind === 'sha-mismatch');
  if (refused) {
    const msg = String(refused.message ?? refused.kind).replace(/^invalid rubric: /, '');
    reds.push(`${at} bareguard refuses the sheet check${typeof refused.id === 'string' ? ` '${refused.id}'` : ''}: ${msg}`);
  }
  return reds;
}

/**
 * M10b piece 3: a number or a date in a check comes from the job, never from the model. bareguard's `groundedLiterals` judges every number and date the check carries
 * against the person's words on the job line or its `~` rules (one string, `wordsSaidOn`); each literal it reports missing becomes a red in fwdloop's words. A literal of the
 * wrong type or an unreadable condition is not "not in your words": `createRubric` refuses it (sheetCheckReds), so it is no red here.
 * Throws away: a text value (`equals`, `needle`), band bounds, `n`, `tolerance`, `range` are not read (bareguard does not read them either).
 * @param {any[]} checks the step's `close.sheet` @param {{n: number, text?: string, rule?: string, rules?: string[]}} jobLine @returns {string[]} reds, each naming the line
 */
export function sheetCheckWordReds(checks, jobLine) {
  const text = wordsSaidOn(jobLine);
  const reds = [];
  const n = jobLine.n;
  for (const c of checks) {
    if (!isRec(c)) continue;
    const who = typeof c.id === 'string' ? ` '${c.id}'` : '';
    for (const m of groundedLiterals(bareguardChecks([c])[0], text).missing) {
      const w = /^where\[(\d+)\]/.exec(m.path);
      const where = m.path === 'asOf' ? 'as of' : m.path === 'b.const' ? 'row math b' : w ? `where ${String(c.where[Number(w[1])].column)}` : m.path;
      if (m.kind === 'number' && typeof m.value === 'number') reds.push(`declaration: line ${n}: the sheet check${who} has the number ${m.value} (${where}), but ${m.value} is not in your words on line ${n}. A number in a check must come from the job line or a ~ rule you wrote. Say it there, or leave the condition out.`);
      else if (m.kind === 'date' && typeof m.value === 'string') reds.push(`declaration: line ${n}: the sheet check${who} has the date ${m.value} (${where}), but ${m.value} is not a date in your words on line ${n}. A date in a check must be written on the job line or a ~ rule, as YYYY-MM-DD. Say it there, or leave it out.`);
    }
  }
  return reds;
}

