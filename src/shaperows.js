// borrowed-from: bareloop src/shaperows.js@v0.66.0 (57c735ad)
// borrowed-from: bareloop src/shaperows.js@v0.67.0 (ee2bf367) (M23 piece G: 0c06d0da shapeCountRowKey and its use in shapeRowsOf; the `at least N items` branch of shapeDefaultWords)
// Named ports (fwd differs from the tag): M22 piece B only (relations: relationFieldNames, shapeRelationText, the relation rows, shapeItemCheck's compare / uniqueBy / requiredWhen, shapeExampleItem's compare steps); M22 piece C (e1072715: shapeFieldSentence's number case and shapeExampleItem's number case write the unit); M22 piece E (8838fa8c, 7212e3c0, dfa769ea, c102f2a4: `fieldRulesOf`, a field's `rules`, `shapeRuleRowText`, one row per rule in `shapeRowsOf`, the `rules` validator), without the tag's `default` fields; no `[default]` fields or `cite` (fwd has no source defaults); the sentences are named functions of src/refusalwords.js
// SHAPE JOBS (itemShape), docs/product/ITEM33-BUILD.md "Addendum 2026-11-18: shape jobs", clause 8 "Views" (and the rows' words of clause 4): the WORDS of the shape rows of the one list and the pure readers of a signed close's shape part.
// Modelled on src/sheetrows.js. The ROWS themselves live in the one owner, src/checkblock.js (`setShape`, `rowChoice`); this file only names them and reads them back, so the confirm card, the signed card, the Job tab, the
// Result tab and the report say the same thing.
// THE PART (what the views read and what `rubricStepShapeReds`, `buildStepSpec` and `lineBriefs` sign, check and brief):
//   { class: 'shape', text, fields: [{ name, spec: {kind, required?, ...bounds}, rule?: <the ~ rule number it comes from>, rules?: [<two or more ~ rule numbers>], row?: 'agent' }], minItems?, maxItems?, rules?: [<rule numbers>] }
// Rows of one shape line: a `[you]` row per `~` rule that has a field (the rule's own row, kind `rule`), an `[agent]` row per extra field (kind `shape`, key `L<n>.shape.<name>`), and the line's `[default]` row (key
// `L<n>.$shape`): the answer is a list of items, with the item count when the person's words gave one.
// fwd: isRec from src/isrec.js (M21 item 13)
// fwd: plural from src/plural.js (M21 item 13)
import { plural } from './plural.js';
import { isRec } from './isrec.js';
import { createRubric, rubricVocabulary } from 'bareguard';
import { lineRules, isAmountShape } from './pagebits.js';
import { nameWhy, shapeNameRules, SHAPE_KINDS, RELATION_KINDS } from './shapemenu.js';
import { countCheck, underNumbers } from './blockpick.js';
import {
  ITEMS_RANGE_BAD, SHAPE_RULES_BAD, shapeCannotBeUsedText, shapeListsExactlyText, atLeastText, atMostText, overText, underText, shapeListsText, upperBoundText, atLeastCharsText, atLeastWordsText, shapeOneOfText,
  atLeastEntriesText, shapeListOfText, SHAPE_FIELDS_BAD, shapeFieldNameTwiceText, shapeNameIsFactKeyText, shapeKindOneOfText, SHAPE_RULE_NUMBER_BAD, SHAPE_ROW_BAD, SHAPE_ITEMS_WHOLE,
  relationCompareText, relationRequiredWhenText, relationUniqueText, relationFieldAbsentText, SHAPE_REL_BAD, SHAPE_RELATIONS_BAD, shapeRelationFormText, SHAPE_RELATION_RULE_BAD,
  quantityWordsText,
} from './refusalwords.js';


/** the key of an `[agent]` shape row and of a line's `[default]` shape row @param {number} line @param {string} name */
export const shapeRowKey = (line, name) => `L${line}.shape.${name}`;
/** @param {number} line */
export const shapeDefaultKey = (line) => `L${line}.$shape`;

// borrowed-from: bareloop src/shaperows.js@v0.67.0 (ee2bf367) (M23 piece G: 0c06d0da, shapeCountRowKey, the one owner of the key of a shape part's `[default]` item-count row)
/**
 * The key of the signed row that is a shape part's `[default]` item-count row: the line's own count row (`L<n>.$count`, kind count, built, pointing at this part) when the count came from the job line's words
 * (jobLineCount), else `L<n>.$shape`. ONE owner: the plan card, the Job tab and the Audit (shapeRowsOf) and the Result tab (rowresults.js) read it, so the row cannot be signed under one key and looked up under another.
 * @param {any[]|null} list the signed close's list @param {number} line @param {number} partIndex the index of the shape part in its step's parts @returns {string}
 */
export function shapeCountRowKey(list, line, partIndex) {
  const own = (list ?? []).find((/** @type {any} */ x) => isRec(x) && x.line === line && x.kind === 'count' && x.state === 'built' && isRec(x.part) && x.part.part === partIndex);
  return own ? String(own.key) : shapeDefaultKey(line);
}

/** the words of the `[default]` row of a shape line, drawn only when the person's words gave an item count (hamr 2026-11-18: the card's `$` row is the Not checked line): `exactly 2 items` @param {{min?: number, max?: number}|null} [count] @returns {string|null} */
export function shapeDefaultWords(count = null) {
  if (count && Number.isInteger(count.min) && count.min === count.max) return shapeListsExactlyText(plural(/** @type {number} */ (count.min), 'item', 'items'));
  // borrowed-from: bareloop src/shaperows.js@v0.67.0 (ee2bf367) (M23 piece G: "List N" is at least N, so the line's count has a min and no max; the words are the tag's)
  if (count && Number.isInteger(count.min) && count.max === undefined) return shapeListsText(atLeastText(plural(/** @type {number} */ (count.min), 'item', 'items')));
  return null;
}

/**
 * M19 am11 item 1: the item count a `~` rule's own words ARE ("exactly 4 list items" -> 4 to 4, "at least 3" -> at least 3, "at most 5" -> at most 5), or null. "at most 0" is no item count (bareguard's `maxItems` is at least 1): it stays a pick over the text.
 * @param {string} text @returns {{min?: number, max?: number}|null}
 */
export function itemCountOf(text) {
  const c = /** @type {any} */ (countCheck(text));
  if (!c) return null;
  if (c.rule === 'listItems') return { min: c.value, max: c.value };
  if (c.rule === 'minListItems') return { min: c.value };
  if (c.rule === 'maxListItems' && c.value >= 1) return { max: c.value };
  return null;
}

/**
 * M19 am11: the words of the rule row that holds a signed item count (the `[default]` row's words, `the answer lists exactly N items`, for an exact count; `at least N items` / `at most N items` beside it). Pure.
 * @param {{minItems?: number, maxItems?: number}} part @returns {string|null}
 */
export function shapeCountWords(part) {
  const lo = Number.isInteger(part.minItems) ? /** @type {number} */ (part.minItems) : null;
  const hi = Number.isInteger(part.maxItems) ? /** @type {number} */ (part.maxItems) : null;
  const s = (/** @type {number} */ n) => `${plural(n, 'item', 'items')}`;
  if (lo !== null && lo === hi) return shapeDefaultWords({ min: lo, max: lo });
  const w = [...(lo !== null ? [atLeastText(s(lo))] : []), ...(hi !== null ? [atMostText(s(hi))] : [])];
  return w.length ? shapeListsText(w.join(' and ')) : null;
}

/** why the truth of a shape line's items is not checked: the person judges it at Accept (the Not checked row of every shape line) */
export const SHAPE_TRUTH_PARTS = Object.freeze(['whether each one is true', 'you judge it at Accept']);
export const SHAPE_TRUTH_WORDS = SHAPE_TRUTH_PARTS.join(' \u2014 ');

/** @param {unknown} v @returns {string} */
const q = (v) => (typeof v === 'string' ? `"${v}"` : String(v));

/** the words of a shape card's heading, once above a shape line's rows (code's, never the model's) */
export const SHAPE_HEAD_PARTS = Object.freeze(['Shape checks', "code checks each item's form, not whether it is true"]);
export const SHAPE_HEAD = SHAPE_HEAD_PARTS.join(' \u00B7 ');

/** an upper bound `n` as the person's own form: "under N unit" when their words say under/fewer than/less than/below N+1 (so the signed N is "under N+1"), else "at most N unit" @param {number} n @param {string} unit @param {string} said */
export function upper(n, unit, said) {
  // fwd: the bound words are read by blockpick's `underNumbers` (M21 item 7), so "not under 5" is not read as "under 5"
  return upperBoundText(n, unit, underNumbers(said).includes(n + 1));
}

/** one bound range as words: `at least 3`, `at most 10`, `over 3`, `under 10` @param {Record<string, any>} s @param {string} said @returns {string[]} */
function range(s, said) {
  return [
    ...(s.min !== undefined ? [atLeastText(q(s.min))] : []), ...(s.gt !== undefined ? [overText(q(s.gt))] : []),
    ...(s.max !== undefined ? [typeof s.max === 'number' ? upper(s.max, '', said) : atMostText(q(s.max))] : []), ...(s.lt !== undefined ? [underText(q(s.lt))] : []),
  ];
}

/**
 * A field spec as one plain sentence, written by code from the signed fields, in the person's own form where their words show it ("under 200 characters", not "at most 199"). Pure.
 * @param {Record<string, any>} spec `{kind, required?, ...bounds}` @param {string} [said] the person's own rule for the field @returns {string}
 */
export function shapeFieldSentence(spec, said = '') {
  const s = isRec(spec) ? spec : {};
  /** @type {string} */
  let out;
  switch (s.kind) {
    case 'text': {
      const c = [
        ...(s.minChars === 1 ? ['not empty'] : s.minChars !== undefined ? [atLeastCharsText(s.minChars)] : []), ...(s.maxChars !== undefined ? [upper(s.maxChars, 'characters', said)] : []),
        ...(s.minWords !== undefined ? [atLeastWordsText(s.minWords)] : []), ...(s.maxWords !== undefined ? [upper(s.maxWords, 'words', said)] : []),
      ];
      out = c.length ? c.join(', ') : 'text';
      break;
    }
    case 'number': out = [isRec(s.quantity) && s.quantity.unit !== undefined ? quantityWordsText(s.quantity.unit) : 'a number', ...range(s, said)].join(', '); break;
    case 'money': out = ['an amount of money', ...range(s, said)].join(', '); break;
    case 'date': out = ['a date', ...range(s, said)].join(', '); break;
    case 'time': out = ['a time', ...range(s, said)].join(', '); break;
    case 'url': out = 'a web address'; break;
    case 'oneOf': out = shapeOneOfText(Array.isArray(s.values) ? s.values : []); break;
    case 'boolean': out = s.equals === true ? 'yes' : s.equals === false ? 'no' : 'yes or no'; break;
    case 'list': {
      const c = [...(s.minEntries !== undefined ? [atLeastEntriesText(s.minEntries)] : []), ...(s.maxEntries !== undefined ? [upper(s.maxEntries, 'entries', said)] : []), ...(s.unique === true ? ['no repeats'] : [])];
      out = [shapeListOfText(isRec(s.of) ? shapeFieldSentence(s.of, said) : 'values'), ...c].join(', ');
      break;
    }
    default: out = String(s.kind ?? 'a value');
  }
  return out;
}

/** the `~` rules one field carries, as a list: `rules` (a field that several rules ground) or the single `rule` of a field signed with one (and of every older signed spec); none for a field no rule carries @param {any} f @returns {number[]} */
export const fieldRulesOf = (f) => (isRec(f) ? (Array.isArray(f.rules) ? f.rules.filter(Number.isInteger) : Number.isInteger(f.rule) ? [f.rule] : []) : []);

/** the names of the fields one relation names @param {any} rel @returns {string[]} */
export const relationFieldNames = (rel) => (rel.kind === 'compare' ? [rel.field, rel.to] : rel.kind === 'requiredWhen' ? [rel.target, rel.field] : Array.isArray(rel.fields) ? rel.fields : []).map(String);

/**
 * One relation between the fields of an item as the check row says it (code's words, the one table's): `end km is more than start km`, `if contract is temporary, end date is given`, `no two items share guest and room`.
 * @param {any} rel `{kind, ...}` as signed @param {any[]} fields the part's fields `{name, spec}` (a compare's words depend on the kind of its fields) @returns {string}
 */
export function shapeRelationText(rel, fields) {
  const kindOf = (/** @type {string} */ n) => fields.find((/** @type {any} */ x) => isRec(x) && x.name === n)?.spec?.kind;
  if (rel.kind === 'compare') return relationCompareText({ field: rel.field, op: rel.op, to: rel.to, kind: kindOf(rel.field) });
  if (rel.kind === 'requiredWhen') return relationRequiredWhenText({ trigger: rel.field, values: rel.in, target: rel.target });
  return relationUniqueText({ fields: rel.fields });
}

/**
 * The signed part of ONE shape line, from the fields that stand (the `[you]` rule fields and the `[agent]` fields the person has not dropped or left Suggested).
 * `relations`: the `compare` / `requiredWhen` / `uniqueBy` rules between fields of one item (src/shapebuild.js), each `{rule, kind, ...}`; a field only a relation names is `rel: true` (it has no row of its own, the rule's row says it).
 * @param {{text: string, fields: {name: string, spec: Record<string, any>, rule?: number|null, rules?: number[], by?: 'you'|'agent', rel?: boolean}[], itemCount?: {n?: number, min?: number, max?: number}|null, countRules?: number[], relations?: Record<string, any>[]}} o `countRules` = the `~` rules whose words are the item count
 * @returns {Record<string, any>}
 */
export function buildShapePart({ text, fields, itemCount = null, countRules = [], relations = [] }) {
  const rules = [...new Set([...fields.flatMap((f) => fieldRulesOf(f)), ...countRules, ...relations.map((r) => r.rule)])].sort((a, b) => a - b);
  // M19 am11: the count is `{n}` (code's per-input count: exactly n) or `{min?, max?}` (a `~` rule's own count: at least / at most)
  const lo = itemCount === null ? null : Number.isInteger(itemCount.n) ? itemCount.n : Number.isInteger(itemCount.min) ? itemCount.min : null;
  const hi = itemCount === null ? null : Number.isInteger(itemCount.n) ? itemCount.n : Number.isInteger(itemCount.max) ? itemCount.max : null;
  return {
    class: 'shape', text,
    fields: fields.map((f) => { const fr = fieldRulesOf(f); return { name: f.name, spec: f.spec, ...(fr.length === 1 ? { rule: fr[0] } : fr.length > 1 ? { rules: fr } : {}), ...(f.rel === true ? { rel: true } : f.by === 'agent' ? { row: 'agent' } : {}) }; }),
    ...(relations.length ? { relations: relations.map((r) => ({ ...r })) } : {}),
    ...(lo !== null ? { minItems: lo } : {}), ...(hi !== null ? { maxItems: hi } : {}),
    ...(rules.length ? { rules } : {}),
  };
}

/** the shape part of a rubric-step stage's params, or null: picked by the line's signed CLASS, never by a key of the answer file @param {any} params @returns {any} */
export const shapePartOf = (params) => (isRec(params) && Array.isArray(params.parts) ? params.parts.find((/** @type {any} */ p) => isRec(p) && p.class === 'shape' && Array.isArray(p.fields)) ?? null : null);

/** the signed shape part of job line `n` in a close, or null @param {any} closeDecl @param {number} n */
export function shapePartOfLine(closeDecl, n) {
  for (const st of Array.isArray(closeDecl?.stages) ? closeDecl.stages : []) {
    if (!isRec(st) || st.kind !== 'rubric-step' || !isRec(st.params) || st.params.step !== n) continue;
    const p = shapePartOf(st.params);
    if (p) return p;
  }
  return null;
}

/** the words of one signed field row: `name \u00B7 sentence` (the rule it comes from is the `~ [you]` tag's, the card's heading says what is checked) @param {any} f @param {string[]} rules the line's `~` rules @returns {string} */
export function shapeFieldText(f, rules) {
  const said = fieldRulesOf(f).map((n) => rules[n - 1]).filter((t) => typeof t === 'string').join('; ');
  return `${f.name} \u00B7 ${shapeFieldSentence(f.spec, said)}`;
}

/** the words of the ONE row of a `~` rule: every field the rule feeds (each with all its bounds), then the rule's relations; when a field it feeds is carried by two or more rules, the rule's own words in quotes and an arrow come first, so the rows read apart @param {any[]} fs the fields that carry the rule @param {string[]} rules the line's `~` rules @param {string} rel the rule's relation words ('' = none) @param {number} [rule] the rule this row is @returns {string} */
export function shapeRuleRowText(fs, rules, rel, rule) {
  const text = [...fs.map((f) => shapeFieldText(f, rules)), rel].filter(Boolean).join('; ');
  const said = rule === undefined ? undefined : rules[rule - 1];
  return typeof said === 'string' && fs.some((f) => fieldRulesOf(f).length > 1) ? `"${said}" \u2192 ${text}` : text;
}

/**
 * The shape rows of a signed close, read from its shape parts: one per field (a `[you]` rule row's, an `[agent]` row's), then the line's `[default]` row. A close with no shape part has none.
 * `rule` is the rule a `[you]` row is. Text is code's (never a model's).
 * @param {any} closeDecl @param {any[]|null} [jobLines] the person's numbered lines @param {any[]|null} [signedList] the signed list, when the caller holds it apart from `closeDecl` (the row key of the line's count, shapeCountRowKey)
 * @returns {{line: number, key: string, by: 'you'|'agent'|'default', text: string, name?: string, rule?: number}[]}
 */
export function shapeRowsOf(closeDecl, jobLines = null, signedList = null) {
  const stages = isRec(closeDecl) && Array.isArray(closeDecl.stages) ? closeDecl.stages : [];
  /** @type {{line: number, key: string, by: 'you'|'agent'|'default', text: string, name?: string, rule?: number, shape: true}[]} */
  const out = [];
  for (const st of stages) {
    if (!isRec(st) || st.kind !== 'rubric-step' || !isRec(st.params)) continue;
    const part = shapePartOf(st.params);
    if (!part) continue;
    const n = st.params.step;
    const rules = lineRules((jobLines ?? []).find((/** @type {any} */ l) => isRec(l) && l.n === n));
    const rels = (Array.isArray(part.relations) ? part.relations : []).filter(isRec);
    // a rule a relation carries says the relation in its own row (beside its field, when it has one)
    const relText = (/** @type {number} */ rule) => rels.filter((x) => x.rule === rule).map((x) => shapeRelationText(x, part.fields)).join('; ');
    const shown = part.fields.filter((/** @type {any} */ x) => isRec(x) && x.rel !== true);
    // a field no rule carries (an `[agent]` field) has its own row; a `~` rule has ONE row (in field order, at its first field) naming every field it feeds
    const byRule = (/** @type {any} */ f) => f.row !== 'agent' && fieldRulesOf(f).length > 0;
    const doneRules = new Set();
    for (const f of shown) {
      if (!byRule(f)) { out.push({ line: n, key: shapeRowKey(n, String(f.name)), by: 'agent', text: shapeFieldText(f, rules), name: String(f.name), shape: true }); continue; }
      for (const r of fieldRulesOf(f)) {
        if (doneRules.has(r)) continue;
        doneRules.add(r);
        out.push({ line: n, key: `L${n}.~${r}`, by: 'you', text: shapeRuleRowText(shown.filter((/** @type {any} */ x) => byRule(x) && fieldRulesOf(x).includes(r)), rules, relText(r), r), name: String(f.name), rule: r, shape: true });
      }
    }
    const fieldRules = new Set(part.fields.filter(isRec).flatMap((/** @type {any} */ f) => fieldRulesOf(f)));
    for (const r of [...new Set(rels.map((x) => x.rule))].filter((r) => !fieldRules.has(r))) out.push({ line: n, key: `L${n}.~${r}`, by: 'you', text: relText(r), rule: r, shape: true });
    const dw = shapeDefaultWords(Number.isInteger(part.minItems) ? { min: part.minItems, max: part.maxItems } : null);
    if (dw !== null) out.push({ line: n, key: shapeCountRowKey(Array.isArray(isRec(closeDecl) ? closeDecl.list : null) ? closeDecl.list : signedList, n, Array.isArray(st.params.parts) ? st.params.parts.indexOf(part) : -1), by: 'default', text: dw, shape: true });
  }
  return out;
}

/** bareguard's own worked example item of `itemShape` (its address and values are bareguard's, not ours) @type {Record<string, any>} */
const WORKED = /** @type {any} */ (rubricVocabulary).rules.itemShape.example.output.items[0];

/** the answer field the `itemShape` check reads: the shape answer's one list (the step file is `{"results": [...]}`) */
export const SHAPE_FIELD = 'results';

/**
 * The bareguard `itemShape` check of a signed shape part (clause 6, `buildStepSpec`): the answer field `results`, the item count the person's words gave, and one field spec per signed field.
 * @param {any} part a `shape` part @param {string} id @param {any} [factPart] the step's fact part, when the line is facts+shape @returns {Record<string, any>}
 */
export function shapeItemCheck(part, id, factPart = null) {
  const own = Object.fromEntries((Array.isArray(part.fields) ? part.fields : []).filter(isRec).map((f) => [String(f.name), f.spec]));
  // the relations between fields (bareguard 0.39): `requiredWhen` sits on the target's own spec and replaces its `required`; `compare` and `uniqueBy` sit on the check. A part with none signs exactly what it always did.
  const rels = (Array.isArray(part.relations) ? part.relations : []).filter(isRec);
  for (const r of rels.filter((x) => x.kind === 'requiredWhen' && isRec(own[x.target]))) { const { required: _required, ...rest } = own[r.target]; own[r.target] = { ...rest, requiredWhen: { field: r.field, in: [...r.in] } }; }
  const compare = rels.filter((x) => x.kind === 'compare').map((x) => ({ field: x.field, op: x.op, to: x.to }));
  const uniqueBy = rels.filter((x) => x.kind === 'uniqueBy').map((x) => ({ fields: [...x.fields] }));
  // FACTS + SHAPE (the rules-first spec, verified on real data in the shape-combined round 2 scratch run): the one list is also read by `cited`, and the itemShape is CLOSED, so it lists the keys the fact result carries:
  // `quote` (text, required) and `values` (an object, one OPTIONAL field per signed fact: a number read from text for a money or number fact, text for every other shape). No `claim` key: `cited` reads claims
  // that `flattenStep` builds from the signed fact names. The item COUNT stays with the fact part's own count checks (one fault, one report); the shape part's count is used only when the fact part has none.
  const facts = isRec(factPart) && Array.isArray(factPart.facts) ? factPart.facts.filter(isRec) : null;
  const factCounted = isRec(factPart) && isRec(factPart.count) && (Number.isInteger(factPart.count.min) || Number.isInteger(factPart.count.max));
  const count = facts !== null && factCounted ? {} : { ...(Number.isInteger(part.minItems) ? { minItems: part.minItems } : {}), ...(Number.isInteger(part.maxItems) ? { maxItems: part.maxItems } : {}) };
  const fields = facts === null ? own : {
    quote: { kind: 'text', required: true },
    values: { kind: 'object', fields: Object.fromEntries(facts.map((f) => [String(f.name), isAmountShape(f.shape) ? { kind: 'number', fromText: true } : { kind: 'text' }])) },
    ...own,
  };
  return { id, rule: 'itemShape', field: SHAPE_FIELD, ...count, fields, ...(compare.length ? { compare } : {}), ...(uniqueBy.length ? { uniqueBy } : {}) };
}

/**
 * The SHAPE of a `shape` part (clause 5, called by `rubricStepShapeReds`): its fields are named legally and once, each spec has a kind on the menu, the count is whole numbers, a rule number is a whole number, and bareguard itself
 * accepts the check (`createRubric`, which refuses an impossible bound or a field spec it does not know, naming the path). Pure, never throws.
 * @param {any} part @param {string} w the path of the part @param {(code: string, path: string, detail: string) => void} red
 */
export function shapeShapeReds(part, w, red, factPart = null) {
  const fs = part.fields;
  if (!Array.isArray(fs) || fs.length === 0) { red('invalid-value', `${w}.fields`, SHAPE_FIELDS_BAD); return; }
  const rules = shapeNameRules();
  const seen = new Set();
  fs.forEach((/** @type {any} */ f, /** @type {number} */ i) => {
    const fw = `${w}.fields[${i}]`;
    if (!isRec(f)) { red('invalid-value', fw, '{name, spec, rule?, row?}'); return; }
    const bad = nameWhy(f.name, rules);
    if (bad !== null) red('invalid-value', `${fw}.name`, bad);
    else if (seen.has(f.name)) red('invalid-value', `${fw}.name`, shapeFieldNameTwiceText(f.name));
    else seen.add(f.name);
    if (factPart && (f.name === 'quote' || f.name === 'values')) red('invalid-value', `${fw}.name`, shapeNameIsFactKeyText(f.name));
    if (!isRec(f.spec) || !Object.hasOwn(SHAPE_KINDS, String(f.spec.kind))) red('invalid-value', `${fw}.spec.kind`, shapeKindOneOfText(Object.keys(SHAPE_KINDS)));
    const { rule: one, rules: many } = f;
    if (Object.hasOwn(f, 'rule') && !(Number.isInteger(one) && one >= 1)) red('invalid-value', `${fw}.rule`, SHAPE_RULE_NUMBER_BAD);
    if (Object.hasOwn(f, 'rules') && !(Array.isArray(many) && many.length >= 2 && many.every((/** @type {any} */ x) => Number.isInteger(x) && x >= 1) && !Object.hasOwn(f, 'rule'))) red('invalid-value', `${fw}.rules`, SHAPE_RULES_BAD);
    if (Object.hasOwn(f, 'row') && f.row !== 'agent') red('invalid-value', `${fw}.row`, SHAPE_ROW_BAD);
    if (Object.hasOwn(f, 'rel') && (f.rel !== true || Object.hasOwn(f, 'row') || Object.hasOwn(f, 'rule') || Object.hasOwn(f, 'rules'))) red('invalid-value', `${fw}.rel`, SHAPE_REL_BAD);
  });
  // the relations between fields: a kind bareguard has, a rule number, and only fields the part holds (bareguard then judges the rest in the trial below)
  if (Object.hasOwn(part, 'relations')) {
    if (!Array.isArray(part.relations)) red('invalid-value', `${w}.relations`, SHAPE_RELATIONS_BAD);
    else part.relations.forEach((/** @type {any} */ r, /** @type {number} */ i) => {
      const rw = `${w}.relations[${i}]`;
      if (!isRec(r) || !RELATION_KINDS.includes(r.kind)) { red('invalid-value', rw, shapeRelationFormText(RELATION_KINDS)); return; }
      if (!(Number.isInteger(r.rule) && r.rule >= 1)) red('invalid-value', `${rw}.rule`, SHAPE_RELATION_RULE_BAD);
      const missing = relationFieldNames(r).filter((n) => !fs.some((/** @type {any} */ x) => isRec(x) && x.name === n));
      if (missing.length) red('invalid-value', rw, relationFieldAbsentText(missing.join(', ')));
    });
  }
  for (const k of ['minItems', 'maxItems']) if (Object.hasOwn(part, k) && !(Number.isInteger(part[k]) && part[k] >= (k === 'maxItems' ? 1 : 0))) red('invalid-value', `${w}.${k}`, SHAPE_ITEMS_WHOLE);
  if (Number.isInteger(part.minItems) && Number.isInteger(part.maxItems) && part.minItems > part.maxItems) red('invalid-value', `${w}.maxItems`, ITEMS_RANGE_BAD);
  if (!isRec(part) || fs.some((/** @type {any} */ f) => !isRec(f) || !isRec(f.spec))) return;
  // bareguard is the judge of whether the shape is SIGNABLE: ask it here, at $0
  try {
    createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { shape: { gating: false, checks: [shapeItemCheck(part, 'shape', factPart)] } } });
  } catch (e) {
    red('invalid-value', `${w}.fields`, shapeCannotBeUsedText(String(/** @type {any} */ (e)?.message ?? e)));
  }
}

/** @param {string} iso `YYYY-MM-DD` @param {number} days @returns {string} the date `days` later (an input that is not a plain date is returned as it came) */
const addDays = (iso, days) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m === null ? iso : new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days)).toISOString().slice(0, 10);
};
/** @param {string} hhmm `HH:MM` @param {number} mins @returns {string} the time `mins` later, kept inside the day (an input that is not a plain time is returned as it came) */
const addMinutes = (hhmm, mins) => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (m === null) return hhmm;
  const t = Math.min(Math.max(Number(m[1]) * 60 + Number(m[2]) + mins, 0), 1439);
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
/** how far the left side of a compare op sits from the right one in the example item (a `>` is one step above, a `<` one below, `!=` one apart) */
const COMPARE_STEP = Object.freeze({ '>': 1, '<': -1, '!=': 1 });

/**
 * One worked example item of a shape, written by code from the signed fields (never by a model): a value of each field's kind that the field's own bounds accept, and that keeps every `compare` relation (the left side one step off the right side when its op asks for it).
 * @param {{name: string, spec: Record<string, any>}[]} fields @param {Record<string, any>[]} [relations] the part's relations @returns {Record<string, any>}
 */
export function shapeExampleItem(fields, relations = []) {
  const step = new Map(relations.filter((r) => isRec(r) && r.kind === 'compare').map((r) => [String(r.field), /** @type {Record<string, number>} */ (COMPARE_STEP)[String(r.op)] ?? 0]));
  const one = (/** @type {Record<string, any>} */ s, /** @type {number} */ by = 0) => {
    switch (s.kind) {
      case 'text': {
        if (Number.isInteger(s.minWords) && s.minWords > 0) return Array.from({ length: s.minWords }, () => 'word').join(' ');
        const lo = Math.max(Number.isInteger(s.minChars) ? s.minChars : 1, 1);
        const len = Math.min(Math.max(12, lo), Number.isInteger(s.maxChars) ? s.maxChars : Infinity);
        return 'Example text'.padEnd(len, '.').slice(0, len);
      }
      case 'number': {
        const n = (s.min ?? (s.gt !== undefined ? s.gt + 1 : s.max ?? (s.lt !== undefined ? s.lt - 1 : 1))) + by;
        const u = isRec(s.quantity) ? (Array.isArray(s.quantity.unit) ? s.quantity.unit[0] : s.quantity.unit) : undefined; // a quantity field reads the number before its unit: the example writes it
        return typeof u === 'string' ? `${n} ${u}` : n;
      }
      case 'oneOf': return Array.isArray(s.values) ? s.values[0] : 'value';
      case 'money': { const c = Array.isArray(s.currency) ? s.currency[0] : s.currency; const u = Array.isArray(s.unit) ? s.unit[0] : s.unit; const a = (s.min ?? (s.gt !== undefined ? s.gt + 1 : s.max ?? (s.lt !== undefined ? s.lt - 1 : 10))) + by; return typeof c === 'string' && c.length === 1 ? `${c}${a}` : `${a} ${u ?? c ?? ''}`.trim(); }
      case 'date': return addDays(s.min ?? '2026-01-15', by);
      case 'time': return addMinutes(s.min ?? '09:30', by);
      case 'url': return WORKED.link;
      case 'boolean': return s.equals ?? true;
      case 'list': return isRec(s.of) ? [one(s.of)] : [];
      default: return 'value';
    }
  };
  return Object.fromEntries(fields.map((f) => [f.name, one(f.spec, step.get(f.name) ?? 0)]));
}
