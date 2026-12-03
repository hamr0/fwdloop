// borrowed-from: bareloop src/shapelook.js@v0.66.0 (57c735ad) -- piece B (7ba35dfd: RELATIONS_TEXT, the `relations` list of the answer form and of the strict parse) and piece C (e1072715 + bc40aacf: QUANTITY_TEXT, namesUnit, the one prompt line after RELATIONS_TEXT; NAMED PORT: namesUnit is written with no RegExp, src/ bans `new RegExp` (M1 signed scope item 6), with the same matches as the tag, test/m22-c-namesunit.test.js), without piece E prompt text and without the tag's `have` and `countFromRule` (fwd has neither); the prompt, the menu lines and the strict parse are otherwise copied unchanged (test/m19-shapelook-strings.test.js holds the tag's text); `runShapeLook` is not copied: fwd's drafter owns the call, the metering and the book (its `makeCallModel`), so `lookAtShape` below takes the same `callModel` seam as `lookAtSheet` and keeps the tag's plumbing (a 429 waited once, a transport failure retried once, an unreadable answer twice is no shape)
// The shape look (M19 S2): ONE AI call for the whole job that proposes, for the `~` rules still left Not checked, the fields of a list of items. The AI only SUGGESTS; code builds or refuses every field (src/shapebuild.js).
// Third outcomes: a call that failed, a cut-off answer (unreadable), an unreadable answer twice, the cap reached before the call: each is `{ok: false, reason}` and the caller goes on without a shape (the spend stays booked).
import { redactSecrets } from './redact.js';
import { isTransportFailure } from './model-step.js';
import { isRateLimited, rateLimitWaitMs } from './ratelimit.js';
import { SHAPE_LOOK_NO_MONEY, lookCallFailedText, lookUnreadableText } from './refusalwords.js';
import { lineRules } from './pagebits.js';
import { SHAPE_KINDS, SHAPE_OPTION_VALUES, NAME_MAX_CHARS, COMPARE_OPS, COMPARE_KINDS, WHEN_TRIGGER_KINDS, UNIQUE_MAX_FIELDS } from './shapemenu.js';

/** the label of the one paid call about a shape, as the drafting book and the progress line see it (the sibling of `SHEET_CALL_LABEL`) */
export const SHAPE_CALL_LABEL = 'shape-map';
/** how much of each input the call is shown (the POC's bound, declared in its preregistration) */
export const SHAPE_SHOWN_CHARS = 8000;
/** at most this many fields in one suggestion (bareguard allows 50 per `fields` object; a person's rule list is far shorter) */
export const MAX_SHAPE_FIELDS = 20;

export const SHAPE_SYSTEM = 'You map a person\'s job to the SHAPE of an answer: a list of items, each item with named fields. You never grade and never invent bounds: a bound is only what the person wrote. Reply with JSON only.';

/** the menu as the drafter reads it, one line per kind of src/shapemenu.js (the one place it is named): `  boolean: bounds equals` @returns {string[]} */
export function shapeMenuLines() {
  return Object.entries(SHAPE_KINDS).map(([k, b]) => `  ${k}: bounds ${b.length ? b.map((o) => (SHAPE_OPTION_VALUES[k]?.[o] ? `${o} (one of ${SHAPE_OPTION_VALUES[k][o].map((v) => `"${v}"`).join(', ')})` : o)).join(', ') : '(none)'}`);
}

/** @param {readonly string[]} xs @returns {string} `a, b or c` */
const orList = (xs) => `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`;

/**
 * The three relations between the fields of ONE item that bareguard can check (the ops, the kinds and the key size are bareguard's own, src/shapemenu.js), each with ONE example on names unrelated to any job (F415: an example is copied word for word).
 * Said only where the shape look already runs for a `~` rule left Not checked; code guards and signs every relation it gets (src/shapebuild.js).
 */
export const RELATIONS_TEXT = 'A ~ rule may be about how the fields of ONE item relate. Put such a rule in "relations" (its "fromRule" is the rule\'s number on the line) and give every field it names in "extraFields" (fromRule null, with its kind). Only these three forms exist:\n'
  + `- {"fromRule":N,"kind":"compare","field":"a","op":">=","to":"b"}: field a is ${orList(COMPARE_OPS)} field b of the same item; both fields are of the same kind: ${orList(COMPARE_KINDS)}. `
  + 'Example: the rule "the finish lap is greater than the start lap" is {"fromRule":1,"kind":"compare","field":"finish_lap","op":">","to":"start_lap"}.\n'
  + `- {"fromRule":N,"kind":"requiredWhen","target":"x","field":"t","in":["v"]}: field x must be given only when field t holds one of the values the rule names; t is kind ${orList(WHEN_TRIGGER_KINDS)}. `
  + 'Example: the rule "if the type is express, give the courier" is {"fromRule":1,"kind":"requiredWhen","target":"courier","field":"type","in":["express"]}.\n'
  + `- {"fromRule":N,"kind":"uniqueBy","fields":["a","b"]}: no two items hold the same value in all these fields together (at most ${UNIQUE_MAX_FIELDS} fields). `
  + 'Example: the rule "no seat is sold twice for one show" is {"fromRule":1,"kind":"uniqueBy","fields":["show","seat"]}.\n'
  + 'A rule that is not one of these three forms gets no relation.\n';

/**
 * A number with a unit in WORDS (bareguard 0.41 `quantity`), ONE example on names unrelated to any job (F415: an example is copied word for word). Said only when a rule left for shape writes a unit the inputs also write right after a number
 * (or the rule writes it after a number itself): code compares words with the inputs, it keeps no list of units.
 */
export const QUANTITY_TEXT = 'A number the input writes with a unit or currency in words or letters (kg, cm, US dollars, kWh/100 km): kind number, bounds quantity {"unit": the unit copied exactly as the input writes it, spaces and all}. Never change a written unit into a sign or another spelling: code checks that the unit is written on the input and reads the number right before those exact words, so a unit not copied as written is dropped and not checked. Use kind money only when the input itself writes a sign ($, €, £) next to the number. '
  + 'Example: the rule "each course is in furlongs" is {"name":"course_length","kind":"number","required":true,"bounds":{"quantity":{"unit":"furlongs"}},"fromRule":1}.\n';

/** one code point equal to another ignoring case (the tag's `i` flag with `u`): per code point, never on a whole string, so a final sigma or a longer lower-case form cannot shift the match @param {string} a @param {string} b @returns {boolean} */
const sameLetter = (a, b) => a === b || a.toLowerCase() === b.toLowerCase() || a.toUpperCase() === b.toUpperCase();

/** is `word` written in `text` right after an ASCII digit (spaces allowed between) and not followed by a letter or digit? (the tag's `\d\s*word(?![\p{L}\d])`, ignoring case, with no RegExp) @param {string} text @param {string[]} word code points @returns {boolean} */
function followsDigit(text, word) {
  const cs = Array.from(text);
  for (let i = 0; i < cs.length; i++) {
    if (!/^\d$/.test(cs[i])) continue;
    let j = i + 1;
    while (j < cs.length && /^\s$/u.test(cs[j])) j++;
    if (j + word.length > cs.length || !word.every((c, k) => sameLetter(c, cs[j + k]))) continue;
    const next = cs[j + word.length];
    if (next === undefined || !/^[\p{L}\d]$/u.test(next)) return true;
  }
  return false;
}

/** does a rule left for shape name a unit the inputs write right after a number? (a word of the rule that follows a digit in an input, or in the rule itself) @param {{n: number, text: string, rule?: string, rules?: string[]}[]} jobLines @param {{line: number, rules: number[]}[]} left @param {Record<string, string>} texts @returns {boolean} */
function namesUnit(jobLines, left, texts) {
  const inputs = Object.values(texts).join('\n');
  return left.some((x) => {
    const l = jobLines.find((j) => j.n === x.line);
    return l !== undefined && x.rules.some((n) => {
      const rule = lineRules(l)[n - 1] ?? '';
      return (rule.match(/\p{L}+/gu) ?? []).some((w) => followsDigit(inputs, Array.from(w)) || followsDigit(rule, Array.from(w)));
    });
  });
}

/**
 * What the AI is told: the job (its `~` rules numbered per line), the inputs (bounded), the kind menu and the answer form.
 * @param {{jobLines: {n: number, text: string, rule?: string, rules?: string[]}[], lineNums: number[], texts: Record<string, string>, left?: {line: number, rules: number[]}[]}} o `lineNums` the lines a shape can be offered for, `left` the rules still without a check
 * @returns {string}
 */
export function shapeLookPrompt({ jobLines, lineNums, texts, left = [] }) {
  const job = jobLines.map((l) => `LINE ${l.n}: ${l.text}${lineRules(l).map((r, i) => `\n~ rule ${i + 1}: ${r}`).join('')}`).join('\n');
  const inputs = Object.entries(texts).map(([label, t]) => `Input "${label}"${t.length > SHAPE_SHOWN_CHARS ? ` (first ${SHAPE_SHOWN_CHARS} of ${t.length} characters)` : ''}:\n<<<\n${t.slice(0, SHAPE_SHOWN_CHARS)}\n>>>`).join('\n\n');
  // only when code left some `~` rules without a check: say which, so the AI gives a field for those and no other (injected only IF the case happens)
  const needs = left.length ? `Only these ~ rules have no check yet: ${left.map((x) => `line ${x.line} rule${x.rules.length === 1 ? '' : 's'} ${x.rules.join(', ')}`).join('; ')}. Give a field for no other rule. For each of these, give a field ONLY if that rule's own words give it a limit code can check: a number, a count of characters, words or entries, a list of allowed values, or yes/no. "Each item has a title" counts: required, with minChars 1. A rule whose words give no limit gets no field; it stays with the person. "fromRule" is the rule's number on the line (1 is its first rule). Extra fields are fine.\n` : '';
  return `THE JOB (each ~ rule applies to the line above it):\n${job}\n\nTHE INPUTS:\n${inputs}\n\n`
    + `A job line whose answer is a LIST OF ITEMS with named fields (for example one item per flight, per resume or per research topic) gets a shape. The lines a shape can be offered for: ${lineNums.join(', ')}. A line whose answer is not such a list gets none.\n`
    + needs
    + (left.length ? RELATIONS_TEXT : '')
    + (namesUnit(jobLines, left, texts) ? QUANTITY_TEXT : '')
    + '- "extraFields": any other field you think would help (none is fine); its "fromRule" is null and code shows it to the person as a suggestion.\n'
    + '- "kind" is one of the kinds below; "bounds" holds only the bounds that kind accepts, taken from that field\'s own rule. A yes/no rule ("the flight is nonstop") is kind boolean with "equals": true.\n'
    + '- "itemCountFrom": the labels of the inputs that give exactly one item each, only when the person wrote it ("one blurb per resume"); otherwise [].\n'
    + `- A field name is at most ${NAME_MAX_CHARS} characters and holds none of . : [ ] ; a list field writes its entries as "of": {"kind": "text", ...bounds}.\n\n`
    + `The field kinds (and the bounds each kind accepts):\n${shapeMenuLines().join('\n')}\n\n`
    + 'Return ONLY a JSON object, no prose, no code fence, with "shapes" empty when no line is a list of items:\n'
    + `{"shapes":[{"line":1,"fields":[{"name":"...","kind":"...","required":true,"bounds":{},"fromRule":1}],"extraFields":[{"name":"...","kind":"...","required":false,"bounds":{},"fromRule":null}],${left.length ? '"relations":[],' : ''}"itemCountFrom":[]}]}`;
}

/**
 * Read the AI's answer: ONE JSON object `{"shapes":[...]}`, each shape an object with a whole `line`, its `fields` and `extraFields` lists (an absent list is none). No repair: anything else is a malformed answer. What a field MEANS is judged by code (src/shapebuild.js).
 * @param {unknown} text @returns {{ok: true, shapes: Record<string, any>[]}|{ok: false}}
 */
export function parseShapeAnswer(text) {
  /** @type {any} */
  let m;
  try { m = JSON.parse(String(text ?? '').trim()); } catch { return { ok: false }; }
  if (m === null || typeof m !== 'object' || Array.isArray(m) || !Array.isArray(m.shapes)) return { ok: false };
  for (const s of m.shapes) {
    if (s === null || typeof s !== 'object' || Array.isArray(s) || !Number.isInteger(s.line)) return { ok: false };
    for (const k of ['fields', 'extraFields', 'itemCountFrom', 'relations']) if (s[k] !== undefined && s[k] !== null && !Array.isArray(s[k])) return { ok: false };
  }
  return { ok: true, shapes: m.shapes };
}

/**
 * Look at the shape of the answer: the call (once; once more after an unreadable answer or one transport failure; a 429 waits the vendor's stated time once and is not an attempt).
 * `callModel(content, attempt)` makes and meters ONE model round (the drafter's `makeCallModel('shape-map', SHAPE_SYSTEM)`) and returns `{text}`, `{text, cutOff: true}` or `{error}` (with `budget: true` when the cap stopped the call, `threw` when the provider threw).
 * @param {{texts: Record<string, string>, jobLines: {n: number, text: string, rule?: string, rules?: string[]}[], lineNums: number[], left?: {line: number, rules: number[]}[], ceilingUsd?: number|null,
 *   callModel: (content: string, attempt: number) => Promise<{text?: string, cutOff?: boolean, error?: string, budget?: boolean, threw?: any}>, sleep?: (ms: number) => Promise<void>}} o
 * @returns {Promise<{ok: true, shapes: Record<string, any>[], attempts: number}|{ok: false, reason: string, attempts: number}>}
 */
export async function lookAtShape({ texts, jobLines, lineNums, left = [], ceilingUsd = null, callModel, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const content = shapeLookPrompt({ jobLines, lineNums, texts, left });
  let transportRetried = false;
  let rateRetried = false;
  let attempts = 0;
  for (;;) {
    attempts += 1;
    const r = await callModel(content, attempts);
    if (r.budget === true) return { ok: false, reason: SHAPE_LOOK_NO_MONEY, attempts };
    if (r.threw !== undefined) {
      if (isRateLimited(r.threw) && !rateRetried) {
        const wait = rateLimitWaitMs(r.threw);
        if (wait !== null) { rateRetried = true; attempts -= 1; await sleep(wait); continue; }
      }
      if (isTransportFailure(r.threw) && !transportRetried) { transportRetried = true; continue; }
    }
    if (r.error !== undefined && r.cutOff !== true) return { ok: false, reason: lookCallFailedText('shape', redactSecrets(String(r.error))), attempts };
    const parsed = r.cutOff === true ? { ok: false } : parseShapeAnswer(r.text);
    if (parsed.ok) return { ok: true, shapes: /** @type {any} */ (parsed).shapes, attempts };
    if (attempts >= 2) return { ok: false, reason: lookUnreadableText('shape'), attempts };
  }
}
