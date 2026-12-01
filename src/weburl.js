// M21 item 8: the ONE reader of a web address. No imports: the places that only need to read an address (the card, the signed text, settings, learnings)
// must not pull in the page fetcher (src/pagefetch.js), which reaches the network.

/** @param {unknown} v @returns {boolean} an http(s) address STARTS here (the one spelling of "this Inputs value is a web address", the card's page-or-file split) */
export function isWebUrl(v) {
  return typeof v === 'string' && /^https?:\/\//i.test(v.trim());
}

/** Is this web address whole (an http(s) scheme, a host after it, no spaces)? The ONE reader every box and signed line asks. @param {unknown} v @returns {boolean} */
export function isWholeWebUrl(v) {
  return typeof v === 'string' && /^https?:\/\/[^\s/?#]\S*$/i.test(v);
}
