// M21 am11 item 1a: the ONE deep freeze (it was four identical copies: catalogue, declaration, signature, signed-text). A leaf file with no imports, like src/isrec.js.
/** Freeze a value and everything under it; an already frozen value is left as it is. @template T @param {T} value @returns {T} */
export function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}
