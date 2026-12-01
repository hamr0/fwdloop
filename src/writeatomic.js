// M21 am11 item 3: the ONE safe temp-and-rename write. The text goes to `<file>.tmp-<pid>`, then `chmod` to `mode` when a mode is given (none when none), then a rename onto the file, so a
// reader never sees a torn file. Any failure removes the temp file and throws the original error. A leaf file (node:fs only), so every writer can import it.
import {
  chmodSync, renameSync, rmSync, writeFileSync,
} from 'node:fs';

/**
 * @param {string} file the file to write @param {string} text its whole text
 * @param {{mode?: number}} [options] `mode`: the file's mode (e.g. `0o600`), applied with chmod; absent = the default mode, no chmod
 */
export function writeFileAtomic(file, text, { mode } = {}) {
  const tmp = `${file}.tmp-${process.pid}`;
  try {
    writeFileSync(tmp, text, mode === undefined ? undefined : { mode });
    if (mode !== undefined) chmodSync(tmp, mode);
    renameSync(tmp, file);
  } catch (err) {
    try { rmSync(tmp, { force: true }); } catch { /* best-effort: the original error is the one to report */ }
    throw err;
  }
}
