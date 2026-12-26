// M26 (docs/wiki/the-module-ladder.md, "M26 scope" and "M26 am1"): the ONE answer to "what happened to each file input since the run started". The Ask tab, the Result tab's card,
// the stop before the write, `fwdloop show` and the Accept all call it. The live file's bytes are hashed and dropped: nothing from it reaches the AI, a record or the page.
// What this throws away: everything about the live file except same / changed / gone / unreadable. Web pages and MCP inputs are not re-read (M26 item 1).
// Third outcomes: gone = nothing at the path; unreadable = anything else that stops the look (no permission, not a regular file, an entry with no hash), never "same".
// A run with no readable inputs record names no file, so it has no sentence.
import {
  closeSync, constants, fstatSync, openSync, readFileSync,
} from 'node:fs';
import { basename } from 'node:path';
import { readRunInputs, runRecordTime } from './runfile.js';
import { isWebUrl } from './weburl.js';
import { sha256Hex } from './sha256.js';
import { shortStamp } from './summary-words.js';
import { fileChangedSinceStartText, fileGoneSinceStartText, fileNotCheckedText } from './refusalwords.js';

/** @typedef {'same'|'changed'|'gone'|'unreadable'} InputState */

/** @param {string} source @param {unknown} sha256 @returns {InputState} */
function stateOf(source, sha256) {
  let fd = null;
  try {
    // non-blocking, then fstat before any read: a named pipe or a device never blocks and is never read
    fd = openSync(source, constants.O_RDONLY | constants.O_NONBLOCK);
    if (!fstatSync(fd).isFile() || typeof sha256 !== 'string') return 'unreadable';
    return sha256Hex(readFileSync(fd)) === sha256 ? 'same' : 'changed';
  } catch (err) {
    return /** @type {any} */ (err).code === 'ENOENT' ? 'gone' : 'unreadable';
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

/** Every FILE input the run froze, in the record's order. @param {string} runDir @returns {{name: string, source: string, state: InputState}[]} */
export function inputStates(runDir) {
  const got = readRunInputs(runDir);
  if (!got.ok) return [];
  return got.entries
    .filter((e) => typeof e?.source === 'string' && !isWebUrl(e.source) && !e.ticket && !e.mcp)
    .map((e) => ({ name: basename(e.source), source: e.source, state: stateOf(e.source, e.lastRow?.sha256 ?? e.sha256) })); // M28 item 3: a sheet with its last row left out is compared with the person's own file, not the cut copy
}

/** One sentence per file input that is not the same; none when all are. @param {string} runDir @returns {string[]} */
export function changedInputLines(runDir) {
  const at = shortStamp(runRecordTime(runDir) ?? '');
  const all = inputStates(runDir); // every file input, the unchanged ones too: am4 item 1 tells two of one name apart even when only one changed
  return all.filter((s) => s.state !== 'same').map((s) => {
    if (s.state === 'gone') return fileGoneSinceStartText(s.name, s.source, at); // am4 item 2: it already shows the path
    const said = all.some((o) => o.name === s.name && o.source !== s.source) ? s.source : s.name;
    return s.state === 'changed' ? fileChangedSinceStartText(said, at) : fileNotCheckedText(said);
  });
}
