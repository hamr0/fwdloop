// M4b piece 2 (docs/wiki/the-module-ladder.md, "M4b — inputs" scope 3 and
// "M4b amendment 1" scope 1-2): how the panel starts a resume and checks it
// took over. The proven shape is `poc/m4b/answer-door.mjs` (F51), ported, not
// imported.
//
// What happens after the library accepts an answer:
//  1. The panel spawns `fwdloop resume <runId> --flow <name> --root <root>` as
//     its own detached process (own process group, `unref()`), env = the
//     panel server's own env, stdout+stderr -> one log file. The HTTP reply
//     never waits for it, and killing the panel (or closing the tab) does not
//     stop it.
//  2. "Took over" is read from the BOOKS: the resume consumes `answer.json`
//     by renaming it to `answer.<askId>.consumed.json` (F44) — never from the
//     child's output. If the child exited, the answer is still unconsumed and
//     the child ended with the run-lock exit code (`RESUME_LOCKED_EXIT`), start it
//     again: up to `RESUME_MAX_TRIES` tries within `RESUME_WINDOW_MS` (signed
//     numbers). Only the lock refusal is retried.
//  3. Still unconsumed after the last try (or a non-lock refusal): the attempt
//     record says so, with the child's own refusal text verbatim; `data.js`
//     turns that into "your answer is saved; the run stopped before using it".
//
// No second mutex: exactly one resume applies the answer because the resume's
// own rename-to-consume is atomic (F44). This module only decides whether to
// launch another process; it never consumes, deletes or writes a book.
//
// The per-run "resume attempt" record is written only inside `createResumer`;
// everything else reads a copy through `get`. `start` creates it and sets
// `superseded = true` on the run's previous record; the loop sets `logPath`
// and `tries`; `finish` sets `state`, `refusal` and `endedAt`.
//
// Log location: `<os tmpdir>/fwdloop-panel-logs-<uid>/`, mode 0700, files 0600
// — OUTSIDE the flows root and every run dir, so no step's sandboxed read/grep
// can reach it and it is never one of a run's frozen inputs. The CLI does not
// redact: it prints only its own error messages (never the key), so a key
// could reach the log only through a provider error body that echoes it.

import { randomBytes } from 'node:crypto';
import { sha256Hex } from '../sha256.js';
import {
  existsSync, lstatSync, mkdirSync, readFileSync, statSync, unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scrub } from '../draftfiles.js';
import { keyValues } from '../keysfile.js';
import { spawnDetached } from './spawn.js';
import { consumedAnswerName } from '../books.js';
import { RESUME_LOCKED_EXIT } from '../liveness.js';
import { resumeNotStartedText } from '../refusalwords.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BIN = join(HERE, '..', '..', 'bin', 'fwdloop');

/** Signed with M4b amendment 1, scope 1: up to 5 tries within 10 seconds. */
export const RESUME_MAX_TRIES = 5;
export const RESUME_WINDOW_MS = 10_000;

/** How often the books are checked for the consumed marker while a child runs. */
const POLL_MS = 20;
/** A refusal longer than this is cut (verbatim up to the cut). */
const MAX_REFUSAL_CHARS = 2000;

/** @param {number} ms */
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** The private log directory; refuses a directory we do not own or a symlink.
 *  @param {string|undefined} dir */
function ensureLogDir(dir) {
  const uid = typeof process.getuid === 'function' ? process.getuid() : null;
  const d = dir ?? join(tmpdir(), `fwdloop-panel-logs-${uid ?? 'user'}`);
  mkdirSync(d, { recursive: true, mode: 0o700 });
  const st = lstatSync(d);
  if (!st.isDirectory() || (uid !== null && st.uid !== uid)) {
    throw new Error(`resume log dir ${d} is not a directory owned by this user`);
  }
  return d;
}

/**
 * @param {{ root: string, env?: Record<string, string|undefined>, loadEnv?: () => { ok: boolean, env: Record<string, string|undefined>, refusal: string|null, keyNames?: string[] }, bin?: string, logDir?: string,
 *   maxTries?: number, windowMs?: number, slotMs?: number }} opts
 *   `loadEnv` (M4d: the keys-file door, called before EVERY spawn so editing the file needs no panel restart) returns the merged env
 *   that is BOTH the child's spawn env AND its scrub list, or a refusal sentence that becomes the attempt's refusal (nothing spawns).
 *   `env`/`bin`/`logDir`/`maxTries`/`windowMs`/`slotMs` are injectable so tests neither sleep 10 s
 *   nor need a live key; production passes none of them. `slotMs` (default `windowMs / maxTries`,
 *   i.e. 2000 ms) is only the spacing between tries: a test sets it small and `windowMs` (the
 *   per-try "did it take over" deadline) large, so CPU load cannot turn a slow child start into a
 *   false "stuck".
 */
export function createResumer(opts) {
  const {
    root, env = process.env, loadEnv, bin = BIN, maxTries = RESUME_MAX_TRIES, windowMs = RESUME_WINDOW_MS, slotMs = windowMs / maxTries,
  } = opts;
  const rootTag = sha256Hex(root).slice(0, 8);
  /** @type {Map<string, any>} */
  const attempts = new Map();
  /** Run key -> how many resume CHILD processes of this panel are alive for it. The one writer is
   *  `tryOnce` (+1 at spawn, -1 once, at the child's exit/error); `busy` only reads it. */
  const live = new Map();
  const keyOf = (flow, runId) => `${flow}/${runId}`;

  /** One resume process. Resolves as soon as the books show the answer consumed,
   *  or the child exited, or `deadline` passed — never waits for a long resume. */
  function tryOnce({ flow, runId, runDir, askId, logPath, deadline }) {
    const consumedPath = join(runDir, consumedAnswerName(askId));
    const loaded = loadEnv ? loadEnv() : { ok: true, env, refusal: null };
    if (!loaded.ok) return Promise.resolve({ kind: 'exited', code: null, sig: null, text: String(loaded.refusal) });
    const runEnv = loaded.env; // ONE object: the spawn env below AND the scrub list further down (POC (a) wiring rule)
    let offset = 0; // the log may not exist yet: the one spawn creates it
    try { offset = statSync(logPath).size; } catch { /* a new log starts at 0 */ }
    const child = spawnDetached({
      bin, argv: ['resume', runId, '--flow', flow, '--root', root], env: runEnv, logPath,
    });
    const runKey = keyOf(flow, runId);
    live.set(runKey, (live.get(runKey) ?? 0) + 1);
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      const n = (live.get(runKey) ?? 1) - 1;
      if (n <= 0) live.delete(runKey); else live.set(runKey, n);
    };
    child.once('exit', release);
    child.once('error', release);
    // The child's output is quoted in a refusal (`reason`) that reaches HTTP responses and the books: the
    // provider key(s) of this panel's env are scrubbed here, the one place that reads the log slice (amendment 1 (e)(3)).
    const keys = keyValues(runEnv, loaded.keyNames);
    const sliceOfLog = () => {
      try { return scrub(readFileSync(logPath).subarray(offset).toString('utf8').trim(), keys); } catch { return ''; } // offset is in BYTES
    };
    const settled = new Promise((resolve) => {
      let done = false;
      const end = (v) => {
        if (done) return;
        done = true;
        clearInterval(iv);
        resolve(v);
      };
      child.once('exit', (code, sig) => end({ kind: 'exited', code, sig, text: sliceOfLog() }));
      child.once('error', (e) => end({ kind: 'exited', code: null, sig: null, text: resumeNotStartedText(e.message) }));
      const iv = setInterval(() => {
        if (existsSync(consumedPath)) end({ kind: 'took-over' });
        else if (Date.now() > deadline) end({ kind: 'slow', pid: child.pid, text: sliceOfLog() });
      }, POLL_MS);
    });
    // A clean exit leaves nothing to explain, so its log goes (best effort); any other exit or a
    // spawn failure keeps it. Registered after the listener above so that one reads the log first.
    child.once('exit', (code) => {
      if (code === 0) { try { unlinkSync(logPath); } catch { /* best effort */ } }
    });
    return settled;
  }

  /** @param {any} rec @param {'took-over'|'stuck'} state @param {string|null} refusal */
  function finish(rec, state, refusal) {
    rec.state = state;
    rec.refusal = refusal;
    rec.endedAt = Date.now();
  }

  async function loop(rec, runDir) {
    const t0 = Date.now();
    // One log file per attempt record (never per run): a second resume of the same run must not
    // append to, nor have its log deleted by, the first one's clean exit (M4c-fix item 7).
    const logPath = join(ensureLogDir(opts.logDir), `resume-${rootTag}-${rec.flow}-${rec.runId}-${randomBytes(4).toString('hex')}.log`);
    rec.logPath = logPath;
    const consumed = () => existsSync(join(runDir, consumedAnswerName(rec.askId)));
    for (let n = 1; n <= maxTries; n += 1) {
      if (rec.superseded) return;
      rec.tries = n;
      // eslint-disable-next-line no-await-in-loop
      const r = await tryOnce({
        flow: rec.flow, runId: rec.runId, runDir, askId: rec.askId, logPath, deadline: Date.now() + windowMs,
      });
      if (rec.superseded) return;
      if (r.kind === 'took-over' || consumed()) { finish(rec, 'took-over', null); return; }
      if (r.kind === 'slow') {
        finish(rec, 'stuck', `the resume process (pid ${r.pid}) had not taken over the answer within ${windowMs} ms${r.text ? `: ${r.text.slice(0, MAX_REFUSAL_CHARS)}` : ''}`);
        return;
      }
      const text = r.text.slice(0, MAX_REFUSAL_CHARS);
      // the runner's lock refusal (`src/runner.js` code `resume-locked`) is the ONLY one retried; the child says so by its exit code
      if (r.code !== RESUME_LOCKED_EXIT || n === maxTries) {
        finish(rec, 'stuck', text.length > 0 ? text : `the resume exited (code ${r.code}${r.sig ? `, signal ${r.sig}` : ''}) without taking over the answer and printed nothing`);
        return;
      }
      // Locked: the next try starts at its slot, so the last one still lands inside the window.
      // eslint-disable-next-line no-await-in-loop
      await sleep(Math.max(0, t0 + n * slotMs - Date.now()));
    }
  }

  return {
    /**
     * Start the detached resume for a saved answer and return at once with the
     * attempt record (a copy); the verify/retry loop runs in the background.
     * @param {{ flow: string, runId: string, runDir: string, askId: string }} a
     */
    start({
      flow, runId, runDir, askId,
    }) {
      const key = keyOf(flow, runId);
      const old = attempts.get(key);
      if (old) old.superseded = true;
      // The previous attempt's reason is stale once a newer one starts (routes never start one while a
      // child is alive): drop its log so refusal logs do not pile up, one per attempt (item 7).
      if (old && old.state !== 'in-flight' && old.logPath) { try { unlinkSync(old.logPath); } catch { /* already gone */ } }
      const rec = {
        flow, runId, askId, state: 'in-flight', tries: 0, maxTries, windowMs, refusal: null, startedAt: Date.now(), endedAt: null, logPath: null, superseded: false,
      };
      attempts.set(key, rec);
      loop(rec, runDir).catch((e) => finish(rec, 'stuck', resumeNotStartedText(e.message)));
      return { ...rec };
    },
    /** True while this run is already resuming: a resume child of this panel is alive for it, or its
     *  latest attempt is still starting (between tries). Routes refuse a second resume while true.
     *  @param {string} flow @param {string} runId */
    busy(flow, runId) {
      const k = keyOf(flow, runId);
      return (live.get(k) ?? 0) > 0 || attempts.get(k)?.state === 'in-flight';
    },
    /** A copy of the run's attempt record, or null (none yet, or the panel restarted).
     *  @param {string} flow @param {string} runId */
    get(flow, runId) {
      const rec = attempts.get(keyOf(flow, runId));
      return rec ? { ...rec } : null;
    },
    /** Every log file this resumer has written (for tests and hygiene checks). */
    logPaths() {
      return [...new Set([...attempts.values()].map((r) => r.logPath).filter(Boolean))];
    },
  };
}
