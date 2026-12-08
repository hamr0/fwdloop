// borrowed-from: bareloop src/sheetbuild.js@v0.60.0 (`buildSheetChecks`, and the `line` routing field `buildSheetLine` strips; bareloop copied `buildSheetLine` from this file, M17 am2/am3, so it stays as it is)
// M17 am2 + am3 (docs/wiki/the-module-ladder.md "M17 am2", "M17 am3"): the ONE builder of the sheet checks of a line. The AI never writes a sheet check: what it sends on the row-edit reply (`sheetChecks`) is read here only as a typed SUGGESTION (bareguard's rule fields plus the `covers` numbers); code refuses or builds every one on bareguard's shapes and writes the check itself.
// Ported from poc/f195-agentrows/build.mjs (F195 PASS, $0); no class code, no send-back loop, no word-to-column guess, no per-case validator patch.
//   refusals (each by bareguard, in this order): the vocabulary (rule, op), the line's sheets, the schema (a field of the rule), `columnAt` (a column of the sheet's header), `checkTables`
//   (and its problems), `groundedLiterals` (a number or date in the person's own words), `claimSchema` (an answer box), `unclearNumbers` (M25 am1c: a column read as numbers that `columnNumbers` says is no number column; code's own, not bareguard's), and for a `table` check `runTableChecks` on the sheet frozen at draft time.
//   placement (am3 item 1): every suggestion that passes all of them is BUILT. A cells (answer) check is placed before a table check, then in the order sent. A cells check is a RULE ROW's check when none of the
//   rules it covers is held by an earlier rule row, else (or when it covers no rule) its own `[agent]` row. M25 am1 item 1 (replaces M17 am7 item 1 for a table check a rule's `covers` names): a `table` check
//   (a file check: row math, every cell a number, no blanks, row count, no duplicates) is placed by the same rule, so the `~` rule it covers is checked by code on the input sheet and shown as the person's `[you]` row.
//   A `table` check that covers no rule (or only rules an earlier row holds) is still its own `[agent]` row, on by default, covering nothing (M17 am7). Nothing is hidden; nothing sits beside a rule's row.
// One writer per field: `id`, `claim`, `covers` and `table` (when absent and the line reads one sheet) are assigned here. A rule row's id is `l<line>r<rules>`, an agent row's `l<line>a<k>`; the claim is the id.
// What this throws away: a suggestion's `id`, `claim`, `text` (and its `covers`: an agent row's is only the rule no rule row holds); a refused suggestion's check (only its reason is kept, on the rules it named).
// Third outcomes, named: a suggestion that is not an object, names no rule or op bareguard has, a table it cannot read, a column that is no header: refused with that helper's words; a rule that no
// check holds is Not checked with the last refusal that named it, or the no-pick sentence (`REASON.noPick`).
// fwd: isRec from src/isrec.js (M21 item 13)
import { isRec } from './isrec.js';
import { rubricVocabulary, claimSchema, groundedLiterals } from 'bareguard';
import { SHEET_RULES, sheetCheckColumns, sheetCheckReds, bareguardChecks, unclearNumberColumn } from './sheetchecks.js';
import { tableCheckFailsOnInput } from './sheetrun.js';
import { isColumnChoiceRule } from './sheetoffer.js';
import { rulesOfLine } from './sheetblock.js';
import { wordsSaidOn } from './pagebits.js';
import { REASON } from './reasons.js';
import { sheetNotOneOfText, notFieldOfCheckText, notColumnOfText, notInYourWordsText, NO_ANSWER_BOX, TABLE_CHECK_FAILS, unclearNumbersText, SUGGESTION_NOT_OBJECT, notASheetLineText } from './refusalwords.js';

const V = /** @type {any} */ (rubricVocabulary);

/** the fields of a suggestion code does not read: it names every check itself */
export const SUGGESTION_DROPPED = Object.freeze(['id', 'claim', 'text', 'covers']);

/**
 * @param {any} ai a suggestion as the AI sent it @returns {{covers: number[], fields: Record<string, any>}}
 */
export function toSuggestion(ai) {
  /** @type {Record<string, any>} */
  const fields = {};
  if (isRec(ai)) for (const [k, v] of Object.entries(ai)) if (!SUGGESTION_DROPPED.includes(k)) fields[k] = v;
  return { covers: isRec(ai) && Array.isArray(ai.covers) ? ai.covers : [], fields };
}

/**
 * @typedef {{check: any, covers: number[]}} Placed
 * @typedef {{line: number, rule: number, text: string, table: string, what: string, rows: number[]}} RuleFail a file check the rule holds that already fails on the draft's sheet (M25 am1b); `rows` the sheet's own failing row numbers (am1c), none for a count
 * @typedef {{rule: number, text: string, state: 'built'|'column'|'agent-row'|'not-checked', reason: string|null, id: string|null}} RuleState
 * @param {{line: {n: number, text?: string, rules?: string[], guardrail?: string, rule?: string}, tables: Record<string, {header: string[], rows: any[]}>, suggestions: any[]}} o
 * @returns {Promise<{rows: RuleState[], ruleRows: Placed[], agentRows: Placed[], defaultRows: Placed[], checks: any[], refused: {helper: string, why: string}[], ruleFails: RuleFail[]}>}
 */
export async function buildSheetLine({ line, tables, suggestions }) {
  const rules = rulesOfLine(line);
  const roles = Object.keys(tables);
  const words = wordsSaidOn({ text: line.text, rules });
  /** @type {{helper: string, why: string}[]} */
  const refused = [];
  /** @type {Map<number, string>} */
  const refusedFor = new Map();
  /** @type {RuleFail[]} */
  const ruleFails = [];
  /** @type {{nums: number[], fields: Record<string, any>}[]} */
  const buildable = [];
  for (const src of suggestions) {
    const s = toSuggestion(src);
    const nums = [...new Set(s.covers)].filter((n) => Number.isInteger(n) && n >= 1 && n <= rules.length && !isColumnChoiceRule(rules[n - 1])).sort((a, b) => a - b);
    const refuse = (/** @type {string} */ helper, /** @type {string} */ why) => { refused.push({ helper, why }); for (const n of nums) if (!refusedFor.has(n)) refusedFor.set(n, why); };
    const f = s.fields;
    if (!SHEET_RULES.includes(f.rule) || !isRec(V.rules[f.rule]?.ops) || !Object.hasOwn(V.rules[f.rule].ops, f.op)) { refuse('vocabulary', `no ${String(f.rule)} op "${String(f.op)}"`); continue; }
    const role = typeof f.table === 'string' ? f.table : roles.length === 1 ? roles[0] : null;
    if (role === null || !roles.includes(role)) { refuse('tables', sheetNotOneOfText(String(f.table))); continue; }
    // `line` is the reply's own routing field (src/sheetoffer.js `sheetSuggestProp`), read by buildSheetChecks, never part of a check
    // `decimals` is code's alone (M25 E): an AI-sent one is dropped, `withDecimals` puts on exactly the comma columns
    const { line: _line, decimals: _own, ...own } = f;
    const check = { ...own, table: role };
    const bad = Object.keys(check).filter((k) => k !== 'rule' && !Object.hasOwn(V.rules[f.rule].fields, k));
    if (bad.length > 0) { refuse('schema', notFieldOfCheckText(bad.join(', '), f.rule)); continue; }
    const probe = { id: 'probe', ...check, ...(f.rule === 'cells' ? { claim: 'probe' } : {}) };
    const cols = sheetCheckColumns(probe).filter((c) => !tables[role].header.includes(c));
    if (cols.length > 0) { refuse('columnAt', notColumnOfText(cols[0], role)); continue; }
    const reds = sheetCheckReds([probe], line.n, tables);
    if (reds.length > 0) { refuse('checkTables', reds[0].replace(/^declaration: line \d+: /, '')); continue; }
    const miss = groundedLiterals(bareguardChecks([probe])[0], words).missing;
    if (miss.length > 0) { refuse('groundedLiterals', notInYourWordsText(miss[0].kind, JSON.stringify(miss[0].value))); continue; }
    if (f.rule === 'cells' && claimSchema(bareguardChecks([probe])[0]) === null) { refuse('claimSchema', NO_ANSWER_BOX); continue; }
    // M25 am1c: a check that reads a column as numbers is refused when `columnNumbers` (the one reader) says the column is no number column (unclear cells like `1,250`, or both styles mixed)
    const unclear = unclearNumberColumn(probe, tables[role]);
    if (unclear !== null) { refuse('unclearNumbers', unclearNumbersText(unclear.column, unclear.cell)); continue; }
    if (f.rule === 'table') {
      const fail = tableCheckFailsOnInput(probe, tables);
      // M25 am1b: a file check a `~` rule holds that fails on the draft's sheet is no Not checked: the draft is stopped, naming the rule and the rows (src/drafter.js). With no rule it is refused as before (M10b am5).
      if (fail !== null && nums.length > 0) { for (const n of nums) ruleFails.push({ line: line.n, rule: n, text: rules[n - 1], table: role, what: fail.what, rows: fail.rows }); continue; }
      if (fail !== null) { refuse('runTableChecks', TABLE_CHECK_FAILS); continue; }
    }
    buildable.push({ nums, fields: check });
  }
  // placement: answer (cells) checks first, then the order sent (a stable sort)
  const order = buildable.map((b, i) => ({ b, i })).sort((x, y) => (x.b.fields.rule === 'cells' ? 0 : 1) - (y.b.fields.rule === 'cells' ? 0 : 1) || x.i - y.i).map((x) => x.b);
  /** @type {Map<number, string>} */
  const held = new Map();
  /** @type {Map<number, string>} */
  const coveredByAgent = new Map();
  /** @type {Placed[]} */
  const ruleRows = [];
  /** @type {Placed[]} */
  const agentRows = [];
  for (const b of order) {
    const asRule = b.nums.length > 0 && b.nums.every((n) => !held.has(n) && !coveredByAgent.has(n));
    const id = asRule ? `l${line.n}r${b.nums.join('_')}` : `l${line.n}a${agentRows.length + 1}`;
    // an [agent] row shows only a rule no rule row holds and no earlier [agent] row shows (F195's rule: never shown nowhere, never two rows); `row: 'agent'` is the tag's own typed field (src/sheetblock.js)
    const shown = asRule ? b.nums : b.fields.rule === 'table' ? [] : b.nums.filter((n) => !held.has(n) && !coveredByAgent.has(n));
    const check = { id, ...b.fields, ...(b.fields.rule === 'cells' ? { claim: id } : {}), covers: shown, ...(asRule ? {} : { row: 'agent' }) };
    if (asRule) { for (const n of b.nums) held.set(n, id); ruleRows.push({ check, covers: b.nums }); } else { for (const n of shown) coveredByAgent.set(n, id); agentRows.push({ check, covers: shown }); }
  }
  /** @type {RuleState[]} */
  const rows = rules.map((text, i) => {
    const n = i + 1;
    if (isColumnChoiceRule(text)) return { rule: n, text, state: 'column', reason: null, id: null };
    if (held.has(n)) return { rule: n, text, state: 'built', reason: null, id: /** @type {string} */ (held.get(n)) };
    if (coveredByAgent.has(n)) return { rule: n, text, state: 'agent-row', reason: null, id: /** @type {string} */ (coveredByAgent.get(n)) };
    return { rule: n, text, state: 'not-checked', reason: refusedFor.get(n) ?? REASON.noPick, id: null };
  });
  // M25 am1a: a step whose only checks are file (`table`) checks answers nothing, so code adds its own `$` count check (bareguard `count`) on one column the first file check reads (else the sheet's first column).
  // It is no rule row and no [agent] row (so no Drop): its `row: 'default'` is the tag's typed field (src/sheetblock.js), the AI answers it in the claim box and code checks it.
  const all = [...ruleRows, ...agentRows].map((p) => p.check);
  /** @type {Placed[]} */
  const defaultRows = [];
  // The count is always prepared (M25 am1a self-review): src/checkblock.js `buildSheetPartOf` adds it exactly when the checks that stand after Drop / Add hold no cells check. `checks` carries it only when every check built is a file check.
  if (all.length > 0) {
    const id = `l${line.n}d1`;
    const t = tables[all[0].table];
    // bareguard `count` counts non-blank cells: among the columns the first file check reads, the first with no blank cell counts every row; none such (or none read) keeps the first column
    const cols = sheetCheckColumns(all[0]);
    const full = cols.find((c) => { const i = t.header.indexOf(c); return i >= 0 && t.rows.every((r) => String(r.cells[i] ?? '').trim() !== ''); });
    defaultRows.push({ check: { id, rule: 'cells', table: all[0].table, claim: id, op: 'count', column: full ?? cols[0] ?? t.header[0], covers: [], row: 'default' }, covers: [] });
  }
  return { rows, ruleRows, agentRows, defaultRows, checks: [...all, ...(all.every((c) => c.rule === 'table') ? defaultRows.map((p) => p.check) : [])], refused, ruleFails };
}

// borrowed-from: bareloop src/sheetbuild.js@v0.60.0 (`buildSheetChecks`: the suggestions and the sheet lines in, one result per line out; the check block (`setSheet`) holds the rows. fwd's own `buildSheetChecks` rewrote a declaration's
// `close.sheet` per step; the declaration is now made from the block's rows by src/blockassemble.js)
/**
 * Build the checks of every sheet line from the reply's suggestions, each routed to its job line by its own `line`. Every sheet line in `lines` gets a result, a line with no suggestion included (its rules are
 * then Not checked with the no-pick sentence, never silently nothing). A suggestion that names no sheet line, or is not an object, is refused and listed with its helper.
 * @param {{lines: {n: number, text?: string, rules?: string[], guardrail?: string, rule?: string}[], tables: Record<string, {header: string[], rows: any[]}>, suggestions: any[]}} o
 * @returns {Promise<{built: Record<number, Awaited<ReturnType<typeof buildSheetLine>>>, checks: any[], notChecked: Record<string, string>, refused: {line: number|null, helper: string, why: string}[], ruleFails: RuleFail[]}>}
 * `ruleFails` (M25 am1b): a rule's file check that fails on the draft's sheet, one per rule it covers; the drafter stops the draft on any. `notChecked`: `line N: "rule"` -> the refusal that named it (or `REASON.noPick`), for each rule of a sheet line that no check holds
 */
export async function buildSheetChecks({ lines, tables, suggestions }) {
  /** @type {Record<number, Awaited<ReturnType<typeof buildSheetLine>>>} */
  const built = {};
  /** @type {Record<string, string>} */
  const notChecked = {};
  /** @type {{line: number|null, helper: string, why: string}[]} */
  const refused = [];
  /** @type {RuleFail[]} */
  const ruleFails = [];
  /** @type {Map<number, any[]>} */
  const byLine = new Map(lines.map((l) => [l.n, []]));
  for (const s of suggestions) {
    if (!isRec(s)) { refused.push({ line: null, helper: 'schema', why: SUGGESTION_NOT_OBJECT }); continue; }
    const mine = byLine.get(/** @type {number} */ (s.line));
    if (mine === undefined) { refused.push({ line: Number.isInteger(s.line) ? s.line : null, helper: 'line', why: notASheetLineText(s.line) }); continue; }
    mine.push(s);
  }
  for (const line of lines) {
    const r = await buildSheetLine({ line, tables, suggestions: byLine.get(line.n) ?? [] });
    built[line.n] = r;
    for (const x of r.refused) refused.push({ line: line.n, ...x });
    ruleFails.push(...r.ruleFails);
    for (const row of r.rows) if (row.state === 'not-checked') notChecked[`line ${line.n}: "${row.text}"`] = /** @type {string} */ (row.reason);
  }
  return { built, checks: lines.flatMap((l) => built[l.n].checks), notChecked, refused, ruleFails };
}

/**
 * M17 am5 / P5 (fwd's own, kept from the declaration-rewriting builder): the green steps that read a sheet and hold no check after the build (no suggestion, or none code could build), each with its rules as Not-checked lines
 * and the refusal that named each (else the no-pick sentence). What class such a step gets is the caller's to decide (src/blockassemble.js closeUnbuiltSheetSteps); this file writes no class.
 * @param {{declaration: any, lines: {n: number, text?: string, rules?: string[], guardrail?: string, rule?: string}[], roles: string[], notChecked: Record<string, string>}} o
 * @returns {{line: number, lost: string[]}[]}
 */
export function unbuiltSheetLines({ declaration, lines, roles, notChecked }) {
  /** @type {{line: number, lost: string[]}[]} */
  const unbuilt = [];
  for (const st of isRec(declaration) && Array.isArray(declaration.steps) ? declaration.steps : []) {
    if (!isRec(st) || !isRec(st.close) || st.close.class !== 'green' || (Array.isArray(st.close.sheet) && st.close.sheet.length > 0) || isRec(st.close.cited) || !Number.isInteger(st.fromLine)) continue;
    if (!Array.isArray(st.reads) || !st.reads.some((/** @type {string} */ r) => roles.includes(r)) || unbuilt.some((u) => u.line === st.fromLine)) continue;
    const line = lines.find((l) => l.n === st.fromLine);
    const rules = line ? rulesOfLine(line).filter((r) => !isColumnChoiceRule(r)) : [];
    if (rules.length === 0) continue;
    unbuilt.push({ line: st.fromLine, lost: rules.map((r) => `line ${st.fromLine}: "${r}" \u2014 ${notChecked[`line ${st.fromLine}: "${r}"`] ?? REASON.noPick}`) });
  }
  return unbuilt;
}
