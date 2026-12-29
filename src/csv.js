import { ROWS_NAMED } from './refusalwords.js';

// borrowed-from: fwdloop poc/m0/csv.mjs@76a3607 (the first reader; M10b item 2 rewrote it to RFC 4180 quoting). Tiny CSV
// parser (dependency hierarchy: stdlib/vanilla first). The addressable
// -cells contract (`parseCellRef`/`colLetter`) is fwdloop's own citation
// grammar (F13, ruled 2026-09-09 — not a baresuite primitive), so it lives
// with the reader that produces those addresses.

/** Column letter for a 0-based column index: 0 -> 'A', 1 -> 'B', ... */
export function colLetter(i) {
  let n = i + 1;
  let s = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Column index (0-based) for a column letter: 'A' -> 0, 'B' -> 1, ... */
export function colIndex(letter) {
  let n = 0;
  for (const ch of letter) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Parse a cell ref like "E2" into { col: 'E', row: 2 }. */
export function parseCellRef(cell) {
  const m = /^([A-Z]+)(\d+)$/.exec(cell);
  if (!m) throw new Error(`bad cell ref "${cell}"`);
  return { col: m[1], row: Number(m[2]) };
}

// borrowed-from: bareloop src/csv.js@v0.67.1 (f87fc10a) (M24 piece B: 2b1d4f66, separatorOf and the one `sep` condition in records; the rest of this file is fwd's own)
/**
 * The separator of a sheet, read once from its FIRST record (the header line): `;` when it has more `;` than `,` outside quotes, else `,` (European Excel/LibreOffice
 * exports write `;` because `,` is their decimal mark). The one owner: `records` calls it, no caller passes a separator. A header with neither stays `,`.
 * @param {string} text with its byte-order mark already dropped @returns {',' | ';'}
 */
function separatorOf(text) {
  let semi = 0;
  let comma = 0;
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes) {
      if (ch === '\n') break;
      if (ch === ';') semi += 1; else if (ch === ',') comma += 1;
    }
  }
  return semi > comma ? ';' : ',';
}

/**
 * Split CSV text into records (RFC 4180): a cell may be quoted ("1,200.50" is one cell, "" inside quotes is one quote, a separator or a line break inside quotes
 * stays in the cell); LF and CRLF both end a record. Each record carries `line`, the 1-based line of the text it starts on, so a line break inside a quoted
 * cell still counts. A leading byte-order mark is dropped. A blank line (nothing, not even quotes) is no record, but its line is counted. A quote inside an unquoted cell is just a character.
 * @param {string} text @returns {{line: number, endLine: number, fields: string[]}[]}
 */
function records(text) {
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // Excel "CSV UTF-8" starts with a byte-order mark; it is not part of the first cell (the one place it is dropped)
  /** @type {{line: number, endLine: number, fields: string[]}[]} */
  const out = [];
  const sep = separatorOf(text);
  let line = 1;
  let startLine = 1;
  /** @type {string[]} */ let fields = [];
  let cell = '';
  let inQuotes = false;
  let quoted = false; // the current record used a quote: an empty cell then is a real cell, not a blank line
  const endCell = () => { fields.push(cell); cell = ''; };
  const endRecord = () => {
    endCell();
    if (!(fields.length === 1 && fields[0] === '' && !quoted)) out.push({ line: startLine, endLine: line, fields });
    fields = [];
    quoted = false;
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 1; } else inQuotes = false;
      } else {
        if (ch === '\n') line += 1;
        cell += ch;
      }
    } else if (ch === '"' && cell === '') { inQuotes = true; quoted = true; }
    else if (ch === sep) endCell();
    else if (ch === '\n' || (ch === '\r' && text[i + 1] === '\n')) {
      if (ch === '\r') i += 1;
      endRecord();
      line += 1;
      startLine = line;
    } else cell += ch;
  }
  if (cell !== '' || fields.length > 0 || quoted) endRecord();
  return out;
}

/**
 * Parse CSV text into { header, rows } (RFC 4180 quoting, see `records`).
 * `rows[i]` is `{ rowNumber, cells: { A: '...', B: '...' }, byName: { Customer: '...' }, raw: ['...', '...'] }` (`raw` is the row's cells exactly as the file has them: no padding, nothing cut)
 * where `rowNumber` is the real sheet line the row starts on (header is row 1; a blank line is skipped but still counted, so it never shifts the rows below).
 * M28 item 6: `cells` and `byName` have a key only for a cell the row HAS (read a missing one as ''), so a row costs its own cells and never the header's width; a repeated header name is its LAST column.
 */
export function parseCsv(text) {
  const recs = records(text);
  if (recs.length === 0) return { header: [], rows: [] };
  const header = recs[0].fields;
  // borrowed-from: bareloop src/csv.js@v0.70.0 (lastAt and the row's own cells only; `cells` by letter is fwd's own)
  const lastAt = new Map(header.map((name, col) => [name, col]));
  const rows = [];
  for (let i = 1; i < recs.length; i += 1) {
    const fields = recs[i].fields;
    const blankBefore = recs[i].line - recs[i - 1].endLine - 1; // real blank lines right before this row (a quoted cell's own line breaks are not blank lines)
    const cells = {};
    const byName = Object.create(null); // no prototype: a row with no "constructor" cell reads as missing, not as Object's own
    for (let col = 0; col < Math.min(fields.length, header.length); col += 1) {
      cells[colLetter(col)] = fields[col];
      if (lastAt.get(header[col]) === col) byName[header[col]] = fields[col];
    }
    rows.push({ rowNumber: recs[i].line, blankBefore, cells, byName, raw: [...fields] });
  }
  return { header, rows };
}

/**
 * A CSV's rows as a model is handed them: `parseCsv`'s, without `blankBefore` (`sheetTable`'s own bookkeeping; it means nothing to a model and only adds text).
 * The one owner for both doors: the `addressCells` tool and a step's own read of a frozen CSV.
 * @param {string} text
 */
export function readableSheet(text) {
  const { header, rows } = parseCsv(text);
  return { header, rows: rows.map(({ blankBefore: _blankBefore, ...row }) => row) };
}

/**
 * A parsed sheet as bareguard's table shape: `{ header: string[], rows: [{ rowNumber, cells: string[] }] }`. Each row's cells are the row exactly as the file
 * has it (`raw`): a short or a long row is NOT padded or cut here, so bareguard itself stops it (`tableSha` gives null for a ragged row, and the table is
 * refused). The header strings are exactly as the file has them. The one writer of this shape (M10b item 2).
 * @param {{header: string[], rows: {rowNumber: number, blankBefore: number, raw: string[]}[]}} sheet from `parseCsv`
 * @returns {{header: string[], rows: {rowNumber: number, cells: string[]}[], blankRowsLeftOut?: number}}
 */
export function sheetTable(sheet) {
  // M25 am1e item 3: `parseCsv` skips a blank line (its `rowNumber` keeps the real line, and `blankBefore` counts the real blank lines right before the row; a quoted cell's own line breaks are not blank lines). Code's own `no empty rows` check must see it: each skipped line that
  // has a data row after it becomes an all-blank row at its own number (none after the last row); no other row's `rowNumber` changes. The ONE builder of the table bareguard reads (draft time and run time); the AI's read tools use `parseCsv` as before.
  // M28 item 6 (borrowed-from: bareloop src/csv.js@v0.70.0, sheetTable): only the sheet's first `ROWS_NAMED` blank lines become rows (a blank line is one byte, a row of a wide sheet is not); the rest are counted in
  // `blankRowsLeftOut`, absent when there are none. Any empty row refuses a sheet, so a table with rows left out is only ever read to say so, and the rows it names are still the sheet's first empty rows.
  /** @type {{rowNumber: number, cells: string[]}[]} */
  const rows = [];
  let room = ROWS_NAMED;
  let leftOut = 0;
  for (const r of sheet.rows) {
    const made = Math.min(r.blankBefore, room);
    room -= made;
    leftOut += r.blankBefore - made;
    const first = r.rowNumber - r.blankBefore;
    for (let n = first; n < first + made; n += 1) rows.push({ rowNumber: n, cells: sheet.header.map(() => '') });
    rows.push({ rowNumber: r.rowNumber, cells: [...r.raw] });
  }
  return { header: [...sheet.header], rows, ...(leftOut > 0 ? { blankRowsLeftOut: leftOut } : {}) };
}
