// F290 harness (M21 am3, 8th reader): bare-agent branch feat/decode-1252 vs fwdloop's decodeInputBytes. $0, no provider call.
// Not a test: named *.harness.mjs so the suite never runs it. Run: node poc/m21-am3-decode-upstream/decode.harness.mjs
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { decodeInputBytes } from '../../src/inside.js';
// The branch arm: absolute path (package.json "exports"."./tools" -> ./src/tools.js), never node_modules.
// F290_BA_DIR set: the branch arm is the extracted published tarball (<dir>/src/tools.js) instead.
const BA_DIR = process.env.F290_BA_DIR;
const branch = await import(`${BA_DIR || '/home/hamr/PycharmProjects/bareagent'}/src/tools.js`);
// The default control: installed bare-agent 0.59.0.
import * as installed from 'bare-agent/tools';

const BRANCH_DIR = '/home/hamr/PycharmProjects/bareagent';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const hex = (b) => Buffer.from(b).toString('hex');
const toolsOf = (mod, extra) => Object.fromEntries(mod.createShellTools({ noFollowSymlinks: true, ...extra }).tools.map((t) => [t.name, t]));
const T = toolsOf(branch, { decode: 'utf8-else-1252' });   // branch, decode on
const D = toolsOf(branch, {});                              // branch, default control
const I = toolsOf(installed, {});                           // installed 0.59.0

const results = [];
const rec = (id, ok, ev) => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} (${id}) ${ev}`); };
const J = (s) => JSON.stringify(s);

const dir = mkdtempSync(join(tmpdir(), 'f290-'));
const mk = (name, bytes) => { const p = join(dir, name); writeFileSync(p, Buffer.from(bytes)); return p; };
try {
  if (BA_DIR) {
    const v = JSON.parse(readFileSync(join(BA_DIR, 'package.json'), 'utf8')).version;
    console.log(`bare-agent package version: ${v}`);
    if (v !== '0.62.0') { console.log(`FAIL expected bare-agent 0.62.0, got ${v}`); process.exit(1); }
  } else {
  const head = execFileSync('git', ['-C', BRANCH_DIR, 'rev-parse', '--short', 'HEAD'], { timeout: 20000 }).toString().trim();
  console.log(`bare-agent branch commit: ${head}`);
  if (head !== 'afe5a38') { console.log(`FAIL expected bare-agent commit afe5a38, got ${head}`); process.exit(1); }
  }

  // (a)
  const fa = mk('a.txt', [0x43, 0x61, 0x66, 0xE9, 0x0A]);
  const ra = await T.shell_read.execute({ path: fa });
  rec('a', ra === 'Café\n', `bytes 43616 6e9 0a -> ${J(ra)}`);

  // (b) every high byte, plus UTF-8 Café, ASCII, UTF-8 BOM
  const bad = [];
  for (let b = 0x80; b <= 0xFF; b++) {
    const bytes = Buffer.from([0x41, b, 0x42]);
    const got = await T.shell_read.execute({ path: mk('b.bin', bytes) });
    const want = decodeInputBytes(bytes);
    if (got !== want) bad.push(`${b.toString(16)}: got ${J(got)} want ${J(want)}`);
  }
  const extra = [['utf8-cafe', Buffer.from('Café\n', 'utf8')], ['ascii', Buffer.from('plain ascii\n')], ['bom', Buffer.from([0xEF, 0xBB, 0xBF, 0x43, 0x61, 0x66, 0xC3, 0xA9])]];
  for (const [n, bytes] of extra) {
    const got = await T.shell_read.execute({ path: mk(`b-${n}`, bytes) });
    if (got !== decodeInputBytes(bytes)) bad.push(`${n}: got ${J(got)} want ${J(decodeInputBytes(bytes))}`);
  }
  rec('b', bad.length === 0, `128 high bytes + 3 extra files; ${bad.length} differ${bad.length ? ': ' + bad.slice(0, 5).join(' | ') : ''}`);

  // (c) BOM then invalid UTF-8 later
  const cb = Buffer.from([0xEF, 0xBB, 0xBF, 0x43, 0x61, 0x66, 0xE9, 0x0A]);
  const rc = await T.shell_read.execute({ path: mk('c.txt', cb) });
  rec('c', rc === decodeInputBytes(cb), `bytes ${hex(cb)} -> ${J(rc)}; decodeInputBytes ${J(decodeInputBytes(cb))}`);

  // (d) cap lands inside é: 10 x 'a', then é (c3 a9), then 'b' x 10; cap = 11 (cuts after c3)
  const db = Buffer.concat([Buffer.alloc(10, 0x61), Buffer.from('é', 'utf8'), Buffer.alloc(10, 0x62)]);
  const fd = mk('d.txt', db);
  const cap = 11;
  const rd = await T.shell_read.execute({ path: fd, maxBytes: cap });
  const rdDef = await D.shell_read.execute({ path: fd, maxBytes: cap });
  const note = (s) => (s.match(/\[truncated[^\]]*\]/) || [''])[0];
  const body = rd.replace(/\n\n\[truncated[^\]]*\]$/, '');
  const dOk = body === 'a'.repeat(10) && !rd.includes('�') && !rd.includes('Ã') && note(rd) !== '' && note(rd) === note(rdDef);
  rec('d', dOk, `cap ${cap} inside é: body ${J(body)}; note ${J(note(rd))} vs default note ${J(note(rdDef))}; U+FFFD ${rd.includes('�')}; Ã ${rd.includes('Ã')}`);

  // (e) grep
  const ge = mk('e.txt', [0x43, 0x61, 0x66, 0xE9, 0x0A]);
  const gOn = await T.shell_grep.execute({ pattern: 'Café', path: ge });
  const gOff = await D.shell_grep.execute({ pattern: 'Café', path: ge });
  const has = (r) => JSON.stringify(r).includes('Café');
  rec('e', has(gOn) && !has(gOff), `decode on: ${J(gOn)}; default: ${J(gOff)}`);

  // (f) edit Café -> Crème
  const ff = mk('f.txt', [0x43, 0x61, 0x66, 0xE9, 0x0A]);
  await T.shell_edit.execute({ path: ff, oldText: 'Café', newText: 'Crème' });
  const fb = readFileSync(ff);
  rec('f', hex(fb) === '4372e86d650a', `bytes on disk ${hex(fb)} (want 4372e86d650a)`);

  // (g) edit to U+2713 refused, file unchanged
  const fg = mk('g.txt', [0x43, 0x61, 0x66, 0xE9, 0x0A]);
  const before = sha(readFileSync(fg));
  let thrown = null;
  try { await T.shell_edit.execute({ path: fg, oldText: 'Café', newText: '✓' }); } catch (e) { thrown = e; }
  const after = sha(readFileSync(fg));
  rec('g', !!thrown && /U\+2713/.test(thrown.message) && before === after, `threw ${J(thrown && thrown.message)}; sha256 before ${before.slice(0, 16)} after ${after.slice(0, 16)}`);

  // (h) default mode == installed 0.59.0, byte-identical
  const fh = mk('h.txt', [0x43, 0x61, 0x66, 0xE9, 0x0A]);
  const rh = await D.shell_read.execute({ path: fh });
  const rhI = await I.shell_read.execute({ path: fh });
  rec('h', rh === rhI && hex(Buffer.from(rh)) === hex(Buffer.from(rhI)), `branch default ${J(rh)} hex ${hex(Buffer.from(rh))}; 0.59.0 ${J(rhI)} hex ${hex(Buffer.from(rhI))}`);

  // (i) a model-supplied decode arg changes nothing in default mode
  const ri = await D.shell_read.execute({ path: fh, decode: 'utf8-else-1252' });
  rec('i', ri === rh, `default read with decode arg ${J(ri)} vs without ${J(rh)}`);
  // (j) cut read right after a non-ASCII byte: 1252 bytes "Caf" E9 " more", cap 4 (cuts right after E9)
  const fj = mk('j.txt', [0x43, 0x61, 0x66, 0xE9, 0x20, 0x6D, 0x6F, 0x72, 0x65]);
  const rj = await T.shell_read.execute({ path: fj, maxBytes: 4 });
  const rjDef = await D.shell_read.execute({ path: fj, maxBytes: 4 });
  const rjI = await I.shell_read.execute({ path: fj, maxBytes: 4 });
  const bodyJ = rj.replace(/\n\n\[truncated[^\]]*\]$/, '');
  const jOk = bodyJ === 'Café' && !rj.includes('�') && !rj.includes('Ã') && note(rj) !== '' && note(rj) === note(rjDef);
  rec('j', jOk, `1252 bytes cap 4: body ${J(bodyJ)}; note ${J(note(rj))} vs default note ${J(note(rjDef))} vs 0.59.0 note ${J(note(rjI))}; U+FFFD ${rj.includes('�')}; Ã ${rj.includes('Ã')}`);

  // (k) FIFO holding maxBytes+1 bytes, writer still open: must return within 5 s (no blocking peek), body first 4 bytes, size-unknown note.
  const fifo = join(dir, 'k.fifo');
  execFileSync('mkfifo', [fifo], { timeout: 20000 });
  // the writer opens the FIFO read-write (never blocks on open), writes 5 bytes and stays open for 30 s
  const writer = spawn('sh', ['-c', `exec 3<>"${fifo}"; printf abcde >&3; sleep 30`], { stdio: 'ignore' });
  const wpid = writer.pid;
  console.log(`(k) writer pid ${wpid}`);
  try {
    await new Promise((r) => setTimeout(r, 300));
    let timer;
    const timeout = new Promise((r) => { timer = setTimeout(() => r('TIMEOUT'), 5000); });
    const t0 = Date.now();
    const rk = await Promise.race([T.shell_read.execute({ path: fifo, maxBytes: 4 }), timeout]);
    clearTimeout(timer);
    const ms = Date.now() - t0;
    if (rk === 'TIMEOUT') rec('k', false, 'read of FIFO with open writer did not return within 5 s (blocked)');
    else {
      const bodyK = rk.replace(/\n\n\[truncated[^\]]*\]$/, '');
      rec('k', bodyK === 'abcd' && /file size unknown/.test(note(rk)), `FIFO cap 4, writer open: returned in ${ms} ms; body ${J(bodyK)}; note ${J(note(rk))} (asserted to contain "file size unknown"; not compared with default mode: a second writer on the FIFO is not made safe)`);
    }
  } finally {
    try { process.kill(wpid, 'SIGKILL'); } catch {}
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
const failed = results.filter((x) => !x).length;
console.log(`${results.length - failed}/${results.length} cases pass`);
process.exit(failed ? 1 : 0);
