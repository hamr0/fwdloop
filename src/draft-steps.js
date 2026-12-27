// M4d amendment 15: the Chat card's list of what a draft really did, as PROGRESS only. ONE function builds it (here), from the draft's own log.json and
// its declaration; the page only renders it. It sits outside the readout (never signed, never hashed).
//
// One line per step: { id, label, status: 'done' | 'failed', details: [] } where the label is the step's name with its facts joined by " · ". No detail
// lines, folds, try lines or raw checker text. A draft that ends red has one plain reason on its plan-checks line and, when the plain words say what
// to do, one `checks-fix` line (`note: true`: no ✓/✗) under it. The try-by-try history is `triesOf` (the Audit Draft group reads the same function).
// Throws away: the log's per-round tokens, the model's replies, the questions, and every try but the count of refused ones.
// Third outcomes: no log -> null (nothing to list); a cost that is null reads "cost unknown", an incomplete sum reads "at least $X", never 0.

import { plural } from './plural.js';
import { costText, NO_MODEL_ID_WORD, REPLY_BROKEN_RETRY_OUTCOME } from './refusalwords.js';

// M21 am9 item 3: what the draft line names when no model id was recorded (one word for the draft and the revise lists): NO_MODEL_ID_WORD, src/refusalwords.js
import { plainPlanCheck, pickPlanRed } from './plain-checks.js';
import { isThinkingMode } from './thinking.js';

/** a plan folder's card file: `card-<n>.json` (n = the redraft or revise number) */
export const CARD_RE = /^card-(\d+)\.json$/;
/** how much of the end of a child's log a person is shown when it stopped or refused */
export const LOG_TAIL_CHARS = 1500;
/** a revise's or an answer redraft's own log in a plan folder; `kind` is 'answers' for the redraft, anything else for the revise @param {string} kind @param {number} n */
export const draftLogName = (kind, n) => `${kind === 'answers' ? 'redraft' : 'revise'}-${n}.log`;
/** a name that is a revise's or a redraft's log */
export const DRAFT_LOG_RE = /^(revise|redraft)-\d+\.log$/;

const REBUILD_RE = /^declaration: steps\[(\d+)\]\.close\.shape cannot be built into a check — (.*)$/s;

/**
 * The tries of a draft, one per round, oldest first. The free retry after a broken reply (a `structure-retry` round) keeps the number of the try it
 * retries: "try N again", never a new number. `reds` are the checker's raw refusals; `outcome` is a non-validator round's plain words, `rawOutcome` its own raw words.
 * @param {any[]} rounds the draft's log.json `log`
 * @returns {Array<{ label: string, passed: boolean, reds: string[], outcome: string, rawOutcome: string, again: boolean }>}
 */
export function triesOf(rounds) {
  let no = 0;
  // M16: only the declaration rounds are tries; the list's own turns (ledger-suggest, row-edit) and the looks are not
  const declared = (Array.isArray(rounds) ? rounds : []).filter((e) => ['first', 'revision', 'structure-retry'].includes(e?.kind));
  return declared.map((e, i, all) => {
    const again = e?.kind === 'structure-retry' && i > 0;
    if (!again) no += 1;
    const passed = e?.outcome === 'valid';
    const outcome = typeof e?.outcome === 'string' ? e.outcome.replace(/^structure: /, '') : '';
    const brokenThenRetried = !passed && String(e?.outcome).startsWith('structure: ') && all[i + 1]?.kind === 'structure-retry';
    return {
      label: again ? `try ${no} again` : `try ${no}`,
      passed,
      reds: Array.isArray(e?.reds) ? e.reds.map(String) : [],
      outcome: brokenThenRetried ? REPLY_BROKEN_RETRY_OUTCOME : outcome,
      rawOutcome: outcome,
      again,
    };
  });
}

/** the thinking line of one draft, from its own log's `thinking` (M4d am11's words); `null` when the log says nothing (no round answered) @param {any} t */
function thinkingLine(t) {
  if (!t || !isThinkingMode(t.asked) || typeof t.status !== 'string') return null;
  if (t.status === 'applied') return { id: 'thinking', label: `thinking ${t.asked}`, status: /** @type {const} */ ('done'), details: [] };
  return typeof t.say === 'string' && t.say !== '' ? { id: 'thinking', label: t.say, status: /** @type {const} */ ('failed'), details: [] } : null;
}

/**
 * `questionOpen` (am15 item 3): the plan asked a question and the draft has NOT ended: its plan-checks line is not red and has no Fix ("red appears only on a draft that ended red").
 * @param {{ log: any, declaration: any, questionOpen?: boolean }} p `log` = the draft's log.json (parsed), `declaration` = declaration.json or declaration.rejected.json (parsed)
 * @returns {Array<{ id: string, label: string, status: 'done'|'failed'|'waiting', details: string[], note?: boolean }> | null}
 */
export function draftStepList({ log, declaration, questionOpen = false }) {
  if (log === null || typeof log !== 'object') return null;
  const rounds = Array.isArray(log.log) ? log.log : [];
  /** @type {Array<{ id: string, label: string, status: 'done'|'failed'|'waiting', details: string[], note?: boolean }>} */
  const out = [];

  const think = thinkingLine(log.thinking);
  if (think) out.push(think);

  if (Array.isArray(log.inputs) && log.inputs.length > 0) {
    out.push({ id: 'inputs', label: ['inputs', ...log.inputs.map((i) => `${i.role}: ${i.detail}`)].join(' · '), status: 'done', details: [] });
  }

  // a plan came back (valid or refused by the checker) vs. a round that never gave one (provider red, cut off, budget)
  const gotPlan = log.stop !== 'provider-red' && rounds.some((e) => e.outcome === 'valid' || String(e.outcome).startsWith('validator'));
  const n = typeof log.rounds === 'number' ? log.rounds : 0;
  const who = typeof log.modelId === 'string' && log.modelId !== '' ? log.modelId : NO_MODEL_ID_WORD;
  const reds = Array.isArray(log.reds) ? log.reds.map(String) : [];
  const facts = ['drafted', who, `${plural(n, 'round', 'rounds')}`, costText(log.costUsd, log.spendComplete)];
  if (!gotPlan && reds.length > 0) facts.push(reds[0]); // no plan at all (provider red, cut off): its own words, there is no checker text
  out.push({ id: 'drafted', label: facts.join(' · '), status: /** @type {'done'|'failed'} */ (gotPlan || (questionOpen && reds.length === 0) ? 'done' : 'failed'), details: [] }); // a draft that stopped to ask (the page look's question, no plan yet) has not failed

  const steps = Array.isArray(declaration?.steps) ? declaration.steps : [];
  const rubricReds = [];
  const checkReds = [];
  for (const r of reds) {
    const m = REBUILD_RE.exec(r);
    if (m) rubricReds.push(`line ${steps[Number(m[1])]?.fromLine ?? '?'}: ${m[2]}`); else checkReds.push(r);
  }
  if (gotPlan) {
    if (log.ok === true) {
      // N = the number of the try that passed, minus one (a free retry after a broken reply keeps its try's number)
      const tries = triesOf(rounds);
      const fixedAfter = tries.length > 0 && tries[tries.length - 1].passed ? tries.filter((x) => !x.again).length - 1 : 0;
      out.push({ id: 'checks', label: fixedAfter > 0 ? `plan checks · fixed by the AI after ${plural(fixedAfter, 'try', 'tries')}` : 'plan checks', status: 'done', details: [] });
    } else if (questionOpen) {
      out.push({ id: 'checks', label: 'plan checks · a question for you', status: 'waiting', details: [] });
    } else {
      // one plain reason and its one Fix line (every rule has fix wording): the first refusal
      const pick = checkReds.length > 0 ? plainPlanCheck(pickPlanRed(checkReds)) : undefined;
      out.push({ id: 'checks', label: pick ? `plan checks · ${pick.reason}` : 'plan checks', status: 'failed', details: [] });
      if (pick) out.push({ id: 'checks-fix', label: `Fix: ${pick.fix}`, status: 'done', details: [], note: true });
    }
  }

  if (log.ok === true) {
    const soft = steps.filter((s) => s?.close?.class === 'softgreen');
    if (soft.length > 0) out.push({ id: 'rubrics', label: ['rubrics', ...soft.map((s) => `line ${s.fromLine}`)].join(' · '), status: 'done', details: [] });
  } else if (rubricReds.length > 0) {
    out.push({ id: 'rubrics', label: ['rubrics', ...rubricReds].join(' · '), status: 'failed', details: [] });
  }

  return out;
}

/**
 * M4d amendment 15, every line of the list: the line of ONE revise (or the redraft after answers), from that plan folder's own log.json. Same rules as `draftStepList`:
 * one line, `<name> · <model> · <n rounds> · <cost>` and, for a plan that passed after refused tries, `fixed by the AI after N tries`; a red one carries one plain
 * reason (and the Fix line under it), never details, folds or raw checker text. The try-by-try history is `triesOf` (the Audit Draft group). `null` = no log.
 * `thinking` (M4d am40): this plan is the newest one that asked the AI, so its thinking line sits right above its own line; the caller decides which plan that is.
 * @param {{ log: any, name: string, thinking?: boolean }} p
 * @returns {Array<{ id: string, label: string, status: 'done'|'failed'|'waiting', details: string[], note?: boolean }> | null}
 */
export function reviseStepList({ log, name, thinking = false }) {
  if (log === null || typeof log !== 'object') return null;
  const think = thinking ? thinkingLine(log.thinking) : null;
  const lines = planLines(log, name);
  return think ? [think, ...lines] : lines;
}

/** the plan line of one revise or redraft, and the Fix line of a red one @param {any} log @param {string} name @returns {Array<{ id: string, label: string, status: 'done'|'failed'|'waiting', details: string[], note?: boolean }>} */
function planLines(log, name) {
  const rounds = Array.isArray(log.log) ? log.log : [];
  const n = typeof log.rounds === 'number' ? log.rounds : 0;
  const who = typeof log.modelId === 'string' && log.modelId !== '' ? log.modelId : NO_MODEL_ID_WORD;
  const facts = [name, who, `${plural(n, 'round', 'rounds')}`, costText(log.costUsd, log.spendComplete)];
  const reds = Array.isArray(log.reds) ? log.reds.map(String) : [];
  if (log.ok === true) {
    const tries = triesOf(rounds);
    const fixedAfter = tries.length > 0 && tries[tries.length - 1].passed ? tries.filter((x) => !x.again).length - 1 : 0;
    if (fixedAfter > 0) facts.push(`fixed by the AI after ${plural(fixedAfter, 'try', 'tries')}`);
    return [{ id: 'plan', label: facts.join(' · '), status: 'done', details: [] }];
  }
  const gotPlan = log.stop !== 'provider-red' && rounds.some((e) => e.outcome === 'valid' || String(e.outcome).startsWith('validator'));
  const checkReds = reds.filter((r) => !REBUILD_RE.test(r));
  if (!gotPlan || checkReds.length === 0) {
    if (reds.length > 0) facts.push(reds[0]);
    return [{ id: 'plan', label: facts.join(' · '), status: 'failed', details: [] }];
  }
  const pick = plainPlanCheck(pickPlanRed(checkReds));
  return [
    { id: 'plan', label: [name, pick.reason].join(' · '), status: 'failed', details: [] },
    { id: 'plan-fix', label: `Fix: ${pick.fix}`, status: 'done', details: [], note: true },
  ];
}
