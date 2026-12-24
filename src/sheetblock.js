// M10b piece 4 (docs/wiki/the-module-ladder.md "M10b amendment 2", items 4 and 7): the ONE builder of what a job line that reads a sheet shows -
//   { guardrails, checked: [{id, name, words, covers, text}], notChecked: [guardrail, ...] | 'none' }
// from the signed declaration (the step's `close.sheet`, each check's `covers` tag) and the job line's own `~` rules. After a run, `record` (the
// the `sheet` section of `line-checks.json`, lines, src/sheet-record.js) adds to each check its verdict and what was found: `{ok, found}`. Every surface (the Chat plan card, the Job tab, the
// Result tab, the Audit's check rows) shows this block's strings; none of them words a check itself.
// Throws away: the check's id, claim and the other typed fields that do not change what it says (src/sheetchecks.js `sheetCheckSentence` drops them too).
// A green "found" is the step's OWN claimed value in plain words (a number, or a count of rows / days / bands / groups); a string claim (a looked-up cell) is never
// repeated, because it is cell text. A red "found" is bareguard's gap words (row numbers and counts), never a cell's text.
// Third outcomes, named: a line the run never reached (no record) carries no verdict; a check the record lacks carries none (the page shows no mark).
import { plural } from './plural.js';
import { labelled, tagged, sheetByOf } from './checkwords.js';
import { isDeepStrictEqual } from 'node:util';
import { rubricVocabulary } from 'bareguard';
import { lineRules } from './pagebits.js';
import { sheetCheckSentence } from './sheetchecks.js';
import { isColumnChoiceRule } from './sheetoffer.js';
import { REASON } from './reasons.js';
import { SHEET_CHECK_NAME_FALLBACK, SHEET_GAP_FALLBACK, SHEET_CHECK_WORDS } from './refusalwords.js';
import { isRec } from './isrec.js';
import { sharedChecks } from './sheetclaims.js';

/** the short plain name of each bareguard op (the ONE table; a test fails when bareguard gains an op this table does not name). `noDuplicates` and `noEmpty` add the column. */
export const SHEET_OP_NAMES = Object.freeze({
  count: 'count', countEmpty: 'empty count', countIf: 'count', uniqueCount: 'unique count',
  sum: 'sum', sumIf: 'sum', average: 'average', averageIf: 'average', median: 'median', min: 'min', max: 'max',
  found: 'found', lookup: 'lookup', rows: 'rows', topN: 'top', duplicates: 'duplicates', groupTotals: 'group totals', percentOfTotal: 'percent of total',
  band: 'bucket', daysBetween: 'days between', daysSince: 'date', earliest: 'earliest date', latest: 'latest date',
  allNumbers: 'all numbers', allDates: 'all dates', noEmpty: 'no empty', noDuplicates: 'no duplicate', rowCount: 'row count', rowMath: 'row math', noEmptyRows: 'no empty rows',
});

/** the ops of bareguard that a name is needed for @returns {string[]} */
export function vocabularyOps() {
  const V = /** @type {any} */ (rubricVocabulary);
  return [...new Set(['cells', 'table'].flatMap((r) => Object.keys(V.rules[r].ops)))];
}

/** @param {any} check a bareguard cells / table check @returns {string} the short name: `rows`, `count`, `sum`, `no duplicate Invoice #` ... */
export function sheetCheckName(check) {
  if (!isRec(check)) return SHEET_CHECK_NAME_FALLBACK;
  // M27 item 4: code's own count of the rows handed to the AI is named as the AI's
  if (check.rule === 'cells' && check.op === 'rowCount') return SHEET_CHECK_WORDS.aiRowCount();
  const base = Object.hasOwn(SHEET_OP_NAMES, check.op) ? /** @type {Record<string, string>} */ (SHEET_OP_NAMES)[check.op] : String(check.op);
  return (check.op === 'noDuplicates' || check.op === 'noEmpty') && typeof check.column === 'string' ? `${base} ${check.column}` : base;
}

/**
 * What the step claimed for one check, in plain words (a green check's "found"). Null when the claim has nothing to say (a `table` check, a missing box, a string).
 * @param {any} check @param {unknown} claims the step's answer @returns {string|null}
 */
export function sheetFoundWords(check, claims) {
  if (!isRec(check) || typeof check.claim !== 'string' || !isRec(claims) || !isRec(/** @type {any} */ (claims)[check.claim])) return null;
  const box = /** @type {Record<string, any>} */ (/** @type {any} */ (claims)[check.claim]);
  if (typeof box.value === 'number' || typeof box.value === 'boolean') return typeof box.value === 'boolean' ? (box.value ? 'yes' : 'no') : String(box.value);
  if (Array.isArray(box.rows)) return plural(box.rows.length, 'row', 'rows');
  if (Array.isArray(box.keys)) return plural(box.keys.length, 'row', 'rows');
  if (Array.isArray(box.values)) return plural(box.values.length, 'value', 'values');
  if (Array.isArray(box.totals)) return plural(box.totals.length, 'group', 'groups');
  if (isRec(box.days)) return plural(Object.keys(box.days).length, 'row', 'rows');
  if (isRec(box.bands)) return plural(Object.keys(box.bands).length, 'row', 'rows');
  return null;
}

/** M17 am2: a check code built has code's own name: `l<line>r<rules>` (a rule row's) or `l<line>a<k>` (an `[agent]` row's); a plan whose checks all have one is an M17 plan (its card shows the list only) @param {unknown} id */
export const isCodeBuiltId = (id) => typeof id === 'string' && /^l\d+[rad]\d+(_\d+)*$/.test(id);

/** M17 am3: who a sheet check comes from: code's `row: 'agent'` (a second check on a rule, its own `[agent]` row) is `agent` whatever it shows, M25 am1a's `row: 'default'` (the count code adds to a file-only step) is `default`; else the one rule (`sheetByOf`) @param {any} c @param {string[]} rules */
export const sheetByCheck = (c, rules) => (c?.row === 'agent' ? 'agent' : c?.row === 'default' ? 'default' : sheetByOf(rules));

/** @param {any} l a job line `{rules?, guardrail?, rule?}` @returns {string[]} its `~` rules, numbered from 1 by position */
export const rulesOfLine = (l) => lineRules({ ...(Array.isArray(l?.rules) ? { rules: l.rules } : {}), rule: l?.guardrail ?? l?.rule });

/** M16 am4: the words of one sheet check without its tag - the ONE composition (the block's `text` and the list row both use it) @param {string} name @param {string} words @param {string} cw @returns {string} */
export const sheetPlainText = (name, words, cw) => [name, ...(words === name ? [] : [words]), ...(cw ? [cw] : [])].join(' \u2014 ');

/** the "covers ..." words of one check @param {string[]} rules @returns {string} "" when it covers none */
export const coversWords = (rules) => rules.map((r) => `covers "${r}"`).join(' · ');

/**
 * The block of every job line whose step reads a sheet. A line qualifies when its green step carries `close.sheet`, or (with `csvRoles`) reads a CSV input and carries no
 * older `close.columns` / `close.cited` check (then every guardrail is Not checked).
 * @param {{declaration: any, lines: Array<{n: number, rules?: string[], guardrail?: string, rule?: string}>, csvRoles?: string[], record?: any}} o
 *   `record` = the `sheet` section of `line-checks.json` (`{lines: [...]}`), only after a run
 * @returns {Array<{line: number, codeBuilt: boolean, guardrails: string[], checked: Array<{id: string, name: string, words: string, covers: string[], coversWords: string, by: 'you'|'agent'|'default', text: string, ok?: boolean, found?: string}>, notChecked: string[]|'none'}>}
 */
export function sheetLineBlocks({ declaration, lines, csvRoles = [], record }) {
  const out = [];
  if (!isRec(declaration) || !Array.isArray(declaration.steps)) return out;
  const seen = new Set();
  const onList = Array.isArray(declaration.checkList) && declaration.checkList.some((/** @type {any} */ r) => isRec(r) && r.kind === 'sheet');
  for (const st of declaration.steps) {
    if (!isRec(st) || !isRec(st.close) || st.close.class !== 'green' || !Number.isInteger(st.fromLine) || seen.has(st.fromLine)) continue;
    const hasSheet = Array.isArray(st.close.sheet) && st.close.sheet.length > 0;
    const readsCsv = Array.isArray(st.reads) && st.reads.some((/** @type {string} */ r) => csvRoles.includes(r));
    if (!hasSheet && (!readsCsv || st.close.columns !== undefined || st.close.cited !== undefined)) continue;
    seen.add(st.fromLine);
    const guardrails = rulesOfLine((Array.isArray(lines) ? lines : []).find((l) => l.n === st.fromLine));
    const covered = new Set();
    const tried = Array.isArray(record?.lines) ? record.lines.filter((/** @type {any} */ l) => isRec(l) && l.n === st.fromLine && Number.isInteger(l.try)) : [];
    const newest = tried.reduce((/** @type {any} */ m, /** @type {any} */ l) => (m === null || l.try >= m.try ? l : m), null);
    // M24 am1 item 5: a sumIf / countIf reads its found words from the rows box it shares (sheetclaims.js sharedChecks)
    const shared = hasSheet ? sharedChecks(st.close.sheet) : [];
    const checked = (hasSheet ? st.close.sheet : []).map((/** @type {any} */ c, /** @type {number} */ i) => {
      const nums = Array.isArray(c.covers) ? c.covers.filter((/** @type {unknown} */ x) => Number.isInteger(x) && /** @type {number} */ (x) >= 1 && /** @type {number} */ (x) <= guardrails.length) : [];
      for (const x of nums) covered.add(x);
      const rules = [...new Set(nums)].sort((a, b) => a - b).map((x) => guardrails[x - 1]);
      const name = sheetCheckName(c);
      const words = sheetCheckSentence(c);
      const cw = coversWords(rules);
      /** @type {any} */
      const by = sheetByCheck(c, rules);
      const e = { id: typeof c.id === 'string' ? c.id : '', name, words, covers: rules, coversWords: cw, by, text: onList ? tagged(sheetPlainText(name, words, cw), by) : labelled(sheetPlainText(name, words, cw), 'agent') }; // hamr 2026-11-14: a plan whose list has sheet rows tags a check by where it comes from; an older plan keeps M10 am22 (4)'s `[agent]`
      const res = newest && Array.isArray(newest.results) ? newest.results.find((/** @type {any} */ r) => isRec(r) && r.id === c.id) : undefined;
      if (isRec(res) && typeof res.ok === 'boolean') {
        e.ok = res.ok;
        if (res.ok) {
          const f = sheetFoundWords(shared[i], newest.claims);
          e.found = f === null ? `${name} checked` : `${name} checked — ${f}`;
        } else {
          const gap = typeof res.result === 'string' ? res.result.split('\n').map((/** @type {string} */ x) => x.trim().replaceAll(`${e.id}: `, '')).filter(Boolean).join('; ') : '';
          e.found = `${name} — ${gap || SHEET_GAP_FALLBACK}`;
        }
      }
      return e;
    });
    const notChecked = guardrails.filter((r, i) => !isColumnChoiceRule(r) && !covered.has(i + 1));
    out.push({ line: st.fromLine, guardrails, checked, codeBuilt: hasSheet && st.close.sheet.every((/** @type {any} */ c) => isCodeBuiltId(c?.id)), notChecked: notChecked.length === 0 ? /** @type {'none'} */ ('none') : notChecked });
  }
  return out;
}

/**
 * The guardrail rules of a sheet step that no check covers, as the drafter's Not-checked lines (`line N: "rule" - <reason>`): the block's own
 * `notChecked`, one list for the plan card and the drafter's saved record.
 * M17 am2: `built` (the builder's answer, src/sheetbuild.js) gives the reason a rule is Not checked (the refusal that named it).
 * @param {any} declaration @param {Array<{n: number, rules?: string[], guardrail?: string, rule?: string}>} lines @param {string[]} csvRoles @param {{notChecked: Record<string, string>}} [built] @returns {string[]}
 */
export function uncoveredRules(declaration, lines, csvRoles, built) {
  if (csvRoles.length === 0) return [];
  return sheetLineBlocks({ declaration, lines, csvRoles }).flatMap((b) => (b.notChecked === 'none' ? [] : b.notChecked
    .map((r) => `line ${b.line}: "${r}" \u2014 ${built?.notChecked[`line ${b.line}: "${r}"`] ?? REASON.noPick}`)));
}

/** @param {any} arbiter @returns {string[]} the roles of the signed sources that are a CSV file (the sheets a check reads) */
export function csvRolesOf(arbiter) {
  return (Array.isArray(arbiter?.sources) ? arbiter.sources : [])
    .filter((/** @type {any} */ s) => isRec(s) && s.kind !== 'page' && typeof s.path === 'string' && s.path.toLowerCase().endsWith('.csv') && typeof s.role === 'string')
    .map((/** @type {any} */ s) => s.role);
}

/** one value of a claim in the words of a line: text as it is, anything else as JSON */
const claimShow = (/** @type {unknown} */ v) => (typeof v === 'string' ? v : JSON.stringify(v));

/**
 * M10b am4: the step's answer (its claim boxes) value by value, one line each: `invoiceCount: 8`, `daysPastDue: row 2 -> 124`. A list is one line per entry (a list of row
 * numbers reads `row N`); a map is one line per key (`row <key> -> <value>`). An empty list or map reads `<name>: none`, never no line.
 * Throws away: nothing but the box's own key (`value`, `rows`, `days`...), which the line's words already say.
 * @param {unknown} claims the step's answer @returns {string[]}
 */
export function claimLines(claims) {
  const out = [];
  if (!isRec(claims)) return out;
  for (const [name, box] of Object.entries(/** @type {Record<string, any>} */ (claims))) {
    if (!isRec(box)) { out.push(`${name}: ${claimShow(box)}`); continue; }
    for (const [key, v] of Object.entries(box)) {
      if (Array.isArray(v)) {
        if (v.length === 0) out.push(`${name}: none`);
        for (const e of v) out.push(`${name}: ${key === 'rows' || key === 'keys' ? 'row ' : ''}${claimShow(e)}`);
      } else if (isRec(v)) {
        if (Object.keys(v).length === 0) out.push(`${name}: none`);
        for (const [k, e] of Object.entries(v)) out.push(`${name}: row ${k} \u2192 ${claimShow(e)}`);
      } else out.push(`${name}: ${claimShow(v)}`);
    }
  }
  return out;
}

/**
 * M10b am4: what an ask card shows for the claim boxes it was given. The step is the sheet step whose saved try (the `sheet` section of `line-checks.json`) holds exactly these claims; its block is
 * the Result tab's own (`sheetLineBlocks`, that try's verdicts), and `answer` is the claims value by value. Null when no saved try matches: the caller then keeps the old line.
 * @param {{claims: unknown, declaration: any, lines: Array<{n: number, rules?: string[], guardrail?: string, rule?: string}>, csvRoles?: string[], record?: any}} o
 * @returns {{block: ReturnType<typeof sheetLineBlocks>[number], answer: string[]}|null}
 */
export function askSheetCard({ claims, declaration, lines, csvRoles = [], record }) {
  if (!isRec(claims) || !Array.isArray(record?.lines)) return null;
  const same = record.lines.filter((/** @type {any} */ l) => isRec(l) && Number.isInteger(l.try) && Number.isInteger(l.n) && isDeepStrictEqual(l.claims, claims));
  const newest = same.reduce((/** @type {any} */ m, /** @type {any} */ l) => (m === null || l.try >= m.try ? l : m), null);
  if (newest === null) return null;
  const block = sheetLineBlocks({ declaration, lines, csvRoles, record: { lines: [newest] } }).find((b) => b.line === newest.n);
  return block ? { block, answer: claimLines(claims) } : null;
}
