// borrowed-from: bareloop src/checkpick.js@v0.57.0 (c18df406)
// borrowed-from: bareloop src/checkpick.js@v0.67.0 (ee2bf367) (M23 piece G: 73eff9ba, jobLineCount and what it reads, the one owner of what count a job line says; copied as the tag has it)
// borrowed-from: bareloop src/checkpick.js@v0.67.0 (ee2bf367) (M23 piece A: ffe87081 ab96edef abf94a95 cb491bb8 60804e47 e6d9bc14, WORD_DIRECTION through wordBoundNumbers, wordsRead/wordsSaid, the wrong-way drop in keepOrDrop; fwd keeps its global MORE_THAN / FEWER_THAN list regexes (hasBound/firstBound) and the tag's `OVER` is gone with the tag's)
// borrowed-from: bareloop src/checkpick.js@v0.67.1 (f87fc10a) (M24 piece A: ce5391a7 523fe238 ac3389a3, the WORD_DIRECTION rows as the tag has them: above, no / not shorter than, shorter than, not above, no / not longer than, or longer)
// fwd changed (M20 am8 item 2): guardrailItemCount keeps fwd's lookbehind (a number right after $ € £ . , is not an item count), and these readers are the one copy fwd's src/declaration.js re-exports.
// first ported from: bareloop src/checkpick.js@v0.56.0 (3383cce) (isCountable, keepOrDrop, countCheck, partOfPick, sameRuleWords and what they call; HOW_TO_ANSWER and CANT_CHECK_WORDS are fwd's own, src/checkpick.js, the same words)
// This file is bareloop's checkpick.js. fwd's src/checkpick.js (the M10 am16 pick path) calls THESE keepOrDrop and countCheck (M20 am8 item 3: its own two are gone), as does the check block.
// The pick vocabulary and its keep-or-drop: a suggested check is kept only if its rule is on bareguard's list and offered here, it carries only that rule's own fields, and every
// number is one the person's rule names.
import { rubricVocabulary } from 'bareguard';
import { plainWords, OFFERED } from './checkwords.js';
import {
  PICK_UNREADABLE, ruleUnknownText, ruleNotOfferedText, pickNotTakenText, pickNotWholeText, pickNumberNotNamedText, pickWrongWayText, pickNotWordsText, pickWordsNotInText, pickTokenNotInText, pickSectionCountText,
} from './refusalwords.js';

export { plainWords };

const VOCAB = /** @type {Record<string, {description: string, fields: Record<string, {type: string, required?: boolean}>}>} */ (rubricVocabulary.rules);

/** fields code sets, or that never decide: never offered, never kept */
const IGNORED = new Set(['id', 'field', 'text', 'strict']);

const NUM_FIELDS = ['value', 'size', 'wordsPerSection'];

const WORD_FIELDS = ['names', 'phrases'];

// ---- the guardrail readers: THE one copy (M20 am8 item 2; src/declaration.js re-exports them) ------------------------------------------------------------------------------
const readNumber = (/** @type {string} */ t) => Number(t.replace(/,/g, ''));

/** every whole-output word number in a guardrail ("under 600 words" -> [600]); a "<n> words each" / "per section" size is never listed here @param {unknown} g @returns {number[]} */
export function guardrailWordNumbers(g) {
  if (typeof g !== 'string') return [];
  return [...g.matchAll(/(?<![\d,])(\d{1,3}(?:,\d{3})+|\d+)\s*words?\b(?!\s*(?:each|per\s+section)\b)/gi)].map((m) => readNumber(m[1]));
}

/** every standalone number in a guardrail's own text (digits not joined to letters) @param {unknown} g @returns {number[]} */
export function guardrailStandaloneNumbers(g) {
  if (typeof g !== 'string') return [];
  return [...g.matchAll(/(?<![A-Za-z0-9_.,])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(?![A-Za-z0-9_])/g)].map((m) => Number(m[1].replace(/,/g, '')));
}

/** the "<n> words each" / "<n> words per section" size, or null @param {unknown} g @returns {number|null} */
export function guardrailWordsPerSection(g) {
  const m = typeof g === 'string' ? /(?<![\d,])(\d{1,3}(?:,\d{3})+|\d+)(?:\s*words?|ish(?:\s+words?)?)\s+(?:each|per\s+section)\b/i.exec(g) : null;
  return m ? readNumber(m[1]) : null;
}

const NUMBER_WORDS = /** @type {Record<string, number>} */ ({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 });

/** the first "<N> sections" in a guardrail (digits, or one..ten), or null @param {unknown} g @returns {number|null} */
export function guardrailSectionCount(g) {
  const m = typeof g === 'string' ? /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:\w+\s+)?sections?\b/i.exec(g) : null;
  if (!m) return null;
  return /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()];
}

/** the first "<N> bullets / list items / items / lines / points" in a guardrail (digits, or one..ten; not a price like "$5 per item" or a decimal), or null @param {unknown} g @returns {number|null} */
export function guardrailItemCount(g) {
  const m = typeof g === 'string' ? /(?<![$€£\d.,])\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:\w+\s+)?(?:bullets?|bullet\s+points?|list\s+items?|items?|lines?|points?)\b/i.exec(g) : null;
  if (!m) return null;
  return /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()];
}

/** a list-bound word the guardrail uses: the count it names, or the one it stands for ("more than 3" = at least 4, "fewer than 3" = at most 2). The bound words are global: read them only through hasBound / firstBound, never .test or .exec (a global regex keeps lastIndex between calls) */
const MORE_THAN = /(?<!\b(?:no|not)\s)\bmore\s+than\s+(\d+)\b/gi;

const FEWER_THAN = /(?<!\b(?:no|not)\s)\b(?:(?:fewer|less)\s+than|under|below)\s+(\d+)\b/gi;

/** does `text` use the bound word `re` at all? search ignores and restores lastIndex @param {RegExp} re @param {string} text */
const hasBound = (re, text) => String(text).search(re) >= 0;
/** the first match of the bound word `re` in `text`, or undefined; matchAll works on a copy, so lastIndex stays 0 @param {RegExp} re @param {string} text */
const firstBound = (re, text) => String(text).matchAll(re).next().value;

/** the ONE table of words-direction phrases, each a row [side, rule, offset from N, phrases as word arrays]: a phrase right BEFORE "N words" ("under N words") or right AFTER it ("N words minimum"). Longer phrases come in earlier rows than the shorter ones they end with ("no more than" before "more than") */
/** @type {['before'|'after', 'maxWords'|'minWords', number, string[][]][]} */
const WORD_DIRECTION = [
  ['before', 'maxWords', 0, [['no', 'more', 'than'], ['not', 'more', 'than'], ['not', 'over'], ['not', 'above'], ['not', 'longer', 'than'], ['no', 'longer', 'than'], ['at', 'most'], ['up', 'to'], ['max'], ['maximum'], ['maximum', 'of']]],
  ['before', 'minWords', 0, [['no', 'fewer', 'than'], ['no', 'less', 'than'], ['no', 'shorter', 'than'], ['not', 'shorter', 'than'], ['not', 'fewer', 'than'], ['not', 'less', 'than'], ['not', 'under'], ['not', 'below'], ['at', 'least'], ['min'], ['min', 'of'], ['minimum'], ['minimum', 'of']]],
  ['before', 'maxWords', -1, [['under'], ['fewer', 'than'], ['less', 'than'], ['shorter', 'than'], ['below']]],
  ['before', 'minWords', 1, [['more', 'than'], ['longer', 'than'], ['over'], ['above']]],
  ['after', 'minWords', 0, [['minimum'], ['min'], ['at', 'least'], ['or', 'more'], ['or', 'above'], ['or', 'over'], ['or', 'longer']]],
  ['after', 'maxWords', 0, [['maximum'], ['max'], ['at', 'most'], ['or', 'fewer'], ['or', 'less'], ['or', 'under']]],
];
/** an after-phrase counts only when it ENDS its clause ("100 words or more." yes, "100 words or more sources" no) */
const CLAUSE_END = /^(?:\s*$|\s*[.,;:!?)]|\s+(?:and|or|but|with|while|plus)\b)/;
/** the first WORD_DIRECTION row whose phrase sits right before (side 'before') or right after (side 'after') a words number; punctuation may sit between them ("minimum: 100 words", "100 words, minimum", "100 words (max)") @param {'before'|'after'} side @param {string} s lower-case text on that side, trimmed at the number @returns {{rule: 'maxWords'|'minWords', offset: number}|null} */
function wordDirectionOf(side, s) {
  if (side === 'before') s = s.replace(/:$/, '').trimEnd();
  else s = s.replace(/^\s*[,(;\-–—]\s*/, '');
  for (const [at, rule, offset, phrases] of WORD_DIRECTION) {
    if (at === side && phrases.some((w) => { const ph = w.join(' '); return side === 'before' ? s.endsWith(ph) && !/\w/.test(s.charAt(s.length - ph.length - 1)) : s.startsWith(ph) && CLAUSE_END.test(s.slice(ph.length)); })) return { rule, offset };
  }
  return null;
}
/** the whole-output word bound a rule's own words stand for, read from WORD_DIRECTION: the phrase right before THIS "N words" or right after it, never one said about something else in the line; the before side wins when both speak; none: at most N, with `said` false (code read no direction). The ONE reading: wordsCheck and wordsSaid both come from it @param {string} text @param {number} n @returns {{rule: 'maxWords'|'minWords', value: number, said: boolean}} */
function wordsRead(text, n) {
  const m = [...String(text).matchAll(/(?<![\d,])(\d{1,3}(?:,\d{3})+|\d+)\s*words?\b/gi)].find((x) => readNumber(x[1]) === n);
  const t = String(text);
  const found = m && (wordDirectionOf('before', t.slice(0, m.index).trimEnd().toLowerCase()) ?? wordDirectionOf('after', t.slice(m.index + m[0].length).trimStart().toLowerCase()));
  const { rule, offset } = found || { rule: 'maxWords', offset: 0 };
  return { rule, value: n + offset, said: !!found };
}
/** the check wordsRead names (no `said`: this is what goes into rows and the close) @param {string} text @param {number} n @returns {{rule: 'maxWords'|'minWords', value: number}} */
function wordsCheck(text, n) {
  const { rule, value } = wordsRead(text, n);
  return { rule, value };
}
/** true when code read this rule's words direction from a real phrase (not the "at most N" default) @param {string} text @returns {boolean} */
export function wordsSaid(text) {
  const w = guardrailWordNumbers(text);
  return w.length === 1 && wordsRead(text, w[0]).said;
}
/** the numbers a words rule may carry: only the ones the guardrail reads that WAY ("under N words" carries N-1 as maxWords and nothing as minWords; "more than / over N words" carries N+1 as minWords), the direction read by wordsCheck, the one owner @param {'maxWords'|'minWords'} rule @param {string} g @returns {number[]} */
export function wordBoundNumbers(rule, g) {
  return guardrailWordNumbers(g).map((n) => wordsCheck(g, n)).filter((c) => c.rule === rule).map((c) => c.value);
}
/** the direction of a list-items rule's wording: 'max', 'min' or null (exact / not said) @param {string} t @returns {'max'|'min'|null} */
function listDirection(t) {
  if (/\b(at\s+most|up\s+to|no\s+more\s+than|not\s+more\s+than|max(?:imum)?(?:\s+of)?)\b/i.test(t) || hasBound(FEWER_THAN, t)) return 'max';
  if (/\b(at\s+least|min(?:imum)?(?:\s+of)?|no\s+fewer\s+than|not\s+fewer\s+than)\b/i.test(t) || hasBound(MORE_THAN, t)) return 'min';
  return null;
}

/** the numbers a rule may carry: the standalone numbers of the guardrail, plus N+1 for "more than N" (min) and N-1 for "fewer than N" (max) @param {string} rule @param {string} g @returns {number[]} */
function listBoundNumbers(rule, g) {
  const named = guardrailStandaloneNumbers(g);
  if (rule === 'minListItems') { const m = firstBound(MORE_THAN, g); if (m) named.push(Number(m[1]) + 1); }
  if (rule === 'maxListItems') { const m = firstBound(FEWER_THAN, g); if (m) named.push(Number(m[1]) - 1); }
  return named;
}

/** @param {unknown} g @returns {boolean} the rule is a COUNT bareguard checks (words, list items or lines, sections): code reads it, whatever the page look said about it */
export const isCountable = (g) => guardrailWordNumbers(g).length > 0 || guardrailItemCount(g) !== null || guardrailSectionCount(g) !== null;

// ---- code's keep-or-drop (am16 (2)) ------------------------------------------------------------------------------------------------------
const norm = (/** @type {unknown} */ t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim();

/** a ~ rule's words compared case, spacing and trailing punctuation blind: the one spelling "is this the same rule?" is asked by */
export const sameRuleWords = (/** @type {unknown} */ a, /** @type {unknown} */ b) => norm(a).replace(/[.,;:!?\s]+$/, '') === norm(b).replace(/[.,;:!?\s]+$/, '');

const tokens = (/** @type {unknown} */ t) => new Set(norm(t).match(/[\p{L}\p{N}]+/gu) ?? []);

/**
 * Keep a suggestion only if its rule is on bareguard's list, it carries only that rule's own fields, every number in it is a number the guardrail names and every word in it
 * is a word of the guardrail. Anything else is dropped, with the reason. `none` is a drop with the reason `none`.
 * @param {string} guardrail @param {any} sug the model's entry for this guardrail
 * @returns {{kept: true, check: Record<string, any>}|{kept: false, why: string}}
 */
export function keepOrDrop(guardrail, sug) {
  if (sug == null || typeof sug !== 'object') return { kept: false, why: PICK_UNREADABLE };
  const { rule } = sug;
  if (rule === 'none' || rule === undefined || rule === null) return { kept: false, why: 'none' };
  if (typeof rule !== 'string' || !Object.hasOwn(VOCAB, rule)) return { kept: false, why: ruleUnknownText(rule) };
  if (!OFFERED.includes(rule)) return { kept: false, why: ruleNotOfferedText(rule) };
  const own = Object.keys(VOCAB[rule].fields).filter((k) => !IGNORED.has(k));
  for (const k of own) if (VOCAB[rule].fields[k].required && sug[k] == null) return { kept: false, why: `${rule} needs ${k}` };
  const allowed = new Set([...own, 'rule', 'line', 'guardrail']);
  for (const k of Object.keys(sug)) if (sug[k] != null && !allowed.has(k)) return { kept: false, why: pickNotTakenText(rule, k) };
  /** @type {Record<string, any>} */
  const check = { rule };
  for (const k of own) {
    const v = sug[k];
    if (v == null) continue;
    if (NUM_FIELDS.includes(k)) {
      const floor = rule === 'maxListItems' ? 0 : 1; // maxListItems 0 = no bullets (bareguard 0.35); every other count starts at 1
      if (!Number.isInteger(v) || v < floor) return { kept: false, why: pickNotWholeText(k, v, floor) };
      const named = rule === 'maxWords' || rule === 'minWords' ? wordBoundNumbers(rule, guardrail)
        : k === 'wordsPerSection' ? [guardrailWordsPerSection(guardrail)].filter((x) => x !== null)
          : listBoundNumbers(rule, guardrail);
      if (named.length === 0 && (rule === 'maxWords' || rule === 'minWords')) { // every words number reads the other way: the guardrail asks for the other check
        const asks = guardrailWordNumbers(guardrail).length > 0 ? wordsCheck(guardrail, guardrailWordNumbers(guardrail)[0]) : null;
        if (asks) return { kept: false, why: pickWrongWayText(k, v, plainWords(asks)) };
      }
      if (!named.includes(v)) return { kept: false, why: pickNumberNotNamedText(k, v, named) };
      check[k] = v;
    } else if (WORD_FIELDS.includes(k)) {
      if (!Array.isArray(v) || v.length === 0 || v.some((s) => typeof s !== 'string' || s.trim() === '')) return { kept: false, why: pickNotWordsText(k) };
      const gTok = tokens(guardrail);
      const gNorm = norm(guardrail);
      for (const s of v) {
        if (!gNorm.includes(norm(s))) return { kept: false, why: pickWordsNotInText(k, s) };
        for (const t of tokens(s)) if (!gTok.has(t)) return { kept: false, why: pickTokenNotInText(k, t) };
      }
      check[k] = v;
    }
  }
  if (rule === 'sections' || rule === 'sectionOrder' || rule === 'sectionWords') {
    const want = guardrailSectionCount(guardrail);
    if (want !== null && check.names.length !== want) return { kept: false, why: pickSectionCountText(want, check.names.length) };
  }
  return { kept: true, check };
}

/**
 * The check a counting rule's own words already ARE ("exactly 3 list items" -> listItems 3), or null. No obvious asks (hamr 2026-11-14): such a rule is settled as written, never proposed back to the person.
 * @param {string} text @returns {Record<string, any>|null}
 */
export function obviousCheck(text) {
  const c = countCheck(text);
  return c !== null && c !== undefined && sameRuleWords(text, plainWords(/** @type {any} */ (c))) ? c : null;
}

/**
 * The check CODE proposes for a count rule when the call yields none (R10, ours; fwd has no such fallback): a bullets / list-items / points count -> listItems N (exact; "at most / up to / no more than / fewer than / under / below" -> maxListItems, "at least / minimum / no fewer than / more than" -> minListItems, F315), a lines count ->
 * maxLines N, ONE word number -> wordsCheck (under N = maxWords N-1, more than / over N = minWords N+1, else N). A section count names no sections, so none is built; a rule naming two different counts ("3 bullets under 80 words") is not built either; a rule with
 * several word numbers or a range ("between 100 and 200 words") is not guessed. The result passes `keepOrDrop`, so every number is one the rule names.
 * @param {string} text @returns {Record<string, any>|null}
 */
export function countCheck(text) {
  const items = guardrailItemCount(text);
  const words = guardrailWordNumbers(text);
  /** @type {Record<string, any>|null} */
  let built = null;
  if (items !== null && (words.length > 0 || guardrailSectionCount(text) !== null)) return null; // two different counts in one rule: first-match readers would guess, so nothing is built
  if (items !== null && /\blines?\b/i.test(text) && !/\b(bullets?|items?|points?)\b/i.test(text)) built = { rule: 'maxLines', value: items };
  else if (items !== null) {
    const dir = listDirection(text);
    if (dir === 'min') built = { rule: 'minListItems', value: hasBound(MORE_THAN, text) ? items + 1 : items };
    else if (dir === 'max') built = { rule: 'maxListItems', value: hasBound(FEWER_THAN, text) ? items - 1 : items };
    else built = { rule: 'listItems', value: items };
  }
  else if (words.length === 1 && !/\bbetween\b|\d\s*(?:-|–|to)\s*\d/i.test(text)) built = wordsCheck(text, words[0]);
  if (built === null) return null;
  const res = keepOrDrop(text, built);
  return res.kept ? res.check : null;
}

// ---- what count a job LINE says (hamr 2026-12-03: "List 3" = at least 1, no maximum; code reads it, never the AI) ----------------------------------------------------------
// LINE_NUM, written out in each literal below (fwd's no-dynamic-RegExp guard; bareloop v0.67.0 built these with new RegExp): \d+(?:[:/.,]\d+)*|one|two|three|four|five|six|seven|eight|nine|ten
// borrowed-from: bareloop src/checkpick.js@v0.68.0 (94765b43)
/** a range ("3 to 5", "between 3 and 5") is no single count. A range number is ONE digit group (\d+|number words): "1.2-3" holds the range "2-3" from the group after the dot, and a group-run regex retried every group at every start (quadratic) */
const LINE_RANGE = /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:to|-|–|or)\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b|\bbetween\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+and\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i;
/** what a number counts when it is not a result: money, a measure, a time span or a percent right after it */
const NOT_RESULTS = /^(?:dollars?|usd|eur|euros?|pounds?|gbp|cents?|stars?|days?|nights?|hours?|minutes?|miles?|km|kg|words?|characters?|years?|months?|weeks?|am|pm|percent|%)(?![A-Za-z])/i;
/** the plural-looking words a number word must NOT be followed by ("one this") */
const NOT_PLURAL = /^(?:this|thus|plus|has|was|its|his|yes)$/i;
/** the words right before a number that change what it counts; each is read by {@link countCheck}, except the exact ones */
const LINE_QUALIFIER = /(?<![A-Za-z])(exactly|precisely|at\s+least|at\s+most|up\s+to|(?:no|not)\s+more\s+than|(?:no|not)\s+fewer\s+than|fewer\s+than|less\s+than|more\s+than|under|below|over|(?:minimum|maximum)(?:\s+of)?|min|max)\s*$/i;
/** is the word after a number word a plural noun ("three flights", not "one entry each" or "one this")? @param {string} after */
const pluralFollows = (after) => { const m = /^\s+([A-Za-z]{3,})(?![A-Za-z])/.exec(after); return m !== null && /s$/i.test(m[1]) && !/ss$/i.test(m[1]) && !NOT_PLURAL.test(m[1]); };

/**
 * The ONE reader of "what count does this job line say": `{min, max?}` (min is at least 1), or null when the line says none. A bare number ("List 3 flights", "top 10", "three stays") is at least 1 and has no maximum;
 * "exactly N" is N to N; "at least N" is min N; "at most / up to / no more than N" is 1 to N; "under / fewer than N" is 1 to N-1 (the qualifier words are {@link countCheck}'s, the am9d edges). A number word (one..ten) counts only
 * right before a plural noun. "3-day", money ("under 200 dollars"), a range ("3 to 5"), a year and two numbers in one line ("2 plans and 3 add-ons") say no count. The AI's own count is never used.
 * @param {unknown} text a job line (its `~` rules are read by {@link countCheck}, not here) @returns {{min: number, max?: number}|null}
 */
export function jobLineCount(text) {
  const line = String(text ?? '');
  if (LINE_RANGE.test(line)) return null;
  /** @type {{n: number, at: number}[]} */
  const found = [];
  // borrowed-from: bareloop src/checkpick.js@v0.68.0 (94765b43)
  for (const m of line.matchAll(/(?<![\w$€£.,:/-])(\d+(?:[:/.,]\d+)*|one|two|three|four|five|six|seven|eight|nine|ten)(?![.,:/]*\w)/gi)) {
    const at = m.index ?? 0;
    let back = at; // the last non-space char before the number: a money sign there makes it a price
    while (back > 0 && /\s/.test(line[back - 1])) back--;
    const after = line.slice(at + m[1].length);
    if ((back > 0 && '$€£'.includes(line[back - 1])) || /^-\s*[A-Za-z]/.test(after) || NOT_RESULTS.test(after.trimStart()) || /[:/.,]/.test(m[1])) continue;
    const isDigits = /^\d+$/.test(m[1]);
    if (!isDigits && !pluralFollows(after)) continue;
    const n = isDigits ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()];
    if (n >= 1900 && n <= 2100) continue;
    found.push({ n, at });
  }
  if (found.length !== 1 || found[0].n < 1) return null;
  const { n, at } = found[0];
  const q = LINE_QUALIFIER.exec(line.slice(0, at))?.[1].toLowerCase().replace(/\s+/g, ' ');
  if (q === undefined) return { min: 1 };
  if (q === 'exactly' || q === 'precisely') return { min: n, max: n };
  const c = /** @type {any} */ (countCheck(`${q} ${n} items`));
  if (c?.rule === 'minListItems') return { min: c.value };
  if (c?.rule === 'maxListItems' && c.value >= 1) return { min: 1, max: c.value };
  return null;
}

/** a part of a rubric-step stage, from a pick: the check's own fields, the rule's words, and the `~` rule numbers it carries out @param {Record<string, any>} check @param {string} text @param {number[]} rules */
export function partOfPick(check, text, rules) {
  const { rule, ...fields } = check;
  return { text, class: 'countable', check: rule, ...fields, rules };
}


// borrowed-from: bareloop src/checkpick.js@v0.61.0 (fc56e1f3)
/** the numbers a text says as "under / fewer than / less than / below N" (the one reader of that wording: a list-items rule and a shape field's bound both use it) @param {string} text @returns {number[]} */
export function underNumbers(text) {
  return [...String(text).matchAll(FEWER_THAN)].map((m) => Number(m[1]));
}
/** the numbers a text says as "at most / up to / no more than / not more than N" @param {string} text @returns {number[]} */
export function atMostNumbers(text) {
  return [...String(text).matchAll(/\b(?:at\s+most|up\s+to|no\s+more\s+than|not\s+more\s+than)\s+(\d+)\b/gi)].map((m) => Number(m[1]));
}
