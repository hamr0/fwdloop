// M21 item 13: the ONE "n thing / n things": the count and its noun, as one piece of text (`1 round`, `2 rounds`).
/** @param {number} n @param {string} one the noun for exactly 1 @param {string} many the noun for any other count @returns {string} */
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
