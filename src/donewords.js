// M24 am5 items 3 and 4: the ONE owner of how the done check (#2 of every step) reads. A leaf: it imports nothing, so the run-end note code (src/learnstore.js)
// can read check rows without reaching a provider (test/m8-runend-note.test.js). src/try-checks.js re-exports it.
export const EVERY_STEP = 'every step';
/** the words of check #2 */
export const DONE_TEXT = 'the step said it finished';

/** the done check's reason, by typed code, in its words; the second list of each is every sentence a saved run may hold for it (whole-value match, n:2 rows only) */
export const DONE_REASONS = Object.freeze({
  'said-false': { words: 'it said it did not finish', stored: ['it said done: false'], row: 'the step said it did not finish' },
  'no-boolean': { words: 'it gave no yes or no', stored: ['no true/false done'], row: 'the step did not say whether it finished' },
});

/**
 * How a stored check row reads. Row #2 of every step (n 2, source `every step`) is the done check: its text and its reason are the words above, whatever a run saved
 * (`model said done: true`, `it said done: false`, `no true/false done` are what older runs hold). A reason outside the table shows exactly as stored, never guessed;
 * every other row reads as stored.
 * @param {{n?: unknown, source?: unknown, text?: unknown, result?: unknown}} c @returns {{text: any, result: any}}
 */
export function checkWordsOf(c) {
  if (c?.n !== 2 || c.source !== EVERY_STEP) return { text: c?.text, result: c?.result };
  const hit = Object.values(DONE_REASONS).find((r) => c.result === r.words || r.stored.includes(/** @type {string} */ (c.result)));
  return { text: DONE_TEXT, result: hit ? hit.words : c.result };
}

/**
 * M24 am5a item 1: the done check shown as ONE try's result, with no note: what happened, in a sentence. null when the row is not the done check, or a failed one whose reason is
 * outside the table (never guessed: the caller shows it as stored). The rule form (plan card, readout, Job tab, Audit grid) is DONE_TEXT.
 * @param {{n?: unknown, source?: unknown, text?: unknown, result?: unknown, ok?: unknown}} c @returns {string|null}
 */
export function doneRowOf(c) {
  if (c?.n !== 2 || c.source !== EVERY_STEP) return null;
  if (c.ok === true) return DONE_TEXT;
  const { result } = checkWordsOf(c);
  return Object.values(DONE_REASONS).find((r) => r.words === result)?.row ?? null;
}
