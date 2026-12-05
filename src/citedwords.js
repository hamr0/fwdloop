// borrowed-from: bareloop src/factwords.js@2f93962 (keptSetOf, checkFactWords: the page-word path, where the label must be one the page-word map KEPT; bareloop's
// code-made label list (src/labelscan.js) is the other path and is not copied - a source with no look is refused as unread instead)
// M10 amendment 7 item 1 (docs/wiki/the-module-ladder.md): the facts a cited step checks are WRITTEN by the drafter and CHECKED by code at $0, before
// anything is signed. Code refuses, naming the job line, when: a label is not one the page-read kept (label-off-list); a word is not on the page
// (word-missing); a label shows up fewer times than the result count (label-rare, phrase-rare); a page rule dropped that word (word-dropped). Tighter than
// bareloop (signed): a number rule that is not in the person's own words on that line (their `~` rule, or a reading they agreed to, which is a `~` line
// too) is refused (number-unsigned). And, from item 2 (R2c), a place the page-read grew to phrases must have every phrase in the part (place-missing).
//
// Pure: no I/O, no model. Compared white-space blind. Third outcome, named: a source with no page-read (md text, a page the look never read) is a red
// `unread` - a check whose words were never proved against the source is never signed. What this throws away: nothing; every red is a sentence.

// fwd: plural from src/plural.js (M21 item 13)
import { plural } from './plural.js';
import { asList, boundInWords, countExact, countPhrase, isAmountShape, normLabel, wordsSaidOn } from './pagebits.js';
import { validReading } from './pagerules.js';
import { jobLineCount } from './blockpick.js';
import { ruleWords } from './pageask.js';
import { dropSentence } from './pagedropwords.js';
import { factsOfLook } from './citedcheck.js';

/** @typedef {{code: string, detail: string}} WordRed */

/**
 * What the page-word map KEPT and DROPPED for one input: the sets the proof reads.
 * @param {{facts?: any[], dropped?: any[]}|null|undefined} look @param {string} source
 * @returns {{labels: Set<string>|null, words: Set<string>, dropped: Map<string, any>}|null} null = the page was not read by the map; `labels: null` = a document (no map, any label in the text)
 */
export function keptSetOf(look, source) {
  if (!look || !Array.isArray(look.dropped)) return null;
  const facts = (Array.isArray(look.facts) ? look.facts : []).filter((f) => f && f.source === source && Array.isArray(f.words));
  const set = (/** @type {string[]} */ a) => new Set(a.map((w) => normLabel(String(w))));
  /** @type {Map<string, any>} */
  const dropped = new Map();
  for (const d of look.dropped) if (d.source === source && typeof d.word === 'string' && !dropped.has(normLabel(d.word))) dropped.set(normLabel(d.word), d);
  return {
    labels: set(facts.filter((f) => f.shape !== 'phrase').flatMap((f) => f.words)),
    words: set(facts.flatMap((f) => [...f.words, ...(f.phrases ?? []), ...(f.unit ?? []), ...(f.currency ?? [])])),
    dropped,
  };
}

/**
 * The reds for ONE fact part against its frozen source text and what the page-word map kept.
 * @param {{part: any, text: string, line: number, kept: NonNullable<ReturnType<typeof keptSetOf>>}} o
 * @returns {WordRed[]}
 */
export function factWordReds({
  part, text, line, kept,
}) {
  /** @type {WordRed[]} */
  const reds = [];
  const src = part.source;
  const red = (/** @type {string} */ code, /** @type {string} */ msg) => reds.push({ code, detail: `line ${line}: ${msg}` });
  for (const f of Array.isArray(part.facts) ? part.facts : []) {
    const who = `fact "${f.name}"`;
    // a word the page rules DROPPED (and no other fact kept) can never come back through the drafter
    const dropRed = (/** @type {string} */ what, /** @type {unknown} */ w) => {
      const n = normLabel(String(w));
      const d = kept.dropped.get(n);
      if (!d || kept.words.has(n)) return false;
      red('word-dropped', `${who}: the ${what} ${JSON.stringify(n)} cannot be used. ${dropSentence(d)}`);
      return true;
    };
    if (f.anchor !== undefined && f.shape !== 'phrase') {
      const label = normLabel(String(f.anchor));
      if (dropRed('label', f.anchor)) { /* said above */ } else if (kept.labels !== null && !kept.labels.has(label)) {
        const some = [...kept.labels].slice(0, 12).map((l) => JSON.stringify(l)).join(', ');
        red('label-off-list', `${who}: the label ${JSON.stringify(label)} is not one of the labels the page words for "${src}" kept. A label is picked from those, never typed${some ? `: ${some}` : ' (there are none - leave the label out)'}.`);
      } else if (countExact(text, label) < 1) {
        red('word-missing', `${who}: the label ${JSON.stringify(label)} is not in the input "${src}".`);
      } else if (Number.isInteger(part.count?.min) && countExact(text, label) < part.count.min) {
        const n = part.count.min;
        const seen = countExact(text, label);
        red('label-rare', `${who}: the label ${JSON.stringify(label)} is in the input "${src}" only ${plural(seen, 'time', 'times')}, but this line asks for ${n} results, so a label that sits in each result must be there at least ${n} times. Pick a label that is counted ${n} or more times.`);
      }
    }
    if (f.until !== undefined) dropRed('closing label', f.until);
    if (f.until !== undefined && countExact(text, f.until) < 1) red('word-missing', `${who}: ${JSON.stringify(f.until)} is not in the input "${src}". Copy the closing words from the input, or leave them out.`);
    // M19 am5: a several-word phrase fact (anyOf) holds when the page says ANY of its words; the count of results is the words' counts together
    const phraseOf = f.shape === 'phrase' ? (Array.isArray(f.anyOf) ? f.anyOf : typeof f.phrase === 'string' ? [f.phrase] : null) : null;
    if (phraseOf) {
      const shown = Array.isArray(f.anyOf) ? phraseOf.map((/** @type {string} */ x) => JSON.stringify(x)).join(', ') : JSON.stringify(f.phrase);
      const seen = phraseOf.reduce((/** @type {number} */ n, /** @type {string} */ x) => n + countPhrase(text, x), 0);
      if (seen < 1) red('word-missing', `${who}: ${shown} is not in the input "${src}". Copy the words the input really uses, or remove the check.`);
      else if (Number.isInteger(part.count?.min) && seen < part.count.min) {
        const n = part.count.min;
        red('phrase-rare', `${who}: the words ${shown} are in the input "${src}" only ${plural(seen, 'time', 'times')}, but this line asks for ${n} results - each result's own quote must say them. Pick words every result says, or drop this check.`);
      }
    }
    for (const u of asList(f.unit)) dropRed('unit', u);
    for (const c of asList(f.currency)) dropRed('currency', c);
    for (const u of asList(f.unit)) if (countPhrase(text, u) < 1) red('word-missing', `${who}: the unit ${JSON.stringify(u)} is not in the input "${src}". Copy the words the input really uses.`);
    for (const c of asList(f.currency)) if (countExact(text, c) < 1) red('word-missing', `${who}: the currency ${JSON.stringify(c)} is not in the input "${src}". Copy the sign the input really uses.`);
  }
  return reds;
}

/**
 * The numbers a person said in their words, by KIND. A number inside a time (05:00), a date (2026-11-18) or an amount ($150) is part of that token, not
 * a bare number: "5" is not said by "05:00", "15" and "50" are not said by "$150". (bareloop's `boundInWords` is a substring test and accepts all of those; this
 * reader is ours - FINDINGS-worthy, see the commit.) Times compare without a leading zero on the hour ("05:00" = "5:00"), spaces dropped, case folded.
 * @param {string} text
 * @returns {{bare: Set<number>, amount: Set<number>, time: Set<string>, date: Set<string>}}
 */
export function numbersSaid(text) {
  const out = { bare: new Set(), amount: new Set(), time: new Set(), date: new Set() };
  for (const m of String(text).matchAll(/(\d{1,2}:\d{2}(?:\s?[AaPp][Mm])?)|(\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})|([$\u20ac\u00a3]\s?\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)/g)) {
    if (m[1]) out.time.add(timeKey(m[1]));
    else if (m[2]) out.date.add(m[2]);
    else if (m[3]) out.amount.add(Number(m[3].replace(/[^\d.]/g, '')));
    else out.bare.add(Number(m[4].replace(/,/g, '')));
  }
  return out;
}
/** @param {string} t @returns {string} a time token as compared: no spaces, lower case, no leading zero on the hour */
const timeKey = (t) => t.replace(/\s+/g, '').toLowerCase().replace(/^0(?=\d:)/, '');

/**
 * Tighter than bareloop (signed, am7 item 1): every number in a fact's rule must be in the person's own words on this job line (the line and its `~` rules;
 * an agreed reading is a `~` line too), as the right KIND of token: a money or number bound is a bare number or an amount, a time bound is a time, a date bound
 * is a date. A bound the AI made up, or one that only sits inside another token, is refused.
 * @param {{part: any, jobLine: {n: number, text?: string, rule?: string, rules?: string[]}}} o @returns {WordRed[]}
 */
export function numberRuleReds({ part, jobLine }) {
  /** @type {WordRed[]} */
  const reds = [];
  const said = numbersSaid(wordsSaidOn(jobLine));
  const isSaid = (/** @type {string} */ shape, /** @type {unknown} */ b) => {
    if (isAmountShape(shape)) return typeof b === 'number' && (said.bare.has(b) || said.amount.has(b));
    if (shape === 'time') return typeof b === 'string' && said.time.has(timeKey(b));
    if (shape === 'date') return typeof b === 'string' && said.date.has(b);
    return false;
  };
  for (const f of Array.isArray(part.facts) ? part.facts : []) {
    if (!f.rule || typeof f.rule !== 'object') continue;
    const bounds = f.rule.op === 'between' ? [f.rule.lo, f.rule.hi] : [f.rule.value];
    for (const b of bounds) {
      if (!isSaid(f.shape, b)) {
        reds.push({
          code: 'number-unsigned',
          detail: `line ${jobLine.n}: fact "${f.name}" has the number ${b} in its rule, but ${b} is not in your words on line ${jobLine.n}. A number rule must come from a ~ rule you wrote or a reading you agreed to. Change the ~ rule on line ${jobLine.n} to say it, or leave this rule out.`,
        });
      }
    }
  }
  return reds;
}

const NUMBER_WORDS = Object.freeze({ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 });

/**
 * Signed (am7 item 1): "List 3 ..." is the count, 3 results. A count the person never said as a bare number or a word number (not inside a time, a date or an
 * amount) is refused. Same reader as the number rules.
 * M20 am4: a number the person switched on with Add (`added`, src/pickrecord.js `addedCountsOf`: `<line>:min:<n>` / `<line>:max:<n>`) reads as said.
 * @param {{part: any, jobLine: {n: number, text?: string, rule?: string, rules?: string[]}, added?: Set<string>}} o @returns {WordRed[]}
 */
export function countReds({ part, jobLine, added }) {
  /** @type {WordRed[]} */
  const reds = [];
  const text = wordsSaidOn(jobLine);
  const said = numbersSaid(text).bare;
  for (const w of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) { const n = NUMBER_WORDS[/** @type {'one'} */ (w)]; if (n !== undefined) said.add(n); }
  const c = part.count && typeof part.count === 'object' ? part.count : {};
  // M23 G: the line's count is also what code reads from the line's own words (jobLineCount: "List 3" is at least 1), so a number it reads is the person's words too
  const own = jobLineCount(jobLine.text) ?? {};
  for (const k of ['min', 'max']) {
    if (c[k] === undefined || said.has(c[k]) || added?.has(`${jobLine.n}:${k}:${c[k]}`) || own[k] === c[k]) continue;
    reds.push({ code: 'count-unsigned', detail: `line ${jobLine.n}: the result count has the number ${c[k]}, but ${c[k]} is not in your words on line ${jobLine.n}. The count is the number you asked for ("List 3" is 3 results); say it on the line, or leave the count out.` });
  }
  return reds;
}

/**
 * R2c (am7 item 2): a place the page-read grew to phrases must have EVERY phrase as a phrase fact of the part, or a flipped route passes.
 * @param {{part: any, line: number, look: {facts?: any[]}|null|undefined}} o @returns {WordRed[]}
 */
export function placeReds({ part, line, look }) {
  /** @type {WordRed[]} */
  const reds = [];
  const have = new Set((Array.isArray(part.facts) ? part.facts : []).filter((/** @type {any} */ f) => f.shape === 'phrase').map((/** @type {any} */ f) => String(f.phrase)));
  for (const k of Array.isArray(look?.facts) ? look.facts : []) {
    if (k.line !== line || k.source !== part.source || !Array.isArray(k.phrases)) continue;
    for (const f of factsOfLook(k)) {
      if (!have.has(f.phrase)) {
        reds.push({
          code: 'place-missing',
          detail: `line ${line}: the place ${JSON.stringify(k.name)} must be checked with the words ${JSON.stringify(f.phrase)} (the page writes the place with its role: a result that leaves the other way does not say them). Add a phrase fact with exactly those words${k.phrases.length > 1 ? `, and one for each of: ${k.phrases.map((/** @type {string} */ p) => JSON.stringify(p)).join(', ')}` : ''}.`,
        });
      }
    }
  }
  return reds;
}

/**
 * A limit the page look read from a guardrail ("under $40" -> price under 40, `reading` on a kept fact, src/pagerules.js) must be carried by a fact of the part,
 * with the same kind, op and bound. A plan that leaves it out would pass a result the guardrail forbids ($48 under "under $40"). Only a reading code accepts
 * (validReading) whose bounds are in the person's own words on the line is demanded; a bound that is not said gets its ask (src/pageask.js), never a refusal.
 * @param {{part: any, line: number, jobLine: any, look: {facts?: any[]}|null|undefined}} o @returns {WordRed[]}
 */
export function boundReds({
  part, line, jobLine, look,
}) {
  /** @type {WordRed[]} */
  const reds = [];
  const said = wordsSaidOn(jobLine);
  const facts = Array.isArray(part.facts) ? part.facts : [];
  const seen = new Set();
  for (const k of Array.isArray(look?.facts) ? look.facts : []) {
    if (k.line !== line || k.source !== part.source || !k.reading || !validReading(k.shape, k.reading)) continue;
    const r = k.reading;
    const bounds = r.op === 'between' ? [r.lo, r.hi] : [r.value];
    const key = JSON.stringify([k.shape, r]);
    if (seen.has(key) || !bounds.every((b) => boundInWords(b, said))) continue;
    seen.add(key);
    const has = facts.some((/** @type {any} */ f) => f.shape === k.shape && f.rule && f.rule.op === r.op && f.rule.value === r.value && f.rule.lo === r.lo && f.rule.hi === r.hi);
    if (has) continue;
    const words = ruleWords({ shape: k.shape, unit: k.unit, currency: k.currency, rule: r });
    reds.push({
      code: 'bound-missing',
      detail: `line ${line}: your words on line ${line} set a limit, ${k.name} ${words}, but no ${k.shape} fact of this check carries it. Add "rule": ${JSON.stringify(r)} to the ${k.shape} fact that reads ${k.name}, or a quote over the limit would pass.`,
    });
  }
  return reds;
}

/**
 * Every word red for one cited part, in the order a person fixes them.
 * @param {{part: any, text: string|undefined, line: number, jobLine: any, look: {facts?: any[], dropped?: any[]}|null|undefined, doc?: boolean, added?: Set<string>}} o @returns {WordRed[]}
 */
export function citedWordReds({
  part, text, line, jobLine, look, doc = false, added,
}) {
  // M10 piece 5 (item 2): a DOCUMENT has no page-word map; its words are proved on its text alone (a label need not be one a map kept)
  const kept = doc ? { labels: null, words: new Set(), dropped: new Map() } : keptSetOf(look, part.source);
  if (typeof text !== 'string' || kept === null) {
    return [{ code: 'unread', detail: `line ${line}: the input "${part.source}" was not read here to prove the words against it, so a check on it cannot be drafted. A check on quotes works on a saved web page.` }];
  }
  return [...factWordReds({ part, text, line, kept }), ...numberRuleReds({ part, jobLine }), ...countReds({ part, jobLine, added }), ...placeReds({ part, line, look }), ...boundReds({ part, line, jobLine, look })];
}
