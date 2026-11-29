// M21 am5 item 1: the one reader and writer of an ask wait (`30s`, `30m`, `2h`). Pure, no file access, so the draft doors and the card can use it (the
// signed-values writers stay in src/runvalues.js, which re-exports these two).
const WAIT_RE = /^(\d+)\s*([smh])$/i;
const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000 };

/** An ask wait as the signed text spells it (`<int>` then `s`, `m` or `h`), in ms; null when it is not that or not above 0. @param {unknown} text */
export function parseWaitMs(text) {
  const m = typeof text === 'string' ? WAIT_RE.exec(text.trim()) : null;
  if (m === null) return null;
  const n = Number(m[1]);
  return n > 0 && Number.isSafeInteger(n) ? n * UNIT_MS[m[2].toLowerCase()] : null;
}

/** The wait text for a ttl in ms (`2h`, `30m`, `45s`). @param {number} ms */
export function waitText(ms) {
  if (ms % 3_600_000 === 0 && ms > 0) return `${ms / 3_600_000}h`;
  if (ms % 60_000 === 0 && ms > 0) return `${ms / 60_000}m`;
  return `${Math.round(ms / 1000)}s`;
}
