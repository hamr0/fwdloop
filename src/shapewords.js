// borrowed-from: bareloop src/shapewords.js@v0.66.0 (57c735ad)
// Named ports (fwd differs from the tag): M22 piece B only (the relation reds); the sentences are named functions of src/refusalwords.js, not the tag's `refusalWords('shape-item', ...)` rows; no piece C (quantity) or E words
// One wording differs from v0.61.0, by hamr's ask on 2026-11-20: the `(it is ...)` words of a `not-a-list` gap say `plain text`, `a number` and so on (MEASURED_WORDS), where v0.61.0 prints bareguard's raw `type:string`.
// SHAPE JOBS (itemShape), docs/product/ITEM33-BUILD.md "Addendum 2026-11-18: shape jobs", clause 7 "Words": the plain sentence of a bareguard `itemShape` gap, so a red says what to fix and never a raw code.
// bareguard's item reds read `#<i>:<path>:<reason>` (0-based item, dotted path, `name[j]` for a list entry; reasons `missing`, `wrong-type`, `not-one-of`, `bad-number|money|date|time|url`, `wrong-value`, `under`, `over`,
// `too-short|too-long:chars|words:<n><|><bound>`, `unknown-field:<key>`, and a list's `not-a-list`, `unreadable`, `count-under|count-over:<n><|><bound>`, `too-many:<n>><cap>`, `duplicate`); an item with no field part is
// `#<i>:item-not-object` or `#<i>:unreadable`. The three relations of bareguard 0.39 add `#<i>:<field>:compare-failed:<op>:<to>`, `#<i>:<field>:compare-unlike[:<op>:<to>]`, `#<i>:<path>:missing-when:<trigger>` and `#<j>:duplicate-of:<i>:<k>` (the
// FIRST holder `i`, the `k`-th `uniqueBy` of the check); their sentences need the signed part (the values a requiredWhen waits for, the fields of a key, the kind of the compared fields), so the readers pass it. The whole-field gaps are `missing`, `unreadable`, `not-a-list`, `too-many`, `count-under`, `count-over`. A gap carries names, counts and bounds, never the worker's values, so
// neither does a sentence here. The item is shown 1-based ("item 2" for `#1`). A reason this table does not know falls back to its raw text: nothing is dropped.
// Pure. `plainShapeGap` is called by src/rubricstep.js `plainStepGap`; `plainShapeItem` and `itemFieldOf` by src/rowresults.js.

import {
  AT_MOST, MEASURED_WORDS, MEASURED_SOMETHING_ELSE, SHAPE_ITEM_TAILS, itemNotObjectText, itemUnreadableText, itemUnknownFieldText, itemFieldTooLongText, itemFieldTooShortText, itemEntriesAtMostText,
  itemEntriesAtLeastText, itemTooManyText, itemFieldUnknownText, itemFieldTailText, itemReasonText, itemFieldReasonText, gapMissingText, gapUnreadableText, gapNotAListText, gapTooManyText, gapTooManyEntriesText,
  gapCountUnderText, gapCountOverText, gapMoreProblemsText, gapCannotCheckText, itemCompareFailedText, itemCompareUnlikeText, itemMissingWhenText, itemDuplicateOfText,
} from './refusalwords.js';
export { MEASURED_WORDS };

/** the measured value of a `not-a-list` gap in a person's words, or `something else` when none came @param {unknown} measured @returns {string} */
export function measuredWords(measured) {
  if (measured === undefined || measured === null) return MEASURED_SOMETHING_ELSE;
  return Object.hasOwn(MEASURED_WORDS, String(measured)) ? MEASURED_WORDS[/** @type {keyof typeof MEASURED_WORDS} */ (String(measured))] : String(measured);
}

/** one path as words: `tags[2]` is `tags, entry 3` (entries count from 1 for a person) @param {string} path @returns {string} */
const pathWords = (path) => path.replace(/\[(\d+)\]/g, (_m, j) => `, entry ${Number(j) + 1}`);

/** the signed relations of one kind in a shape part (none when no part is given) @param {any} part @param {string} kind @returns {any[]} */
const relationsOf = (part, kind) => (Array.isArray(part?.relations) ? part.relations.filter((/** @type {any} */ x) => x !== null && typeof x === 'object' && x.kind === kind) : []);
/** the kind of a signed field of the part, or undefined @param {any} part @param {string} name @returns {string|undefined} */
const fieldKindOf = (part, name) => (Array.isArray(part?.fields) ? part.fields.find((/** @type {any} */ x) => x !== null && typeof x === 'object' && x.name === name)?.spec?.kind : undefined);

/**
 * Split one item red into its item (0-based), its field path (null when the red is about the item as a whole) and its reason. Null when the text is not an item red.
 * @param {unknown} item @returns {{i: number, path: string|null, reason: string}|null}
 */
export function parseShapeItem(item) {
  const m = /^#(\d+):(.*)$/s.exec(String(item));
  if (!m) return null;
  const rest = m[2];
  const i = Number(m[1]);
  if (rest === 'item-not-object' || rest === 'unreadable' || rest.startsWith('unknown-field:') || rest.startsWith('duplicate-of:')) return { i, path: null, reason: rest };
  const at = rest.indexOf(':');
  return at < 0 ? { i, path: null, reason: rest } : { i, path: rest.slice(0, at), reason: rest.slice(at + 1) };
}

/** the field a red names, as the signed spec names it: the first name of the path, a list entry's `[j]` and a nested `.name` left off @param {unknown} item @returns {string|null} */
export function itemFieldOf(item) {
  const p = parseShapeItem(item);
  return p && p.path !== null ? p.path.split(/[.[]/)[0] : null;
}

/**
 * One item red as a plain sentence: `item 2: "summary" is too long (201 characters, at most 200)`.
 * @param {unknown} item `#<i>:<path>:<reason>` @param {any} [part] the signed shape part: a relation's red names fields and values only it holds (without it the sentence says what the red alone says) @returns {string}
 */
export function plainShapeItem(item, part = null) {
  const p = parseShapeItem(item);
  if (p === null) return String(item);
  const at = `item ${p.i + 1}`;
  const r = p.reason;
  if (p.path === null) {
    if (r === 'item-not-object') return itemNotObjectText(at);
    if (r === 'unreadable') return itemUnreadableText(at);
    if (r.startsWith('unknown-field:')) return itemUnknownFieldText(at, r.slice('unknown-field:'.length));
    const d = /^duplicate-of:(\d+):(\d+)$/.exec(r);
    if (d) {
      const key = relationsOf(part, 'uniqueBy')[Number(d[2])];
      return itemDuplicateOfText(at, Number(d[1]) + 1, key ? key.fields : undefined);
    }
    return itemReasonText(at, r);
  }
  const cmp = /^compare-failed:([^:]+):(.+)$/.exec(r);
  if (cmp) return itemCompareFailedText(at, p.path, cmp[1], cmp[2], fieldKindOf(part, p.path));
  const unlike = /^compare-unlike(?::([^:]+):(.+))?$/.exec(r);
  if (unlike) return itemCompareUnlikeText(at, p.path, unlike[2]);
  const when = /^missing-when:(.+)$/.exec(r);
  if (when) {
    const rel = relationsOf(part, 'requiredWhen').find((x) => x.target === p.path && x.field === when[1]);
    return itemMissingWhenText(at, p.path, when[1], rel ? rel.in : undefined);
  }
  const f = `"${pathWords(p.path)}"`;
  const w = /^(too-short|too-long):(chars|words):(\d+)([<>])(\d+)$/.exec(r);
  if (w) {
    const unit = w[2] === 'chars' ? 'characters' : 'words';
    return w[1] === 'too-long' ? itemFieldTooLongText(at, f, w[3], unit, w[5]) : itemFieldTooShortText(at, f, w[3], unit, w[5]);
  }
  const c = /^(count-under|count-over):(\d+)([<>])(\d+)$/.exec(r);
  if (c) return c[1] === 'count-over' ? itemEntriesAtMostText(at, f, c[2], c[4]) : itemEntriesAtLeastText(at, f, c[2], c[4]);
  const t = /^too-many:(\d+)>(\d+)$/.exec(r);
  if (t) return itemTooManyText(at, f, t[1], t[2]);
  if (r.startsWith('unknown-field:')) return itemFieldUnknownText(at, f, r.slice('unknown-field:'.length));
  if (Object.hasOwn(SHAPE_ITEM_TAILS, r)) return itemFieldTailText(at, f, SHAPE_ITEM_TAILS[/** @type {keyof typeof SHAPE_ITEM_TAILS} */ (r)]);
  return itemFieldReasonText(at, f, r);
}

/**
 * One bareguard `itemShape` gap as plain lines (one per item red, or one for a whole-field gap).
 * @param {{at: string, file: string, field?: string}} where `at` = `line N`, `file` = the step file's path, `field` = the answer field holding the items (default `results`)
 * @param {any} g the gap @param {any} [part] the signed shape part (words of a relation's red) @returns {string}
 */
export function plainShapeGap({ at, file, field = 'results' }, g, part = null) {
  const f = `"${field}"`;
  switch (g.kind) {
    case 'missing': return gapMissingText(at, file, f);
    case 'unreadable': return gapUnreadableText(at, f, file);
    case 'not-a-list': return gapNotAListText(at, f, file, measuredWords(g.measured));
    case 'too-many': return gapTooManyText(at, f, g.measured, g.limit);
    case 'too-many-entries': return gapTooManyEntriesText(at, f, g.measured, g.limit);
    case 'count-under': return gapCountUnderText(at, f, g.measured, g.limit);
    case 'count-over': return gapCountOverText(at, f, g.measured, g.limit);
    case 'item-shape': {
      const items = Array.isArray(g.items) ? g.items : [];
      const lines = items.map((/** @type {unknown} */ it) => `${at}: ${plainShapeItem(it, part)}`);
      const more = typeof g.itemsTotal === 'number' ? g.itemsTotal - items.length : 0;
      return [...lines, ...(more > 0 ? [gapMoreProblemsText(at, more)] : [])].join('\n');
    }
    default: return gapCannotCheckText(at, String(g.kind));
  }
}

/** the number of reds a gap counts for the stage's trend number: each item red is one, a whole-field gap is one @param {any} g @returns {number} */
export const shapeGapCount = (g) => (g.kind === 'item-shape' ? (typeof g.itemsTotal === 'number' ? g.itemsTotal : Array.isArray(g.items) ? g.items.length : 1) : 1);

/**
 * The inverse of {@link plainShapeItem}: the item red (`#<i>:<path>:<reason>`) a plain sentence of ours says, or null when the text is none of ours. A red run records only the close's plain gap lines (the per-row record
 * is the final close's), so the Result tab's grid reads them back through this; a test walks every reason through both directions.
 * @param {string} text `item 3: "status" is not one of the allowed values` @returns {string|null}
 */
export function shapeItemOfPlain(text) {
  const t = String(text).trim();
  let m = /^item (\d+) (?:is not an object with named fields|could not be read|has a field "(.*)" that the job does not ask for)$/s.exec(t);
  if (m) { const i = Number(m[1]) - 1; return t.endsWith(itemNotObjectText('')) ? `#${i}:item-not-object` : t.endsWith(SHAPE_ITEM_TAILS.unreadable) ? `#${i}:unreadable` : `#${i}:unknown-field:${m[2]}`; }
  m = /^item (\d+): "(.*?)" (.*)$/s.exec(t);
  if (!m) return null;
  const i = Number(m[1]) - 1;
  const path = m[2].replace(/, entry (\d+)/g, (_x, j) => `[${Number(j) - 1}]`);
  const r = m[3];
  const at = (/** @type {string} */ reason) => `#${i}:${path}:${reason}`;
  let w = /^is too (long|short) \((\d+) (characters|words), (?:at most|at least) (\d+)\)$/.exec(r);
  if (w) return at(`too-${w[1]}:${w[3] === 'characters' ? 'chars' : 'words'}:${w[2]}${w[1] === 'long' ? '>' : '<'}${w[4]}`);
  w = /^has (\d+) entries, (at most|at least) (\d+) (?:are allowed|are required)$/.exec(r);
  if (w) return at(`count-${w[2] === AT_MOST ? 'over' : 'under'}:${w[1]}${w[2] === AT_MOST ? '>' : '<'}${w[3]}`);
  w = /^has too many entries to check \((\d+) against a limit of (\d+)\)$/.exec(r);
  if (w) return at(`too-many:${w[1]}>${w[2]}`);
  const table = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(SHAPE_ITEM_TAILS).map(([reason, tail]) => [tail, reason])));
  return Object.hasOwn(table, r) ? at(table[r]) : null;
}
