// M20 am3b item 2 (loop map): the ONE gateway every book reader routes through, moved verbatim out of src/flow.js so the readers it serves (placerule, runfile, sheetrun) need not import the flow file.
import { lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileRefusedText } from './refusalwords.js';

/**
 * M21 am8 item 12: what kind of folder a read is in, said by the CALLER (never guessed from the path): `run` = a run's own folder (its file names are developer words, so the sentence says "a file of this run"),
 * `job` = a job's own folder (the sentence says the part by role: text, plan, signature), `named` = any other read (a draft, a settings file, a file the person named): the sentence names the file.
 * @typedef {'run'|'job'|'named'} FolderKind
 */

/** The ONE "is this path inside that folder": equal to it, or under it. Both paths are absolute and already resolved the way the caller needs (lexical or real). @param {string} child @param {string} base */
export function isInside(child, base) {
  return child === base || child.startsWith(base.endsWith(path.sep) ? base : base + path.sep);
}

/**
 * The ONE "real path of a path that may not exist yet": the real path of its nearest existing ancestor plus the rest. Climbs on EVERY error
 * (a missing folder, a folder it may not search, a loop); at the filesystem root it gives the plain absolute path. @param {string} p
 */
export function realpathOfNew(p) {
  const abs = path.resolve(p);
  const rest = [];
  let cur = abs;
  for (;;) {
    try { return path.join(realpathSync(cur), ...rest.reverse()); } catch { /* not there yet */ }
    const up = path.dirname(cur);
    if (up === cur) return abs;
    rest.push(path.basename(cur));
    cur = up;
  }
}

/**
 * F48 round 3 (docs/logs/FINDINGS.md): the ONE mechanism every book reader
 * in src/ and bin/ routes through to read a file that lives inside a run
 * dir or flow dir — closing the symlink-escape class at the source instead
 * of patching each reader a second time. `resolveInside(baseDir, relPath)`
 * requires the target to both (a) not itself be a symlink and (b) realpath
 * to somewhere inside `realpath(baseDir)` — the second check alone also
 * catches a symlinked ANCESTOR directory partway down `relPath` (e.g.
 * `asks/` itself replaced by a symlink to an outside directory), the same
 * shape `readFlow`'s own `runs/` check and `resolveRunDir` already apply one
 * level up. A path that does not exist yet is reported as `missing: true`
 * (never a red) so every existing caller keeps its own "not written yet"
 * behaviour unchanged.
 *
 * `fast` (M20 am9f, change stamps only): skip the realpath checks, keep the symlink refusal. The caller only lists or stamps (never opens) what comes back.
 * @param {string} baseDir
 * @param {string} relPath
 * @param {FolderKind} kind the kind of folder `baseDir` is, for the sentence of a refusal
 * @param {boolean} [fast]
 * @returns {{ok:true, full:string, stat:{size:number, mtimeMs:number, mode:number, ctimeMs:number, ino:number}}|{ok:false, missing:true}|{ok:false, missing:false, red:string}}
 */
export function resolveInside(baseDir, relPath, kind, fast = false) {
  const full = path.join(baseDir, relPath);
  let stat;
  try {
    stat = lstatSync(full);
  } catch {
    return { ok: false, missing: true };
  }
  if (stat.isSymbolicLink()) {
    return { ok: false, missing: false, red: fileRefusedText(kind, 'link', relPath) };
  }
  if (fast) return { ok: true, full, stat };
  let realBase;
  let realFull;
  try {
    realBase = realpathSync(baseDir);
    realFull = realpathSync(full);
  } catch (err) {
    return { ok: false, missing: false, red: fileRefusedText(kind, 'not-found', relPath, err.message) };
  }
  if (!isInside(realFull, realBase)) {
    return { ok: false, missing: false, red: fileRefusedText(kind, 'outside', relPath) };
  }
  return { ok: true, full, stat };
}

/**
 * `resolveInside` plus the actual read — every raw-text book reader's one
 * gateway. Same result shape as `resolveInside`, plus `{ok:true, text}`.
 * @param {string} baseDir
 * @param {string} relPath
 * @param {FolderKind} kind
 * @returns {{ok:true, text:string}|{ok:false, missing:true}|{ok:false, missing:false, red:string}}
 */
export function readFileInside(baseDir, relPath, kind) {
  const r = readBytesInside(baseDir, relPath, kind);
  return r.ok ? { ok: true, text: r.bytes.toString('utf8') } : r;
}

/**
 * M21 item 12: `readFileInside` before the decode: the file's BYTES, through the same safe path check. A hash recorded at freeze is of these bytes, so it is
 * checked on these bytes (a file that is not UTF-8 decodes to different text and would hash differently).
 * @param {string} baseDir
 * @param {string} relPath
 * @param {FolderKind} kind
 * @returns {{ok:true, bytes:Buffer}|{ok:false, missing:true}|{ok:false, missing:false, red:string}}
 */
export function readBytesInside(baseDir, relPath, kind) {
  const resolved = resolveInside(baseDir, relPath, kind);
  if (!resolved.ok) return resolved;
  try {
    return { ok: true, bytes: readFileSync(resolved.full) };
  } catch (err) {
    return { ok: false, missing: false, red: fileRefusedText(kind, 'not-read', relPath, err.message) };
  }
}

/**
 * M21 am3: the ONE decoder of an input file's bytes into text. Valid UTF-8 reads as UTF-8, byte for byte as `toString('utf8')` (a BOM is kept, not stripped); anything else reads
 * as Windows-1252, so a "Café" saved by a spreadsheet keeps its é instead of becoming U+FFFD. No other guess. The hash is never taken on this text (item 12: it is on the bytes).
 * @param {Buffer} bytes @returns {string}
 */
export function decodeInputBytes(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

/**
 * `readdirSync` guarded the same way: refuses (returns `[]`) when `relDir`
 * itself is a symlink or resolves outside `baseDir`, and skips (never
 * follows) any individual entry that is itself a symlink — a directory
 * listing must never hand a caller a name that, joined back onto `relDir`,
 * would escape `baseDir`. `[]` when `relDir` doesn't exist.
 * @param {string} baseDir
 * @param {string} relDir
 * @param {boolean} [fast] see `resolveInside`
 * @returns {string[]}
 */
export function readdirInside(baseDir, relDir, fast = false) {
  const resolved = resolveInside(baseDir, relDir, 'named', fast);
  if (!resolved.ok) return [];
  let entries;
  try {
    entries = readdirSync(resolved.full, { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.filter((e) => !e.isSymbolicLink()).map((e) => e.name);
}

/**
 * M20 am9f: one string that changes when any file in `dirs` (folders of `baseDir`, `.` for itself) is written, replaced, renamed or removed: every entry's name, mode, size, mtime, ctime and inode
 * (a same-size rewrite with its mtime put back still moves ctime).
 * It only lists and stats through `resolveInside`'s `fast` form (a symlink reads `-`, nothing is opened); a missing folder adds nothing.
 * @param {string} baseDir @param {string[]} dirs @returns {string}
 */
export function stampsInside(baseDir, dirs) {
  const out = [];
  for (const dir of dirs) {
    for (const n of readdirInside(baseDir, dir, true).sort()) {
      const r = resolveInside(baseDir, path.join(dir, n), 'named', true);
      out.push(`${dir}/${n}=${r.ok ? `${r.stat.mode}:${r.stat.size}:${r.stat.mtimeMs}:${r.stat.ctimeMs}:${r.stat.ino}` : '-'}`);
    }
  }
  return out.join(',');
}
