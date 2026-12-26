// M6a — input facts, read mechanically at $0 (no model scout).
//
// One entry per signed FILE source: `inputFacts[role]` is what the
// declaration carries (the file's headings — markdown `#` lines, or a .docx's
// Title/Heading1..n paragraphs), `info` is the drafter's prompt text. A source
// that cannot be read, or is empty, is a named red — never a silent [].
//
// Throws away: everything but heading text (body, order beyond headings,
// heading level, inline formatting). A .docx with no styled headings gives [].
// Ported from poc/m6a/schema.mjs readInputFacts@867c25b; the docx side now
// lists headings (the POC had [] for docx).

import { wordCount } from './wordcount.js';
import { plural } from './plural.js';
import { readFileSync } from 'node:fs';
import { readDocxText, readDocxHeadings } from './docx.js';
import { isCellsPath } from './closers.js';
import { parseCsv } from './csv.js';
import { decodeInputBytes } from './inside.js';
import { inputPageNotFetchedText, inputNotReadText, inputEmptyText } from './refusalwords.js';

/** THE one read of a person's signed input file (a business source, not a book): the draft's look here, and the doors' question about a sheet's last row (src/lastrow.js). Throws as the read does. @param {string} path */
export const readInputBytes = (path) => readFileSync(path);

/**
 * @param {Array<{kind?:string, role:string, path:string}>} sources arbiter.sources
 * @param {{pages?: Record<string, {text: string}>, sheetText?: (role: string, bytes: Buffer) => string|null, read?: Record<string, string>}} [o] `pages` (M10 item 1): the drafting copy of each web page input, role -> its frozen text, fetched by the caller. A page
 *   source with no copy here is a named red (never skipped); it adds no heading facts (a page has none), only its line for the drafter and the Chat card.
 * `list` (M4d am10) is one `{role, detail}` per readable input for the Chat card's list (a CSV: its columns; text: its headings); never hashed.
 * `sheets` (M10 piece 5): role -> the text of each CSV input, for the sheet-word look (the same read, not a second one).
 * `sheetText` (M28 items 1-2): the caller's own text of a sheet from its bytes, or null for the file as it is (src/drafter.js hands in `lastRowText`, src/lastrow.js: the person's answer about the last row); every later look reads that text. `read`: sheet texts an earlier call of this draft already made, used as they are, so a file
 * edited between two looks of one draft never gives two answers.
 * `docs` (M10 piece 5, item 2): role -> the text of each document input (.docx paragraphs, .md / .txt as is), the drafting copy a cited fact part's words are proved on.
 * @returns {{ok:boolean, inputFacts:Record<string,string[]>, info:string[], list:Array<{role:string, detail:string}>, reds:string[], sheets:Record<string,string>, docs:Record<string,string>}}
 */
export function readInputFacts(sources, { pages = {}, sheetText, read = {} } = {}) {
  /** @type {Record<string,string[]>} */
  const inputFacts = {};
  /** @type {Record<string,string>} */
  const sheets = {};
  /** @type {Record<string,string>} */
  const docs = {};
  const info = [];
  const list = [];
  const headingsDetail = (n) => `${plural(n, 'heading', 'headings')}`;
  const reds = [];
  for (const s of sources ?? []) {
    if (s.kind === 'page') {
      const page = pages[s.role];
      if (!page) { reds.push(inputPageNotFetchedText(s.role)); continue; }
      list.push({ role: s.role, detail: `a web page, ${page.text.length} characters` });
      info.push(`- ${s.role}: a web page (${s.path}), saved at drafting, ${page.text.length} characters`);
      continue;
    }
    if (s.kind !== 'file') continue;
    if (String(s.path).toLowerCase().endsWith('.docx')) {
      const r = readDocxText(s.path);
      if (!r.ok) { reds.push(`input "${s.role}": ${r.red}`); continue; }
      const h = readDocxHeadings(s.path);
      if (!h.ok) { reds.push(`input "${s.role}": ${h.red}`); continue; }
      const words = wordCount(r.text);
      inputFacts[s.role] = h.headings;
      docs[s.role] = r.text;
      list.push({ role: s.role, detail: headingsDetail(h.headings.length) });
      info.push(`- ${s.role}: a .docx file, ${r.paragraphs} paragraphs, ~${words} words, headings: ${h.headings.join(', ') || '(none)'} (read it with "readDocx")`);
    } else {
      let raw;
      try {
        if (Object.hasOwn(read, s.role)) raw = read[s.role];
        else {
          const buf = readInputBytes(s.path);
          raw = (isCellsPath(s.path) ? sheetText?.(s.role, buf) : null) ?? decodeInputBytes(buf);
        }
      } catch (e) { reds.push(inputNotReadText(s.role, e.message)); continue; }
      if (raw.trim() === '') { reds.push(inputEmptyText(s.role, s.path)); continue; }
      const headings = raw.split(/\r?\n/).filter((l) => /^#{1,6}\s+\S/.test(l)).map((l) => l.replace(/^#{1,6}\s*/, '').trim());
      inputFacts[s.role] = headings;
      if (isCellsPath(s.path)) sheets[s.role] = raw; else docs[s.role] = raw;
      list.push({ role: s.role, detail: isCellsPath(s.path) ? `${parseCsv(raw).header.length} columns` : headingsDetail(headings.length) });
      info.push(isCellsPath(s.path)
        ? `- ${s.role}: a CSV file with cells (a step reads it by listing "${s.role}" in its reads; or with "read")`
        : `- ${s.role}: a text/markdown file, ~${wordCount(raw)} words, headings: ${headings.join(', ') || '(none)'} (read it with "read")`);
    }
  }
  return { ok: reds.length === 0, inputFacts, info, list, reds, sheets, docs };
}
