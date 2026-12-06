// M10 amendment 16 (docs/wiki/the-module-ladder.md "M10 amendment 16"): shape guardrails are settled the way item 3-4 settle a source's words.
// One AI call suggests, per guardrail, ONE check from bareguard's own list (`rubricVocabulary`) or none; CODE keeps a suggestion only if its rule is on
// the list, every number is one the guardrail names and every word is a word of the guardrail; the person picks (src/drafter.js asks, src/panel/author.js
// takes the answer); the plan carries only the checks picked. The drafter writes no check of its own.
// The prompt, the per-rule answer form and the keep-or-drop are the ones F144c proved (docs/logs/FINDINGS.md F144c).
// Throws away: a suggestion's `id`, `field`, `strict`, `text` (code sets them, or they never decide); every guardrail that code scopes out; what the model says in words.
// fwd: isRec from src/isrec.js (M21 item 13)
import { isRec } from './isrec.js';
import { rubricVocabulary } from 'bareguard';
import { lineRules } from './pagebits.js';
import { isCellsPath } from './closers.js';
import { plainWords, OFFERED } from './checkwords.js';

export { plainWords, OFFERED };
import { isCountable, keepOrDrop, countCheck, wordsSaid } from './blockpick.js';
import { HOW_TO_ANSWER } from './pageask.js';
import { CANT_CHECK_WORDS, NO_ENTRY_WHY, cantCheckQuestionText, proposeQuestionText } from './refusalwords.js';

/** the one tool the suggestion call is forced to use */
export const SUGGEST_TOOL = 'suggest_checks';
const VOCAB = /** @type {Record<string, {description: string, fields: Record<string, {type: string, required?: boolean}>}>} */ (rubricVocabulary.rules);
/** fields code sets, or that never decide: never offered, never kept */
const IGNORED = new Set(['id', 'field', 'text', 'strict']);

// ---- scope, decided by CODE before the call ------------------------------------------------------------------------------------------------
/** @param {any[]|undefined} sources the job's signed inputs @returns {boolean} a CSV file or a web page routes its guardrails to another signed part (M10 items 1-3, M12) */
export const hasRoutingInput = (sources) => (sources ?? []).some((s) => (s.kind === 'file' && isCellsPath(s.path)) || s.kind === 'page');
/**
 * A guardrail goes to this call unless the job signs an input that routes its guardrails elsewhere AND the guardrail is not a count code can check (M10 am23: words, items, sections)
 * (the one thing the shape reader still takes in such a job). A page job whose guardrail is a count therefore counts as in (F144b caveat).
 * @param {any[]|undefined} sources @param {string} g @returns {'in'|'out'}
 */
export const codeScope = (sources, g) => (hasRoutingInput(sources) && !isCountable(g) ? 'out' : 'in');

/**
 * Every guardrail rule on a step line (not a signed ask or send line) that this call settles, in line order. `rule` is the rule's number on its line (the one
 * number `leftRules`, `ruleNo` and the answers use); a repeated text on a line is one rule here, asked once.
 * @param {{n: number, guardrail?: string}[]} lines `parseSignedText`'s lines @param {{asks?: {line: number}[], sends?: {line: number}[], sources?: any[]}} arbiter
 * @returns {{line: number, rule: number, text: string}[]}
 */
export function scopedRules(lines, arbiter) {
  const skip = new Set([...(arbiter?.asks ?? []), ...(arbiter?.sends ?? [])].map((x) => x.line));
  /** @type {{line: number, rule: number, text: string}[]} */
  const out = [];
  for (const l of Array.isArray(lines) ? lines : []) {
    if (skip.has(l.n)) continue;
    const seen = new Set();
    lineRules({ rule: l.guardrail }).forEach((text, i) => {
      const key = text.trim().toLowerCase();
      if (seen.has(key) || codeScope(arbiter?.sources, text) !== 'in') return;
      seen.add(key);
      out.push({ line: l.n, rule: i + 1, text });
    });
  }
  return out;
}

/**
 * The rules the suggestion call offers for a draft: `scopedRules` less the ones a kept page or sheet fact already serves (the look tied it: line + rule number).
 * @param {{n: number, guardrail?: string}[]} lines @param {any} arbiter @param {{line: number, forRule?: number}[]} facts `look.facts` + the sheets' facts
 */
export const offerRules = (lines, arbiter, facts) => scopedRules(lines, arbiter).filter((r) => isCountable(r.text) || !facts.some((f) => f.line === r.line && f.forRule === r.rule));

// ---- code's keep-or-drop: src/blockpick.js (M20 am8 item 3: keepOrDrop and countCheck have one body there) ----------------------------------------------------------

// ---- the call: prompt, answer form -------------------------------------------------------------------------------------------------------
const vocabBlock = OFFERED.map((r) => `- ${VOCAB[r].description}`).join('\n');
export const SUGGEST_SYSTEM = `You help a person turn the guardrails written under the lines of a job into mechanical checks.
You are given the job's lines. Under a line, its guardrails are numbered g1, g2, ... You are also given the checks the checker can run.

For EACH guardrail, call ${SUGGEST_TOOL} with one entry: the one check from the list that checks exactly what that guardrail says, or the rule "none".

Rules:
- Use only a rule from the list below, with only the fields that rule takes. Do not set id, field, strict or text: code sets them.
- Use only numbers the guardrail itself states, and only words the guardrail itself contains. Never add a section name, phrase or number the guardrail does not state.
- Suggest \`sections\` or \`sectionWords\` only when the guardrail itself names the sections.
- A guardrail like 'all under N words' is about the whole answer. 'under / fewer than / below / less than N words': use maxWords N-1 (a rule that says under N fails at N). 'more than / over N words': use minWords N+1. 'at most / no more than / up to N words': maxWords N. 'at least / no fewer than N words': minWords N.
- If no check on the list checks exactly what the guardrail says (it is about content, sources, prices, columns, or a count the list cannot check exactly), answer "none". A check that is weaker than, or different from, the guardrail is worse than "none".
- Answer for every guardrail once, using the line number and the guardrail number shown.

Checks the checker can run (rule({ fields })):
${vocabBlock}`;

/**
 * The user message: the job's lines, and under a line only the guardrails this call settles, numbered by their rule number on the line.
 * @param {{n: number, text: string}[]} lines @param {{line: number, rule: number, text: string}[]} scoped @returns {string}
 */
export function suggestUserText(lines, scoped) {
  const out = ['The job:'];
  for (const l of lines) {
    out.push(`${l.n}. ${l.text}`);
    for (const s of scoped) if (s.line === l.n) out.push(`   g${s.rule}: ${s.text}`);
  }
  return out.join('\n');
}

const JSON_TYPE = { integer: { type: 'integer', minimum: 1 }, 'string-list': { type: 'array', minItems: 1, items: { type: 'string' } } };
/** @param {string} rule @returns {object} one variant of the answer form: exactly that rule's own fields, nothing else */
function variant(rule) {
  /** @type {Record<string, any>} */
  const properties = { line: { type: 'integer', description: 'the job line number' }, guardrail: { type: 'integer', description: 'the guardrail number under that line (g1 = 1)' }, rule: { const: rule } };
  const required = ['line', 'guardrail', 'rule'];
  if (rule !== 'none') {
    for (const [k, f] of Object.entries(VOCAB[rule].fields)) {
      if (IGNORED.has(k)) continue;
      properties[k] = /** @type {Record<string, any>} */ (JSON_TYPE)[f.type];
      if (f.required) required.push(k);
    }
  }
  return { type: 'object', properties, required, additionalProperties: false };
}
/** the forced tool's parameter schema: one `anyOf` variant per offered rule, plus `none` */
export const SUGGEST_SCHEMA = Object.freeze({
  type: 'object',
  properties: { checks: { type: 'array', description: 'One entry per guardrail.', items: { anyOf: [...OFFERED, 'none'].map(variant) } } },
  required: ['checks'],
  additionalProperties: false,
});

/**
 * What the call's answer comes to, one row per scoped guardrail: the check kept (or null) and why it was dropped. A guardrail the answer never mentions is
 * dropped as `no entry`; an entry for a guardrail that was not sent is ignored. `aiOther`: the AI's words pick when it read the rule the other way than code (M23 A).
 * @param {{line: number, rule: number, text: string}[]} scoped @param {any} args the tool call's arguments
 * @returns {{line: number, rule: number, text: string, check: Record<string, any>|null, why: string|null, aiOther?: Record<string, any>}[]}
 */
export function rowsFromAnswer(scoped, args) {
  const entries = Array.isArray(args?.checks) ? args.checks : [];
  return scoped.map((s) => {
    const e = entries.find((/** @type {any} */ x) => x?.line === s.line && x?.guardrail === s.rule);
    const res = e === undefined ? /** @type {ReturnType<typeof keepOrDrop>} */ ({ kept: false, why: NO_ENTRY_WHY }) : keepOrDrop(s.text, e);
    if (res.kept) return { ...s, check: res.check, why: null };
    // M10 am27 (3): a count rule is never "I can't check this"; with nothing kept from the call, CODE proposes the check its own readers name
    const own = countCheck(s.text);
    // borrowed-from: bareloop src/checkpick.js@v0.67.1 (f87fc10a) (e70c5ddf, 60804e47, M24 piece A 5a10977e): a words rule the AI read the OTHER way is kept beside code's reading, so the person is told (the question counts toward the 3); the AI's reading is kept only when its number is a whole number above 0
    const isWords = (/** @type {any} */ c) => c?.rule === 'minWords' || c?.rule === 'maxWords';
    const aiOther = e !== undefined && isWords(e) && isWords(own) && wordsSaid(s.text) && e.rule !== own?.rule && Number.isInteger(e.value) && e.value > 0 ? { rule: e.rule, value: e.value } : null;
    return { ...s, check: own, why: own ? null : res.why, ...(aiOther ? { aiOther } : {}) };
  });
}

// ---- the asks (words are item 4's) -----------------------------------------------------------------------------------------------------
export { CANT_CHECK_WORDS };

/**
 * The asks for the rows: `Line n, guardrail "<…>": I propose <check in plain words>.` for a kept check, `Line n, guardrail "<…>": I can't check this. Your own words, or
 * Not checked?` when nothing was kept. A proposal is not counted toward am1's cap; a can't-check ask is (am16 (5)).
 * @param {ReturnType<typeof rowsFromAnswer>} rows
 * @returns {{line: number, rule: number, source: 'look', ask: 'check'|'no-check', ruleText: string, question: string, reading?: string, check?: Record<string, any>, counted: boolean}[]}
 */
export function checkAsks(rows) {
  return rows.map((r) => {
    if (r.check === null) {
      return { line: r.line, rule: r.rule, source: 'look', ask: 'no-check', ruleText: r.text, counted: true, question: cantCheckQuestionText(r.line, r.text, HOW_TO_ANSWER(r.line, false)) };
    }
    const words = plainWords(/** @type {any} */ (r.check));
    return { line: r.line, rule: r.rule, source: 'look', ask: 'check', ruleText: r.text, counted: false, reading: words, check: r.check, question: proposeQuestionText(r.line, r.text, words, HOW_TO_ANSWER(r.line, true)) };
  });
}

// ---- the shape of a pick (M10 am16); the plan's checks are built by the list (src/checkblock.js), not here -------------------------------------------------------------------------------------
/**
 * @typedef {{line: number, rule: number, check: Record<string, any>|null, own?: boolean}} Pick
 *   `check` = the check the person agreed to (null for their own words); `own` = their own words
 */
// borrowed-from: bareloop src/checkpick.js@0408a8f (retentionOf, 890affa; adapted to fwdloop's one close per line: a unit is one cited fact of the line's step)
/**
 * M10 am27 (4) RETENTION record of one draft (record only, counts, no words). Per job line: `aiParts` = the cited facts the drafter wrote on that line (a `cited` close counts once per
 * fact, at least 1), `kept` = how many are still in the final declaration, `dropped` = what code removed, `picks` = the line has the person's picks; `classAsked` / `classFinal`
 * = the line's close class as the drafter sent it and as it ended. Pure.
 * @param {any} drafted the declaration as the drafter sent it @param {any} final the declaration the draft ended with @param {any[]|null|undefined} jobLines @param {Iterable<number>} [pickLines]
 * @returns {{line: number, aiParts: number, kept: number, dropped: number, picks: boolean, classAsked: string|null, classFinal: string|null}[]}
 */
export function retentionOf(drafted, final, jobLines, pickLines = []) {
  if (!isRec(drafted) || !Array.isArray(drafted.steps) || !isRec(final) || !Array.isArray(final.steps)) return [];
  const stepsOn = (/** @type {any} */ d, /** @type {number} */ n) => d.steps.filter((/** @type {any} */ st) => isRec(st) && st.fromLine === n);
  const units = (/** @type {any[]} */ steps) => steps.reduce((/** @type {number} */ sum, /** @type {any} */ st) => (isRec(st.close) && isRec(st.close.cited) ? sum + Math.max(1, Array.isArray(st.close.cited.facts) ? st.close.cited.facts.length : 0) : sum), 0);
  const classOf = (/** @type {any[]} */ steps) => (isRec(steps[0]?.close) && typeof steps[0].close.class === 'string' ? steps[0].close.class : null);
  const withPicks = new Set(pickLines);
  return (Array.isArray(jobLines) ? jobLines : []).filter((l) => isRec(l) && Number.isInteger(l.n)).map((l) => {
    const was = stepsOn(drafted, l.n); const now = stepsOn(final, l.n);
    const aiParts = units(was);
    const kept = Math.min(aiParts, units(now));
    return { line: l.n, aiParts, kept, dropped: aiParts - kept, picks: withPicks.has(l.n), classAsked: classOf(was), classFinal: classOf(now) };
  });
}
