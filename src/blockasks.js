// borrowed-from: bareloop src/blockasks.js@v0.67.0 (ee2bf367) (M23 piece A: e70c5ddf, a disagreeing words ask is counted and says both readings; the agreeing ask keeps fwd's propose words)
// borrowed-from: bareloop src/blockasks.js@v0.57.0 (c18df406)
// borrowed-from: bareloop src/blockasks.js@v0.56.0 (3383cce)
// The questions of the check block, as the answer gate reads them (`answerQuestions`, src/questionbox.js): ONE spelling of the question words, written by code from a row that
// code could not settle (reading | check). The block's `open` list is the source; the person's CHOICE (agree | drop | rule) goes back through `block.applyAnswer`.
import { readingQuestion } from './pageask.js';
import { plainWords } from './checkpick.js';
import { HOW_TO_ANSWER } from './pageask.js';
import { proposeQuestionText, wordsDisagreeQuestion } from './refusalwords.js';

/** @typedef {{key: string, rowKey: string, line: number, rule: number, source: 'look', ask: 'reading'|'check', ruleText: string, question: string, counted: boolean, reading?: string, check?: Record<string, any>}} BlockAsk */

/**
 * The questions the block has open, in the order the person meets them: the look's readings, then the pick path's proposals (a proposal is not counted toward the 3-ask cap, unless the AI read its words rule the other way).
 * M19 am3: a rule no check can settle is no longer asked, so `block.open` holds only `reading` and `check` asks; any other kind is a bug and throws.
 * @param {import('./checkblock.js').CheckBlock} block @returns {BlockAsk[]}
 */
export function questionsOfBlock(block) {
  const rank = { reading: 0, check: 1 };
  return block.open.map((/** @type {any} */ q) => {
    const row = block.rows.find((r) => r.key === q.rowKey);
    const rule = Number(row?.rule);
    const base = { key: q.key, rowKey: q.rowKey, line: q.line, rule, source: /** @type {'look'} */ ('look'), ruleText: String(q.ruleText) };
    if (q.ask === 'reading') return { ...base, ask: /** @type {'reading'} */ ('reading'), counted: true, reading: String(q.proposal), question: readingQuestion(q.line, String(q.ruleText), String(q.proposal)) };
    if (q.ask === 'check') {
      const words = plainWords(q.proposal);
      return { ...base, ask: /** @type {'check'} */ ('check'), ...(q.disagreed ? { counted: true, question: wordsDisagreeQuestion(q.line, String(q.ruleText), words, plainWords(q.disagreed)) } : { counted: false, question: proposeQuestionText(q.line, q.ruleText, words, HOW_TO_ANSWER(q.line, true)) }), reading: words, check: q.proposal };
    }
    throw new Error(`questionsOfBlock: unexpected ask kind "${q.ask}" on row ${q.rowKey}`);
  }).sort((a, b) => rank[a.ask] - rank[b.ask]);
}

/**
 * The person's choices back into the block, one by one (the choice decides, never the words). A choice the block refuses is returned with its plain reason; the question stays open.
 * @param {import('./checkblock.js').CheckBlock} block @param {{key: string, choice: string, text?: string}[]} choices @returns {{key: string, why: string}[]}
 */
export function applyChoices(block, choices) {
  /** @type {{key: string, why: string}[]} */
  const refused = [];
  for (const c of choices) {
    const r = block.applyAnswer(c.key, c.choice, c.text);
    if (!r.ok) refused.push({ key: c.key, why: r.why });
  }
  block.reconcile();
  return refused;
}
