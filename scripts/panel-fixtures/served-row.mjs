// M21 am9a item 1: a run row as the SERVER hands it to the page. The page keeps no table for a sign, word or colour, so a test that draws a run row from a hand-made fixture
// gives it the fields the server's own owners add (`tone` from the one tone table in src/books.js, `durationText` from src/timewords.js, `line` `goal met` from src/panel/data.js).
// A key the fixture sets itself is kept as it is.
import { toneOf } from '../../src/books.js';
import { durationText } from '../../src/timewords.js';
import { goalMet, draftSignWord } from '../../src/panel/data.js';

/** @param {any} row a run row with `glyph`, `word`, `line`, `wallMs` @returns {any} the row with what the server adds */
export function served(row) {
  const parts = goalMet(row.glyph, { word: row.word ?? null, line: row.line ?? null });
  return {
    tone: toneOf('glyph', row.glyph),
    durationText: typeof row.wallMs === 'number' ? durationText(row.wallMs) : null,
    ...row,
    line: parts.line,
  };
}

/** @param {any} d a draft summary fixture (`present`, `ended`, `timeMs`, ...) @returns {any} the summary as the server hands it: `sign`, `word`, `tone` by the server's one rule, and `durationText` */
export function servedDraft(d) {
  return {
    ...(typeof d.timeMs === 'number' ? { durationText: durationText(d.timeMs) } : {}),
    ...draftSignWord(d.present === true, d.ended),
    ...d,
  };
}
