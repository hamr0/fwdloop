// M21 am9 item 4 / am9a item 2: the ONE owner of the time and cap strings a person reads (`12.3s`, `6m23s`, `30 min`, `2 h`, `1h 30m`, `$5.00`). The server hands them as
// `durationText`, `reopenWaitText`, `capText`; the page keeps its own `duration()` only for the three surfaces that count in place every 2 s (Inbox `time left`, Ask tab `time left`, `time so far`).
// What this throws away: a value that is not a number reads `unknown` (never 0); a cap that is not a number reads `unknown`.

/** @param {unknown} ms @returns {string} `12.3s`, `6m23s`; `unknown` for no number or a negative one */
export function durationText(ms) {
  if (typeof ms !== 'number' || ms < 0) return 'unknown';
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  let m = Math.floor(s / 60);
  let rem = Math.round(s - m * 60);
  if (rem === 60) { m += 1; rem = 0; }
  return `${m}m${String(rem).padStart(2, '0')}s`;
}

/** a signed wait in words on the Reopen button: `30 min`, `2 h`; anything not a whole minute reads as `durationText` @param {unknown} ms @returns {string} */
export function reopenWaitText(ms) {
  if (typeof ms !== 'number' || !(ms > 0)) return 'unknown';
  const m = ms / 60000;
  if (m >= 60 && m % 60 === 0) return `${m / 60} h`;
  if (m >= 1 && Number.isInteger(m)) return `${m} min`;
  return durationText(ms);
}

/** the Job tab's and Ask row's wait: `1h`, `30m`, `1h 30m`; a wait that is not a whole number of seconds reads as `durationText` @param {unknown} ms @returns {string} */
export function plainWaitText(ms) {
  if (typeof ms !== 'number' || !(ms > 0)) return 'unknown';
  if (ms % 1000 !== 0) return durationText(ms);
  const t = ms / 1000;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  return [h ? `${h}h` : '', m ? `${m}m` : '', sec ? `${sec}s` : ''].filter(Boolean).join(' ');
}

/** a run's money cap: `$5.00` @param {unknown} usd @returns {string} */
export function capText(usd) {
  return typeof usd === 'number' ? `$${usd.toFixed(2)}` : 'unknown';
}
