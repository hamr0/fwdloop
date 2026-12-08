// M21 am8 (signed 2026-11-30): card and draft refusals (am1 batch 4). Each am8 item 1-9 and 12 sentence has one assertion on its exact signed "after" text, through the real owner or
// door the batch file names (.claude/scratch/m21-scan/am1-batch4-card.md); the item 11 sentences are asserted unchanged; `reviseMessage` (what the drafter tells the model on a retry)
// is byte-identical for a declaration red, a part red and a structure red; the raw-text guard (item 8); the shared file reader's three forms (item 12).
// Written red on purpose (F295): every changing row must FAIL on the code as it stood before the build and pass on the build.
// $0: no provider (scripted answers); every scratch folder is a tracked mkdtemp.
// Must fail when: a row passes on the old code (it does not test the change); a signed sentence changes; a fact is lost; the retry text changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync,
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
  exactly(signDraft({ dir: g.dir, approve: g.r.hash, signedBy: 'a' }).reds[0], 'The draft\'s record of its target is not valid JSON.');
  // the parse of a file the hash already read cannot differ from that read: the sentence is in src/
  inSrc('src/authoring.js', 'A file of the draft is not valid JSON (', ['sign: draft file is not valid JSON']);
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

// ---------------------------------------------------------------------------
// item 2: the draft's own reds (src/drafter.js, src/input-facts.js)
import { draft } from '../src/drafter.js';
import { ceilingCostUsd } from '../src/provider.js';
import { readInputFacts } from '../src/input-facts.js';

const runDraft = (provider, extra = {}) => draft({ proseText: job2Fixture().prose, provider, rates: RATES, modelId: MODEL, ...extra });
const withCap = (prose, cap) => prose.replace('guardrail: cap $0.25 per run', `guardrail: cap $${cap} per run`);

rtest('item 2: the draft money is used up (the words batch 1 signed), a provider red, a cut-off, bad JSON and text instead of the tool', async () => {
  const bad = validArgs();
  bad.steps[2].primitives = ['forget'];
  const b = await draft({ proseText: withCap(job2Fixture().prose, (ceilingCostUsd(RATES) * 1.001).toFixed(6)), provider: fakeProvider([toolReply(bad)]), rates: RATES, modelId: MODEL });
  exactly(b.reds[0], 'The money for this draft was used up.');
  const boom = fakeProvider([toolReply(validArgs())]);
  boom.generate = async () => { throw new Error('boom'); };
  const pr = await runDraft(boom);
  exactly(pr.reds[0], 'The model\'s provider failed: boom');
  const cut = await draft({ proseText: withCap(job2Fixture().prose, 5), provider: fakeProvider([truncatedReply()]), rates: RATES, modelId: MODEL });
  exactly(cut.reds[0], 'The model\'s answer was cut off at the output limit before it saved an answer.');
  exactly(cut.log.find((e) => String(e.outcome).startsWith('structure:'))?.outcome, 'structure: The model\'s answer was cut off at the output limit before it saved an answer.');
  const js = await runDraft(fakeProvider([malformedReply(), malformedReply(), malformedReply()]));
  exactly(js.reds[0], 'The model\'s answer was not valid JSON (bad json at 9).');
  const tx = await runDraft(fakeProvider([textReply(), textReply(), textReply()]));
  exactly(tx.reds[0], 'The model replied in text and did not save its answer.');
});

rtest('item 2: the job text\'s own red reads as the red (no signed-text frame), the --action flag, the web page folder', async () => {
  const r = await draft({ proseText: '1. Read it\n', provider: fakeProvider([]), rates: RATES, modelId: MODEL });
  exactly(r.reds[0], 'The job has no cap. A job text file needs the heading "Arbiter guardrails" and a line "cap $<amount> per run" (the card sets the cap in its Cap box).');
  const a = await runDraft(fakeProvider([]), { actionMode: 'none' });
  exactly(a.reds[0], '--action must be check or known, got "none".');
  inSrc('src/drafter.js', 'A web page input needs a folder to keep its drafting copy.', ['draft: a web page input needs']);
  inSrc('src/primitives.js', 'The list of tools could not be read: ', ['catalogue unreadable']);
  inSrc('src/drafter.js', 'The list of tools could not be read: ', ['`catalogue: ']);
});

rtest('item 2: an input that could not be read says so in plain words (src/input-facts.js)', () => {
  const work = tmp('inputs');
  const blank = path.join(work, 'blank.md');
  writeFileSync(blank, '   \n');
  const r = readInputFacts([{ kind: 'page', role: 'site', path: 'https://example.test/x' }, { kind: 'file', role: 'gone', path: path.join(work, 'nope.md') }, { kind: 'file', role: 'blank', path: blank }]);
  exactly(r.reds[0], 'The input "site" could not be read: the web page was not fetched.');
  says(r.reds[1], 'The input "gone" cannot be read: ');
  exactly(r.reds[2], `The input "blank" ("${blank}") is empty.`);
});

// `reviseMessage` and the structure retry text: what the drafter tells the model on its next try is byte for byte what it was (option A; item 8)
const TOOL_NAME = 'emit_declaration';
rtest('item 8: the retry text is byte-identical for a declaration red, a part red and a structure red', async () => {
  const head = `The declaration you just emitted was REFUSED by the validator. Fix every one of these and call ${TOOL_NAME} again with the complete corrected declaration:\n`;
  const decl = validArgs();
  decl.steps[2].primitives = ['forget'];
  let p = fakeProvider([toolReply(decl), toolReply(validArgs())]);
  await runDraft(p);
  exactly(p.calls[1].messages.at(-1).content, `${head}- declaration: steps[2].primitives "forget" is in the catalogue but not wired (no implementation yet)`);
  const part = validArgs();
  part.steps[0].close = { class: 'hitl', sheet: [{ rule: 'x' }] };
  p = fakeProvider([{ ...toolReply(part), carrySheet: true }, toolReply(validArgs())]);
  await runDraft(p);
  exactly(p.calls[1].messages.at(-1).content, `${head}- declaration: steps[0].close.sheet[0].rule must be one of cells, table\n- declaration: steps[0].close.sheet[0].table undefined is not a signed spreadsheet input\n- declaration: Line 1's check needs cells, but it reads nothing. Line 1 must read a spreadsheet input, and this job signs none.`);
  const tail = `Call ${TOOL_NAME} now with a complete, valid JSON declaration.`;
  for (const [reply, told] of [
    [textReply(), `Your last reply was not a usable tool call (no usable tool call (text instead of the tool)). ${tail}`],
    [malformedReply(), `Your last reply was not a usable tool call (the tool call's arguments were not valid JSON (bad json at 9)). ${tail}`],
    [truncatedReply(), `Your last reply was cut off at the output limit before a complete tool call. ${tail}`],
  ]) {
    p = fakeProvider([reply, toolReply(validArgs())]);
    await runDraft(p);
    exactly(p.calls[1].messages.at(-1).content, told);
  }
});

// ---------------------------------------------------------------------------
// item 3: the job's files, the flow name and the signature (src/flow.js, src/signature.js)
import { loadCatalogue } from '../src/catalogue.js';
import {
  checkFlowName, writeFlow, readFlow, writeRunPlan,
} from '../src/flow.js';
import { verifyFlow } from '../src/signature.js';

const CAT = loadCatalogue().primitives;
const fresh = (tag, name = 'job2') => {
  const base = tmp(`flow-${tag}`);
  const root = path.join(base, 'flows');
  mkdirSync(root, { recursive: true });
  const prose = fixture('job2-with-sources.signed.txt').replaceAll('file:poc/m0/out', `file:${base}`);
  const decl = JSON.parse(fixture('job2.m1.declaration.json'));
  const r = writeFlow({
    root, name, proseText: prose, declaration: decl, signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z', catalogue: CAT,
  });
  assert.equal(r.ok, true, r.ok ? '' : r.reds.join('\n'));
  return {
    base, root, dir: path.join(root, name), prose, decl, name,
  };
};

rtest('item 3: a flow name (the five forms, in the form of the run id)', () => {
  exactly(checkFlowName(5).red, 'A flow name must be text.');
  exactly(checkFlowName('').red, 'A flow name cannot be empty.');
  exactly(checkFlowName('a'.repeat(65)).red, 'A flow name has 65 characters; it must have 1 to 64.');
  exactly(checkFlowName('-ab').red, 'A flow name must start with a letter or digit; this one starts with "-".');
  exactly(checkFlowName('aB').red, 'In a flow name, character 1 ("B") is not a lowercase letter, a digit, "-" or "_".');
});

rtest('item 3: a job file that is missing, a link, not a regular file, unreadable or empty names the part by role', () => {
  const parts = [['prose.txt', 'text'], ['declaration.json', 'plan'], ['signature.json', 'signature']];
  for (const [file, role] of parts) {
    const w = fresh(`file-${role}`);
    const f = path.join(w.dir, file);
    unlinkSync(f);
    says(readFlow({ root: w.root, name: w.name, catalogue: CAT }).reds.join('\n'), `The job's ${role} is missing.`);
    symlinkSync(path.join(w.base, 'elsewhere.txt'), f);
    says(readFlow({ root: w.root, name: w.name, catalogue: CAT }).reds.join('\n'), `The job's ${role} is a link, so it was refused.`);
    unlinkSync(f);
    mkdirSync(f);
    says(readFlow({ root: w.root, name: w.name, catalogue: CAT }).reds.join('\n'), `The job's ${role} is not a regular file.`);
    rmdirSync(f);
    writeFileSync(f, '');
    says(readFlow({ root: w.root, name: w.name, catalogue: CAT }).reds.join('\n'), `The job's ${role} is empty.`);
    if (process.getuid && process.getuid() !== 0) {
      writeFileSync(f, 'x');
      chmodSync(f, 0);
      says(readFlow({ root: w.root, name: w.name, catalogue: CAT }).reds.join('\n'), `The job's ${role} could not be read: `);
    }
  }
});

rtest('item 3: the plan or the signature that is not valid JSON', () => {
  const w = fresh('json');
  writeFileSync(path.join(w.dir, 'declaration.json'), '{ nope');
  says(readFlow({ root: w.root, name: w.name, catalogue: CAT }).reds.join('\n'), 'The job\'s plan is not valid JSON.');
  const v = fresh('json2');
  writeFileSync(path.join(v.dir, 'signature.json'), '{ nope');
  says(readFlow({ root: v.root, name: v.name, catalogue: CAT }).reds.join('\n'), 'The job\'s signature is not valid JSON.');
});

rtest('item 3: a folder that is missing, a link, not a folder, not readable', () => {
  const base = tmp('folders');
  const root = path.join(base, 'flows');
  mkdirSync(root);
  const d = path.join(root, 'job2');
  exactly(readFlow({ root, name: 'job2', catalogue: CAT }).reds[0], `The folder "${d}" is missing.`);
  symlinkSync(base, d);
  exactly(readFlow({ root, name: 'job2', catalogue: CAT }).reds[0], `The folder "${d}" is a link, so it was refused.`);
  unlinkSync(d);
  writeFileSync(d, 'x');
  exactly(readFlow({ root, name: 'job2', catalogue: CAT }).reds[0], `"${d}" is not a folder.`);
  unlinkSync(d);
  const w = fresh('runsdir');
  rmdirSync(path.join(w.dir, 'runs'));
  says(readFlow({ root: w.root, name: w.name, catalogue: CAT }).reds.join('\n'), `The folder "${w.dir}/runs" is missing.`);
  inSrc('src/flow.js', ' is not readable (', ['flow: directory']);
});

rtest('item 3: writing a job (the flow exists, the folder cannot be made) and replacing one', () => {
  const w = fresh('write');
  const again = writeFlow({
    root: w.root, name: w.name, proseText: w.prose, declaration: w.decl, signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z', catalogue: CAT,
  });
  exactly(again.reds[0], `The flow "${w.name}" already exists at ${path.join(w.dir, 'prose.txt')}.`);
  if (process.getuid && process.getuid() !== 0) {
    const ro = path.join(w.base, 'ro');
    mkdirSync(ro);
    chmodSync(ro, 0o500);
    const r = writeFlow({
      root: ro, name: 'job3', proseText: w.prose, declaration: w.decl, signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z', catalogue: CAT,
    });
    says(r.reds[0], `The folder ${path.join(ro, 'job3')} could not be created: `);
  }
  const rep = (name, flowHash, dirSetup) => {
    dirSetup?.();
    return writeFlow({
      root: w.root, name, proseText: w.prose, declaration: w.decl, signedBy: 'hamr', signedAt: '2026-10-07T00:00:00Z', catalogue: CAT, replaces: { flowHash },
    }).reds[0];
  };
  exactly(rep('nothere', 'x'), 'Nothing signed to replace: "nothere" has no folder here.');
  writeFileSync(path.join(w.root, 'afile'), 'x');
  exactly(rep('afile', 'x'), `"${path.join(w.root, 'afile')}" is not a plain folder, so it was refused.`);
  exactly(rep(w.name, 'not-the-hash'), `"${w.name}" was signed again since you opened it for editing, so this edit is out of date. Nothing was changed. Open the job again and redo the edit.`);
  const noSig = fresh('nosig', 'job4');
  unlinkSync(path.join(noSig.dir, 'signature.json'));
  const r4 = writeFlow({
    root: noSig.root, name: 'job4', proseText: w.prose, declaration: w.decl, signedBy: 'hamr', signedAt: '2026-10-07T00:00:00Z', catalogue: CAT, replaces: { flowHash: 'x' },
  });
  exactly(r4.reds[0], 'Nothing signed to replace: "job4" has no readable signature.');
  for (const [after, gone] of [
    ['could not be fully put back (', 'flow: ; the old job'],
    ['The new files could not be prepared: ', 'could not stage the new files'],
    ['The job could not be replaced: ', 'could not replace the job'],
    ['The replaced job does not verify (', 'the replaced job does not verify'],
    ['A job file could not be written: ', 'could not write '],
    [' could not be checked: ', 'could not check "'],
  ]) inSrc('src/flow.js', after, [gone]);
});

rtest('item 3: a run\'s plan', () => {
  const base = tmp('runplan');
  const root = path.join(base, 'flows');
  mkdirSync(root);
  const r = writeRunPlan({
    root, name: 'job2', proseText: 'x', declaration: {}, signedBy: 'hamr', signedAt: '2026-10-07T00:00:00Z', catalogue: CAT,
  });
  exactly(r.reds[0], '"job2" has no signed workflow here, so a plan cannot be signed as a run of it.');
  inSrc('src/flow.js', 'The run\'s plan could not be written: ', ['could not write the run\'s plan']);
  inSrc('src/flow.js', 'The run\'s plan does not verify (', ['flow: the run\'s plan does not verify']);
  inSrc('src/flow.js', 'The job\'s plan could not be written out: ', []); // writeFlow's own serialise red cannot fail (am8 item 10) and keeps its words
});

rtest('item 3: the signature, field by field, in plain words', () => {
  const w = fresh('sig');
  const proseText = readFileSync(path.join(w.dir, 'prose.txt'), 'utf8');
  const declarationText = readFileSync(path.join(w.dir, 'declaration.json'), 'utf8');
  const good = JSON.parse(readFileSync(path.join(w.dir, 'signature.json'), 'utf8'));
  const v = (sig) => verifyFlow({ proseText, declarationText, signature: sig }).reds;
  exactly(v(5)[0], 'The job\'s signature is not an object.');
  exactly(v({ ...good, version: 9 })[0], 'The job\'s signature has an unknown version (expected 2, got 9).');
  exactly(v({ ...good, algorithm: 'md5' })[0], 'The job\'s signature has an unknown checksum kind (expected "sha256", got "md5").');
  exactly(v({ ...good, files: 5 })[0], 'The job\'s signature does not list the job text and the plan.');
  exactly(v({ ...good, files: { 'declaration.json': good.files['declaration.json'] } })[0], 'The job\'s signature does not list the job text.');
  exactly(v({ ...good, files: { 'prose.txt': good.files['prose.txt'] } })[0], 'The job\'s signature does not list the plan.');
  exactly(v({ ...good, files: { ...good.files, 'prose.txt': 'zz' } })[0], 'The job\'s signature holds a damaged checksum for the job text.');
  exactly(v({ ...good, files: { ...good.files, 'declaration.json': 'zz' } })[0], 'The job\'s signature holds a damaged checksum for the plan.');
  exactly(v({ ...good, files: { ...good.files, extra: 'x' } })[0], 'The job\'s signature lists unexpected files: extra.');
  exactly(v({ ...good, signedBy: '' })[0], 'The job\'s signature has no signer.');
  exactly(v({ ...good, signedAt: 'soon' })[0], 'The job\'s signature has no valid signing time (an ISO-8601 date and time).');
  exactly(v({ ...good, flow: 'zz' })[0], 'The job\'s signature holds a damaged overall checksum.');
  exactly(v({ ...good, signedBy: 'someone else' })[0], 'The job\'s signature was changed after signing (it does not match its signer, its time and the checksums of the files).');
});

// ---------------------------------------------------------------------------
// item 4: the job text's own refusals (src/signed-text.js)
import { parseSignedText } from '../src/signed-text.js';

const HEAD = '1. Read it\n2. Write it\n\nArbiter guardrails (belong to no line; human-signed, tighten-only):\n';
const sred = (extra, cap = 'guardrail: cap $1 per run\n') => parseSignedText(HEAD + cap + extra).reds ?? [];
const TRIGGER_FORMS = 'is not one of the trigger forms: "daily HH:MM", "weekdays HH:MM", "weekly <day> HH:MM", "file-updated <role> = file:<path>", "new-file <role> = file:<path>"';

rtest('item 4: the grammar refusals (a line the version does not read, the order, a guardrail with no line)', () => {
  exactly(sred('what is this\n')[0], 'Line 6: "what is this" is not a form this version reads.');
  exactly(parseSignedText('2. a\n1. b\n').reds[0], 'Line 2: the number 1 must be higher than the one before (2).');
  exactly(parseSignedText('guardrail: x\n1. a\n').reds[0], 'Line 1: a "guardrail:" line needs a numbered line above it.');
  exactly(parseSignedText('1. a\nguardrail: x\nguardrail: y\n').reds[0], 'Line 3: a second "guardrail:" for line 1; a line takes one.');
  exactly(parseSignedText('1. a\njunk line\n').reds[0], 'Line 2: "junk line" is neither a numbered line nor a guardrail.');
});

rtest('item 4: no cap, a bad cap, a cap twice', () => {
  const none = parseSignedText('1. Read it\n').reds;
  exactly(none[0], 'The job has no cap. A job text file needs the heading "Arbiter guardrails" and a line "cap $<amount> per run" (the card sets the cap in its Cap box).');
  exactly(none[1], 'The job has no cap: add a line "cap $<amount> per run" (the card sets it in its Cap box).');
  exactly(parseSignedText(HEAD).reds[0], 'The job has no cap: add a line "cap $<amount> per run" (the card sets it in its Cap box).');
  exactly(sred('', 'guardrail: cap soon per run\n')[0], 'Line 5: the cap must read "cap $<amount> per run": "cap soon per run"');
  exactly(sred('', 'guardrail: cap $0 per run\n')[0], 'Line 5: the cap must be more than 0, got 0.');
  exactly(sred('guardrail: cap $2 per run\n')[0], 'Line 6: the cap is written twice; it is allowed once.');
});

rtest('item 4: the redo cap, the send, the skills', () => {
  exactly(sred('guardrail: redo cap x\n')[0], 'Line 6: the redo cap must read "redo cap <number>": "redo cap x"');
  exactly(sred('guardrail: redo cap 9\n')[0], 'Line 6: the redo cap must be 1 to 3, got 9.');
  exactly(sred('guardrail: redo cap 2\nguardrail: redo cap 2\n')[0], 'Line 7: the redo cap is written twice; it is allowed once.');
  exactly(sred('guardrail: send at line two to file:/x\n')[0], 'Line 6: the send must read "send at line <number> to <target>": "send at line two to file:/x"');
  exactly(sred('guardrail: send at line 9 to file:/x\n')[0], 'Line 6: the send names line 9, which is not one of the numbered lines.');
  exactly(sred('guardrail: send at line 2 to file:/x\nguardrail: send at line 2 to file:/y\n')[0], 'Line 7: a second send at line 2; a line takes one.');
  exactly(sred('guardrail: send at line 2 to ftp:/x\n')[0], 'Line 6: the destination kind "ftp" is not available yet.');
  exactly(sred('guardrail: send at line 2 to file:\n')[0], 'Line 6: the destination path is empty.');
  exactly(sred('guardrail: skills\n')[0], 'Line 6: skills must read "skills <name>[, <name>...]": "skills"');
  exactly(sred('guardrail: skills Bad Name\n')[0], 'Line 6: the skill name "Bad Name" must be lowercase letters, digits, "_" or "-", starting with a letter.');
  exactly(sred('guardrail: skills a\nguardrail: skills b\n')[0], 'Line 7: skills are written twice; they are allowed once.');
});

rtest('item 4: the sources, the trigger, the round time', () => {
  exactly(sred('guardrail: source a = file:/x; source b = file:/y\n')[0], 'Line 6: one source per line (not joined by ";" or ","): "source a = file:/x; source b = file:/y"');
  exactly(sred('guardrail: source a\n')[0], 'Line 6: a source must read "source <role> = file:<path>": "source a"');
  exactly(sred('guardrail: source a = file:/x\nguardrail: source a = file:/y\n')[0], 'Line 7: the role "a" is used twice.');
  exactly(sred('guardrail: source a = page:ftp://x\n')[0], 'Line 6: a page address must be a full http:// or https:// address: "source a = page:ftp://x"');
  exactly(sred('guardrail: source a = ftp:/x\n')[0], 'Line 6: the source kind "ftp" is not available yet.');
  exactly(sred('guardrail: source a = file:\n')[0], 'Line 6: the source path is empty.');
  exactly(sred('guardrail: trigger sometimes\n')[0], `Line 6: the trigger ${TRIGGER_FORMS}: "trigger sometimes"`);
  exactly(sred('guardrail: trigger new-file jd = file:\n')[0], 'Line 6: the trigger has an empty path: "trigger new-file jd = file:"');
  exactly(sred('guardrail: trigger daily 09:00\nguardrail: trigger daily 10:00\n')[0], 'Line 7: the trigger is written twice; it is allowed once.');
  exactly(sred('guardrail: round budget abc\n')[0], 'Line 6: the round time must read "round budget <number>s", "m" or "h": "round budget abc"');
  exactly(sred('guardrail: round budget 30s\nguardrail: round budget 40s\n')[0], 'Line 7: the round time is written twice; it is allowed once.');
  exactly(sred('guardrail: trigger file-updated nope = file:/x\n')[0], 'The trigger names the input "nope", which is not one of the job\'s inputs ().');
  exactly(sred('guardrail: source a = file:/x\nguardrail: trigger file-updated nope = file:/x\n')[0], 'The trigger names the input "nope", which is not one of the job\'s inputs (a).');
});

rtest('item 4: the signed form of a trigger line is not a sentence: the round trip of the grammar still holds (item 11 keeps the typed forms of the job\'s own lines)', async () => {
  const { triggerLine } = await import('../src/trigger-line.js');
  exactly(triggerLine({ kind: 'daily', hour: 9, minute: 0 }), 'guardrail: trigger daily 09:00');
});

// ---------------------------------------------------------------------------
// item 5: the card and its doors (src/panel/author*.js, src/planrebuild.js, src/learnstore.js)
import { checkCard, cardFields } from '../src/panel/authorcard.js';
import { readLedger, ledgerPath } from '../src/learnstore.js';
import { BOX_JOB, inputsText } from './m4e-box-fixture.mjs';

const cardScene = () => {
  const work = tmp('card');
  const root = path.join(work, 'flows');
  const outDir = path.join(work, 'out');
  const inDir = path.join(work, 'in');
  for (const d of [root, outDir, inDir]) mkdirSync(d);
  writeFileSync(path.join(inDir, 'resume.md'), '# R\n');
  writeFileSync(path.join(inDir, 'jd.md'), '# J\n');
  const card = (over = {}) => cardFields({
    flowName: 'job2', job: BOX_JOB, capUsd: '0.25', askWait: '1h', destination: outDir,
    inputs: inputsText([['resume', path.join(inDir, 'resume.md')], ['jd', path.join(inDir, 'jd.md')]]), ...over,
  });
  return { root, card };
};

rtest('item 5: a job text that holds the heading quotes the heading the person typed (the card)', () => {
  const { root, card } = cardScene();
  const r = checkCard(card({ job: 'Read it\nArbiter Guardrails\nWrite it' }), { root });
  const say = (r.refusals ?? []).map((x) => x.say).join('\n');
  says(say, 'The job contains the heading "Arbiter Guardrails". The cap, the destination and the inputs go in their own boxes, not in the job text.');
});

rtest('item 5: the learnings file that is not a version 1 ledger, or not readable JSON', () => {
  const home = tmp('learn');
  const file = ledgerPath(home);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ version: 2 }));
  exactly(readLedger(home).problem, `The learnings file ${file} is not a version 1 learnings ledger. Fix or remove it.`);
  writeFileSync(file, '{ nope');
  const p = readLedger(home).problem;
  says(p, `The learnings file ${file} is not readable JSON (`);
  says(p, '). Fix or remove it.');
});

rtest('item 5: the doors sentences are in src/ and the old words are gone (a panel door needs the whole panel; the m4e walk tests drive the doors)', () => {
  inSrc('src/panel/author.js', 'The plan the AI drafted did not pass the checks.', ["The drafter's plan did not pass"]);
  for (const f of ['src/panel/author.js', 'src/panel/authorflows.js', 'src/panel/authortrigger.js', 'src/panel/authorresume.js']) {
    if (src(f).includes('(its hash differs)')) MISS.push(`\n  ${f} still says (its hash differs)`);
  }
  inSrc('src/panel/author.js', 'The plan on disk is not the one you were shown.', []);
  inSrc('src/panel/authorflows.js', 'What you were shown is not what is on the card now.', []);
  inSrc('src/panel/authorresume.js', 'What you were shown is not what is on disk now.', []);
  inSrc('src/panel/authortrigger.js', 'What you were shown is not what is on the card now.', []);
  for (const f of ['src/panel/authorflows.js', 'src/panel/authorresume.js', 'src/panel/authortrigger.js', 'src/planrebuild.js']) {
    if (src(f).includes('The catalogue could not be')) MISS.push(`\n  ${f} still says The catalogue could not be ...`);
  }
  inSrc('src/panel/authorflows.js', 'The list of tools could not be read.', ['The catalogue could not be']);
  inSrc('src/panel/authorstart.js', 'The values you signed could not be saved.', ['The signed values could not be saved.']);
});

// ---------------------------------------------------------------------------
// item 6: check rows (src/sheetbuild.js, shapebuild.js, shapemenu.js, shaperows.js, blockpick.js, blockdraft.js, rubricstep.js)
import { buildSheetLine } from '../src/sheetbuild.js';
import { parseCsv, sheetTable } from '../src/csv.js';
import { buildShapeLine } from '../src/shapebuild.js';
import { nameWhy } from '../src/shapemenu.js';
import { shapeShapeReds } from '../src/shaperows.js';
import { keepOrDrop } from '../src/blockpick.js';
import { buildFaultWords } from '../src/blockdraft.js';
import { listMatchesClose } from '../src/rubricstep.js';

const AGING = path.join(HERE, 'fixtures', 'm10b-sheets', 'aging.csv');
const TABLES = { aging: sheetTable(parseCsv(readFileSync(AGING, 'utf8'))) };
const SLINE = { n: 2, text: 'Put each invoice in its overdue bucket as of 2026-10-11', guardrail: 'every invoice appears exactly once; flag amounts over 500' };
const ROWS = { rule: 'cells', table: 'aging', claim: 'x', op: 'rows', where: [{ column: 'Amount', cmp: 'gt', value: 500 }] };

rtest('item 6: a sheet check refused reads its reason alone, in plain words (no "suggestion refused: <helper>:" frame)', async () => {
  const why = async (s, tables = TABLES) => {
    const r = await buildSheetLine({ line: SLINE, tables, suggestions: [s] });
    return { reason: r.rows[1].reason, refused: r.refused[0].why };
  };
  const a = await why({ ...ROWS, table: 'elsewhere', covers: [2] });
  exactly(a.reason, '"elsewhere" is not one of the line\'s sheets.');
  exactly(a.refused, '"elsewhere" is not one of the line\'s sheets.');
  exactly((await why({ ...ROWS, bogusfield: 1, covers: [2] })).reason, 'bogusfield is not a field of a cells check.');
  exactly((await why({ ...ROWS, where: [{ column: 'Price', cmp: 'gt', value: 500 }], covers: [2] })).reason, '\'Price\' is not a column of "aging".');
  exactly((await why({ ...ROWS, where: [{ column: 'Amount', cmp: 'gt', value: 777 }], covers: [2] })).reason, 'number 777 is not in your words.');
  inSrc('src/sheetbuild.js', 'This check has no answer box.', ['no answer box for this check']);
  const dup = { aging: sheetTable(parseCsv('Invoice #,Customer,Due date,Amount\nINV-1,A,2026-01-01,5\nINV-2,A,2026-01-02,6\n')) };
  // M25 am1b: a table check no rule holds is refused with this sentence; one a rule holds stops the draft instead
  exactly((await why({ rule: 'table', table: 'aging', op: 'noDuplicates', column: 'Customer', covers: [] }, dup)).refused, 'The table check already fails on the sheet.');
  // the vocabulary reason is a plain sentence of the check's own names, with no helper frame
  const v = await why({ rule: 'cells', table: 'aging', op: 'nope', covers: [2] });
  if (/suggestion refused|vocabulary:/.test(v.reason)) MISS.push(`\n  still framed: ${v.reason}`);
});

const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: ['missing', 'wrong-type', 'wrong-value'] };
const sf = (o) => ({ required: true, bounds: {}, fromRule: null, ...o });
const shapeWhys = (rules, fields) => buildShapeLine({ line: { n: 1, text: 'List my items', rules }, labels: ['t'], suggestion: { fields }, nameRules: NR }).refused.map((x) => x.why);

rtest('item 6: a shape field refused reads its reason alone (no "field refused:" frame)', () => {
  const r = buildShapeLine({ line: { n: 1, text: 'List my items', rules: ['x'] }, labels: ['t'], suggestion: { fields: [sf({ name: '', kind: 'text', fromRule: 1 })] }, nameRules: NR });
  exactly(r.rows[0].reason, 'A field needs a name.');
  const k = buildShapeLine({ line: { n: 1, text: 'List my items', rules: ['x'] }, labels: ['t'], suggestion: { fields: [sf({ name: 'a', kind: 'zzz', fromRule: 1 })] }, nameRules: NR });
  exactly(k.rows[0].reason, 'zzz is not a field kind on the menu');
  const o = buildShapeLine({ line: { n: 1, text: 'List my items', rules: ['x'] }, labels: ['t'], suggestion: { fields: [sf({ name: 'a', kind: 'object', fromRule: 1 })] }, nameRules: NR });
  exactly(o.rows[0].reason, 'a nested object field is not offered yet');
});

rtest('item 6: a bound said in words, never by its code name', () => {
  exactly(shapeWhys(['the title is at least 5 characters'], [sf({ name: 'title', kind: 'text', bounds: { minChars: -1 }, fromRule: 1 })])[0], 'The fewest characters must be a whole number, 0 or more.');
  exactly(shapeWhys(['the title is at most 5 words'], [sf({ name: 'title', kind: 'text', bounds: { maxWords: 'x' }, fromRule: 1 })])[0], 'The most words must be a whole number, 0 or more.');
  exactly(shapeWhys(['the price is at most 5'], [sf({ name: 'price', kind: 'number', bounds: { max: 'x' }, fromRule: 1 })])[0], 'The most must be a number.');
  exactly(shapeWhys(['the due is after 2026-01-01'], [sf({ name: 'due', kind: 'date', bounds: { min: 5 }, fromRule: 1 })])[0], 'The least must be written as text for a date.');
  exactly(shapeWhys(['status is a or b'], [sf({ name: 'status', kind: 'oneOf', bounds: { values: [] }, fromRule: 1 })])[0], 'Values must be 1 to 50 different words.');
  exactly(shapeWhys(['title is ok'], [sf({ name: 'title', kind: 'text', bounds: { ignoreCase: 'x' }, fromRule: 1 })])[0], '"ignoring case" is not a bound of a text field.');
  exactly(shapeWhys(['flag is yes'], [sf({ name: 'flag', kind: 'boolean', bounds: { equals: 'x' }, fromRule: 1 })])[0], '"equals" must be true or false.');
  exactly(shapeWhys(['title ok'], [sf({ name: 'title', kind: 'text', bounds: { bogus: 1 }, fromRule: 1 })])[0], '"bogus" is not a bound of a text field.');
  exactly(shapeWhys(['x'], [sf({ name: 'title', kind: 'text', bounds: { minChars: 5 } })])[0], 'The fewest characters 5 is not in a rule of yours for this field.');
  exactly(shapeWhys(['title is long'], [sf({ name: 'title', kind: 'text', bounds: { minChars: 5 }, fromRule: 1 })])[0], 'The fewest characters 5 is not in your rule for this field.');
  exactly(shapeWhys(['the title is at least 9 and at most 5 characters'], [sf({ name: 'title', kind: 'text', bounds: { minChars: 9, maxChars: 5 }, fromRule: 1 })])[0], 'The most characters is below the fewest characters.');
  for (const w of shapeWhys(['the title is at least 9 and at most 5 characters'], [sf({ name: 'title', kind: 'text', bounds: { minChars: 9, maxChars: 5 }, fromRule: 1 })])) {
    if (/minChars|maxChars|minWords|maxWords|minEntries|maxEntries|ignoreCase|fromText/.test(w)) MISS.push(`\n  a bound code name is still in: ${w}`);
  }
});

rtest('item 6: a field name, the item count and a shape bareguard refuses', () => {
  exactly(nameWhy('', NR), 'A field needs a name.');
  exactly(nameWhy('a'.repeat(200), NR), 'A field name has at most 128 characters.');
  exactly(nameWhy('a.b', NR), 'A field name cannot hold ".".');
  exactly(nameWhy('missing', NR), '"missing" is a word the checker uses itself, so it cannot name a field.');
  const reds = [];
  shapeShapeReds({ fields: [{ name: 'a', spec: { kind: 'text' } }], minItems: 5, maxItems: 2 }, 'w', (code, p, detail) => reds.push(detail));
  exactly(reds[0], 'The most items is below the fewest items.');
  const bad = [];
  shapeShapeReds({ fields: [{ name: 'a', spec: { kind: 'text', minChars: 9, maxChars: 2 } }] }, 'w', (code, p, detail) => bad.push(detail));
  says(bad[0], 'This shape cannot be used: ');
  exactly(bad[0].endsWith('.'), true);
});

rtest('item 6: a pick refused (the suggestion, the rule on bareguard\'s list)', () => {
  exactly(keepOrDrop('g', null).why, 'The suggestion could not be read.');
  exactly(keepOrDrop('g', { rule: 'nonsuch' }).why, 'The rule "nonsuch" is not one this version knows.');
  inSrc('src/blockpick.js', 'is known but not offered here.', ['is on bareguard\'s list but is not offered here']);
});

rtest('item 6: the plan built from the checks (the build fault, the rows and the plan)', () => {
  exactly(buildFaultWords(['r1', 'r2']), 'The plan built from your checks did not pass its own checks (r1; r2). That is a fault in the build, not in your job: nothing was spent on running a check.');
  const close = { list: [{ state: 'built', kind: 'rule', key: 'k1', line: 1, part: { line: 1, part: 0 } }], stages: [] };
  exactly(listMatchesClose(close).error, 'The list of checks does not match the plan\'s checks (a row points at a check the plan does not run: k1). Nothing was signed - draft again.');
  const bare = { list: [], stages: [{ kind: 'rubric-step', params: { step: 1, parts: [{ class: 'countable' }] } }] };
  exactly(listMatchesClose(bare).error, 'The list of checks does not match the plan\'s checks (a check in the plan has no row: line 1 part 1). Nothing was signed - draft again.');
});

// ---------------------------------------------------------------------------
// item 7: settings, keys, schedule (src/provider.js, src/trigger-line.js, src/trigger-files.js)
import { checkKeyPreflight } from '../src/provider.js';
import { fileTriggerWhy, checkTarget, recheck, createFileTrigger } from '../src/trigger-files.js';
import { parseTrigger } from '../src/trigger-line.js';

rtest('item 7: a key that cannot be used says what to do, with no "key:" frame', () => {
  exactly(checkKeyPreflight('DEEPSEEK_API_KEY', {}).message, 'DEEPSEEK_API_KEY is not set. Export it before running.');
  exactly(checkKeyPreflight('DEEPSEEK_API_KEY', { DEEPSEEK_API_KEY: 'a\nb' }).message, 'DEEPSEEK_API_KEY contains a newline. Export only the first line of the pass entry.');
  exactly(checkKeyPreflight('DEEPSEEK_API_KEY', { DEEPSEEK_API_KEY: 'a b' }).message, 'DEEPSEEK_API_KEY contains spaces or control characters. Export only the first line of the pass entry.');
  const u = checkKeyPreflight('not a key name', {}).message;
  says(u, 'The provider "not a key name" is not known: ');
  if (u.startsWith('key:')) MISS.push(`\n  still framed: ${u}`);
});

rtest('item 7: the trigger forms, in words', () => {
  exactly(parseTrigger('sometimes').error, TRIGGER_FORMS);
  exactly(parseTrigger('new-file jd = file:').error, 'has an empty path');
});

rtest('item 7: a watched file or folder (a link, not a link)', () => {
  const base = tmp('watch');
  const real = path.join(base, 'real.txt');
  writeFileSync(real, 'x');
  const link = path.join(base, 'link.txt');
  symlinkSync(real, link);
  exactly(fileTriggerWhy({ kind: 'file-updated', path: link }), `the file to watch ${link} is a link, which is refused.`);
  exactly(fileTriggerWhy({ kind: 'new-file', folder: path.join(base, 'nope') }), `the folder to watch ${path.join(base, 'nope')} does not exist.`);
  let msg = '';
  try { checkTarget('updated', link); } catch (e) { msg = e.message; }
  exactly(msg, `the file to watch ${link} is a link, which is refused`);
  exactly(recheck({ path: link, sha: 'x' }).say, 'it is no longer a regular file (a link is refused)');
  let mode = '';
  try { createFileTrigger({ mode: 'bogus', target: base, ledger: path.join(base, 'l.jsonl') }); } catch (e) { mode = e.message; }
  exactly(mode, 'the file trigger mode "bogus" is not "new" or "updated"');
  const t = createFileTrigger({ mode: 'updated', target: link, ledger: path.join(base, 'l.jsonl') });
  try { t.arm(); } catch { /* a link is refused when it is armed too */ }
  exactly(t.poll().refused[0]?.why, 'a link is refused');
  const folder = path.join(base, 'inbox');
  mkdirSync(folder);
  symlinkSync(real, path.join(folder, 'ln.txt'));
  const n = createFileTrigger({ mode: 'new', target: folder, ledger: path.join(base, 'l2.jsonl') });
  n.arm();
  exactly(n.poll().refused[0]?.why, 'a link is refused');
});

// ---------------------------------------------------------------------------
// item 8: the checker's raw text (option A): in exactly two folds; the `> ` lines and the CLI print the plain sentence; a raw red no plain rule matches keeps its raw text
import { spawnSync } from 'node:child_process';
import { signFlow } from '../src/signature.js';
import * as PLAIN from '../src/plain-checks.js';

const { plainPlanCheck } = PLAIN;
// absent on the code before the build: the tests then fail on their assertions (not on the import, which would fail the whole file)
const plainReds = (reds) => (typeof PLAIN.plainReds === 'function' ? PLAIN.plainReds(reds) : reds);

const RAW_PLAIN = 'declaration: steps[2].primitives "forget" needs skill "memory", which is not signed (skills: core)';
const RAW_NONE = 'declaration: unknown key "leaky" at declaration.leaky';
const BIN = path.join(ROOT, 'bin', 'fwdloop');

/** A signed flow whose declaration the checker refuses (signed as it is, so the signature reads and the checker's own red is what is printed). */
function badFlow(tag, mutate) {
  const root = path.join(tmp(`bad-${tag}`), 'flows');
  const dir = path.join(root, 'job2');
  mkdirSync(path.join(dir, 'runs'), { recursive: true });
  mkdirSync(path.join(dir, 'signed'), { recursive: true });
  const prose = fixture('job2-with-sources.signed.txt');
  const decl = JSON.parse(fixture('job2.m1.declaration.json'));
  mutate(decl);
  const declText = `${JSON.stringify(decl, null, 2)}\n`;
  const s = signFlow({ proseText: prose, declarationText: declText, signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z' });
  for (const d of ['', 'signed']) {
    writeFileSync(path.join(dir, d, 'prose.txt'), prose);
    writeFileSync(path.join(dir, d, 'declaration.json'), declText);
  }
  writeFileSync(path.join(dir, 'signature.json'), `${JSON.stringify(s.signature, null, 2)}\n`);
  return root;
}
const runCli = (root) => spawnSync(process.execPath, [BIN, 'run', 'job2', '--root', root], { encoding: 'utf8', timeout: 60_000, env: { PATH: process.env.PATH, NODE_ENV: 'test', HOME: tmp('home') } });

rtest('item 8: the CLI prints the plain sentence for a raw red a plain rule matches, and the raw text for one no rule matches', () => {
  const plain = plainPlanCheck(RAW_PLAIN);
  exactly(plain.say, 'A step uses a tool that is not available for this job.');
  const a = runCli(badFlow('plain', (d) => { d.steps[2].primitives = ['forget']; }));
  says(a.stderr, `flow "job2": ${plain.say}`);
  if (a.stderr.includes(RAW_PLAIN)) MISS.push(`\n  the CLI still prints the raw text: ${a.stderr}`);
  const b = runCli(badFlow('none', (d) => { d.leaky = 1; }));
  says(b.stderr, `flow "job2": ${RAW_NONE}`);
});

rtest('item 8: plainReds keeps a raw red that no plain rule matches, and the reds that are their own plain sentence', () => {
  exactly(JSON.stringify(plainReds([RAW_PLAIN, RAW_NONE])), JSON.stringify(['A step uses a tool that is not available for this job.', RAW_NONE]));
  const own = 'line 3\'s guardrail gives 100 words for each section but not how many sections. Say the number of sections in the guardrail.';
  exactly(JSON.stringify(plainReds([own])), JSON.stringify([own]));
  const prefixed = 'declaration: step 2\'s check reads its reply, so it can\'t write files. The send step writes the result out.';
  exactly(JSON.stringify(plainReds([prefixed])), JSON.stringify([prefixed]));
  exactly(JSON.stringify(plainReds(['not a declaration red at all'])), JSON.stringify(['not a declaration red at all']));
});

rtest('item 8: every print of reds (the CLI, the sign door, the run door) goes through plainReds; the two folds still hold the raw text', () => {
  const bin = src('bin/fwdloop');
  const count = (bin.match(/plainReds\(/g) ?? []).length;
  if (count < 5) MISS.push(`\n  bin/fwdloop reads reds through plainReds ${count} times, wants the draft RED, the sign refused and the three flow prints (5)`);
  for (const f of ['src/panel/author.js', 'src/panel/authorflows.js']) if (!src(f).includes('plainReds(')) MISS.push(`\n  ${f} paints reds without plainReds`);
  // the two signed folds: the Audit draft row's raw lines (data.js `raw`) and the Chat card's details fold (index.html plainPlanCheck rows)
  if (!src('src/panel/data.js').includes('rawOutcome') && !src('src/panel/data.js').includes('raw')) MISS.push('\n  the Audit raw line is gone from data.js');
  if (!/details/.test(src('src/panel/index.html'))) MISS.push('\n  the Chat card details fold is gone from index.html');
});

// ---------------------------------------------------------------------------
// item 9: owner only (same words): a sentence typed several times is written once, in src/refusalwords.js; the tails are TAIL.*; no reader decides by a sentence's words
const walk = (dir) => readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.js$/.test(e.name) ? [path.join(dir, e.name)] : []));
const ALL_SRC = [...walk('src'), 'bin/fwdloop'];
const where = (fragment) => ALL_SRC.filter((f) => src(f).includes(fragment)).map((f) => `${f} x${src(f).split(fragment).length - 1}`);

rtest('item 9: each repeated sentence is written once, in src/refusalwords.js', () => {
  for (const fragment of [
    'The flows folder this panel serves does not exist.',
    'of this flow. Use a new run id.',
    'A draft is already running. Wait for it, or abandon it, before ',
    'A run of this flow is already starting. Wait for it.',
    'This flow needs an input named "',
    'This flow has no input named "',
    'is not a signed flow that passes its checks, so ',
    'The cap must be a number above 0 (dollars per run).',
    'That is not the question now open. Reload and answer the one shown.',
    'That choice is not offered for this question.',
    'The draft process is still finishing. Try again in a moment.',
    'This plan could not be read.',
  ]) {
    const w = where(fragment);
    if (w.length !== 1 || !w[0].startsWith('src/refusalwords.js')) MISS.push(`\n  "${fragment}" is in: ${w.join(', ') || 'nowhere'} (want src/refusalwords.js once)`);
  }
});

rtest('item 9: the signed tails are TAIL.* in the doors and the plain words stay plain words', () => {
  const doors = ['src/panel/author.js', 'src/panel/authorflows.js', 'src/panel/authorresume.js', 'src/panel/authortrigger.js', 'src/panel/authorstart.js', 'src/planrebuild.js', 'src/schedule-shape.js', 'src/panel/tickets.js', 'src/flow.js', 'src/authoring.js'];
  for (const f of doors) {
    const text = src(f).split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n'); // code, not comments
    for (const tail of ['Nothing spent.', 'Nothing started.', 'Nothing was saved.', 'Nothing was signed.']) {
      if (text.includes(tail)) MISS.push(`\n  ${f} types the tail "${tail}" by hand (TAIL.* is the owner)`);
    }
  }
  const words = src('src/panel/authortrigger.js') + src('src/panel/author.js') + src('src/planrebuild.js') + src('src/refusalwords.js'); // M21 am12: the plain sentences moved into the owner
  if (!words.includes('Nothing was changed.')) MISS.push('\n  "Nothing was changed." is no longer plain words in its sentences');
});

import { changeSentence } from '../src/flow.js';
rtest('item 9: "what changed" is read from a typed field of the read, not by the prefix of a red', () => {
  const w = fresh('changed');
  writeFileSync(path.join(w.dir, 'prose.txt'), `${readFileSync(path.join(w.dir, 'prose.txt'), 'utf8')}\n`);
  const r = readFlow({ root: w.root, name: w.name, catalogue: CAT });
  exactly(r.ok, false);
  exactly(Array.isArray(r.changed) && r.changed.length > 0, true);
  exactly(String(changeSentence(r.changed ?? [])).startsWith(' What changed: '), true);
  exactly(src('src/flow.js').includes('startsWith(CHANGED_PREFIX)'), false);
});

// ---------------------------------------------------------------------------
// item 11: not changed (signed or plain, checked): the sentences stay byte for byte
import { MIN_RULE_REFUSAL } from '../src/minrule.js';
import { STATE_UNREADABLE } from '../src/refusalwords.js';

rtest('item 11: the card\'s box refusals, the doors\' plain sentences, the money and signed words are unchanged', () => {
  const { root, card } = cardScene();
  const say = (over) => (checkCard(card(over), { root }).refusals ?? []).map((x) => x.say);
  says(say({ job: '' }).join('\n'), 'The job is empty. Write one step per line.');
  says(say({ capUsd: '0' }).join('\n'), 'The cap must be a number above 0 (dollars per run).');
  mkdirSync(path.join(root, 'job2'));
  says(say({}).join('\n'), 'There is already a flow named "job2" here. Pick a name that is not used yet.');
  exactly(MIN_RULE_REFUSAL, 'Add at least one rule (~) for this job — for example what the result must include, or what must stay true.');
  exactly(STATE_UNREADABLE, 'This run\'s saved state cannot be read.');
  for (const [file, sentence] of [
    ['src/panel/authorcard.js', 'There is already a flow named'],
    ['src/panel/author.js', 'Your answers are saved, but the plan was not drafted again with them (the process did not start). ${TAIL.signed} Draft again from the card.'],
    ['src/panel/author.js', 'The draft process ended before it finished (it was stopped from outside).'],
    ['src/keysfile.js', 'Your keys file can be read by other users. Run: chmod 600 '],
    ['src/mcp-pick.js', 'press check tools in Settings > MCP first'],
    ['src/config.js', 'Fill both price boxes or clear both.'],
    ['src/panel/tickets.js', 'Please write a reason to run it anyway.'],
    ['src/draftspend.js', 'Cap '],
  ]) {
    if (!(src(file).includes(sentence) || src('src/refusalwords.js').includes(sentence) || src('src/shapelook.js').includes(sentence))) MISS.push(`\n  ${file} lost: ${sentence}`);
  }
  // the signed typed form of the job's own lines stays: `guardrail: source <role> = <kind>:<path>` and the trigger line round trip
  if (!src('src/panel/authorcard.js').includes('guardrail: source ')) MISS.push('\n  the signed source line form is gone from the card');
});
