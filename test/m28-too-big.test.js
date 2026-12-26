// M28 items 4 and 6 (docs/wiki/the-module-ladder.md "M28 scope"): a sheet over 500,000 cells is said as too big, at draft and at run start, and a small file with very many blank lines or a very wide header does not
// run out of memory. The real `bin/fwdloop draft` and the run's own freeze, in a child node with a 512 MB heap. $0, fake provider, no key.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFileSync, mkdirSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const BIN = path.join(ROOT, 'bin', 'fwdloop');
const FAKE_DRAFT = path.join(HERE, 'fixtures', 'cli-fake-draft-provider.mjs');
const HEAP = '--max-old-space-size=512';
const TOO_BIG = 'The sheet "feb" is too big to check: 520,000 cells, and the most is 500,000.';

/** a header of `cols` columns and `rows` full data rows */
const full = (cols, rows) => `${Array.from({ length: cols }, (_, i) => `c${i}`).join(',')}\n${`${Array(cols).fill('1').join(',')}\n`.repeat(rows)}`;
const header1000 = Array.from({ length: 1000 }, (_, i) => `c${i}`).join(',');
/** 1,000 columns, 100,000 blank lines, then one data row */
const BLANKS = `${header1000}\n${'\n'.repeat(100000)}${Array(1000).fill('1').join(',')}\n`;
/** 1,000 columns and 100,000 rows of one cell */
const SHORT = `${header1000}\n${'1\n'.repeat(100000)}`;

/** @param {import('node:test').TestContext} t @param {Record<string, string>} sheets role -> csv */
function world(t, sheets) {
  const work = mkdtempSync(path.join(tmpdir(), 'fwdloop-m28-big-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const home = path.join(work, 'home');
  const cfg = path.join(work, 'cfg');
  mkdirSync(home);
  mkdirSync(cfg, { mode: 0o700 });
  writeFileSync(path.join(cfg, 'config.json'), JSON.stringify({ monthlyLimitUsd: 5 }));
  const paths = Object.fromEntries(Object.entries(sheets).map(([role, csv]) => { const p = path.join(work, `${role}.csv`); writeFileSync(p, csv); return [role, p]; }));
  const env = { PATH: process.env.PATH ?? '', HOME: home, NODE_ENV: 'test', FWDLOOP_CONFIG_HOME: cfg, FWDLOOP_TEST_DRAFT_PROVIDER: FAKE_DRAFT, FWDLOOP_TEST_DRAFT_CALLS: path.join(work, 'calls') };
  const prose = [
    '1. add up the sheet,', '   guardrail: the total is right', '2. ask 30m: check it with me,', '3. and once I accept, write it out.', '',
    'Arbiter guardrails (belong to no line; human-signed):', 'guardrail: cap $0.25 per run', 'guardrail: send at line 3 to file:poc/m0/out', ...Object.entries(paths).map(([role, p]) => `guardrail: source ${role} = file:${p}`), '',
  ].join('\n');
  writeFileSync(path.join(work, 'prose.txt'), prose);
  return {
    work, paths, env,
    draft: () => spawnSync(process.execPath, [HEAP, BIN, 'draft', path.join(work, 'prose.txt'), '--out', path.join(work, 'out'), '--root', path.join(work, 'flows'), '--name', 'x'], { env, encoding: 'utf8', timeout: 90000 }),
    /** the run start's own freeze of the sheets `roles` are read from */
    freeze: (roles) => {
      const code = `import { freezeInputs } from ${JSON.stringify(path.join(ROOT, 'src', 'runner.js'))};
const r = await freezeInputs(${JSON.stringify(path.join(work, 'run'))}, ${JSON.stringify(Object.entries(paths).map(([id, p]) => ({ id, path: p })))}, { tableRoles: ${JSON.stringify(roles)} });
process.stdout.write(JSON.stringify({ ok: r.ok, red: r.red ?? null }));`;
      return spawnSync(process.execPath, [HEAP, '--input-type=module', '-e', code], { env, encoding: 'utf8', timeout: 90000 });
    },
    calls: () => (existsSync(path.join(work, 'calls')) ? readFileSync(path.join(work, 'calls'), 'utf8').split('\n').filter(Boolean).length : 0),
  };
}

test('20 columns x 26,000 rows: the draft stops at $0 with the too-big sentence, beside another sheet\'s empty rows; the run does not start', (t) => {
  const w = world(t, { feb: full(20, 26000), mar: 'A,B\n1,2\n\n3,4\n' });
  const r = w.draft();
  assert.notEqual(r.status, 0, r.stdout);
  assert.ok(r.stderr.includes(TOO_BIG), r.stderr.slice(0, 600));
  assert.ok(r.stderr.includes('Two tables detected in the sheet "mar": row 3 is empty.'), r.stderr.slice(0, 600));
  assert.equal(w.calls(), 0, 'no AI call');
  const f = w.freeze(['feb']);
  assert.deepEqual(JSON.parse(f.stdout), { ok: false, red: TOO_BIG }, f.stderr.slice(0, 600));
});

test('20 columns x 24,000 rows is under the limit: the run start takes it', (t) => {
  const w = world(t, { feb: full(20, 24000) });
  const f = w.freeze(['feb']);
  assert.deepEqual(JSON.parse(f.stdout), { ok: true, red: null }, f.stderr.slice(0, 600));
});

test('1,000 columns and 100,000 blank lines: draft and run start end with a sentence under 512 MB', (t) => {
  const w = world(t, { feb: BLANKS });
  const r = w.draft();
  assert.match(r.stderr, /More than one table detected in the sheet "feb": rows 2, 3, .*, 21 and 99,980 more are empty\./, r.stderr.slice(-600));
  const f = w.freeze(['feb']);
  assert.match(String(JSON.parse(f.stdout || '{}').red), /and 99,980 more are empty/, f.stderr.slice(-600));
  assert.equal(w.calls(), 0);
});

test('1,000 columns and 100,000 one-cell rows: draft and run start say too big under 512 MB', (t) => {
  const w = world(t, { feb: SHORT });
  const r = w.draft();
  assert.match(r.stderr, /The sheet "feb" is too big to check: 100,000,000 cells, and the most is 500,000\./, r.stderr.slice(-600));
  const f = w.freeze(['feb']);
  assert.match(String(JSON.parse(f.stdout || '{}').red), /100,000,000 cells/, f.stderr.slice(-600));
  assert.equal(w.calls(), 0);
});
