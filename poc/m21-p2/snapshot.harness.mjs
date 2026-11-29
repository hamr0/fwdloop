// M21 P2 (F288): $0 snapshot of what a person reads for every run, draft and ask of a flows-root COPY.
// usage: HOME=<scratch home> node poc/m21-p2/snapshot.harness.mjs <rootCopy> <out.json>
// Three parts, one JSON, keys sorted:
//   1. every panel answer for every run: the M20 harness, REUSED as a child (poc/m20-p1/snapshot.harness.mjs), its JSON merged in;
//   2. every draft: what GET /api/author/:id answers (`createAuthor(...).get`) for each folder of <root>/.drafts, plus `live()`;
//   3. the CLI text for `fwdloop inbox` (once) and `fwdloop show <askId>` (each ask.json found), stdout/stderr/exit code,
//      run with Date.now pinned to FIXED by a preload (the CLI has no clock option; the preload is this harness's, bin/fwdloop is untouched).
// Nothing is dropped from any answer. Refuses the real root.
import {
  writeFileSync, readFileSync, readdirSync, existsSync, mkdtempSync, rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createAuthor } from '../../src/panel/author.js';
import { listFlowNames, listRunIds } from '../../src/flow.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..');
const [rootArg, outArg] = process.argv.slice(2);
if (!rootArg || !outArg) { console.error('usage: snapshot.harness.mjs <rootCopy> <out.json>'); process.exit(2); }
const root = resolve(rootArg);
const home = process.env.HOME;
if (/\/\.config\/fwdloop\/flows\/?$/.test(root) && root.startsWith(`/home/${process.env.USER}/.config`)) {
  console.error('refusing: this is the real root; pass a copy'); process.exit(2);
}
const FIXED = 1795000000000; // the same pinned now (ms) as the M20 harness
const scratch = mkdtempSync(join(tmpdir(), 'm21-p2-'));
const out = {};
const rec = (key, fn) => {
  try { out[key] = fn(); } catch (e) { out[key] = { __threw: String(e && e.stack ? e.stack.split('\n')[0] : e) }; }
};

// 1. runs: the M20 harness as a child
const m20 = join(scratch, 'm20.json');
const child = spawnSync(process.execPath, [join(REPO, 'poc', 'm20-p1', 'snapshot.harness.mjs'), root, m20], { env: { ...process.env, HOME: home }, encoding: 'utf8', timeout: 600000 });
if (child.status !== 0) { console.error(`m20 harness failed: ${child.stderr || child.stdout}`); process.exit(1); }
for (const [k, v] of Object.entries(JSON.parse(readFileSync(m20, 'utf8')))) out[k] = v;

// 2. drafts: the author door the page reads, with no child process alive and no keys
const author = createAuthor({
  root, home, skipMonthly: true, loadEnv: () => ({ env: {}, keyNames: [] }), childRunning: () => false, now: () => FIXED,
});
const draftsDir = join(root, '.drafts');
const draftIds = existsSync(draftsDir) ? readdirSync(draftsDir).filter((n) => n.startsWith('d-')).sort() : [];
rec('_/_/author-live', () => author.live());
for (const id of draftIds) rec(`.drafts/${id}/get`, () => author.get(id));

// 3. the CLI text
const preload = join(scratch, 'pin-clock.mjs');
writeFileSync(preload, `Date.now = () => ${FIXED};\n`);
const cli = (args) => {
  const r = spawnSync(process.execPath, ['--import', preload, join(REPO, 'bin', 'fwdloop'), ...args], { env: { PATH: process.env.PATH, HOME: home }, encoding: 'utf8', timeout: 120000 });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};
rec('_/_/cli-inbox', () => cli(['inbox', '--root', root]));
const askIds = [];
const flows = listFlowNames(root);
for (const flow of flows) {
  for (const runId of listRunIds(`${root}/${flow}`)) {
    const f = join(root, flow, 'runs', runId, 'ask.json');
    if (!existsSync(f)) continue;
    let id = null;
    try { id = JSON.parse(readFileSync(f, 'utf8')).askId; } catch { /* unreadable ask.json: no id to show */ }
    if (typeof id === 'string') askIds.push([`${flow}/${runId}`, id]);
  }
}
for (const [k, id] of askIds) rec(`${k}/cli-show`, () => cli(['show', id, '--root', root]));

const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
writeFileSync(outArg, `${JSON.stringify(sorted, null, 2)}\n`);
rmSync(scratch, { recursive: true, force: true });
const threw = Object.values(sorted).filter((v) => v && typeof v === 'object' && '__threw' in v).length;
console.log(`flows=${flows.length} runs=${Object.keys(sorted).filter((k) => k.endsWith('/detail')).length} drafts=${draftIds.length} asks=${askIds.length} keys=${Object.keys(sorted).length} threw=${threw}`);
