// M5 close / amendment 43: say what changed. Pure — no disk, no clock. Given the signed copy of the two signed files and what is on disk now,
// name each change in plain words ("line 3 changed", "line 3's guardrail changed", "the cap changed") instead of only the file name.
// What this throws away: the old and new values themselves (only that a thing changed, and for a number the two numbers); a prose edit
// that parses to the same lines and arbiter (spacing, blank lines) is named as "wording or spacing", never silently dropped.

import { parseSignedText } from './signed-text.js';
import {
  usdText, CHANGE, jobTextNotSignedJobText, lineRemovedText, lineChangedText, lineGuardrailChangedText, lineAddedText, changedFromToText, askRemovedText, askWaitChangedText, askQuestionChangedText,
  askAddedText, sendRemovedText, sendDestinationChangedText, sendAddedText, inputRemovedText, inputChangedText, inputAddedText,
} from './refusalwords.js';
import { waitText } from './waitwords.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * @param {{ oldProse: string, newProse: string, oldDecl: string, newDecl: string }} x the signed copy (old) and the files on disk (new)
 * @returns {string[]} plain sentences; empty when nothing differs
 */
export function describeChange({ oldProse, newProse, oldDecl, newDecl }) {
  const out = [];
  const a = parseSignedText(oldProse);
  const b = parseSignedText(newProse);
  if (oldProse.replace(/\r\n/g, '\n') !== newProse.replace(/\r\n/g, '\n')) {
    if (!a.ok || !b.ok) {
      out.push(b.ok ? CHANGE.cannotCompare : jobTextNotSignedJobText(b.reds[0]));
    } else {
      const before = new Map(a.lines.map((l) => [l.n, l]));
      const after = new Map(b.lines.map((l) => [l.n, l]));
      for (const [n, l] of before) {
        const m = after.get(n);
        if (!m) { out.push(lineRemovedText(n)); continue; }
        if (l.text !== m.text) out.push(lineChangedText(n));
        if (l.guardrail !== m.guardrail) out.push(lineGuardrailChangedText(n));
      }
      for (const n of after.keys()) if (!before.has(n)) out.push(lineAddedText(n));
      const x = a.arbiter;
      const y = b.arbiter;
      if (x.capUsd !== y.capUsd) out.push(changedFromToText('the cap', usdText(x.capUsd), usdText(y.capUsd)));
      if (x.redoCap !== y.redoCap) out.push(changedFromToText('the redo cap', x.redoCap, y.redoCap));
      if (x.roundBudgetMs !== y.roundBudgetMs) out.push(changedFromToText('the round time', waitText(x.roundBudgetMs), waitText(y.roundBudgetMs)));
      if (!same(x.skills, y.skills)) out.push(CHANGE.skills);
      for (const k of x.asks) {
        const o = y.asks.find((s) => s.line === k.line);
        if (!o) out.push(askRemovedText(k.line));
        else if (o.ttlMs !== k.ttlMs) out.push(askWaitChangedText(k.line, waitText(k.ttlMs), waitText(o.ttlMs)));
        else if (o.question !== k.question) out.push(askQuestionChangedText(k.line));
      }
      for (const k of y.asks) if (!x.asks.some((s) => s.line === k.line)) out.push(askAddedText(k.line));
      for (const k of x.sends) {
        const o = y.sends.find((s) => s.line === k.line);
        if (!o) out.push(sendRemovedText(k.line));
        else if (!same(o.target, k.target)) out.push(sendDestinationChangedText(k.line));
      }
      for (const k of y.sends) if (!x.sends.some((s) => s.line === k.line)) out.push(sendAddedText(k.line));
      for (const k of x.sources) {
        const o = y.sources.find((s) => s.role === k.role);
        if (!o) out.push(inputRemovedText(k.role));
        else if (!same(o, k)) out.push(inputChangedText(k.role));
      }
      for (const k of y.sources) if (!x.sources.some((s) => s.role === k.role)) out.push(inputAddedText(k.role));
      if (out.length === 0) out.push(CHANGE.wordingOnly);
    }
  }
  let d1;
  let d2;
  try { d1 = JSON.stringify(sortDeep(JSON.parse(oldDecl))); d2 = JSON.stringify(sortDeep(JSON.parse(newDecl))); } catch { d1 = oldDecl; d2 = newDecl; }
  if (d1 !== d2) out.push(CHANGE.plan);
  return out;
}

function sortDeep(v) {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep(v[k])]));
  return v;
}
