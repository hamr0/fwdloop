// derived-from: poc/m0/validator.mjs@288cb8a parseLines/parseArbiterGuardrails
// — rewritten, never imported. src must not import from poc (CLAUDE.md:
// "borrow, never import" — complete separation between poc/ and src/).
//
// M1 piece 1 (docs/wiki/the-module-ladder.md, "M1 — scope, exit, negative —
// SIGNED"): the human's signed text is numbered job lines, an optional
// `guardrail:` directly under a line (strict 1-for-1), then an
// "Arbiter guardrails" heading followed by `guardrail: <field>` lines in a
// fixed, typed grammar. This module turns that text into
// `{ lines, arbiter }` or a list of reds — it does not run anything, author
// a step, or touch declaration.json (that is the drafter's, later piece).
//
// ReDoS / "patterns are literal or typed, never user regex" (M1 signed scope
// item 6): every regex below is a fixed literal, anchored, with no nested
// quantifiers (no `(x+)+` shape), compiled once at module load. Signed text
// is only ever matched against these fixed patterns — never used to build a
// pattern. This file never constructs a RegExp dynamically at runtime.

import { parseTrigger, isTriggerLine } from './trigger-line.js';
import { isWholeWebUrl } from './weburl.js';
import { askWaitMissingText, askMarkBadText, askOldFormText, jobTextRedText, JOB_NO_CAP_HEADING, JOB_NO_CAP, triggerInputUnknownText } from './refusalwords.js';

/** @typedef {import('./types.js').SignedTextResult} SignedTextResult */

/** The arbiter fields this grammar defines — kept in sync with the parser
 *  below so a mutation suite can assert it tested every one of them. */
export const ARBITER_FIELDS = Object.freeze([
  'capUsd',
  'asks',
  'redoCap',
  'sends',
  'skills',
  'sources',
  'roundBudgetMs',
  'trigger',
]);

const HEADING_RE = /^arbiter guardrails\b/i;
const NUMBERED_RE = /^(\d+)\.\s?(.*)$/;
const GUARDRAIL_RE = /^guardrail:\s?(.*)$/i;

const CAP_RE = /^cap \$([^\s]+) per run$/i;
// M1 amendment 3 (docs/wiki/the-module-ladder.md, "M1 amendment 3 — the ask
// is a mark on its own line — SIGNED by hamr 2026-09-21"): the ask is no
// longer a bottom-block arbiter line — it is a mark at the START of a
// numbered job line's own text: `ask:` (30m wait — a legacy default, see `unsignedAskTtls`) or
// `ask <int><s|m|h>:` (explicit wait), the words after the mark being the
// human's own question. OLD_ASK_ARBITER_RE below only detects the RETIRED
// bottom-block form (`guardrail: ask at line N`) so it can be refused by
// name, one red, never silently accepted.
const ASK_MARK_ATTEMPT_RE = /^ask[: ]/i;
const ASK_MARK_DEFAULT_RE = /^ask:(.*)$/i;
const ASK_MARK_TIMED_RE = /^ask (\d+)(s|m|h):(.*)$/i;
const OLD_ASK_ARBITER_RE = /^ask at\b/i;
const REDO_RE = /^redo cap (\S+)$/i;
const SEND_PREFIX_RE = /^send at\b/i;
const SEND_RE = /^send at line (\d+) to (.+)$/i;
const SKILLS_RE = /^skills (.+)$/i;
const SKILL_NAME_RE = /^[a-z][a-z0-9_-]*$/;
const SOURCE_RE = /^([a-z][a-z0-9_-]*) = (.+)$/;
// One source per line (M1 review correction b): a red only when the text
// after the first "file:" contains a second `source <role> =` clause — a
// fixed literal, anchored fragment, no nested quantifiers, so a legitimate
// path containing "," or ";" (e.g. "file:/tmp/a,b; c.docx") is not flagged.
const SECOND_SOURCE_RE = /[;,]\s*source\s+[a-z][a-z0-9_-]*\s*=/i;
const ROUND_RE = /^round budget (\d+)(s|m|h)$/i;

const INT_RE = /^\d+$/;
const DECIMAL_RE = /^\d+(?:\.\d+)?$/;
const UNIT_MS = Object.freeze({ s: 1000, m: 60000, h: 3600000 });
const DEFAULT_ASK_TTL_MS = 30 * 60000;
export const DEFAULT_REDO_CAP = 3;
const DEFAULT_SKILLS = Object.freeze(['core']);
const DEFAULT_ROUND_BUDGET_MS = 120000;

/**
 * Detect and parse the ask mark at the start of a numbered line's own text
 * (already trimmed). Returns `{ attempted: false }` when the text is plain
 * prose (never a mark, never a red — e.g. "asking the customer...",
 * "askew..."). When `attempted` is true, either `ok: true` with
 * `{ ttlMs, question }`, or `ok: false` with a human-readable `error`
 * fragment naming what's wrong (the caller prefixes it with the file line
 * and field "asks").
 *
 * @param {string} text
 * @returns {{ attempted: false }
 *   | { attempted: true, ok: false, error: 'no-words'|'wait-zero'|'bad-mark' }
 *   | { attempted: true, ok: true, ttlMs: number, ttlSigned: boolean, question: string }}
 */
function parseAskMark(text) {
  if (!ASK_MARK_ATTEMPT_RE.test(text)) {
    return { attempted: false };
  }
  const def = ASK_MARK_DEFAULT_RE.exec(text);
  if (def) {
    const question = def[1].trim();
    if (question.length === 0) {
      return { attempted: true, ok: false, error: 'no-words' };
    }
    return { attempted: true, ok: true, ttlMs: DEFAULT_ASK_TTL_MS, ttlSigned: false, question };
  }
  const timed = ASK_MARK_TIMED_RE.exec(text);
  if (timed) {
    const value = Number(timed[1]);
    const unit = timed[2].toLowerCase();
    const question = timed[3].trim();
    if (value <= 0) {
      return { attempted: true, ok: false, error: 'wait-zero' };
    }
    if (question.length === 0) {
      return { attempted: true, ok: false, error: 'no-words' };
    }
    return { attempted: true, ok: true, ttlMs: value * UNIT_MS[unit], ttlSigned: true, question };
  }
  return { attempted: true, ok: false, error: 'bad-mark' };
}

/**
 * M6a amendment 1: a NEW flow (draft, sign) may not carry an ask whose wait the human never typed. The
 * parser still fills the legacy 30m default for `ask:` so flows signed before the amendment keep running;
 * this names each ask that relies on it. Returns [] when every ask carries `ask <int><s|m|h>:`.
 *
 * @param {{ asks?: Array<{ line: number, ttlSigned?: boolean }> }} arbiter
 * @returns {string[]}
 */
export function unsignedAskTtls(arbiter) {
  return (arbiter?.asks ?? [])
    .filter((a) => a.ttlSigned !== true)
    .map((a) => askWaitMissingText(a.line));
}

/**
 * Parse the human's signed text. Never throws — any input that isn't a
 * usable signed text comes back as `{ ok: false, reds }`, never an
 * exception, and a non-string input is itself a red.
 *
 * @param {unknown} rawText
 * @returns {SignedTextResult}
 */
export function parseSignedText(rawText) {
  if (typeof rawText !== 'string') {
    return deepFreeze({ ok: false, reds: ['signed-text: input must be a string'] });
  }

  const rawLines = rawText.split(/\r?\n/);
  const reds = [];
  const lines = [];
  const arbiterRawLines = [];
  const asks = [];
  let current = null;
  let inArbiter = false;
  let lastN = 0;

  for (let i = 0; i < rawLines.length; i += 1) {
    const fileLine = i + 1;
    const trimmed = rawLines[i].trim();
    if (trimmed.length === 0) continue;

    if (HEADING_RE.test(trimmed)) {
      inArbiter = true;
      current = null;
      continue;
    }

    if (inArbiter) {
      const gm = GUARDRAIL_RE.exec(trimmed);
      if (gm) {
        arbiterRawLines.push({ fileLine, text: gm[1].trim() });
      } else {
        reds.push(jobTextRedText('unknown-line', { line: fileLine, text: trimmed }));
      }
      continue;
    }

    const nm = NUMBERED_RE.exec(trimmed);
    if (nm) {
      const n = Number(nm[1]);
      if (n <= lastN) {
        reds.push(jobTextRedText('number-order', { line: fileLine, n, last: lastN }));
      }
      lastN = Math.max(lastN, n);
      const rawLineText = nm[2].trim();
      let lineText = rawLineText;
      const mark = parseAskMark(rawLineText);
      if (mark.attempted) {
        if (!mark.ok) {
          reds.push(askMarkBadText(fileLine, mark.error, rawLineText));
        } else {
          lineText = mark.question;
          asks.push({ line: n, ttlMs: mark.ttlMs, ttlSigned: mark.ttlSigned, question: mark.question });
        }
      }
      current = { n, text: lineText, guardrail: '' };
      lines.push(current);
      continue;
    }

    const gm2 = GUARDRAIL_RE.exec(trimmed);
    if (gm2) {
      if (!current) {
        reds.push(jobTextRedText('guardrail-no-line', { line: fileLine }));
        continue;
      }
      if (current.guardrail) {
        reds.push(jobTextRedText('guardrail-second', { line: fileLine, n: current.n }));
        continue;
      }
      current.guardrail = gm2[1].trim();
      continue;
    }

    reds.push(jobTextRedText('neither', { line: fileLine, text: trimmed }));
  }

  if (!inArbiter) {
    reds.push(JOB_NO_CAP_HEADING);
  }

  const sortedAsks = [...asks].sort((a, b) => a.line - b.line);
  const arbiter = parseArbiter(arbiterRawLines, new Set(lines.map((l) => l.n)), reds, sortedAsks);

  if (reds.length > 0) {
    return deepFreeze({ ok: false, reds });
  }

  return deepFreeze({
    ok: true,
    lines: lines.map(({ n, text, guardrail }) => ({ n, text, guardrail })),
    arbiter,
  });
}

/**
 * Parse the arbiter lines into the typed grammar, pushing every red found
 * onto `reds` (in the order the lines appear) and returning the assembled
 * fields. Called even when `reds` already carries earlier failures, so all
 * reds in the document are reported together, in source-line order.
 */
function parseArbiter(arbiterRawLines, lineNumbers, reds, asks) {
  let capUsd;
  let capSeen = 0;
  let redoCap;
  let redoSeen = 0;
  const sends = [];
  let skills;
  let skillsSeen = 0;
  const sources = [];
  const sourceRolesSeen = new Set();
  let roundBudgetMs;
  let roundSeen = 0;
  // M9: the trigger (By hand = null). One line at most; typed by `parseTrigger`.
  let trigger = null;
  let triggerSeen = 0;

  for (const { fileLine, text } of arbiterRawLines) {
    const lower = text.toLowerCase();

    if (lower.startsWith('cap ') || lower === 'cap') {
      capSeen += 1;
      const m = CAP_RE.exec(text);
      if (!m || !DECIMAL_RE.test(m[1])) {
        reds.push(jobTextRedText('cap-bad', { line: fileLine, text }));
        continue;
      }
      const value = Number(m[1]);
      if (!(value > 0)) {
        reds.push(jobTextRedText('cap-zero', { line: fileLine, value: m[1] }));
        continue;
      }
      if (capSeen > 1) {
        reds.push(jobTextRedText('cap-twice', { line: fileLine }));
        continue;
      }
      capUsd = value;
      continue;
    }

    if (OLD_ASK_ARBITER_RE.test(text)) {
      // M1 amendment 3 item 5: this bottom-block form is retired — the ask
      // is now a mark on the numbered line itself. One red naming it, never
      // also falling through to the generic "not in the grammar" red below.
      reds.push(askOldFormText(fileLine));
      continue;
    }

    if (lower.startsWith('redo cap')) {
      redoSeen += 1;
      const m = REDO_RE.exec(text);
      if (!m || !INT_RE.test(m[1])) {
        reds.push(jobTextRedText('redo-bad', { line: fileLine, text }));
        continue;
      }
      const value = Number(m[1]);
      if (value < 1 || value > 3) {
        reds.push(jobTextRedText('redo-range', { line: fileLine, value }));
        continue;
      }
      if (redoSeen > 1) {
        reds.push(jobTextRedText('redo-twice', { line: fileLine }));
        continue;
      }
      redoCap = value;
      continue;
    }

    if (SEND_PREFIX_RE.test(text)) {
      const m = SEND_RE.exec(text);
      if (!m) {
        reds.push(jobTextRedText('send-bad', { line: fileLine, text }));
        continue;
      }
      const line = Number(m[1]);
      const target = m[2];
      const colon = target.indexOf(':');
      const kind = colon === -1 ? target : target.slice(0, colon);
      const path = colon === -1 ? '' : target.slice(colon + 1).trim();
      if (!lineNumbers.has(line)) {
        reds.push(jobTextRedText('send-no-line', { line: fileLine, n: line }));
        continue;
      }
      if (sends.some((s) => s.line === line)) {
        reds.push(jobTextRedText('send-twice', { line: fileLine, n: line }));
        continue;
      }
      if (kind.toLowerCase() !== 'file') {
        reds.push(jobTextRedText('send-kind', { line: fileLine, kind }));
        continue;
      }
      if (!path) {
        reds.push(jobTextRedText('send-path', { line: fileLine }));
        continue;
      }
      sends.push({ line, target: { kind: 'file', path } });
      continue;
    }

    if (lower.startsWith('skills')) {
      skillsSeen += 1;
      const m = SKILLS_RE.exec(text);
      if (!m) {
        reds.push(jobTextRedText('skills-bad', { line: fileLine, text }));
        continue;
      }
      const names = m[1].split(',').map((s) => s.trim());
      let anyBad = false;
      for (const name of names) {
        if (!SKILL_NAME_RE.test(name)) {
          reds.push(jobTextRedText('skill-name', { line: fileLine, name }));
          anyBad = true;
        }
      }
      if (anyBad) continue;
      if (skillsSeen > 1) {
        reds.push(jobTextRedText('skills-twice', { line: fileLine }));
        continue;
      }
      skills = names;
      continue;
    }

    if (lower.startsWith('source ')) {
      const fileIdx = lower.search(/(?:file|page):/);
      const afterFile = fileIdx === -1 ? '' : text.slice(fileIdx);
      if (SECOND_SOURCE_RE.test(afterFile)) {
        reds.push(jobTextRedText('source-joined', { line: fileLine, text }));
        continue;
      }
      const rest = text.slice('source '.length);
      const m = SOURCE_RE.exec(rest);
      if (!m) {
        reds.push(jobTextRedText('source-bad', { line: fileLine, text }));
        continue;
      }
      const role = m[1];
      const rhs = m[2];
      if (sourceRolesSeen.has(role)) {
        reds.push(jobTextRedText('source-role-twice', { line: fileLine, role }));
        continue;
      }
      const colon = rhs.indexOf(':');
      const kind = colon === -1 ? rhs : rhs.slice(0, colon);
      const path = colon === -1 ? '' : rhs.slice(colon + 1).trim();
      if (kind.toLowerCase() === 'page') {
        // M10 am3: a web page's address is signed with the job (`source <role> = page:<http(s) address>`);
        if (!isWholeWebUrl(path)) {
          reds.push(jobTextRedText('source-page', { line: fileLine, text }));
          continue;
        }
        sourceRolesSeen.add(role);
        sources.push({ role, kind: 'page', path });
        continue;
      }
      if (kind.toLowerCase() !== 'file') {
        reds.push(jobTextRedText('source-kind', { line: fileLine, kind }));
        continue;
      }
      if (!path) {
        reds.push(jobTextRedText('source-path', { line: fileLine }));
        continue;
      }
      sourceRolesSeen.add(role);
      sources.push({ role, kind: 'file', path });
      continue;
    }

    if (isTriggerLine(`guardrail: ${text}`)) {
      triggerSeen += 1;
      const m = parseTrigger(text.replace(/^trigger\b/i, ''));
      if (!m.ok) {
        reds.push(jobTextRedText('trigger-bad', { line: fileLine, why: m.error, text }));
        continue;
      }
      if (triggerSeen > 1) {
        reds.push(jobTextRedText('trigger-twice', { line: fileLine }));
        continue;
      }
      trigger = m.trigger;
      continue;
    }

    if (lower.startsWith('round budget')) {
      roundSeen += 1;
      const m = ROUND_RE.exec(text);
      if (!m) {
        reds.push(jobTextRedText('round-bad', { line: fileLine, text }));
        continue;
      }
      if (roundSeen > 1) {
        reds.push(jobTextRedText('round-twice', { line: fileLine }));
        continue;
      }
      roundBudgetMs = Number(m[1]) * UNIT_MS[m[2].toLowerCase()];
      continue;
    }

    reds.push(jobTextRedText('unknown-line', { line: fileLine, text }));
  }

  if (capUsd === undefined && capSeen === 0) {
    reds.push(JOB_NO_CAP);
  }

  if (trigger && 'role' in trigger && !sourceRolesSeen.has(trigger.role)) {
    reds.push(triggerInputUnknownText(trigger.role, [...sourceRolesSeen].join(', ')));
  }

  // M13 am11: the action (a send) needs no Ask before it; what goes out is checked at run time against the last accept (or stops once)

  return {
    capUsd,
    asks,
    redoCap: redoCap ?? DEFAULT_REDO_CAP,
    sends,
    skills: skills ?? DEFAULT_SKILLS.slice(),
    sources,
    roundBudgetMs: roundBudgetMs ?? DEFAULT_ROUND_BUDGET_MS,
    trigger,
  };
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}
