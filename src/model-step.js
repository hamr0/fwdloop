// M2 piece 2 (docs/wiki/the-module-ladder.md, "M2 — scope, exit, negative —
// SIGNED"): the live `modelStep(executorContext, grantedTools, stepMeta)`
// piece 1's `runFlow` expects. One attempt = up to 2 rounds (a round is one
// fresh `bare-agent` `Loop` run; a round retries only on "no usable tool
// call" or a malformed tool-call, never on a transport fault or a
// wall-clock deadline). Every round is metered via `appendSpendRow`
// (`src/provider.js`, one writer for the ledger line); the attempt's
// returned `costUsd` is the SUM across every round this attempt ran ("meter
// the whole unit of work" — CLAUDE.md/AGENT_RULES — never the last round's
// number passed off as the attempt's total).
//
// borrowed-from: fwdloop poc/m0/runner.mjs@76a3607
// (`runModelStepOnPrimitives`'s round/retry rules: rule 1 transport retry,
// rule 3 no-tool-call retry once then red, rule 4 max_tokens never
// retried, rule 5 never throw for a model failure; `LIVE_PROVIDER_OPTIONS`
// timeoutMs 300s / deadlineMs 240s). Piece 1's own ralph loop (M2 scope
// item 8) owns the ONE retry on a `transport:true` result — this module
// therefore does NOT retry a transport fault itself; it returns
// `{ ok:false, transport:true, costUsd, spendComplete:false }` on the
// FIRST one and lets `runFlow` call this function again fresh for the
// retry, exactly once, per its own ladder.
//
// The tool schema `emit_artifact` is built from `stepMeta.class` ONLY
// (green/softgreen/anything else) — never from the step's `shape` — the
// executor context (M2 scope item 3) carries neither.

import { dirname } from 'node:path';
import { Loop, HaltError } from 'bare-agent';
import { GateRefusal } from './primitives.js';
import { appendCall, appendTool, nextRound } from './diary.js';
import { ConfigError } from './config.js';
import { worstThinkingStatus, isThinkingMode } from './thinking.js';
import { citedBrief, toldPicks } from './citedcheck.js';
import { shapeBriefOf, shapeLineBrief } from './rubricstep.js';

import { sheetAnswerProps, sheetBrief } from './sheetclaims.js';

import {
  makeProvider, ModelRefusal, sumMeterings, appendSpendRow, classifyModelId, priceRecord,
} from './provider.js';
import { isRec } from './isrec.js';

// F27: a provider's `chat/completions` can send HTTP 200 + headers + one byte
// then nothing — a "zombie stream" that `timeoutMs`'s idle bound never
// trips on. `deadlineMs` is bare-agent's TOTAL wall-clock ceiling
// (`code: 'EDEADLINE'`, `retryable: false`) — deliberately shorter than
// `timeoutMs` so a hung request reds well inside the idle bound. Frozen +
// exported so a test can assert on the live call's actual config.
/** How much of a malformed tool call's raw arguments is logged/shown (bare-agent hands over all of it). */
const RAW_ARGS_BOUND = 2000;
/** The raw text cut at `RAW_ARGS_BOUND` chars with the cut said out loud, never silently. @param {string} raw */
const boundRaw = (raw) => (raw.length > RAW_ARGS_BOUND ? `${raw.slice(0, RAW_ARGS_BOUND)}… (${raw.length - RAW_ARGS_BOUND} more chars)` : raw);

export const LIVE_PROVIDER_OPTIONS = Object.freeze({ timeoutMs: 300_000, deadlineMs: 240_000 });

const TRANSPORT_CODES = Object.freeze([
  'ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EPIPE', 'ENETUNREACH', 'EAI_AGAIN',
]);

/**
 * True for a transport-layer fault (a request that never reached or never
 * heard back from the provider) — never true for an application-level
 * failure (an HTTP status the provider server actually sent, a wall-clock
 * deadline). `EDEADLINE` (bare-agent's BA-19 total wall-clock ceiling) is
 * explicitly excluded: M2 scope item 8 says a wall-clock timeout is NEVER
 * retried, so it must never be classified as the retryable `transport`
 * shape however similar its symptom looks.
 *
 * @param {any} err
 */
export function isTransportFailure(err) {
  if (!err) return false;
  if (err.code === 'EDEADLINE') return false;
  if (typeof err.code === 'string' && TRANSPORT_CODES.includes(err.code)) return true;
  const msg = String(err.message ?? '');
  if (TRANSPORT_CODES.some((code) => msg.includes(code))) return true;
  if (/fetch failed/i.test(msg)) return true;
  if (/\bTLS\b/i.test(msg) || /\bSSL\b/i.test(msg)) return true;
  return false;
}

// M2 amendment 1 item 1 (docs/wiki/the-module-ladder.md, "M2 amendment 1 —
// SIGNED"): every class's `emit_artifact` schema carries the step's own
// typed self-report — `done` (required) and `blocker` — so `src/runner.js`
// can take the model's own word at face value, mechanically, before any
// close runs. Shared across all three schemas so their wording can never
// drift apart.
const DONE_PROPS = Object.freeze({
  done: {
    type: 'boolean',
    description: "true only if this step's goal was actually accomplished with real data; false if anything blocked it",
  },
  blocker: {
    type: ['string', 'null'],
    description: 'when done is false, one sentence naming what blocked you (a file you could not read, a tool that refused, data that was missing); null when done is true',
  },
});

const SOFTGREEN_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    text: { type: 'string' },
    ...DONE_PROPS,
  },
  required: ['text', 'done'],
  additionalProperties: false,
});

// hitl/read-style steps: the documented common shapes are {text} or
// {cells}, but a step with no declared guardrail (M1's own silent-default
// hitl, e.g. job #1's read steps) may legitimately emit any typed object —
// `additionalProperties: true` accepts that without ever consulting the
// step's shape (there is none to consult here; only its class).
const HITL_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    text: { type: 'string' },
    cells: { type: 'object' },
    ...DONE_PROPS,
  },
  required: ['done'],
  additionalProperties: true,
});

// M10 am7 item 3: a green step that quotes a saved web page (its close carries `cited`) answers with the quotes it found, each with the values it read from
// that quote. The check (src/closers.js closeCited) reads exactly this; nothing else in the artifact is trusted.
const CITED_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    results: {
      type: 'array',
      items: {
        type: 'object',
        properties: { quote: { type: 'string' }, values: { type: 'object' } },
        required: ['quote', 'values'],
      },
    },
    ...DONE_PROPS,
  },
  required: ['results', 'done'],
  additionalProperties: false,
});

// M19 S5: a step whose line is a list of items and nothing else (its close carries `itemShape` and no `cited`) answers `{results: [...]}`, one object per item; the check (src/closers.js closeItemShape, bareguard's `itemShape`)
// reads the fields, so the schema asks only for the list
const LIST_SCHEMA = Object.freeze({
  type: 'object',
  properties: {
    results: { type: 'array', items: { type: 'object' } },
    ...DONE_PROPS,
  },
  required: ['results', 'done'],
  additionalProperties: false,
});

/**
 * Build the `emit_artifact` tool schema from a step's declared close CLASS
 * only (plus, for a green step that quotes a saved page, the form of its answer).
 * `stepClass` is `'green' | 'softgreen' | 'hitl' | null | undefined`; `cited` is true for that green step.
 */
/** @param {string|null|undefined} stepClass @param {boolean} [cited] @param {any[]|null} [sheet] M10b piece 2: the step's `close.sheet` (its claim boxes become the answer) @param {boolean} [withText] M10 am22: a fact step with the person's picks also answers in `text` (the picks read it) */
export function buildEmitArtifactSchema(stepClass, cited = false, sheet = null, withText = false, items = false) {
  const text = withText ? { text: { type: 'string' } } : {};
  if (items && !cited && (stepClass === 'green' || stepClass === 'softgreen')) return { ...LIST_SCHEMA, properties: { ...LIST_SCHEMA.properties, ...text }, required: [...LIST_SCHEMA.required.slice(0, 1), ...(withText ? ['text'] : []), 'done'] };
  if (stepClass === 'green' && Array.isArray(sheet)) {
    // M10b piece 2: a step that reads a sheet answers in one typed box per claim (bareguard's shapes), never a cite
    const { properties, required } = sheetAnswerProps(sheet);
    return { type: 'object', properties: { ...properties, ...text, ...DONE_PROPS }, required: [...required, ...(withText ? ['text'] : []), 'done'], additionalProperties: false };
  }
  if (stepClass === 'green' && cited && withText) {
    return { ...CITED_SCHEMA, properties: { ...CITED_SCHEMA.properties, ...text }, required: ['results', 'text', 'done'] };
  }
  if (stepClass === 'green' && cited) return CITED_SCHEMA;
  if (stepClass === 'green') throw new Error('a green step answers in quotes (close.cited) or in claim boxes (close.sheet); the cell cite retired in M10b piece 5');
  if (stepClass === 'softgreen') return SOFTGREEN_SCHEMA;
  return HITL_SCHEMA;
}

// M4a-2 (docs/wiki/the-module-ladder.md, "M4a" section, "Amendment M4a-2 —
// SIGNED by hamr 2026-09-27"): the attempt's `tokens` for the audit row are
// summed here, at the SAME place `costUsd` already sums across rounds —
// never re-derived later by position from spend.jsonl (`src/books.js`'s own
// audit row is a different book with a different granularity: one row per
// ATTEMPT, not per round). Only the three fields the audit row's contract
// names (`inputTokens`, `outputTokens`, `cacheReadTokens`) are carried
// forward; `sumMeterings`' own `cacheCreationTokens` stays in spend.jsonl
// only. A round with no metering at all (`metered.tokens === null`, e.g. a
// synchronous throw before any `onLlmResult` fired) contributes zero, never
// turns the running total null — once ANY round in this attempt actually
// ran, the attempt's tokens are a known (possibly partial) count, not
// "unknown".
function addMeter(cumulative, metered) {
  const rounds = cumulative.rounds + metered.rounds;
  const costUsd = (cumulative.costUsd === null || metered.costUsd === null)
    ? null
    : cumulative.costUsd + metered.costUsd;
  const tokens = {
    inputTokens: cumulative.tokens.inputTokens + (metered.tokens?.inputTokens ?? 0),
    outputTokens: cumulative.tokens.outputTokens + (metered.tokens?.outputTokens ?? 0),
    cacheReadTokens: cumulative.tokens.cacheReadTokens + (metered.tokens?.cacheReadTokens ?? 0),
  };
  // M4a-3: this function only ever touches cost/rounds/tokens — `tools`/
  // `ungranted` (added by `addToolCounts`, a separate accumulator with a
  // separate source of truth, bare-agent's `metrics.byTool`) must survive a
  // round that never got that far, e.g. a round whose provider call threw
  // before `loop.run` returned anything to count tool calls FROM. Dropping
  // them here (returning a bare {costUsd,rounds,tokens}) would silently
  // erase every earlier round's real tool tally the moment a later round
  // faulted — caught live: `toolFields` threw on `cumulative.ungranted`
  // being undefined the very first time a transport fault hit round 1.
  return {
    costUsd, rounds, tokens, tools: cumulative.tools, ungranted: cumulative.ungranted, refused: cumulative.refused, thinking: cumulative.thinking, badCalls: cumulative.badCalls, forcedRefused: cumulative.forcedRefused,
  };
}

// M4a-3 (docs/wiki/the-module-ladder.md, "M4a" section, "Amendment M4a-3 —
// SIGNED by hamr 2026-09-27"): the attempt's `tools` tally, taken from
// bare-agent's OWN per-round `result.metrics.byTool` — the same counter
// bare-agent bumps for every tool call the model makes regardless of outcome
// (BA's own comment: "a denied or unknown call is still an invocation the
// operator wants to see"). Never re-derived from an `onToolCall` hook: that
// hook only fires for a call that matched a tool bare-agent actually offered
// the model (`toolMap.get(tc.name)` succeeded), so a genuinely UNGRANTED
// name — one the model hallucinated that was never in this attempt's `tools`
// array at all — never reaches it; `metrics.byTool` is the one place both
// shapes are counted. `emit_artifact` is the step's own mandatory output
// call, not a granted primitive, and is deliberately never tallied into
// `tools` or `ungranted` (flagged for hamr's ruling if this reads
// differently — the amendment's own example, `{ read: 3, write: 1 }`, never
// mentions it either).
//
// Today, an ungranted name is refused by bare-agent BEFORE `tool.execute`
// ever runs (loop.js: `toolMap.get` misses -> `[Loop] Unknown tool: <name>`
// is fed back to the model as the tool result, `continue`s the round) — the
// model never gets real data back, it only learns the name doesn't exist.
// This module records that honestly: the name lands in `ungranted`, never
// silently folded into `tools` as if it had been allowed and had really run.
function addToolCounts(cumulative, byTool, grantedNames) {
  const tools = { ...cumulative.tools };
  const ungranted = new Set(cumulative.ungranted);
  for (const [name, count] of Object.entries(byTool ?? {})) {
    if (name === 'emit_artifact') continue;
    if (grantedNames.has(name)) {
      tools[name] = (tools[name] ?? 0) + count;
    } else {
      ungranted.add(name);
    }
  }
  return { tools, ungranted: [...ungranted].sort() };
}

// M4a-3: the `tools`/`ungranted` fields every returned result shape carries,
// built from the running `cumulative` the same way `tokens`/`costUsd` are —
// `ungranted` is left OFF the result entirely once empty (the audit row
// contract allows "absent or an array of strings"; an empty array on every
// clean row would just be noise).
function toolFields(cumulative) {
  return {
    // M4e amendment 7 item 8: model calls (turns) this attempt made, so a Stop can say "after turn T of try K".
    turns: cumulative.rounds,
    tools: cumulative.tools,
    thinking: cumulative.thinking,
    // Gate refusals this attempt — always present (empty array when none) so
    // absence can never be confused with "none".
    refused: cumulative.refused,
    ...(cumulative.ungranted.length > 0 ? { ungranted: cumulative.ungranted } : {}),
    // M14 item 10: bare-agent's facts about calls that went wrong (`r.badCalls`, whole attempt, in order); left off once empty, like `ungranted`
    ...(cumulative.badCalls.length > 0 ? { badCalls: cumulative.badCalls } : {}),
    // ruling A: a forced call refused before anything was metered is said on the row, never silently dropped
    ...(cumulative.forcedRefused ? { forcedRefused: FORCED_REFUSED_SAY } : {}),
  };
}

/**
 * M4d am29 item 1: the thinking status of ONE provider result, read the way bare-agent's Loop reads it for the whole run (`thinkingStatus`; a custom
 * provider's legacy `thinkingApplied` true/false/null maps to applied/ignored/unknown); `null` when the result carried neither.
 * @param {any} r
 */
function thinkingStatusOf(r) {
  if (typeof r?.thinkingStatus === 'string') return r.thinkingStatus;
  if (r?.thinkingApplied === true) return 'applied';
  if (r?.thinkingApplied === false) return 'ignored';
  if (r?.thinkingApplied === null) return 'unknown';
  return null;
}

/**
 * The provider with one addition: each `generate` result is handed to `seen` before the Loop meters that call, so the call's diary row can say what bare-agent
 * reported for THAT call (thinking status, the tool names it asked for); the Loop's own `onLlmResult` payload carries neither. Everything else reads through.
 * @param {any} provider @param {(result: any) => void} seen @param {{on: boolean}|null} [force] - M4d am37: while `on`, the next call carries `toolChoice: {name: 'emit_artifact'}`
 */
function watchCalls(provider, seen, force = null) {
  const watched = Object.create(provider);
  watched.generate = async (messages, tools, options = {}) => {
    // M4d am37: the forced round forces `emit_artifact` on its FIRST call only (forcing every call would make the Loop save again and again)
    const forced = force !== null && force.on;
    if (forced) force.on = false;
    const r = await provider.generate(messages, tools, forced ? { ...options, toolChoice: { name: 'emit_artifact' } } : options);
    seen(r);
    return r;
  };
  return watched;
}

/** The path a tool call's diary row names: the path it was given, else the frozen input role, else the stash key. Never a query, a text or a symbol. @param {any} args */
function toolRowPath(args) {
  if (typeof args?.path === 'string') return args.path;
  if (typeof args?.role === 'string') return args.role;
  if (typeof args?.id === 'string') return `stash: ${args.id}`;
  return null;
}

const STOP_RULE = 'stop-requested';

/** M4d am37: the one fixed line a step that answered in text is sent, from code; the model never writes it and it never changes. */
export const NUDGE = 'You answered in text. Call emit_artifact now with that answer; do not reply in text.';

/** M4d am37: a provider that says it does not send `toolChoice` (`makeProvider` sets the flag from the row's shape) ignores a forced call; round 2 then sends the line unforced and a save there is the fallback. */
/** Ruling A (hamr 2026-11-03): the fixed say on the audit row of a try whose forced call was refused with no usage returned; it books $0. */
export const FORCED_REFUSED_SAY = 'refused, no bill returned';

const IGNORES_TOOL_CHOICE = (provider) => provider?.honoursToolChoice === false;

/** The attempt result for a Stop that landed mid-attempt: every call made is already summed into `cumulative`. */
/**
 * M14 item 9: the retry's gap for a try cut off at the output limit, from bare-agent's own facts (`r.cutOff`): the output tokens, how many of them were thinking, and the limit.
 * A fact bare-agent did not report is said so, never a number. `null` when the run carries no `cutOff` (the caller keeps its older words).
 * @param {{outputTokens: number|null, reasoningTokens: number|null, maxTokensRequested: number|null}|undefined} c
 */
function cutOffRed(c) {
  if (!c || typeof c !== 'object') return null;
  const out = Number.isFinite(c.outputTokens) ? `${c.outputTokens} output tokens` : 'an output size that was not reported';
  const thinking = Number.isFinite(c.reasoningTokens) ? `${c.reasoningTokens} of them thinking` : 'thinking tokens not reported';
  const limit = Number.isFinite(c.maxTokensRequested) ? `the limit was ${c.maxTokensRequested}` : 'no limit was reported';
  return `truncated: cut off at the output limit with no tool call — ${out}, ${thinking}; ${limit}`;
}

function stoppedResult(cumulative, modelId, modelMatch) {
  return {
    ok: false, stopped: true, red: 'stopped by you', costUsd: cumulative.costUsd, tokens: cumulative.tokens, ...toolFields(cumulative), model: modelId, modelMatch,
  };
}

/**
 * M20 am9i (POC F284, not wired into the runner yet): the one sentence a step with the numbers tie is told before its first try - the rule's words only, never the quotes' check or its result.
 * Third outcome: a close with no numbers tie (or an empty line list) is told nothing, `null`.
 * @param {any} close the step's declared close @returns {string|null}
 */
export function numbersBrief(close) {
  const from = close?.numbersFrom;
  if (!Array.isArray(from) || from.length === 0) return null;
  return `Your words are free, but every number in the text must be copied exactly as it is written in a quote checked on job line ${from.join(', ')} \u2014 use no other number.`;
}

/**
 * @param {object} opts
 * @param {string} [opts.slot] - a provider row (the name of a key in the keys file); required when `provider` isn't injected.
 * @param {string} [opts.model] - overrides the slot's default model.
 * @param {string} opts.spendPath - the run's spend.jsonl (never a second ledger).
 * @param {any} [opts.provider] - an injected provider (tests only; production always builds live via `slot`).
 * @param {{in:number,out:number}} [opts.rates]
 * @param {string} [opts.modelId]
 * @param {Record<string,string|undefined>} [opts.env] - the merged shell+keys-file env the key is read from (default process.env).
 * @returns {(executorContext:object, grantedTools:Record<string,any>, stepMeta?:{class?:string, attempt?:number, step?:string|null, cited?:any, sheet?:any[]|null, withText?:boolean, itemShape?:any, line?:number|null, picked?:any[]|null, thinkingMode?:'on'|'off', numbersRule?:string}, seam?:{stopRequested?:() => boolean}) => Promise<any>}
 */
export function makeLiveModelStep({
  slot, model, spendPath, provider: injectedProvider, rates: injectedRates, modelId: injectedModelId, env,
}) {
  const live = injectedProvider == null;

  // M4e amendment 7 item 8: `seam.stopRequested` (the runner's one stop reader, never this module's) is asked before EVERY model call —
  // each turn inside a Loop (bare-agent's `assemble`, which runs before every `provider.generate`, a thrown HaltError being a clean
  // return) and each new Loop (a new round of this attempt). The call in flight when a Stop lands finishes and is metered; none starts after.
  return async function liveModelStep(executorContext, grantedTools, stepMeta = {}, seam = {}) {
    let provider = injectedProvider;
    let rates = injectedRates;
    let modelId = injectedModelId;
    let prices = null;
    if (live) {
      // makeProvider throws synchronously on a missing/bad key, an unknown
      // slot, or a model that is not ticked in Settings with both prices — never let that escape as an unhandled
      // rejection out of the ralph loop; a step's own model failure is
      // always a red, never a crash (rule 5).
      try {
        if (!slot) throw new Error('makeLiveModelStep: "slot" is required when no provider is injected');
        ({
          provider, rates, modelId, prices,
        } = makeProvider(slot, { model, env, ...LIVE_PROVIDER_OPTIONS }));
      } catch (err) {
        // No provider was ever built, so no round could possibly have run —
        // `model: null`, `tokens: null` and `tools: null` (M4a-3) here are the one honest
        // "no model call at all" case (never a zeroed object standing in for
        // a call that never happened). A row that names a model must carry its
        // tokens (appendAudit refuses it otherwise), so the model is not named.
        return {
          ok: false, red: err instanceof ModelRefusal ? err.message : `${err instanceof ConfigError ? 'config' : 'key'}: ${err.message}`, costUsd: null, model: null, tokens: null, tools: null,
        };
      }
    }

    // M4d am29: the three diaries live in the run's own folder, beside spend.jsonl; a row names its step and try from the runner's `stepMeta`
    const runDir = dirname(spendPath);
    const diaryStep = stepMeta.step ?? null;
    const diaryTry = typeof stepMeta.attempt === 'number' ? stepMeta.attempt : null;
    const toolSchema = buildEmitArtifactSchema(stepMeta.class, stepMeta.class === 'green' && Boolean(stepMeta.cited), stepMeta.class === 'green' && Array.isArray(stepMeta.sheet) ? stepMeta.sheet : null, stepMeta.class === 'green' && stepMeta.withText === true, isRec(stepMeta.itemShape));
    const thinkingMode = isThinkingMode(stepMeta.thinkingMode) ? /** @type {'on'|'off'} */ (stepMeta.thinkingMode) : null;
    const systemPrompt = 'You are executing one step of a signed, human-authored automation. '
      + 'Call emit_artifact exactly once with this step\'s result. Ground every value in the '
      + 'reads you were handed or the tools you were granted — never invent a figure.';
    const userContent = JSON.stringify({
      goal: executorContext.goal,
      reads: executorContext.reads,
      gap: executorContext.gap,
      // M8 am7: on a retry, redo or rerun try only - the earlier runs' block, whole, the same text the drafter's block is made of; it leans the model, the close alone judges
      ...(typeof executorContext.hints === 'string' && executorContext.hints !== '' ? { fromEarlierRuns: executorContext.hints } : {}),
      // M14 item 2: what happened so far in this run (src/memo.js), whole, on every try that has any; absent = nothing has happened yet. Text only, it leans the model, the close alone judges
      ...(typeof executorContext.memo === 'string' && executorContext.memo !== '' ? { fromThisRun: executorContext.memo } : {}),
      // M10 am7 item 3: a step that quotes a saved page is told the form of its answer and what each result must hold; M10 am28: and each pick on its line (values only)
      ...(stepMeta.class === 'green' && stepMeta.cited ? { quoting: { ...citedBrief(stepMeta.cited), ...(isRec(stepMeta.itemShape) ? { eachResultAlso: shapeBriefOf(stepMeta.itemShape, stepMeta.cited) } : {}), ...(Array.isArray(stepMeta.picked) && stepMeta.picked.length > 0 ? { yourTextHas: toldPicks(stepMeta.picked) } : {}) } } : {}),
      // M10b piece 2: a step that reads a sheet is told the shape of each claim box (bareguard's worked example), never the check
      ...(stepMeta.class === 'green' && Array.isArray(stepMeta.sheet) ? { answering: sheetBrief(stepMeta.sheet) } : {}),
      // M19 S5 (amendment B, the third brief exception): a step whose line is a list of items is told the answer, each field in plain words and one example item, all written by code; never a verdict, never its other guardrails
      ...(isRec(stepMeta.itemShape) && !stepMeta.cited ? { answering: shapeLineBrief(stepMeta.line ?? 0, stepMeta.itemShape, stepMeta.withText === true) } : {}),
      // M20 am9i: a step with the numbers tie is told the rule's words before its first try (`numbersBrief`); nothing sets it yet
      ...(typeof stepMeta.numbersRule === 'string' && stepMeta.numbersRule !== '' ? { numbersRule: stepMeta.numbersRule } : {}),
      // M10 am22: a fact step whose line carries the person's picks also writes the answer the job line asks for, in "text" (their sizes are in the job line)
      ...(stepMeta.class === 'green' && stepMeta.withText === true ? { alsoWrite: 'Also give "text": the written answer the goal asks for, in your own words, grounded in what you found. Never leave it empty.' } : {}),
    });
    /** @type {any[]} */
    let messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ];

    // Per-attempt collector for bareguard gate refusals: each primitive is
    // wrapped so a typed GateRefusal is recorded, then rethrown unchanged so
    // the model still sees the refusal as its tool result.
    const refused = /** @type {Array<{verb:string, path:string, rule:string}>} */ ([]);
    // M4d am29 item 1: every call a granted tool takes also gets its diary row - the guard's decision (`allow`, the `deny` and its rule, or `no check` for a
    // call that never reached the gate) - written whether the call worked or not. `round` is the model call that asked for it (set by onLlmResult below).
    let currentRound = 0;
    const primitiveTools = Object.values(grantedTools ?? {}).filter(Boolean).map((tool) => ({
      ...tool,
      execute: async (...a) => {
        const askedBefore = tool.gateSeen?.n ?? 0;
        /** @type {GateRefusal|null} */
        let refusal = null;
        try { return await tool.execute(...a); } catch (err) {
          if (err instanceof GateRefusal) {
            refusal = err;
            refused.push({ verb: err.verb, path: err.path, rule: err.rule });
          }
          throw err;
        } finally {
          appendTool(runDir, {
            step: diaryStep,
            try: diaryTry,
            round: currentRound,
            at: new Date().toISOString(),
            tool: tool.name,
            path: toolRowPath(a[0]),
            decision: refusal ? 'deny' : ((tool.gateSeen?.n ?? 0) > askedBefore ? 'allow' : 'no check'),
            rule: refusal ? refusal.rule : null,
          });
        }
      },
    }));
    // M4a-3: "granted" is the step's own declared verb set — the keys of
    // `grantedTools` — not just the ones that resolved to a real primitive.
    // An unresolved granted verb never becomes a callable tool below (it's
    // filtered out of `primitiveTools` above), so the model could only ever
    // reach it by hallucinating the name, which still counts as `ungranted`
    // being wrong: it WAS granted, just broken. Treating it as granted here
    // (never `ungranted`) is the honest read of what the human actually
    // authorized this step to use.
    const grantedNames = new Set(Object.keys(grantedTools ?? {}));

    let cumulative = {
      costUsd: 0,
      rounds: 0,
      tokens: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 },
      tools: /** @type {Record<string, number>} */ ({}),
      ungranted: /** @type {string[]} */ ([]),
      badCalls: /** @type {any[]} */ ([]),
      forcedRefused: false,
      refused,
      // M4d am25 item 4: what this attempt asked of thinking (the runner's decision, `stepMeta.thinkingMode`; null = it asked nothing) and the WORST status
      // bareagent reported across its rounds (null = none reported). The ONE place this record is built; `toolFields` hands it to every return.
      thinking: /** @type {{asked: string|null, status: string|null}} */ ({ asked: thinkingMode ?? null, status: null }),
    };
    // M4d am37: round 1 runs as today. A round 1 that ended in text (no save, no malformed call) sends round 2 the conversation so far plus the fixed line, with
    // `emit_artifact` forced on its first call; a refused or unsaved round 2 sends round 3 the same line unforced. A malformed tool call keeps today's one fresh retry.
    let freshRetry = false;
    let forcedAsked = false;
    const force = { on: false };
    /** @type {'first'|'forced'|'fallback'} */
    let savedBy = 'first';
    // hamr's ask 2026-11-03: the text round 1 ended with, kept so a later round's save can be compared with what the model said (bounded like raw arguments)
    /** @type {string|undefined} */
    let firstText;

    for (let round = 1; round <= 3; round += 1) {
      let capturedArtifact;
      const emitTool = {
        name: 'emit_artifact',
        description: "Emit this step's one artifact.",
        parameters: toolSchema,
        execute: async (args) => { capturedArtifact = args; return { ok: true }; },
      };
      const tools = [...primitiveTools, emitTool];
      const roundMeterings = [];
      let lastCall = /** @type {any} */ (null);
      const stopRequested = seam?.stopRequested;
      const stopSeam = typeof stopRequested === 'function'
        ? { assemble: async (msgs) => { if (stopRequested()) throw new HaltError('stop requested', { rule: STOP_RULE }); return msgs; } }
        : {};
      // M4d am29 item 1: each model call gets its diary row the moment it is metered (round = this step's next, counted across its tries)
      const onLlmResult = async (ev) => {
        roundMeterings.push(ev);
        currentRound = nextRound(runDir, diaryStep);
        appendCall(runDir, {
          step: diaryStep,
          try: diaryTry,
          round: currentRound,
          at: new Date().toISOString(),
          model: typeof ev?.model === 'string' ? ev.model : null,
          costUsd: typeof ev?.costUsd === 'number' ? ev.costUsd : null,   // an unpriced call stays null, never 0
          tokens: ev?.usage ? { in: ev.usage.inputTokens ?? 0, out: ev.usage.outputTokens ?? 0, cache: ev.usage.cacheReadTokens ?? 0 } : null,
          ms: typeof ev?.durationMs === 'number' ? ev.durationMs : null,
          stopReason: typeof ev?.stopReason === 'string' ? ev.stopReason : null,
          thinking: { asked: thinkingMode, status: thinkingStatusOf(lastCall) },
        });
        // a name the model asked for that was never offered reaches no tool (the Loop answers "Unknown tool"): it still gets its own denied row.
        // A call cut at the output cap runs none of its tool calls, so it gets none.
        if (ev?.stopReason !== 'max_tokens') {
          for (const tc of lastCall?.toolCalls ?? []) {
            if (tc?.name === 'emit_artifact' || primitiveTools.some((t) => t.name === tc?.name)) continue;
            appendTool(runDir, {
              step: diaryStep, try: diaryTry, round: currentRound, at: new Date().toISOString(), tool: String(tc?.name), path: null, decision: 'deny', rule: 'not granted',
            });
          }
        }
      };
      // M14 item 10: `checkArgs` - a call whose top-level arguments do not fit the tool's declared parameters (a wrong type, a missing required value) never runs the tool; bare-agent hands the model the refusal and reports it in `badCalls`
      const loop = new Loop({ provider: watchCalls(provider, (r) => { lastCall = r; }, force), rates, onLlmResult, checkArgs: true, ...stopSeam });

      const startedAt = Date.now();
      let result;
      force.on = round === 2 && !freshRetry && !IGNORES_TOOL_CHOICE(provider);
      forcedAsked = force.on;
      try {
        // eslint-disable-next-line no-await-in-loop
        // M4d am25: the thinking switch is the runner's decision (`stepMeta.thinkingMode`, 'on' | 'off'); bareagent sends it. Absent = send none (a caller that decides nothing).
        result = await loop.run(messages, tools, { maxTokens: 16000, ...(thinkingMode ? { thinkingMode } : {}) });
      } catch (err) {
        // M4d am37: the same refused forced call, when the Loop threw it instead of reporting it (see below)
        if (forcedAsked && round === 2 && roundMeterings.length === 0 && !isTransportFailure(err) && err?.code !== 'EDEADLINE') {
          cumulative.forcedRefused = true;
          // eslint-disable-next-line no-continue
          continue;
        }
        const wallMs = Date.now() - startedAt;
        const partial = sumMeterings(roundMeterings);
        cumulative = addMeter(cumulative, partial);
        appendSpendRow(spendPath, {
          provider: slot ?? null,
          price: priceRecord(prices, rates),
          model: modelId,
          modelReturned: partial.model,
          tokens: partial.tokens,
          costUsd: partial.costUsd,
          rounds: partial.rounds,
          wallMs,
          error: err.message,
        });
        // The provider threw before `loop.run` ever returned a result, so no
        // tool call could possibly have happened THIS round (M4a-3) —
        // `cumulative.tools`/`ungranted` here are exactly whatever an
        // earlier round in this same attempt already accumulated, never
        // re-derived or invented for the round that just threw.
        if (isTransportFailure(err)) {
          return {
            ok: false,
            transport: true,
            costUsd: cumulative.costUsd,
            tokens: cumulative.tokens,
            ...toolFields(cumulative),
            spendComplete: false,
            red: `provider-red: ${err.message}`,
            model: modelId,
            modelMatch: classifyModelId(modelId, partial.model),
          };
        }
        if (err?.code === 'EDEADLINE') {
          return {
            ok: false,
            red: `wall-halt: ${err.message}`,
            costUsd: cumulative.costUsd,
            tokens: cumulative.tokens,
            ...toolFields(cumulative),
            model: modelId,
            modelMatch: classifyModelId(modelId, partial.model),
          };
        }
        // Any other application-level error: a genuine red, never thrown,
        // never retried by this module (piece 1's ralph loop governs a
        // whole new attempt if it wants one).
        return {
          ok: false,
          red: `provider-red: ${err.message}`,
          costUsd: cumulative.costUsd,
          tokens: cumulative.tokens,
          ...toolFields(cumulative),
          model: modelId,
          modelMatch: classifyModelId(modelId, partial.model),
        };
      }

      const wallMs = Date.now() - startedAt;
      const stoppedByYou = result.error === `halt:${STOP_RULE}`;
      // M4d am37: a forced call the provider refused before it answered anything (no call metered) is not the end: round 3 sends the same line unforced. It books nothing - the
      // request was refused, no answer was priced - so it adds no unknown to the step's cost. Anything metered, a Stop, and a thrown transport fault or deadline stay as they were.
      if (forcedAsked && round === 2 && roundMeterings.length === 0 && result.error && !stoppedByYou) {
        cumulative.forcedRefused = true;
        // eslint-disable-next-line no-continue
        continue;
      }
      // A Stop read before this Loop's first call: no call ran, so there is nothing to meter or book — and an empty metering
      // must never be added as "cost unknown" onto the calls an earlier round already made.
      if (stoppedByYou && roundMeterings.length === 0) return stoppedResult(cumulative, modelId, null);
      const metered = sumMeterings(roundMeterings);
      cumulative = addMeter(cumulative, metered);
      cumulative = { ...cumulative, ...addToolCounts(cumulative, result.metrics?.byTool, grantedNames) };
      if (Array.isArray(result.badCalls)) cumulative = { ...cumulative, badCalls: [...cumulative.badCalls, ...result.badCalls] };
      if (result.thinkingStatus !== undefined) cumulative.thinking = { asked: cumulative.thinking.asked, status: worstThinkingStatus([cumulative.thinking.status, result.thinkingStatus]) };
      appendSpendRow(spendPath, {
        provider: slot ?? null,
        price: priceRecord(prices, rates),
        model: modelId,
        modelReturned: metered.model,
        tokens: metered.tokens,
        costUsd: metered.costUsd,
        rounds: metered.rounds,
        wallMs,
        stopReason: result.stopReason ?? null,
      });

      const modelMatch = classifyModelId(modelId, metered.model);

      // The call in flight finished and is booked above. If it already emitted the artifact the step simply closes (the runner's
      // after-step seam then ends the run); otherwise the step ends here, `stopped`, with its tries and spend carried.
      if (stoppedByYou && capturedArtifact === undefined) return stoppedResult(cumulative, modelId, modelMatch);

      if (result.stopReason === 'max_tokens') {
        // Rule 4: deterministic (the step needs a smaller output or a
        // bigger cap), never a transient fault a retry could fix.
        return {
          ok: false,
          red: cutOffRed(result.cutOff) ?? `truncated: ${metered.tokens?.outputTokens ?? '?'} tokens, no tool call`,
          costUsd: cumulative.costUsd,
          tokens: cumulative.tokens,
          ...toolFields(cumulative),
          model: modelId,
          modelMatch,
        };
      }

      if (capturedArtifact === undefined) {
        const malformed = provider?.lastMalformedToolCall ?? null;
        // today's path: a malformed tool call on round 1 is retried once fresh; a second round without a save ends the step
        if (round === 1 && (malformed || result.error)) {
          freshRetry = true;
          // eslint-disable-next-line no-continue
          continue;
        }
        if (freshRetry || round === 3) {
          if (malformed) {
            // bare-agent >=0.50 delivers the FULL `rawArguments` (verbatim, uncapped; `rawTruncated` is never set), and only when the provider was
            // built with `exposeMalformedArgs: true`. We bound what is logged and shown, with the cut said out loud. Absent -> no "; raw:" suffix.
            const rawSuffix = malformed.rawArguments !== undefined ? `; raw: ${boundRaw(malformed.rawArguments)}` : '';
            return {
              ok: false,
              red: `the tool call's arguments were not valid JSON twice in a row (${malformed.error})${rawSuffix}`,
              costUsd: cumulative.costUsd,
              tokens: cumulative.tokens,
              ...toolFields(cumulative),
              model: modelId,
              modelMatch,
            };
          }
          const tried = freshRetry ? 'twice in a row' : 'after the forced save and the fallback were tried';
          return {
            ok: false,
            red: `a FINISHED round (stopReason=${result.stopReason}) returned text instead of the tool ${tried}. Text: ${JSON.stringify(result.text)}`,
            costUsd: cumulative.costUsd,
            tokens: cumulative.tokens,
            ...toolFields(cumulative),
            model: modelId,
            modelMatch,
          };
        }
        if (round === 1 && !result.error && typeof result.text === 'string' && result.text !== '') firstText = boundRaw(result.text);
        // round 1 ended in text (round 2 then continues it, forced) or round 2 ended unsaved (round 3 sends the line again); a round that ended in an error continues from the messages it was sent
        if (!result.error) messages = [...result.msgs, { role: 'user', content: NUDGE }];
        // eslint-disable-next-line no-continue
        continue;
      }

      if (cumulative.costUsd === null) {
        return {
          ok: false, red: 'pricing-red: an unpriced round leaves this attempt\'s cost unknown', costUsd: null, model: modelId, modelMatch, tokens: cumulative.tokens, ...toolFields(cumulative),
        };
      }

      // M4d am37: which way it saved - round 1 (or the malformed-call retry, as today), the forced call, or the unforced fallback
      if (!freshRetry && round === 2) savedBy = forcedAsked ? 'forced' : 'fallback';
      if (round === 3) savedBy = 'fallback';
      return {
        ok: true, artifact: capturedArtifact, savedBy, ...(savedBy !== 'first' && firstText !== undefined ? { firstText } : {}), costUsd: cumulative.costUsd, model: modelId, modelMatch, tokens: cumulative.tokens, ...toolFields(cumulative),
      };
    }

    return {
      ok: false, red: 'exhausted rounds without a clean result', costUsd: cumulative.costUsd, model: modelId, tokens: cumulative.tokens, ...toolFields(cumulative),
    };
  };
}
