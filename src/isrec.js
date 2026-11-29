// one owner for the plain-object predicate (M21 item 13: every copy calls it, borrowed copies included, each with a `// fwd:` line)
/** @param {unknown} v @returns {v is Record<string, any>} */
export const isRec = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
