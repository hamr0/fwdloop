// borrowed-from: bareloop src/shapebuild.js@v0.66.0 (57c735ad)
// borrowed-from: bareloop src/shapebuild.js@v0.67.0 (ee2bf367) (M23 piece A: abf94a95, boundGrounded reads a words bound only the way the rule's words point)
// borrowed-from: bareloop src/shapebuild.js@v0.67.0 (ee2bf367) (M23 piece B: 0843d610 the unit and currency trim in signsOnInput, d3eb28c4 writesNoNumber and the hollow `minChars: 1` in hasRealBound, ground and buildShapeLine; copied as the tag has it)
// Named ports (fwd differs from the tag): M23 am3 (fwd only, signed): `unitAfterNumbers`, the unit the input writes when a money sign is dropped; signsOnInput and the `texts` parameter as at the tag (c238269a + 5edc39ee + M22 piece C: e1072715, the quantity branch, `hasRealBound(bounds, ruleText)`; the `pageDecimal`, `linesOf` and `CURRENCY_SYMBOLS` imports come from fwd's src/pagerules.js); M22 piece B (relations: buildRelations, the `relationOnly` rules) with piece E (8838fa8c, 7212e3c0: a field's `rules`, `others`, `groundedIn`, `candidates`, no `rule-has-field` refusal) but without the tag's `defaultFields` and `countFromRule`; the tag's second signsOnInput call site (a field only a relation names) is in `resolve` below, as at the tag; the sentences are named functions of src/refusalwords.js, not the tag's `refusalWords('shape-build', ...)` rows
// SHAPE JOBS (itemShape), docs/product/ITEM33-BUILD.md "Addendum 2026-11-18: shape jobs (itemShape)", clause 2 "Build or refuse" and the code rules R1-R5 of "POC results and code rules": the ONE builder of the shape
// of a job line. The AI never writes the signed shape: what it sends in the row-edit reply's `itemShape` is read here only as a typed SUGGESTION, and code builds or refuses every field.
//   menu check      the kind is on the menu (src/shapemenu.js), the bound is one the kind lists, a bound has the right type, the name is legal (no `. : [ ]`, <= 128 characters, not one of bareguard's own reason
//                   words when this bareguard lists them: src/shapemenu.js `nameWhy`).
//   R1              a bound is grounded in the field's own `~` rule or in another candidate rule of the line (the field then carries that rule too) (a field with no rule has no grounded bound; the one exception: `minChars: 1` on a required field, the spec's "each item has a title").
//   R2              an AI-added field (no `~` rule of its own) whose name has no word in the job line or its rules is SUGGESTED: held out of the signed shape, off until the person's Add, no bounds.
//                   One with a word in them is job-derived (on, droppable), still with no grounded bound.
//   R3              `oneOf` keeps each grounded value and drops only the ungrounded ones.
//   R4              an item count is signed only when every label the AI picked is a REAL input label and the person's words say "per <label stem>" or "each <label stem>" (stem: the label without a trailing `-N`).
//   R5              `equals` is allowed only on a field with its own `~` rule, and only as the JSON true or false.
// One writer per field: a field's `rule` (the `~` rule it comes from) is the AI's `fromRule`, proved here to be a rule of THIS line; `by`, `held` and every bound that stands are assigned here.
// What this throws away: a refused field or bound (only its plain reason is kept, in `refused`, and on the rule that named it); the AI's `required` on an AI-added field's bounds; the `rule-has-field` refusal (a second field for one rule) is gone, as at the tag.
// Not built (named): the `object` kind (src/shapemenu.js); an item count read from the person's words alone (a number, not a label): the spec says "else the count comes only from the person's words" and gives no
// mechanism, so none is invented here. The part code signs from this (`buildShapePartOf`) and the run's brief are clauses 5 and 6, waiting for the bareguard release that carries `itemShape`.
// fwd: isRec from src/isrec.js (M21 item 13)
import { isRec } from './isrec.js';
import { createRubric } from 'bareguard';
import { lineRules, wordsSaidOn, asList } from './pagebits.js';
import { isWritten, pageDecimal, linesOf, CURRENCY_SYMBOLS, ownPhraseOf } from './pagerules.js';
import { underNumbers, atMostNumbers, wordBoundNumbers } from './blockpick.js';
import { SHAPE_KINDS, ENTRY_KINDS, GROUNDED_BOUNDS, UPPER_BOUNDS, COUNT_BOUNDS, RELATION_KINDS, COMPARE_OPS, COMPARE_KINDS, UNIQUE_MAX_FIELDS, WHEN_TRIGGER_KINDS, nameWhy, shapeNameRules } from './shapemenu.js';
import { shapeItemCheck } from './shaperows.js';
import {
  boundWhyText, BOUND_VALUES_BAD, NO_FIELD_WHY, NO_BOUND_WHY, SHAPE_ENTRY_IS_LIST, shapeEntryKindsText, shapeNotInRuleText, shapeEntryNotObjectText, shapeNameUsedTwiceText, SHAPE_NESTED_NOT_OFFERED,
  shapeKindNotOnMenuText, shapeNoLimitText, shapeNotInputText, SHAPE_COUNT_NOT_IN_WORDS, SHAPE_NONE_SUGGESTED, SUGGESTION_NOT_OBJECT, shapeNotAShapeLineText, SHAPE_MORE_THAN_ONE,
  relationRefusedText, RELATION_ONLY_RULE_WHY, RELATION_NOT_OBJECT, RELATION_NO_RULE, relationKindText, relationFieldText, relationSelfText, relationOpText, relationKindsText, relationSameFieldText, relationTriggerText,
  relationValuesText, relationKeyCountText, relationUnsignableText,
} from './refusalwords.js';

/** @param {unknown} v @returns {v is Record<string, any>} */

export { NO_FIELD_WHY, NO_BOUND_WHY };

/**
 * Does a field carry at least ONE real bound the person's rule grounds (a number, a count of characters, words or entries, the one-of values, a yes/no value; `required` + `minChars: 1` is "each item has a title")?
 * A modifier alone (a currency, a unit, how a number is read) is no bound. A list counts when its entries do. A `quantity` unit counts when the field's own rule writes that unit ("each price is in US dollars": every item must carry it).
 * @param {Record<string, any>} bounds @param {string|null} [ruleText] the field's own rule @param {boolean} [hollow] the field's `minChars: 1` is "has some text" whose rule writes a number (money-shape B2): it is no bound @returns {boolean}
 */
export function hasRealBound(bounds, ruleText = null, hollow = false) {
  if (!isRec(bounds)) return false;
  if (Object.entries(bounds).some(([k, v]) => (GROUNDED_BOUNDS.includes(k) && !(hollow && k === 'minChars' && v === 1)) || k === 'equals')) return true;
  if (ruleText !== null && isRec(bounds.quantity) && asList(bounds.quantity.unit).some((u) => isWritten(ruleText, String(u)))) return true;
  return isRec(bounds.of) && hasRealBound(bounds.of);
}

/** bareguard's refusal of one field spec, in plain words: `price: currency must be one of "$", "€", "£"` @param {string} name @param {unknown} message @returns {string} */
function plainRefusal(name, message) {
  const m = /fields\.[^.\s]+\.(\S+) (.*)$/s.exec(String(message));
  return m ? `${name}: ${m[1]} ${m[2]}` : `${name}: ${String(message).replace(/^invalid rubric: /, '')}`;
}

const norm = (/** @type {unknown} */ s) => String(s).toLowerCase().replace(/\b0(\d:)/g, '$1');
const words = (/** @type {unknown} */ s) => String(s).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]+/g) ?? [];

/**
 * @typedef {{name: string, kind: string, required: boolean, bounds: Record<string, any>, rules: number[], by: 'you'|'agent', held: boolean, why?: string, rel?: true}} ShapeField
 * @typedef {{rule: number, text: string, state: 'built'|'not-checked', reason: string|null, name: string|null}} ShapeRule
 * @typedef {{line: number, ok: boolean, fields: ShapeField[], relations: Record<string, any>[], itemCount: {labels: string[], n: number}|null, rows: ShapeRule[], refused: {helper: string, why: string}[], reservedChecked: boolean}} LineShape
 */

/** the rule writes no number: "each item has a title" can be carried by a required text field; "each price is under 100 US dollars" cannot (money-shape B2) @param {string|null} text */
const writesNoNumber = (text) => text !== null && !/\d/.test(text);

/**
 * Is ONE bound value in the person's words? A number counts when it is written as a number there (an upper bound also when it is the written number minus one: "under 60" signs 59); a string value when it is
 * written there, case and spacing aside.
 * @param {string} key @param {unknown} v @param {string} text the person's words (the field's own rule) @param {boolean} required
 * @returns {boolean}
 */
export function boundGrounded(key, v, text, required = false) {
  const t = norm(text);
  if (key === 'minChars' && v === 1 && required) return true;
  const numeric = typeof v === 'number' || (key !== 'values' && typeof v === 'string' && /^\s*[$€£]?\s*-?\d+([.,]\d+)?\s*[$€£]?\s*$/.test(v));
  if (numeric) {
    const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.').match(/-?\d+(?:\.\d+)?/)?.[0]);
    if (!Number.isFinite(n)) return false;
    if (key === 'minWords' || key === 'maxWords') { // a words bound is grounded only when the rule's words point THAT way (wordBoundNumbers, one owner); "under N" sent as N and "at most N" sent as N-1 stay, lawOfWords signs them
      const named = wordBoundNumbers(key, text);
      return named.includes(n) || (key === 'maxWords' && ((underNumbers(text).includes(n) && named.includes(n - 1)) || (atMostNumbers(text).includes(n + 1) && named.includes(n + 1))));
    }
    const cands = UPPER_BOUNDS.includes(key) ? [n, n + 1, Math.ceil(n)] : [n];
    const said = new Set((t.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(',', '.'))));
    return cands.some((c) => said.has(c));
  }
  return typeof v === 'string' && v.trim() !== '' && t.includes(norm(v));
}

/** the type of a bound: null when legal, else the plain reason @param {string} kind @param {string} key @param {unknown} v @returns {string|null} */
function boundTypeWhy(kind, key, v) {
  if (COUNT_BOUNDS.includes(key)) return Number.isInteger(v) && /** @type {number} */ (v) >= 0 ? null : boundWhyText('whole', key);
  if (['min', 'max', 'gt', 'lt'].includes(key)) {
    if (kind === 'number' || kind === 'money') return typeof v === 'number' && Number.isFinite(v) ? null : boundWhyText('number', key);
    return typeof v === 'string' && v.trim() !== '' ? null : boundWhyText('text', key, kind);
  }
  if (key === 'values') return Array.isArray(v) && v.length >= 1 && v.length <= 50 && v.every((x) => typeof x === 'string' && x.trim() !== '') && new Set(v).size === v.length ? null : BOUND_VALUES_BAD;
  if (['ignoreCase', 'fromText', 'unique'].includes(key)) return typeof v === 'boolean' ? null : boundWhyText('boolean', key);
  if (key === 'equals') return typeof v === 'boolean' ? null : boundWhyText('boolean', 'equals');
  return null;
}

/**
 * The person's own form of an upper bound, signed by CODE whatever the AI sent (the same law as "under N bullets = N-1", src/checkpick.js): a field's own rule that says "under / fewer than / less than / below N" signs the EXCLUSIVE
 * form (a count: N-1, `maxChars` / `maxWords` / `maxEntries`; a number or money: `lt: N`), and one that says "at most / up to / no more than N" signs N (`max`, inclusive), whether the AI sent N or N-1. Mutates `out`.
 * @param {string} kind @param {Record<string, any>} out the grounded bounds @param {string} text the field's own rule
 */
function lawOfWords(kind, out, text) {
  const unders = underNumbers(text);
  const atMost = atMostNumbers(text);
  for (const key of ['maxChars', 'maxWords', 'maxEntries']) {
    const v = out[key];
    if (!Number.isInteger(v)) continue;
    const u = unders.find((n) => n === v || n === v + 1);
    const a = atMost.find((n) => n === v || n === v + 1);
    if (u !== undefined) out[key] = u - 1;
    else if (a !== undefined) out[key] = a;
  }
  if (kind !== 'number' && kind !== 'money') return;
  const v = out.lt !== undefined ? out.lt : out.max;
  if (typeof v !== 'number') return;
  const near = (/** @type {number} */ n) => n === v || Math.ceil(v) === n || (out.max !== undefined && n === v + 1);
  const u = unders.find(near);
  const a = atMost.find((n) => near(n) || n === v + 1);
  if (u !== undefined) { delete out.max; out.lt = u; } else if (a !== undefined) { delete out.lt; out.max = a; }
}

/**
 * M23 am3: the unit the input writes right after its numbers, as the job's own words take it (item C's `ownPhraseOf`). The words after each number ("US dollars a month") are read as written, at most 4 words;
 * the unit is their longest common start (the rule's own words win when it writes one: "US dollars a" -> "US dollars a month"). No number followed by a word = none. No word list.
 * @param {string} all the inputs @param {string} ruleText the person's own rule @returns {string[]} one unit, or none
 */
function unitAfterNumbers(all, ruleText) {
  const lines = linesOf(all);
  /** @type {string[][]} */ const trails = [];
  for (const l of lines) {
    // borrowed-from: bareloop src/shapebuild.js@v0.68.0 (94765b43)
    for (const m of l.matchAll(/(?<!\d[.,]*)\d[\d.,]*\s+([^\d]*)/gu)) { // a start is the FIRST digit of its number run (every later start in the run ends at the same place), so the run is scanned once
      /** @type {string[]} */ const words = [];
      for (const tok of m[1].split(/\s+/).filter((t) => t !== '').slice(0, 4)) {
        const w = tok.replace(/[.,;:!?]+$/, '');
        if (!/^\p{L}[\p{L}/]*$/u.test(w)) break;
        words.push(w);
        if (w !== tok) break;
      }
      if (words.length) trails.push(words);
    }
  }
  if (trails.length === 0) return [];
  const common = trails[0].filter((w, i) => trails.every((t) => t[i] === w));
  const prefix = (/** @type {number} */ n) => common.slice(0, n).join(' ');
  let n = common.length;
  while (n > 0 && !isWritten(ruleText, prefix(n))) n -= 1; // only a start the rule itself writes stands as the unit
  return n === 0 ? [] : [ownPhraseOf(prefix(n), ruleText, all, lines)];
}

/**
 * hamr 2026-12-01 (nothing is added): a money or number field keeps a currency or unit only when the input (or the person's own rule) writes it (the page money facts' own test, `isWritten`).
 * A currency SIGN written stays a money field. A unit or currency written in WORDS ("US dollars", "kWh/100 km") is a number with bareguard's `quantity: {unit}` (0.41, ruling #87): bareguard reads the number standing right before those exact words.
 * The decimal mark is CODE's pick (`pageDecimal`, the one reader the page money facts use), never the AI's. Nothing written: a number read from text. No `texts` = not known, left as it is.
 * @param {string} kind @param {Record<string, any>} bounds @param {Record<string, string>|null} texts @param {string|null} ruleText the person's own rule text: a sign or unit it writes is kept even when the input has none @returns {{kind: string, bounds: Record<string, any>}}
 */
function signsOnInput(kind, bounds, texts, ruleText) {
  if ((kind !== 'money' && kind !== 'number') || texts === null) return { kind, bounds };
  const all = Object.values(texts).join('\n');
  const written = (/** @type {unknown} */ x) => isWritten(all, String(x)) || (ruleText !== null && isWritten(ruleText, String(x)));
  const { currency: curRaw, unit: uniRaw, decimal, quantity: quantityRaw, ...rest } = bounds;
  // a unit or currency form is trimmed (outer white space off, inner runs made one space) before it is checked: bareguard refuses " US dollars" (money-shape B1)
  const tidy = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.map(tidy) : typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : v);
  const currency = tidy(curRaw);
  const unit = tidy(uniRaw);
  const quantity = isRec(quantityRaw) ? { ...quantityRaw, unit: tidy(quantityRaw.unit) } : quantityRaw;
  if (kind === 'number' && !isRec(quantity)) return { kind, bounds };
  /** the words that stand as the quantity's unit @param {string[]} words @returns {{kind: string, bounds: Record<string, any>}} */
  const asQuantity = (words) => {
    if (words.length === 0) return { kind: 'number', bounds: { ...rest, fromText: true } };
    const mark = pageDecimal(linesOf(all), words);
    return { kind: 'number', bounds: { ...rest, quantity: { unit: words.length === 1 ? words[0] : words, ...(mark === ',' ? { decimal: ',' } : {}) } } };
  };
  if (kind === 'number') return asQuantity(asList(quantity.unit).map(String).filter(written));
  const out = { ...rest };
  const keep = (/** @type {'currency'|'unit'} */ k, /** @type {unknown} */ v) => {
    const kept = asList(v).filter(written);
    if (kept.length) out[k] = Array.isArray(v) ? kept : kept[0];
    return kept;
  };
  const cur = keep('currency', currency);
  const uni = keep('unit', unit);
  if ([...cur, ...uni].some((x) => CURRENCY_SYMBOLS.includes(String(x)))) { // a sign the input writes: money, as before
    if (decimal !== undefined) out.decimal = decimal;
    return { kind, bounds: out };
  }
  const words = [...cur, ...uni].slice(0, 1).map(String);
  // M23 am3: every sign the AI named is one the input does not write (none kept): the unit the input writes after its numbers stands in
  const droppedSign = [...asList(currency), ...asList(unit)].some((x) => CURRENCY_SYMBOLS.includes(String(x)));
  return asQuantity(words.length === 0 && droppedSign ? unitAfterNumbers(all, ruleText ?? '') : words); // words only: the first form the input writes
}

/**
 * One field's bounds, built or refused: the menu check, then grounding. Pure.
 * `others`: the other candidate rules of the line `{n, text}`: a bound not in `ruleText` may be grounded in one of them; `groundedIn` is told each rule number that grounded a bound (`0` = `ruleText`).
 * @param {{kind: string, bounds: unknown, required: boolean, ruleText: string|null, refuse: (what: string, why: string) => void, top?: boolean, others?: {n: number, text: string}[], groundedIn?: Set<number>}} o `ruleText` null = the field has no `~` rule of its own
 * @returns {Record<string, any>}
 */
function buildBounds({ kind, bounds, required, ruleText, refuse, top = true, others = [], groundedIn = new Set() }) {
  /** @type {Record<string, any>} */
  const out = {};
  const given = isRec(bounds) ? bounds : {};
  for (const [k, v] of Object.entries(given)) {
    if (!/** @type {readonly string[]} */ (SHAPE_KINDS[/** @type {keyof typeof SHAPE_KINDS} */ (kind)]).includes(k)) { refuse(k, boundWhyText('not-bound', k, kind)); continue; }
    if (k === 'of') {
      if (!top) { refuse(k, SHAPE_ENTRY_IS_LIST); continue; }
      const entry = typeof v === 'string' ? { kind: v } : isRec(v) ? v : null;
      if (entry === null || !ENTRY_KINDS.includes(String(entry.kind))) { refuse(k, shapeEntryKindsText(ENTRY_KINDS)); continue; }
      const { kind: ek, ...rest } = entry;
      out.of = { kind: ek, ...buildBounds({ kind: String(ek), bounds: rest, required: false, ruleText, refuse, top: false, others, groundedIn }) };
      continue;
    }
    const typed = boundTypeWhy(kind, k, v);
    if (typed !== null) { refuse(k, typed); continue; }
    if (k === 'equals') { // R5
      if (ruleText === null || typeof v !== 'boolean') refuse(k, ruleText === null ? boundWhyText('needs-rule', 'equals') : boundWhyText('boolean', 'equals'));
      else { out[k] = v; groundedIn.add(0); }
      continue;
    }
    if (!GROUNDED_BOUNDS.includes(k)) { out[k] = v; continue; } // a modifier (currency, unit, fromText ...): how the value is read, not a bound
    // R1: only the field's own rule grounds a bound
    if (ruleText === null && !(k === 'minChars' && v === 1 && required)) { refuse(k, boundWhyText('no-rule', k, JSON.stringify(v))); continue; }
    const text = ruleText ?? '';
    /** EVERY rule whose words ground this bound is told to `groundedIn` (0 = the own one, else the candidate rule's number); false = no rule grounds it. The "required text" exemption never credits another rule */
    const ground = (/** @type {string} */ key, /** @type {unknown} */ val) => {
      let hit = false;
      if (boundGrounded(key, val, text, required && writesNoNumber(text))) { groundedIn.add(0); hit = true; }
      else if (key === 'minChars' && val === 1 && required) hit = true; // "has some text" stands as a bound but its rule writes a number: it carries no rule (money-shape B2)
      for (const o of others) if (boundGrounded(key, val, o.text)) { groundedIn.add(o.n); hit = true; }
      return hit;
    };
    if (k === 'values') { // R3: each value on its own
      const good = /** @type {string[]} */ (v).filter((x) => ground(k, x));
      for (const x of /** @type {string[]} */ (v)) if (!good.includes(x)) refuse(`values:${x}`, shapeNotInRuleText(x));
      if (good.length > 0) out.values = good;
      continue;
    }
    if (!ground(k, v)) { refuse(k, boundWhyText('not-in-rule', k, JSON.stringify(v))); continue; }
    out[k] = v;
  }
  if (ruleText !== null) lawOfWords(kind, out, [ruleText, ...others.filter((o) => groundedIn.has(o.n)).map((o) => o.text)].join('; '));
  // an empty range is bareguard's refusal at sign time; say it here, at $0, in the same direction
  for (const [lo, hi] of [['minChars', 'maxChars'], ['minWords', 'maxWords'], ['minEntries', 'maxEntries']]) {
    if (Number.isInteger(out[lo]) && Number.isInteger(out[hi]) && out[lo] > out[hi]) { refuse(hi, boundWhyText('range', hi, lo)); delete out[hi]; }
  }
  return out;
}

/**
 * Keep a relation the AI suggested (compare / requiredWhen / uniqueBy, F413-F415) only when its rule is one of the line's, every field it names stands or `resolve` admits it FOR this relation, the guard holds and bareguard signs it.
 * The guard (code, no word lists for ops or for "twice"): compare = two DIFFERENT fields of the SAME kind, number, money, date or time; uniqueBy = 1 to 5 distinct fields; requiredWhen = target and trigger differ, the trigger is text or oneOf and each value it waits for is in the rule's own words (and in a oneOf trigger's values).
 * A refusal says its plain reason (`refuse(rule, why)`, the rule's own row says it too). `commit` makes the fields of a kept relation stand.
 * @param {{list: unknown, rules: string[], refuse: (rule: number|null, why: string) => void, resolve: (name: unknown, ruleText: string, presenceOnly?: boolean) => {f: ShapeField|null, why: string}, commit: (f: ShapeField) => void}} o
 * @returns {Record<string, any>[]}
 */
function buildRelations({ list, rules, refuse, resolve, commit }) {
  /** @type {Record<string, any>[]} */
  const kept = [];
  for (const r of Array.isArray(list) ? list : []) {
    if (!isRec(r)) { refuse(null, RELATION_NOT_OBJECT); continue; }
    const rule = Number.isInteger(r.fromRule) && r.fromRule >= 1 && r.fromRule <= rules.length ? /** @type {number} */ (r.fromRule) : null;
    if (rule === null) { refuse(null, RELATION_NO_RULE); continue; }
    const text = rules[rule - 1];
    const no = (/** @type {string} */ why) => refuse(rule, why);
    if (!RELATION_KINDS.includes(r.kind)) { no(relationKindText(String(r.kind))); continue; }
    const names = r.kind === 'compare' ? [r.field, r.to] : r.kind === 'requiredWhen' ? [r.target, r.field] : (Array.isArray(r.fields) ? r.fields : []);
    if (r.kind === 'uniqueBy' && (names.length < 1 || names.length > UNIQUE_MAX_FIELDS || new Set(names).size !== names.length)) { no(relationKeyCountText(UNIQUE_MAX_FIELDS, names.join(', '))); continue; }
    const got = names.map((n, i) => resolve(n, text, r.kind === 'requiredWhen' && i === 0));
    const lost = got.find((g) => g.f === null);
    if (lost) { no(lost.why); continue; }
    const fs = /** @type {ShapeField[]} */ (got.map((g) => g.f));
    /** @type {Record<string, any>} */
    let rel;
    if (r.kind === 'compare') {
      if (r.field === r.to) { no(relationSelfText(r.field)); continue; }
      if (!COMPARE_OPS.includes(r.op)) { no(relationOpText(String(r.op))); continue; }
      if (!COMPARE_KINDS.includes(fs[0].kind) || fs[0].kind !== fs[1].kind) { no(relationKindsText(r.field, r.to)); continue; }
      rel = { rule, kind: 'compare', field: r.field, op: r.op, to: r.to };
    } else if (r.kind === 'requiredWhen') {
      if (r.target === r.field) { no(relationSameFieldText(r.field)); continue; }
      if (!WHEN_TRIGGER_KINDS.includes(fs[1].kind)) { no(relationTriggerText(r.field, fs[1].kind)); continue; }
      const vals = Array.isArray(r.in) ? r.in : [];
      const said = vals.length >= 1 && vals.every((v) => typeof v === 'string' && boundGrounded('values', v, text) && (fs[1].kind !== 'oneOf' || !Array.isArray(fs[1].bounds.values) || fs[1].bounds.values.includes(v)));
      if (!said) { no(relationValuesText(r.field)); continue; }
      rel = { rule, kind: 'requiredWhen', target: r.target, field: r.field, in: [...vals] };
    } else rel = { rule, kind: 'uniqueBy', fields: [...names] };
    // bareguard is the judge of whether the relation can be signed with these fields (two money fields that sign different currencies, say): ask it here, at $0
    try { createRubric({ schema: 1, goal: 'relation', inputs: [], checkpoints: { relation: { gating: false, checks: [shapeItemCheck({ fields: [...new Set(fs)].map((f) => ({ name: f.name, spec: fieldSpec(f) })), relations: [rel] }, 'relation')] } } }); } catch (e) {
      no(relationUnsignableText(String(/** @type {any} */ (e)?.message ?? e).replace(/^invalid rubric: \S+ /, ''))); continue;
    }
    for (const f of fs) commit(f);
    kept.push(rel);
  }
  return kept;
}

/**
 * Build the shape of ONE job line from the AI's suggestion, or refuse each part with its plain reason.
 * `relationOnly`: the rule numbers of this line that say what is NOT wanted (CheckBlock.shapeCandidates): no field, bound or item count of their own, only a kept relation carries them.
 * `candidates`: the rule numbers of this line no truth check took (CheckBlock.shapeCandidates); a bound may be grounded in one of them too, and the field then carries that rule. null = every rule of the line.
 * @param {{line: {n: number, text?: string, rules?: string[], rule?: string}, labels: string[], suggestion: unknown, nameRules?: ReturnType<typeof shapeNameRules>, texts?: Record<string, string>|null, relationOnly?: ReadonlySet<number>, candidates?: ReadonlySet<number>|null}} o
 * @returns {LineShape}
 */
export function buildShapeLine({ line, labels, suggestion, nameRules = shapeNameRules(), texts = null, relationOnly = new Set(), candidates = null }) {
  const rules = lineRules(line);
  const said = wordsSaidOn({ text: line.text, rules });
  const jobWords = new Set(words(said));
  const s = isRec(suggestion) ? suggestion : {};
  /** @type {{helper: string, why: string}[]} */
  const refused = [];
  /** @type {Map<number, string>} the plain reason a refusal gives the rule that named it */
  const refusedFor = new Map();
  /** @type {ShapeField[]} */
  const fields = [];
  const seen = new Set();
  const lists = /** @type {[string, unknown][]} */ ([['fields', s.fields], ['extraFields', s.extraFields]]);
  const askedAsTrigger = (/** @type {unknown} */ nm) => (Array.isArray(s.relations) ? s.relations : []).some((/** @type {unknown} */ x) => isRec(x) && x.kind === 'requiredWhen' && x.field === nm);
  for (const [listName, arr] of lists) {
    for (const f of Array.isArray(arr) ? arr : []) {
      const nm = isRec(f) ? f.name : undefined;
      const rule = isRec(f) && Number.isInteger(f.fromRule) && f.fromRule >= 1 && f.fromRule <= rules.length ? /** @type {number} */ (f.fromRule) : null;
      const refuse = (/** @type {string} */ helper, /** @type {string} */ why) => { refused.push({ helper, why }); if (rule !== null && !refusedFor.has(rule)) refusedFor.set(rule, why); };
      if (!isRec(f)) { refuse('schema', shapeEntryNotObjectText(listName)); continue; }
      if (rule !== null && relationOnly.has(rule)) { refuse('relation-only', RELATION_ONLY_RULE_WHY); continue; }
      const nameBad = nameWhy(nm, nameRules);
      if (nameBad !== null) { refuse('name', nameBad); continue; }
      // a oneOf field a requiredWhen waits on, whose values the person's words give only in part, is no oneOf of its own: it would refuse every other value (a `permanent` contract); it is admitted for the relation as text below
      if (f.kind === 'oneOf' && isRec(f.bounds) && Array.isArray(f.bounds.values) && askedAsTrigger(nm) && !f.bounds.values.every((/** @type {unknown} */ v) => typeof v === 'string' && boundGrounded('values', v, rule === null ? '' : rules[rule - 1]))) continue;
      if (seen.has(nm)) { refuse('name', shapeNameUsedTwiceText(nm)); continue; }
      if (f.kind === 'object') { refuse('menu', SHAPE_NESTED_NOT_OFFERED); continue; }
      if (typeof f.kind !== 'string' || !Object.hasOwn(SHAPE_KINDS, f.kind)) { refuse('menu', shapeKindNotOnMenuText(String(f.kind))); continue; }
      const required = f.required === true;
      const ruleText = rule === null ? null : rules[rule - 1];
      const own = rule !== null;
      // R2: an AI-added field with none of its words in the job is Suggested (held out, off until Add); one with a word in the job is job-derived
      const derived = own || words(nm).some((w) => jobWords.has(w));
      // a bound is grounded by the pointed rule or by any other candidate rule of this line (one a field already carries too: a rule may feed several fields); the field carries EVERY rule whose words ground at least one of its bounds
      const others = own ? rules.map((text, i) => ({ n: i + 1, text })).filter((o) => o.n !== rule && !relationOnly.has(o.n) && (candidates === null || candidates.has(o.n))) : [];
      const groundedIn = new Set();
      const { kind: fkind, bounds } = signsOnInput(f.kind, buildBounds({ kind: f.kind, bounds: f.bounds, required, ruleText, refuse: (what, why) => refuse(`${nm}.${what}`, why), others, groundedIn }), texts, ruleText);
      const carried = [...groundedIn].map((n) => (n === 0 ? rule : n)).filter((n) => n !== null);
      // a quantity's unit is a bound too: every candidate rule that writes it carries the field (the pointed one and the others)
      if (rule !== null && isRec(bounds.quantity)) for (const o of [{ n: rule, text: /** @type {string} */ (ruleText) }, ...others]) if (!carried.includes(o.n) && asList(bounds.quantity.unit).some((u) => isWritten(o.text, String(u)))) carried.push(o.n);
      // a field picked for the person's own rule must carry a real bound from that rule, else it checks nothing and the rule stays Not checked
      const hollow = required && !writesNoNumber(ruleText) && !boundGrounded('minChars', 1, ruleText ?? '');
      if (own && (!hasRealBound(bounds, ruleText, hollow) || carried.length === 0)) { refused.push({ helper: 'bound', why: shapeNoLimitText(nm) }); refusedFor.set(/** @type {number} */ (rule), NO_BOUND_WHY); continue; }
      // bareguard is the judge of the field: a combination it refuses (a currency word it has no sign for) is this field's refusal, told in plain words, and never the whole shape's
      try { createRubric({ schema: 1, goal: 'field', inputs: [], checkpoints: { field: { gating: false, checks: [{ id: 'f', rule: 'itemShape', field: 'results', fields: { [nm]: { kind: fkind, ...(required ? { required: true } : {}), ...bounds } } }] } } }); } catch (e) { refuse('bareguard', plainRefusal(nm, /** @type {any} */ (e)?.message ?? e)); continue; }
      seen.add(nm);
      fields.push({ name: nm, kind: fkind, required, bounds, rules: [...new Set(/** @type {number[]} */ (carried))].sort((a, b) => a - b), by: own ? 'you' : 'agent', held: !derived, ...(own ? {} : { why: derived ? 'job-derived' : 'suggested' }) });
    }
  }
  // relations between the fields of one item (compare / requiredWhen / uniqueBy). A field a relation names that the field law refused is admitted FOR that relation (not required, the AI's kind, no bound the person's words do not give,
  // a oneOf whose values are not all in the rule's words is text) and must still be one bareguard accepts; a field a kept relation names stands, on, whatever it was before
  /** @type {Map<string, {f: ShapeField|null, why: string}>} */
  const prospects = new Map();
  // `presenceOnly`: the field a requiredWhen asks to be GIVEN (its target). Code only needs it present, so it is ALWAYS text with no bound and no read option, whatever kind the AI proposed (a money kind would demand a sign the page may not write)
  const resolve = (/** @type {unknown} */ name, /** @type {string} */ ruleText, presenceOnly = false) => {
    const have = fields.find((x) => x.name === name);
    if (have) return { f: have, why: '' };
    const key = String(name);
    const cacheKey = presenceOnly ? `${key}#target` : key;
    const made = prospects.get(cacheKey);
    if (made) return made;
    /** @type {{f: ShapeField|null, why: string}} */
    let out = { f: null, why: relationFieldText(key) };
    const raw = typeof name === 'string' ? [...(Array.isArray(s.fields) ? s.fields : []), ...(Array.isArray(s.extraFields) ? s.extraFields : [])].find((x) => isRec(x) && x.name === name) : undefined;
    if (isRec(raw) && nameWhy(key, nameRules) === null && typeof raw.kind === 'string' && raw.kind !== 'object' && Object.hasOwn(SHAPE_KINDS, raw.kind)) {
      let kind = raw.kind; let given = raw.bounds;
      if (presenceOnly) { kind = 'text'; given = {}; }
      else if (kind === 'oneOf') {
        const vs = isRec(given) && Array.isArray(given.values) ? given.values : [];
        if (!(vs.length >= 1 && vs.every((/** @type {unknown} */ v) => typeof v === 'string' && boundGrounded('values', v, ruleText)))) { kind = 'text'; given = {}; }
      }
      const built = signsOnInput(kind, buildBounds({ kind, bounds: given, required: false, ruleText, refuse: () => {} }), texts, ruleText);
      kind = built.kind;
      const bounds = built.bounds;
      const signs = () => createRubric({ schema: 1, goal: 'field', inputs: [], checkpoints: { field: { gating: false, checks: [{ id: 'f', rule: 'itemShape', field: 'results', fields: { [key]: { kind, ...bounds } } }] } } });
      try {
        signs();
        out = { f: { name: key, kind, required: false, bounds, rules: [], by: 'agent', held: false, why: 'job-derived', rel: true }, why: '' };
      } catch (e) { out = { f: null, why: plainRefusal(key, /** @type {any} */ (e)?.message ?? e) }; }
    }
    prospects.set(cacheKey, out);
    return out;
  };
  const commit = (/** @type {ShapeField} */ f) => { if (!fields.includes(f)) fields.push(f); f.held = false; };
  /** @type {Map<number, string>} the plain reason a refused relation gives the rule that named it */
  const relationRefusedFor = new Map();
  // a field only a relation names stands after the others, in the order the AI sent the fields
  const sent = [...(Array.isArray(s.fields) ? s.fields : []), ...(Array.isArray(s.extraFields) ? s.extraFields : [])].map((x) => (isRec(x) ? x.name : undefined));
  const sentAt = (/** @type {string} */ n) => { const i = sent.indexOf(n); return i < 0 ? Infinity : i; };
  const relations = buildRelations({ list: s.relations, rules, resolve, commit, refuse: (rule, why) => { refused.push({ helper: 'relation', why }); if (rule !== null && !relationRefusedFor.has(rule)) relationRefusedFor.set(rule, relationRefusedText(why)); } });
  // the rule fields in rule order first, then the agent's, in the order sent
  const ordered = [...fields.filter((x) => x.by === 'you').sort((a, b) => (a.rules[0] ?? 0) - (b.rules[0] ?? 0)), ...fields.filter((x) => x.by === 'agent' && !x.rel), ...fields.filter((x) => x.rel).sort((a, b) => sentAt(a.name) - sentAt(b.name))];
  // R4: the item count
  /** @type {{labels: string[], n: number}|null} */
  let itemCount = null;
  const pick = s.itemCountFrom;
  if (Array.isArray(pick) && pick.length > 0) {
    const set = [...new Set(pick.map(String))];
    if (!set.every((x) => labels.includes(x))) refused.push({ helper: 'itemCount', why: shapeNotInputText(set.filter((x) => !labels.includes(x)).map((x) => `"${x}"`).join(', ')) });
    else {
      const says = (/** @type {string} */ label) => {
        const stem = label.replace(/-\d+$/, '').toLowerCase();
        const t = said.toLowerCase();
        // `s?\b` after the stem, read at its place in the whole text (sticky), so \b sees the stem's last character as the tag's regex does
        const end = /s?\b/y;
        return [...t.matchAll(/\b(?:per|each)\s+/g)].some((m) => {
          const at = m.index + m[0].length;
          if (!t.startsWith(stem, at)) return false;
          end.lastIndex = at + stem.length;
          return end.test(t);
        });
      };
      if (set.every(says)) itemCount = { labels: set, n: set.length };
      else refused.push({ helper: 'itemCount', why: SHAPE_COUNT_NOT_IN_WORDS });
    }
  }
  /** @type {ShapeRule[]} */
  const rows = rules.map((text, i) => {
    const n = i + 1;
    const f = ordered.find((x) => x.rules.includes(n));
    // a rule a relation carries has no field of its own: its row is built, the rule's own row says the relation
    if (!f && relations.some((x) => x.rule === n)) return { rule: n, text, state: /** @type {const} */ ('built'), reason: null, name: null };
    return f ? { rule: n, text, state: /** @type {const} */ ('built'), reason: null, name: f.name } : { rule: n, text, state: /** @type {const} */ ('not-checked'), reason: relationRefusedFor.get(n) ?? refusedFor.get(n) ?? NO_FIELD_WHY, name: null };
  });
  const ok = relations.length > 0 || ordered.some((x) => x.by === 'you');
  if (!ok && fields.length === 0 && refused.length === 0 && !isRec(suggestion)) refused.push({ helper: 'schema', why: SHAPE_NONE_SUGGESTED });
  return { line: line.n, ok, fields: ordered, relations, itemCount, rows, refused, reservedChecked: nameRules.reserved !== null };
}

/**
 * Build the shape of every candidate line from the reply's suggestions, each routed to its job line by its own `line`. A suggestion naming no candidate line, or not an object, is refused and listed.
 * @param {{lines: {n: number, text?: string, rules?: string[], rule?: string}[], labels: string[], suggestions: unknown[], nameRules?: ReturnType<typeof shapeNameRules>, texts?: Record<string, string>|null, relationOnly?: readonly {line: number, rule: number}[], candidates?: readonly {line: number, rule: number}[]|null}} o
 * @returns {{built: Record<number, LineShape>, notChecked: Record<string, string>, refused: {line: number|null, helper: string, why: string}[]}}
 * `built` holds only the lines whose shape stands (at least one field from a `~` rule); `notChecked`: `line N: "rule"` -> why, for each rule of a built line no field holds
 */
export function buildShapes({ lines, labels, suggestions, nameRules = shapeNameRules(), texts = null, relationOnly = [], candidates = null }) {
  /** @type {Record<number, LineShape>} */
  const built = {};
  /** @type {Record<string, string>} */
  const notChecked = {};
  /** @type {{line: number|null, helper: string, why: string}[]} */
  const refused = [];
  /** @type {Map<number, unknown[]>} */
  const byLine = new Map(lines.map((l) => [l.n, []]));
  for (const s of suggestions) {
    if (!isRec(s)) { refused.push({ line: null, helper: 'schema', why: SUGGESTION_NOT_OBJECT }); continue; }
    const mine = byLine.get(/** @type {number} */ (s.line));
    if (mine === undefined) { refused.push({ line: Number.isInteger(s.line) ? /** @type {number} */ (s.line) : null, helper: 'line', why: shapeNotAShapeLineText(s.line) }); continue; }
    mine.push(s);
  }
  for (const line of lines) {
    const mine = byLine.get(line.n) ?? [];
    if (mine.length === 0) continue;
    // one shape per line: the first suggestion stands, a second is refused
    if (mine.length > 1) refused.push({ line: line.n, helper: 'line', why: SHAPE_MORE_THAN_ONE });
    const r = buildShapeLine({ line, labels, suggestion: mine[0], nameRules, texts, relationOnly: new Set(relationOnly.filter((x) => x.line === line.n).map((x) => x.rule)), candidates: candidates === null ? null : new Set(candidates.filter((x) => x.line === line.n).map((x) => x.rule)) });
    for (const x of r.refused) refused.push({ line: line.n, ...x });
    if (!r.ok) continue;
    built[line.n] = r;
    for (const row of r.rows) if (row.state === 'not-checked') notChecked[`line ${line.n}: "${row.text}"`] = /** @type {string} */ (row.reason);
  }
  return { built, notChecked, refused };
}

/**
 * The signed spec of one field, as bareguard's `itemShape` reads it: `{kind, required, ...bounds}` (`required` written only when true).
 * @param {ShapeField} f @returns {Record<string, any>}
 */
export const fieldSpec = (f) => ({ kind: f.kind, ...(f.required ? { required: true } : {}), ...f.bounds });
