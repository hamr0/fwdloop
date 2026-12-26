// M10 piece 5 (docs/wiki/the-module-ladder.md "M10", item 7): when a job's word is not a column of the sheet, CODE finds the column that passes the same test
// the page words pass - a value of the right kind in the rows - and builds the ask. The model names a word and nothing else; it never names a column to offer and
// never decides an ask (test/m10-sheetfind.test.js, test/m10-sheetask.test.js).
// The finder is fwdloop's own (F71 Test 3, C1-C4, $0): bareloop reads "label then value on the same line", and a header sits on line 1, so the discipline
// transfers, not the code (docs/product/fwd-borrow-from-bareloop-rubric-2026-10-18.md section 3).
//   A column FITS when a plain number fills at least FIT_RATIO of the rows (F71 (b)). A plain number is a cell `columnNumbers` reads in its column's style (M24 B: the one
//   number reader, shared with the Total). One fitting column with the most rows is the one ask. Two or more fitting columns with equal rows offer nothing (F71 C2, hamr 2026-10-19).
// Throws away: every column but the winner, the cells' values, and everything but the header and the count of number cells.
import { parseCsv } from './csv.js';
import { wordForms } from './pagebits.js';
import { columnTail, columnTieQuestion, columnQuestion as columnQuestionOf } from './refusalwords.js';

/** a column fits when a plain number fills at least this share of the rows (F71 (b)) */
export const FIT_RATIO = 0.9;
// borrowed-from: bareloop src/sheetfind.js@v0.67.1 (f87fc10a) (M24 piece B: eb52acba b44877d4 1b76e35a, DOT_NUMBER, COMMA_NUMBER, columnNumbers and the one line of findColumn that counts through it;
// NAMED PORT: the tag builds COMMA_NUMBER with `new RegExp` from NUM_COMMA (src/pagerules.js), written out as a literal, src/ bans a built pattern; a test pins it equal to NUM_COMMA)
/** a plain number as a dot-decimal sheet writes it: optional sign, digits with commas only as thousands groups of three, optional decimals */
const DOT_NUMBER = /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
/** a plain number as a comma-decimal sheet writes it: optional sign, then the page money reader's comma shape (src/pagerules.js, the one comma-number shape) */
const COMMA_NUMBER = /^[+-]?(?:\d{1,3}(?:[. ]\d{3})+(?:,\d+)?|\d+(?:,\d+)?)$/;

/**
 * The ONE number reader for a sheet column (column find and totals): the decimal mark is decided once per COLUMN from its cells (spec-sheet-decimal, hamr 2026-12-05).
 *   A cell with a comma and 1-2 digits after it (`12,50`), or both marks with the comma last (`1.234,50`), is a COMMA cell; a cell with a dot and 1-2 digits after it (`8.50`), or both marks with the dot last
 *   (`1,234.50`), is a DOT cell; any other plain number (`12`, `1,250`, `1.250`) is unclear on its own. Only COMMA (+ unclear) cells: comma style; only DOT (+ unclear): dot style; both: not a number column
 *   (style null, no cell reads); only unclear (at least one, `1,250` `1.250`, and no clear cell): NOT a number column, the same as mixed (hamr 2026-12-06: read what is clear, never guess a country); a column of plain no-mark numbers (`640`, `12`) is dot style. Dot style is the strict plain reader (F356). Comma style reads `.` or a space as thousands.
 * A currency sign (`$10`, `€10`), `1e3`, `0x10` and `.5` are never numbers. One reader, so the column a person is asked about is always one the total can add (F356).
 * @param {string[]} cells the column's cells, every row @returns {{style: 'comma'|'dot'|null, values: (number|null)[]}} each cell's value, or null when it is not a number in the column's style
 */
export function columnNumbers(cells) {
  const t = cells.map((c) => String(c ?? '').trim());
  let comma = 0;
  let dot = 0;
  let unclear = 0;
  for (const c of t) {
    const asComma = COMMA_NUMBER.test(c);
    const asDot = DOT_NUMBER.test(c);
    const at = c.lastIndexOf(',');
    const dotAt = c.lastIndexOf('.');
    // a comma cell: only the comma shape reads it, and it has a decimal comma (1-2 digits after it, or a dot/space group before it)
    if (asComma && at !== -1 && (c.length - at - 1 <= 2 || /[. ]/.test(c.slice(0, at)))) comma += 1;
    // a dot cell: only the dot shape reads it, and it has a decimal dot (1-2 digits after it, or a comma group before it)
    else if (asDot && dotAt !== -1 && (c.length - dotAt - 1 <= 2 || c.slice(0, dotAt).includes(','))) dot += 1;
    // borrowed-from: bareloop src/sheetfind.js@v0.68.0 (94765b43)
    // an unclear cell: a plain number with a mark but no signal which mark is the decimal
    else if ((asComma || asDot) && (at !== -1 || dotAt !== -1)) unclear += 1;
  }
  if (comma === 0 && dot === 0 && unclear > 0) return { style: null, values: t.map(() => null) };
  if (comma > 0 && dot > 0) return { style: null, values: t.map(() => null) };
  if (comma > 0) return { style: 'comma', values: t.map((c) => (COMMA_NUMBER.test(c) ? Number(c.replace(/[. ]/g, '').replace(',', '.')) : null)) };
  return { style: 'dot', values: t.map((c) => (DOT_NUMBER.test(c) ? Number(c.replace(/,/g, '')) : null)) };
}

/** @param {string} h @returns {string} a header as it is compared: trimmed, white space made one space, lower case */
const norm = (h) => String(h ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * @typedef {{kind: 'header', column: string}} FoundHeader the word IS a column (nothing to ask)
 * @typedef {{kind: 'ask', column: string, numbers: number, rows: number}} FoundAsk exactly one column fits: the one ask
 * @typedef {{kind: 'tie', columns: string[], rows: number}} FoundTie two or more columns fit equally: no ask
 * @typedef {{kind: 'none', rows: number}} FoundNone no column fits: no ask
 */

/**
 * Where a job word lands in a sheet's columns.
 * @param {string} csvText the sheet's text @param {string} word the job's word
 * @returns {FoundHeader|FoundAsk|FoundTie|FoundNone}
 */
export function findColumn(csvText, word) {
  const { header, rows } = parseCsv(csvText);
  const hit = header.find((h) => norm(h) === norm(word) && norm(h) !== '') ?? header.find((h) => norm(h) !== '' && wordForms(word).includes(norm(h)));
  if (hit !== undefined) return { kind: 'header', column: hit };
  const n = rows.length;
  // M28 item 6, borrowed-from: bareloop src/sheetfind.js@v0.70.0. Each column's non-blank cells, in one pass over the cells there are (never columns times rows: a row may be far shorter than the header). A blank cell is
  // never a number and never a sign of a decimal mark (`columnNumbers`), so these cells read the same; a column with too few of them cannot fit and is not read
  /** @type {Map<string, string[]>} */
  const filled = new Map();
  for (const r of rows) {
    for (const [name, cell] of Object.entries(r.byName)) {
      if (cell.trim() === '') continue;
      const cells = filled.get(name);
      if (cells === undefined) filled.set(name, [cell]); else cells.push(cell);
    }
  }
  const fits = (/** @type {number} */ count) => n > 0 && count / n >= FIT_RATIO;
  const fit = header.flatMap((h) => {
    const cells = filled.get(h) ?? [];
    if (!fits(cells.length)) return [];
    const count = columnNumbers(cells).values.filter((v) => v !== null).length;
    return fits(count) ? [{ h, n: count }] : [];
  });
  if (fit.length === 0) return { kind: 'none', rows: n };
  const best = Math.max(...fit.map((c) => c.n));
  const top = fit.filter((c) => c.n === best);
  if (top.length > 1) return { kind: 'tie', columns: top.map((c) => c.h), rows: n };
  return { kind: 'ask', column: top[0].h, numbers: top[0].n, rows: n };
}

/**
 * The question, as signed (item 7's example, then am8 item 1's answer words):
 * `no column 'Price'; 'Amount' has numbers in 40 of 40 rows. Use it? Answer "agree", or type your own words (your answer becomes the agent's check on line N).`
 * @param {string} word @param {FoundAsk} found @param {number} line @returns {string}
 */
export const columnQuestion = (word, found, line, tied = false) => columnQuestionOf(word, found.column, found.numbers, found.rows, line, tied);

// borrowed-from: bareloop src/sheetfind.js@v0.60.0 (columnTieQuestion; the tail is fwd's signed M17 am9 item 1, a closed question: no `Answer "agree"`)

/** @param {number} line @param {boolean} [tied] the question is about one of the person's `~` rules (M17 ruling 1: the answer replaces that rule; the words are the page asks' own) @returns {string} the answer words the column question ends with (M10 am29: the panel cuts exactly this) */
export { columnTail, columnTieQuestion };
