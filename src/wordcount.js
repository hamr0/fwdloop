// M21 item 13: the ONE count of the words in a text (runs of non-space characters; an empty or blank text is 0 words).
// src/closers.js `countWordsWithBareguard` is the other count on purpose: it counts as bareguard's own word check does, and must match it.
/** @param {string} t @returns {number} */
export const wordCount = (t) => t.trim().split(/\s+/).filter(Boolean).length;
