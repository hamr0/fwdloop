// M21 am2 item 2 / am4: one owner for the signed "Nothing ..." tails and for the money refusals that were typed at several sites.
// A site passes facts, never a sentence. Tails are exactly as signed.
export const TAIL = Object.freeze({
  spent: 'Nothing spent.',
  signed: 'Nothing was signed.',
  saved: 'Nothing was saved.',
  started: 'Nothing started.',
});

/** The monthly limit cannot be read: one sentence for the card, the schedule, the CLI. @param {string} problem */
export const monthlyUnreadableText = (problem) => `${problem} — refusing rather than guess the monthly limit. ${TAIL.spent}`;

/** A run's spend record cannot be written at start. */
export const SPEND_NOT_RECORDED = `This run's spend could not be recorded, so it did not start. ${TAIL.spent}`;

/** A run's spend record cannot be read on resume or continue. */
export const SPEND_RECORD_UNREADABLE = `This run's spend record cannot be read, so it will not be resumed. ${TAIL.spent}`;

/** The same on the Resume box, where nothing was signed rather than spent. */
export const SPEND_RECORD_UNREADABLE_BOX = `This run's spend record cannot be read. ${TAIL.signed}`;

/** A bad monthly limit typed in Settings. */
export const MONTHLY_LIMIT_BAD = `The monthly limit must be a number above 0, or empty for no limit. ${TAIL.saved}`;

/** No price to hold for a draft round. */
export const NO_PRICE_TO_HOLD = 'Tick a model in Settings > Providers with both prices first.';

/**
 * The smallest cap a Resume accepts: the next whole cent above what is spent, but never under the cap floor. ONE function for the
 * door's refusal and the page's note, so the "at least $X" it names is itself accepted.
 * @param {number} spentUsd @param {number} floorUsd
 */
export function leastResumeCapUsd(spentUsd, floorUsd) {
  const aboveSpent = Math.ceil(spentUsd * 100 + 1e-6) / 100;
  return Math.max(aboveSpent, Math.ceil(floorUsd * 100 - 1e-6) / 100);
}

/**
 * The one sentence for a cap that is not above what is already spent (a Resume's door and note, and the Cap note of a card that belongs to a draft, M4d am23).
 * @param {number} spentUsd @param {number} floorUsd
 */
export function capAboveSpentText(spentUsd, floorUsd) {
  return `The cap must be above what is already spent (at least $${leastResumeCapUsd(spentUsd, floorUsd).toFixed(2)}).`;
}

// M21 am4 item 4: the cost words. A cost that is not known is never $0 and always reads COST_UNKNOWN; a floor reads "at least $X".
export const COST_UNKNOWN = 'cost unknown';
export const NO_ROUND_PRICED = 'no model round has been priced yet';
export const NO_PRICED_SPEND = 'no priced spend yet';

/** Money to 4 places, trailing zeros kept to 2 (`0.05`, `0.0016`). @param {number} n */
export const usdText = (n) => `$${String(Math.round(n * 1e4) / 1e4).replace(/^(\d+)$/, '$1.00').replace(/^(\d+\.\d)$/, '$10')}`;
