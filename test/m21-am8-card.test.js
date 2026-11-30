// M21 am8 (signed 2026-11-30): card and draft refusals (am1 batch 4). Each am8 item 1-9 and 12 sentence has one assertion on its exact signed "after" text, through the real owner or
// door the batch file names (.claude/scratch/m21-scan/am1-batch4-card.md); the item 11 sentences are asserted unchanged; `reviseMessage` (what the drafter tells the model on a retry)
// is byte-identical for a declaration red, a part red and a structure red; the raw-text guard (item 8); the shared file reader's three forms (item 12).
// Written red on purpose (F295): every changing row must FAIL on the code as it stood before the build and pass on the build.
// $0: no provider (scripted answers); every scratch folder is a tracked mkdtemp.
// Must fail when: a row passes on the old code (it does not test the change); a signed sentence changes; a fact is lost; the retry text changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { mkdtempSync } from '../scripts/tmp-track.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const src = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const tmp = (p) => mkdtempSync(path.join(tmpdir(), `fwdloop-m21am8-${p}-`));

// Every mismatch of a test is collected and reported together (so one red run shows each sentence's "before" side by side with the signed "after").
const MISS = [];
const says = (actual, after) => { if (!(typeof actual === 'string' && actual.includes(after))) MISS.push(`\n  want (inside): ${after}\n  got:           ${actual}`); };
const exactly = (actual, after) => { if (actual !== after) MISS.push(`\n  want: ${after}\n  got:  ${actual}`); };
const rtest = (name, fn) => test(name, async () => { MISS.length = 0; await fn(); assert.equal(MISS.length, 0, MISS.join('')); });
/** A sentence that cannot be driven here (a disk fault, a damaged install): the signed words are in src/ and the old words are gone from the file that said them. */
const inSrc = (file, after, gone) => {
  if (!src(file).includes(after) && !src('src/refusalwords.js').includes(after)) MISS.push(`\n  want in ${file} or src/refusalwords.js: ${after}`);
  for (const g of gone) if (src(file).includes(g)) MISS.push(`\n  ${file} still says: ${g}`);
};

// ---------------------------------------------------------------------------
// item 12: the shared file reader says the kind of folder it was given (a typed argument), never guessing from the path
import { readFileInside, readBytesInside, resolveInside } from '../src/inside.js';
import { readRunRecord } from '../src/runfile.js';

function linkCase(tag) {
  const dir = tmp(`in-${tag}`);
  const out = tmp(`out-${tag}`);
  writeFileSync(path.join(out, 'x.txt'), 'outside');
  symlinkSync(path.join(out, 'x.txt'), path.join(dir, 'prose.txt'));
  symlinkSync(path.join(out, 'x.txt'), path.join(dir, 'run.json'));
  mkdirSync(path.join(dir, 'sub'));
  return { dir, out };
}

rtest('item 12: a run reader keeps am7\'s sentences; a run record read through runfile says the same', () => {
  const { dir } = linkCase('run');
  exactly(readFileInside(dir, 'run.json', 'run').red, 'A file of this run is a link, so it was not read.');
  exactly(readRunRecord(dir).red, 'A file of this run is a link, so it was not read.');
  exactly(readBytesInside(dir, 'run.json', 'run').red, 'A file of this run is a link, so it was not read.');
  exactly(resolveInside(dir, 'run.json', 'run').red, 'A file of this run is a link, so it was not read.');
});

rtest('item 12: a job reader says the part by role (text, plan, signature), as item 3', () => {
  const { dir } = linkCase('job');
  exactly(readFileInside(dir, 'prose.txt', 'job').red, 'The job\'s text is a link, so it was refused.');
  symlinkSync(path.join(dir, 'prose.txt'), path.join(dir, 'declaration.json'));
  exactly(readFileInside(dir, 'declaration.json', 'job').red, 'The job\'s plan is a link, so it was refused.');
  symlinkSync(path.join(dir, 'prose.txt'), path.join(dir, 'signature.json'));
  exactly(readFileInside(dir, 'signature.json', 'job').red, 'The job\'s signature is a link, so it was refused.');
});

rtest('item 12: a draft, settings or named-file read names the file, never "this run"', () => {
  const { dir } = linkCase('file');
  exactly(readFileInside(dir, 'prose.txt', 'named').red, '"prose.txt" is a link, so it was not read.');
  exactly(readFileInside(dir, 'sub/../prose.txt', 'named').red, '"sub/../prose.txt" is a link, so it was not read.');
});

rtest('item 12: outside its folder, not found and not read, in the three forms', () => {
  const dir = tmp('forms');
  const real = tmp('forms-real');
  writeFileSync(path.join(real, 'a.txt'), 'a');
  // a link to a folder outside: the file inside the linked folder is not itself a link, but its real path is outside
  symlinkSync(real, path.join(dir, 'ln'));
  exactly(readFileInside(dir, 'ln/a.txt', 'run').red, 'A file of this run is outside its folder, so it was not read.');
  exactly(readFileInside(dir, 'ln/a.txt', 'named').red, '"ln/a.txt" is outside its folder, so it was not read.');
  // a file that cannot be read
  mkdirSync(path.join(dir, 'adir'));
  const r = readFileInside(dir, 'adir', 'run');
  says(r.red, 'A file of this run could not be read: ');
  const n = readFileInside(dir, 'adir', 'named');
  says(n.red, '"adir" could not be read: ');
  const j = readFileInside(dir, 'adir', 'job');
  says(j.red, 'could not be read: ');
  if (process.getuid && process.getuid() !== 0) {
    writeFileSync(path.join(dir, 'locked.txt'), 'x');
    chmodSync(path.join(dir, 'locked.txt'), 0);
    says(readFileInside(dir, 'locked.txt', 'named').red, '"locked.txt" could not be read: ');
    says(readFileInside(dir, 'locked.txt', 'run').red, 'A file of this run could not be read: ');
    says(readFileInside(dir, 'locked.txt', 'job').red, 'could not be read: ');
  }
});

rtest('item 12: the kind is a typed argument: a folder called runs/run-1 read as a named file still names the file, and a plain folder read as a run still says "this run"', () => {
  const base = tmp('guess');
  const runLike = path.join(base, 'runs', 'run-1');
  mkdirSync(runLike, { recursive: true });
  const plain = path.join(base, 'plain');
  mkdirSync(plain);
  const out = path.join(base, 'o.txt');
  writeFileSync(out, 'o');
  symlinkSync(out, path.join(runLike, 'f.txt'));
  symlinkSync(out, path.join(plain, 'f.txt'));
  exactly(readFileInside(runLike, 'f.txt', 'named').red, '"f.txt" is a link, so it was not read.');
  exactly(readFileInside(plain, 'f.txt', 'run').red, 'A file of this run is a link, so it was not read.');
});

// ---------------------------------------------------------------------------
// item 1: sign and draft refusals (src/authoring.js); the frames sign:, draft:, prose:, scrub: leave
import { draftToDir, signDraft, specHash, readProseFile } from '../src/authoring.js';
import { LEAK_MARKER_FILE, SPEC_HASH_FILE, QUESTIONS_FILE } from '../src/draftfiles.js';
import {
  RATES, MODEL, job2Fixture, validArgs, fakeProvider, toolReply, textReply, truncatedReply, malformedReply,
} from './drafter-fixture.mjs';

async function makeDraft({ replies = [toolReply(validArgs())], extra = {}, prose } = {}) {
  const fx = job2Fixture();
  const work = tmp('w');
  const proseFile = path.join(work, 'prose.txt');
  writeFileSync(proseFile, prose ?? fx.prose);
  const dir = path.join(work, 'draft');
  const root = path.join(work, 'flows');
  const r = await draftToDir({
    proseFile, dir, root, name: 'job2', provider: fakeProvider(replies), rates: RATES, modelId: MODEL, env: {}, slot: 'DEEPSEEK_API_KEY', ...extra,
  });
  return {
    r, dir, root, work, proseFile, fx,
  };
}
const rd = (dir, f) => readFileSync(path.join(dir, f), 'utf8');
function rehash(dir) {
  const h = specHash({
    proseText: rd(dir, 'prose.txt'), declarationText: rd(dir, 'declaration.json'), inputFactsText: rd(dir, 'input-facts.json'), readoutText: rd(dir, 'readout.txt'), targetText: rd(dir, 'target.json'),
  }).hash;
  writeFileSync(path.join(dir, SPEC_HASH_FILE), `${h}\n`);
  return h;
}

rtest('item 1: the draft\'s record of its inputs or target is not valid JSON (specHash)', () => {
  const base = {
    proseText: 'a', declarationText: '{}', inputFactsText: '{}', readoutText: 'r', targetText: '{}',
  };
  exactly(specHash({ ...base, inputFactsText: '{' }).red, 'The draft\'s record of its inputs is not valid JSON.');
  exactly(specHash({ ...base, targetText: '{' }).red, 'The draft\'s record of its target is not valid JSON.');
});

rtest('item 1: the job text file could not be read, is empty (readProseFile)', () => {
  const work = tmp('prosefile');
  const missing = path.join(work, 'nope.txt');
  exactly(readProseFile(missing).red, `The job text file "${missing}" could not be read: ENOENT.`);
  const blank = path.join(work, 'blank.txt');
  writeFileSync(blank, '  \n');
  exactly(readProseFile(blank).red, `The job text file "${blank}" is empty.`);
});

rtest('item 1: draftToDir refusals (root, folder inside the flows folder, key in the job text, folder taken, folder not created)', async () => {
  const fx = job2Fixture();
  const work = tmp('dtd');
  const proseFile = path.join(work, 'prose.txt');
  writeFileSync(proseFile, fx.prose);
  const common = { proseFile, name: 'job2', provider: fakeProvider([]), rates: RATES, modelId: MODEL, env: {}, slot: 'DEEPSEEK_API_KEY' };
  exactly((await draftToDir({ ...common, dir: path.join(work, 'd1'), root: undefined })).reds[0], '--root <flows dir> is required.');
  const root = path.join(work, 'flows');
  mkdirSync(root);
  const inside = path.join(root, 'd2');
  exactly((await draftToDir({ ...common, dir: inside, root })).reds[0],
    `The draft folder "${inside}" is inside the flows folder "${root}", where an unsigned draft would show as a job. Use a --out outside the flows folder.`);
  const key = 'sk-am8-testkey-0000000000';
  writeFileSync(proseFile, `${fx.prose}\n${key}\n`);
  exactly((await draftToDir({ ...common, dir: path.join(work, 'd3'), root, env: { DEEPSEEK_API_KEY: key } })).reds[0], 'The job text contains an API key value, so it was refused.');
  writeFileSync(proseFile, fx.prose);
  const taken = path.join(work, 'd4');
  mkdirSync(taken);
  exactly((await draftToDir({ ...common, dir: taken, root })).reds[0], `The draft folder "${taken}" already exists (never overwritten). Use a new folder.`);
  if (process.getuid && process.getuid() !== 0) {
    const ro = path.join(work, 'ro');
    mkdirSync(ro);
    chmodSync(ro, 0o500);
    const under = path.join(ro, 'sub');
    const r = await draftToDir({ ...common, dir: under, root });
    says(r.reds[0], `The draft folder "${under}" could not be created: `);
  }
});

rtest('item 1: a draft with a key value in its files can never be signed (scrub, sign marker, sign sweep)', async () => {
  const key = 'sk-am8-leakkey-0000000000';
  inSrc('src/authoring.js', ' file(s) of the draft contain a key value, so it can never be signed.', ['file(s) in the draft dir contain a key value']);
  const m = await makeDraft();
  writeFileSync(path.join(m.dir, LEAK_MARKER_FILE), 'x\n');
  exactly(signDraft({ dir: m.dir, approve: m.r.hash, signedBy: 'a' }).reds[0], `The draft "${m.dir}" holds a key value, so it can never be signed.`);
  const g = await makeDraft();
  writeFileSync(path.join(g.dir, 'notes.txt'), `${key}\n`);
  exactly(signDraft({ dir: g.dir, approve: g.r.hash, signedBy: 'a', env: { K: key }, keyNames: ['K'] }).reds[0], `The draft "${g.dir}" contains a key value. Nothing was signed.`);
});

rtest('item 1: an open question: the CLI keeps the signed sentence (no frame), the panel says "Answer it first"', async () => {
  const g = await makeDraft();
  writeFileSync(path.join(g.dir, QUESTIONS_FILE), JSON.stringify({ questions: [{ line: 1, question: 'Which one?' }] }));
  exactly(signDraft({ dir: g.dir, approve: g.r.hash, signedBy: 'a' }).reds[0],
    'A question the plan raised is still open. Answer it in the panel (fwdloop panel), then sign the plan it drafts after your answers. Nothing was signed.');
  exactly(signDraft({ dir: g.dir, approve: g.r.hash, signedBy: 'a', surface: 'panel' }).reds[0],
    'A question the plan raised is still open. Answer it first, then sign the plan it drafts after your answers. Nothing was signed.');
});

rtest('item 1: --approve refusals and the draft\'s own check record', async () => {
  const g = await makeDraft();
  exactly(signDraft({ dir: g.dir, approve: '', signedBy: 'a' }).reds[0], '--approve <hash> is required.');
  exactly(signDraft({ dir: g.dir, approve: 'deadbeef', signedBy: 'a' }).reds[0],
    '--approve does not match the draft as it is now (it was edited since it was drafted, or the wrong hash was given). Nothing was signed.');
  // spec.hash not written by the draft for these files
  const pf = path.join(g.dir, 'prose.txt');
  writeFileSync(pf, rd(g.dir, 'prose.txt').replace('cap $0.25', 'cap $9.99'));
  const fresh = specHash({
    proseText: rd(g.dir, 'prose.txt'), declarationText: rd(g.dir, 'declaration.json'), inputFactsText: rd(g.dir, 'input-facts.json'), readoutText: rd(g.dir, 'readout.txt'), targetText: rd(g.dir, 'target.json'),
  }).hash;
  exactly(signDraft({ dir: g.dir, approve: fresh, signedBy: 'a' }).reds[0], 'The draft\'s own check record does not match its files. Nothing was signed.');
});

rtest('item 1: a draft that is not a finished green draft names the part by role', async () => {
  const roles = { 'prose.txt': 'job text', 'declaration.json': 'plan', 'input-facts.json': 'input record', 'readout.txt': 'readout', 'target.json': 'target' };
  for (const [file, role] of Object.entries(roles)) {
    const g = await makeDraft();
    unlinkSync(path.join(g.dir, file));
    exactly(signDraft({ dir: g.dir, approve: g.r.hash, signedBy: 'a' }).reds[0], `The draft "${g.dir}" is not a finished green draft: its ${role} is missing.`);
  }
  const g = await makeDraft();
  const f = path.join(g.dir, 'readout.txt');
  const keep = rd(g.dir, 'readout.txt');
  unlinkSync(f);
  symlinkSync(path.join(g.dir, 'prose.txt'), f);
  void keep;
  exactly(signDraft({ dir: g.dir, approve: g.r.hash, signedBy: 'a' }).reds[0], `The draft "${g.dir}" is not a finished green draft: its readout cannot be read ("readout.txt" is a link, so it was not read).`);
});

rtest('item 1: a file of the draft that is not JSON; an input source gone; a plan named for another workflow', async () => {
  const g = await makeDraft();
  writeFileSync(path.join(g.dir, 'target.json'), '{ not json');
  const h = rehash(g.dir);
  const r = signDraft({ dir: g.dir, approve: h, signedBy: 'a' });
  says(r.reds[0], 'A file of the draft is not valid JSON (');
  says(r.reds[0], '). Nothing was signed.');

  const m = await makeDraft();
  unlinkSync(m.fx.resume);
  const mr = signDraft({ dir: m.dir, approve: m.r.hash, signedBy: 'a' });
  exactly(mr.reds[0], `The input "resume" is missing at ${m.fx.resume}.`);

  const o = await makeDraft();
  exactly(signDraft({ dir: o.dir, approve: o.r.hash, signedBy: 'a', asRunOf: { flow: 'other' } }).reds[0],
    'This draft is named "job2", not "other", the workflow it was drafted as a run of. Nothing was signed.');
  const n = await makeDraft();
  const nr = signDraft({ dir: n.dir, approve: n.r.hash, signedBy: 'a', asRunOf: { flow: 'job2' } });
  says(nr.reds[0], 'The workflow "job2" is not a signed flow that can be read (');
  says(nr.reds[0], '). Nothing was signed.');
});

rtest('item 1: the sentences no test can drive (a disk fault, a damaged install, a changed job) are in src/ and the old words are gone', () => {
  inSrc('src/authoring.js', 'The spend of this draft could not be recorded before the call (', ['draft: cannot book the spend']);
  inSrc('src/authoring.js', 'The draft could not be written after the paid round (', ['write failed after the paid round']);
  inSrc('src/authoring.js', 'The list of tools could not be read: ', ['sign: catalogue: ']);
  inSrc('src/authoring.js', 'The job in this plan is not the job of "', ['sign: the job in this plan']);
  for (const old of ['sign: ', 'draft: ', 'prose: ', 'scrub: ']) if (src('src/authoring.js').includes(`\`${old}`) || src('src/authoring.js').includes(`'${old}`)) MISS.push(`\n  src/authoring.js still has the frame ${old}`);
});
