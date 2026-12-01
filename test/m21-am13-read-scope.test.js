// M21 am13 item 4 ($0): a step's read and grep tools never reach the job's own files (job/, audit.jsonl, state*.json, run.json, line-checks.json ...),
// through the real resolvePrimitives, on a run folder made by hand. Inputs, artifacts/ and the step's out/ stay readable.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { resolvePrimitives } from '../src/primitives.js';
import { loadCatalogue } from '../src/catalogue.js';

const CAT = loadCatalogue().primitives;
const SECRET = 'CLOSE-WORDS-ZQX';
const DENIED = [
  'job/declaration.json', 'job/prose.txt', 'audit.jsonl', 'state.json', 'state.s1.stopped.json', 'run.json', 'line-checks.json', 'log.json', 'plan.json',
  'signed-values.json', 'signed-values-2.json', 'ask.json', 'answer.json', 'halt.json', 'reopen.1.json', 'pids.jsonl', 'spend.jsonl', 'setup.jsonl',
  'learnings.json', 'trigger.json', 'asks/a1.json', 'diary.jsonl',
];

function world() {
  const runDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-am13-'));
  for (const rel of [...DENIED, 'artifacts/earlier.md', 'out/mine.md', 'inputs/note.md']) {
    mkdirSync(path.dirname(path.join(runDir, rel)), { recursive: true });
    writeFileSync(path.join(runDir, rel), `${SECRET} ${rel}\n`);
  }
  const frozen = path.join(runDir, 'inputs', 'note.md');
  const { tools } = resolvePrimitives(CAT, ['read', 'grep'], { runDir, inputs: [{ id: 'note', frozen }] });
  return { runDir, tools };
}

test('am13 item 4: read refuses every one of the job\'s own files, by relative and absolute path', async () => {
  const { runDir, tools } = world();
  for (const rel of DENIED) {
    await assert.rejects(() => tools.read.execute({ path: rel }), /fs\.deny/, `read ${rel}`);
    await assert.rejects(() => tools.read.execute({ path: path.join(runDir, rel) }), /fs\.deny/, `read abs ${rel}`);
  }
});

test('am13 item 4: grep over the run folder returns no line from the job\'s own files; a direct grep of one is refused', async () => {
  const { runDir, tools } = world();
  for (const where of [runDir, '.']) {
    const found = await tools.grep.execute({ path: where, pattern: SECRET });
    const files = found.hits.map((h) => path.relative(runDir, path.resolve(h.file)));
    for (const rel of DENIED) assert.ok(!files.some((f) => f === rel || f.startsWith(`${rel}/`)), `grep leaked ${rel}`);
    for (const f of files) assert.ok(!DENIED.some((d) => f.startsWith(d.split('/')[0] + '/') && d.includes('/')), `grep leaked ${f}`);
    assert.ok(files.includes('artifacts/earlier.md') && files.includes('out/mine.md') && files.includes('inputs/note.md'), `grep still reaches the allowed files: ${files}`);
  }
  await assert.rejects(() => tools.grep.execute({ path: 'job', pattern: SECRET }), /fs\.deny|symlink/);
  await assert.rejects(() => tools.grep.execute({ path: 'state.json', pattern: SECRET }), /fs\.deny|symlink/);
});

test('am13 item 4: a frozen input, an artifact, the step\'s own out file and the folder listing still work', async () => {
  const { runDir, tools } = world();
  for (const rel of ['inputs/note.md', 'artifacts/earlier.md', 'out/mine.md']) {
    const got = await tools.read.execute({ path: rel });
    assert.ok(JSON.stringify(got).includes(SECRET), `read ${rel}`);
  }
  const role = await tools.read.execute({ role: 'note' });
  assert.ok(JSON.stringify(role).includes(SECRET));
  const listing = await tools.read.execute({ path: '.' });
  assert.ok(JSON.stringify(listing).includes('artifacts'), 'listing the run folder works');
  assert.ok(runDir);
});

test('am13 item 4: a symlink named like an allowed file but pointing at a denied one is refused (realpath at use time)', async () => {
  const { runDir, tools } = world();
  symlinkSync(path.join(runDir, 'job', 'declaration.json'), path.join(runDir, 'artifacts', 'looks-fine.md'));
  symlinkSync(path.join(runDir, 'audit.jsonl'), path.join(runDir, 'out', 'also-fine.md'));
  await assert.rejects(() => tools.read.execute({ path: 'artifacts/looks-fine.md' }), /fs\.deny|symlink/);
  await assert.rejects(() => tools.read.execute({ path: 'out/also-fine.md' }), /fs\.deny|symlink/);
  const found = await tools.grep.execute({ path: '.', pattern: SECRET });
  assert.ok(!found.hits.some((h) => /looks-fine|also-fine/.test(h.file) && /declaration|audit/.test(h.text ?? h.line ?? '')), 'grep returned a denied file through a link');
});
