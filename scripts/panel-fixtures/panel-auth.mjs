// Test helper. The panel has no token and no cookie (M4e amendment 4 item 8). `remember` only records that a test
// started a panel on that port (so a helper can assert it did); `cookieHeader` is empty. Never imported by src/.
export const TOKENS = new Map();
/**
 * Every test panel passes through here, so this is the one place its close is made safe for teardown: node's `server.close()` ends only
 * idle connections, and a headless chromium polling the panel (a request almost always in flight) kept it open, waiting on a browser
 * that a later after-hook kills. The handle's close ends every connection first.
 * @param {{ port: number, server?: import('node:http').Server, close: () => Promise<void> }} h
 */
export function remember(h) {
  TOKENS.set(h.port, true);
  const close = h.close;
  h.close = () => { h.server?.closeAllConnections?.(); return close.call(h); };
  return h;
}
/** @param {number} _port */
export function cookieHeader(_port) { return {}; }
