// borrowed-from: bareloop src/pagedropwords.js@b56f177
// IDEA A CORE (docs/product/ITEM33-BUILD.md "Addendum 2026-10-18 — Idea A core: build spec", sections 4.6 and 7): NO SILENT DROP. The ONE place
// that writes the sentence for a word, fact or rule that a page rule dropped. The plan card, the Job tab, the confirm card and the drafter's
// block all read these words; no other file writes a drop reason (a test greps for it). Plain words, written by CODE from the drop's reason
// code, never a raw code and never model-written. `<label>` is the page's own word.

/** @typedef {import('./pagerules.js').Dropped} Dropped */

// borrowed-from: bareloop src/pagedropwords.js@v0.56.0 (3383cce) (the four reasons the block's drops carry, and the sign-twice sentence by `d.other`; FACT_LANGS lives with the facts in src/citedcheck.js)
import { FACT_LANGS } from './citedcheck.js';
import { REASON } from './reasons.js';
import {
  dropNotOnPageText, dropNoValueText, dropReadsNoAmountText, dropN2Text, dropR1Text, dropSignTwiceText, dropSignTwiceFirstText, dropR1lText, DROP_S1_NAME, dropS1Text, dropS1TwiceText, dropNoLabelText,
  dropLimitCurrencyText, dropLimitUnitText, dropUnitTooLongText, DROP_READS_NO_RESULT, dropReadsNoTimeText, dropLangNotOnPageText, DROP_DECIMAL_NOT_ON_PAGE, dropPhraseNoResultText,
  dropNoColumnText, dropNoFitText, dropColumnTieText, dropWordNotYoursText, DROP_COLUMN_DECLINED, dropNoHeadingText, dropBadShapeText, dropLeftOutText, notCheckedLineText,
} from './refusalwords.js';

/** the two ways a sign listed twice can be used once (v0.56.0 spells the sentence from `d.other`; no other -> "currency", the sentence fwd has always written) */
const SIGN_TWICE_AS = ['currency', 'unit'];

/** reason code -> the plain sentence (`d.word` = the page's word, `d.fact` = the fact's name, `d.other` = what it was compared to) */
const WORDS = /** @type {Record<string, (d: Dropped) => string>} */ ({
  'not-on-page': (d) => dropNotOnPageText(d.word),
  'no-value': (d) => dropNoValueText(d.word),
  'reads-no-amount': (d) => dropReadsNoAmountText(d.word),
  'n2': (d) => dropN2Text(d.word),
  'r1': (d) => dropR1Text(d.word, d.other),
  'sign-twice': (d) => dropSignTwiceText(d.word, SIGN_TWICE_AS.find((kind) => kind === d.other) ?? 'currency'),
  'r1l': (d) => d.word === d.other
    ? dropSignTwiceFirstText(d.word)
    : dropR1lText(d.word, d.other),
  's1-name': () => DROP_S1_NAME,
  's1': (d) => dropS1Text(d.fact, d.other),
  's1-twice': (d) => dropS1TwiceText(d.fact),
  'no-label': (d) => dropNoLabelText(d.fact),
  'limit-currency': (d) => dropLimitCurrencyText(d.word),
  'limit-unit': (d) => dropLimitUnitText(d.word),
  'unit-too-long': (d) => dropUnitTooLongText(d.word),
  'reads-no-result': () => DROP_READS_NO_RESULT,
  'reads-no-time': (d) => dropReadsNoTimeText(d.other),
  'lang-not-on-page': (d) => dropLangNotOnPageText(FACT_LANGS[/** @type {keyof typeof FACT_LANGS} */ (d.other ?? '')] ?? d.other),
  'decimal-not-on-page': () => DROP_DECIMAL_NOT_ON_PAGE,
  // borrowed-from: bareloop src/pagedropwords.js@c550dc8 (the phrase dry read's sentence)
  'phrase-no-result': (d) => dropPhraseNoResultText(d.other),
  'person-left': () => REASON.left,
  // M10 piece 5 (item 7, am8 item 1): the signed Not-checked reasons for a job word that is not a column. `fact` = the job's word.
  'no-column': (d) => dropNoColumnText(d.fact),
  'no-fit': (d) => dropNoFitText(d.fact),
  'column-tie': (d) => dropColumnTieText(d.fact),
  // M10 piece 5 (live walk 2026-10-21): the sheet look named a word that is none of the person's own; it is not used (words not signed)
  'word-not-yours': (d) => dropWordNotYoursText(d.fact),
  'column-declined': () => DROP_COLUMN_DECLINED,
  // M10 piece 5 (am8 item 3): a job word that is not a .docx heading is Not checked, nothing is asked (the analogue of a missing column; words not signed)
  'no-heading': (d) => dropNoHeadingText(d.fact),
  'bad-shape': (d) => dropBadShapeText(d.fact),
});

/**
 * M10 am2 item 3: the plan card row for a `~` rule the person chose to leave Not checked ("drop it"), word for word:
 * `not checked · "<rule>" — You chose to leave it Not checked.` (the rule as the person wrote it; the sentence is REASON.left, the one table's: src/checkblock.js).
 * @param {string} rule @returns {string}
 */
export const leftRuleLine = (rule) => notCheckedLineText(rule, WORDS['person-left'](/** @type {Dropped} */ ({})));

/** @param {Dropped} d @returns {string} the plain sentence for one drop */
export function dropSentence(d) {
  const f = WORDS[d.reason];
  return f ? f(d) : dropLeftOutText(d.word ?? d.fact);
}

// borrowed-from: bareloop src/refusalwords.js@v0.66.0 (57c735ad) (dropRows, lookWhyOf, dropLine: a whole-fact drop is one row with its ONE reason; the words it lost are a row of notes)
/**
 * The rows of a fact that lost something. A fact's WHOLE-fact drop is one row with its ONE reason (`full`); the words it lost are the notes of a row of their own (`full: false`),
 * never part of that reason (a reason glued from every note ended '"X" would read the same value as "X"').
 * @param {Dropped[]|undefined|null} dropped
 * @returns {{line: number, rule?: number, fact: string, full: boolean, sentences: string[]}[]}
 */
export function dropRows(dropped) {
  /** @type {Map<string, {line: number, rule?: number, fact: string, full: boolean, sentences: string[]}>} */
  const rows = new Map();
  for (const d of Array.isArray(dropped) ? dropped : []) {
    const full = d.word === undefined;
    const key = `${d.line}\u0000${d.rule ?? ''}\u0000${d.fact}\u0000${full}`;
    let row = rows.get(key);
    if (!row) { row = { line: d.line, ...(d.rule === undefined ? {} : { rule: d.rule }), fact: d.fact, full, sentences: [] }; rows.set(key, row); }
    const sentence = dropSentence(d);
    if (!row.sentences.includes(sentence)) row.sentences.push(sentence);
  }
  return [...rows.values()];
}

// borrowed-from: bareloop src/refusalwords.js@v0.66.0 (57c735ad) (lookWhyOf)
/**
 * THE one owner of a row's reason (a Not-checked row's "why", the drafter's NOT CHECKED line, the card's line): a whole-fact row says ONE sentence, its first (the fact's own reason).
 * A row of word notes says them as they are. Nothing else joins drop sentences.
 * @param {{full: boolean, sentences: string[]}} row @returns {string}
 */
export const lookWhyOf = (row) => (row.full ? String(row.sentences[0] ?? '') : row.sentences.join(' '));

/**
 * A row as one Not-checked line, in the person's own words: `line N: "<the ~ rule as written, or the fact's name>" — <its reason>`.
 * @param {{line: number, rule?: number, fact: string, full: boolean, sentences: string[]}} row @param {any[]|null|undefined} jobLines @param {(l: any) => string[]} rulesOf
 * @returns {string}
 */
export function dropLine(row, jobLines, rulesOf) {
  const jl = (jobLines ?? []).find((/** @type {any} */ l) => l && l.n === row.line);
  const rule = row.rule === undefined || !jl ? undefined : rulesOf(jl)[row.rule - 1];
  return `line ${row.line}: "${rule ?? row.fact}" — ${lookWhyOf(row)}`;
}

// HOW THE PAGE WAS READ (M10 am11). // borrowed-from: bareloop src/pagedropwords.js@2d22c0f (isReadNote, splitReadNotes) and @e818c3f (the s1 note with a signed other fact)
// A drop of ONE WORD whose fact is still checked is a NOTE about the form code did not use, not something left unchecked; a drop of a whole fact
// stays under Not checked. Classified from the line's own words, so it holds for a signed record already on disk. bareloop builds a regular expression from the
// WORDS table; src/ builds none dynamically (test/signed-text.test.js), so the same sentence shapes are matched as literal pieces here: each template is
// the WORDS sentence written once with placeholders, cut at the placeholders; a placeholder reads up to the next `"` (at least one character).
// borrowed-from: bareloop src/refusalwords.js@v0.66.0 (WORD_REASONS, line 2711: 'reads-no-amount' is the third entry)
const WORD_REASONS = ['not-on-page', 'no-value', 'reads-no-amount', 'n2', 'r1', 'sign-twice', 'r1l', 'limit-currency', 'limit-unit', 'unit-too-long'];
const MARK = '\u0001';
/** @param {string} reason @param {boolean} [same] r1l has two sentences: a word listed twice (word = other) and a second way to write the price @returns {{lits: string[], gaps: string[]}} */
function templateOf(reason, same = false) {
  const s = WORDS[reason](/** @type {any} */ ({ word: `${MARK}w${MARK}`, other: same ? `${MARK}w${MARK}` : `${MARK}o${MARK}`, fact: `${MARK}f${MARK}`, reason, line: 0 }));
  const parts = s.split(MARK); // lit, name, lit, name, ... : the odd pieces are the placeholders' names
  return { lits: parts.filter((_, i) => i % 2 === 0), gaps: parts.filter((_, i) => i % 2 === 1) };
}
const WORD_TEMPLATES = [...WORD_REASONS.flatMap((r) => (r === 'r1l' ? [templateOf(r, true), templateOf(r, false)] : [templateOf(r)]))];
const S1_TEMPLATE = templateOf('s1');
const S1_TWICE_TEMPLATE = templateOf('s1-twice');

/**
 * Read ONE sentence of `template` at `at` in `text`. Returns where it ended and what each placeholder read, or null.
 * @param {string} text @param {number} at @param {{lits: string[], gaps: string[]}} template @returns {{end: number, got: Record<string, string>}|null}
 */
function readSentence(text, at, template) {
  /** @type {Record<string, string>} */
  const got = {};
  let pos = at;
  for (let i = 0; i < template.lits.length; i += 1) {
    if (!text.startsWith(template.lits[i], pos)) return null;
    pos += template.lits[i].length;
    if (i < template.gaps.length) {
      const stop = text.indexOf('"', pos);
      if (stop <= pos) return null;
      got[template.gaps[i]] = text.slice(pos, stop);
      pos = stop;
    }
  }
  return { end: pos, got };
}

/**
 * `text` as a run of sentences, each one a word note (or an s1 note whose OTHER fact is signed): true when every sentence is one, and there is at least one.
 * @param {string} text @param {Set<string>} signed @returns {boolean}
 */
function allReadNotes(text, signed) {
  let pos = 0;
  let found = 0;
  while (pos < text.length) {
    let next = null;
    for (const t of WORD_TEMPLATES) { next = readSentence(text, pos, t); if (next) break; }
    if (!next) {
      const s1 = readSentence(text, pos, S1_TEMPLATE);
      if (s1 && signed.has(s1.got.o)) next = s1; // borrowed-from: bareloop e818c3f - an S1 copy of a SIGNED fact is a note; the other fact unsigned stays Not checked
      if (!next) { const twice = readSentence(text, pos, S1_TWICE_TEMPLATE); if (twice && signed.has(twice.got.f)) next = twice; }
    }
    if (!next) return false;
    found += 1;
    pos = next.end;
    if (pos < text.length) { if (text[pos] !== ' ') return false; pos += 1; }
  }
  return found > 0;
}

/**
 * @param {string} text one Not-checked line @param {string[]|null|undefined} [signed] the names of the facts the plan signs (none given: an s1 sentence stays Not checked)
 * @returns {boolean} true when the line only says which written forms of a still-checked fact were not used
 */
export function isReadNote(text, signed) {
  const s = String(text);
  if (!s.startsWith('line ')) return false;
  let i = 5;
  while (i < s.length && s[i] >= '0' && s[i] <= '9') i += 1;
  if (i === 5 || !s.startsWith(': "', i)) return false;
  const close = s.indexOf('"', i + 3); // the rule or fact name carries no quote
  if (close < 0 || !s.startsWith(' \u2014 ', close + 1)) return false;
  return allReadNotes(s.slice(close + 4), new Set(Array.isArray(signed) ? signed : []));
}

/** @param {string[]|null|undefined} items @param {string[]|null|undefined} [signed] names of the signed facts (see isReadNote)
 * @returns {{notChecked: string[], readNotes: string[]}} the lines split: what is left unchecked, and how the page was read */
export function splitReadNotes(items, signed) {
  const all = Array.isArray(items) ? items : [];
  return { notChecked: all.filter((t) => !isReadNote(t, signed)), readNotes: all.filter((t) => isReadNote(t, signed)) };
}

/** The names of the facts a signed declaration checks (every cited fact of every step). Pure. @param {any} declaration @returns {string[]} */
export function signedFactNames(declaration) {
  const steps = Array.isArray(declaration?.steps) ? declaration.steps : [];
  return steps.flatMap((/** @type {any} */ st) => (Array.isArray(st?.close?.cited?.facts) ? st.close.cited.facts : [])
    .map((/** @type {any} */ f) => f?.name).filter((/** @type {any} */ n) => typeof n === 'string'));
}
