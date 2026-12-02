// M21 am7 (signed 2026-11-30): a run's red, stop and ending reasons (am1 batch 3). Each am7 item 1-10 sentence has one assertion on its exact signed "after" text,
// through the real owner or door the batch file names (.claude/scratch/m21-scan/am1-batch3-runreds.md); the item 14 sentences are asserted unchanged; the retry text the
// step is told (a close red, a happened red, a model red) keeps its names, numbers and kinds; a stored Audit row is byte-identical; two guards (item 1 `whole` flag, item 7 no
// word-stripping). Written red on purpose (F294): every changing row and both guards must FAIL on the code as it stood before the build and pass on the build.
// $0: no provider (scripted answers); every scratch folder is a tracked mkdtemp.
// Must fail when: a row passes on the old code (it does not test the change); an item 14 sentence changes; a fact is lost; a stored Audit row changes; an outcome code changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  chmodSync, mkdirSync, readFileSync, readdirSync, realpathSync, symlinkSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { loadCatalogue } from '../src/catalogue.js';
import {
  writeFlow, readFlow, checkRunId, resolveRunDir, claimRunId, writeRunJobCopy,
} from '../src/flow.js';
import {
  runFlow, freezeInputs, resumeRun, continueRun, makeParkingAskStep, checkSendDestination, writeArtifact,
} from '../src/runner.js';
import { answerAsk, writeAskArchive } from '../src/ask.js';
import { appendAudit, readAudit } from '../src/books.js';
import { lookTickets } from '../src/trigger-tickets.js';
import { appendTriggerLedger } from '../src/jsonl-append.js';
import {
  valuesHash, writeRunValues, pickRunValues, applyRunValues,
} from '../src/runvalues.js';
import { freezeAndRecord } from './freeze-fixture.mjs';
import { makeDocx } from './fixtures/docx-make.mjs';
import { readRunSource } from '../src/cited-source.js';
import { readRunInputs } from '../src/runfile.js';
import { readRunSheets, closeSheet } from '../src/sheetrun.js';
import {
  closeCited, closeItemShape, closeSoftgreen, closeNumbers, closeByClass,
} from '../src/closers.js';
import { DOCX_MAX_UNCOMPRESSED_BYTES } from '../src/docx.js';
import { sendViaPrimitive } from '../src/send.js';
import { canFlowRun, willNotRunSay, unbuildableSay } from '../src/canrun.js';
import { resolvePrimitives } from '../src/primitives.js';
import { verifyFlow } from '../src/signature.js';
import { joinReds } from '../src/refusalwords.js';
import { makeLiveModelStep } from '../src/model-step.js';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const CAT = loadCatalogue().primitives;
const tmp = (p) => mkdtempSync(path.join(tmpdir(), `fwdloop-m21am7-${p}-`));

/** The signed "after" sentence must be inside the text; the failure shows what the code says today. */
// Every mismatch of a test is collected and reported together (so one red run shows each sentence's "before" side by side with the signed "after").
const MISS = [];
const says = (actual, after) => { if (!(typeof actual === 'string' && actual.includes(after))) MISS.push(`\n  want (inside): ${after}\n  got:           ${actual}`); };
const exactly = (actual, after) => { if (actual !== after) MISS.push(`\n  want: ${after}\n  got:  ${actual}`); };
const rtest = (name, fn) => test(name, async () => { MISS.length = 0; await fn(); assert.equal(MISS.length, 0, MISS.join('')); });

/** A signed job #2 flow in a scratch root (copied from test/m21-am5-asks.test.js: that file runs its tests on import). */
function mkRun(tag, cap = '0.25') {
  const base = tmp(`run-${tag}`);
  const w = {
    base, root: path.join(base, 'flows'), dest: path.join(base, 'dest'), src: path.join(base, 'src'),
  };
  for (const d of [w.root, w.dest, w.src]) mkdirSync(d, { recursive: true });
  writeFileSync(path.join(w.src, 'resume.docx'), 'Resume text.');
  writeFileSync(path.join(w.src, 'jd.md'), 'JD text.');
  const prose = fixture('job2-with-sources.signed.txt').replaceAll('file:poc/m0/out', `file:${w.dest}`).replace('cap $0.25', `cap $${cap}`);
  const r = writeFlow({
    root: w.root, name: 'job2', proseText: prose, declaration: JSON.parse(fixture('job2.m1.declaration.json')), signedBy: 'hamr', signedAt: '2026-10-06T00:00:00Z', catalogue: CAT,
  });
  assert.equal(r.ok, true, r.ok ? '' : r.reds.join('\n'));
  w.flowDir = path.join(w.root, 'job2');
  w.runDir = path.join(w.flowDir, 'runs', 'run-1');
  w.sources = [{ id: 'resume', path: path.join(w.src, 'resume.docx') }, { id: 'jd', path: path.join(w.src, 'jd.md') }];
  return w;
}
function stepFn() {
  return async (ctx) => {
    let text;
    if (ctx.goal.includes('resume .docx')) text = 'resume text'; else if (ctx.goal.includes('job description markdown')) text = 'jd text';
    else text = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';
    return { ok: true, costUsd: 0.001, artifact: { text, done: true } };
  };
}
const runArgs = (w, modelStep, extra = {}) => ({
  root: w.root, name: 'job2', runId: 'run-1', catalogue: CAT, modelStep, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01', ceilingUsd: 0.01, ...extra,
});

// ---------------------------------------------------------------------------
// item 1: the job will not run
// ---------------------------------------------------------------------------
const decl = (step, extra = {}) => ({ steps: [{ emits: 'out', fromLine: 3, ...step }], ...extra });

rtest('item 1: a verb this version cannot run reads `Line N uses "<verb>", which this version cannot run yet.` (canrun owner, the run door)', () => {
  const can = canFlowRun({ ok: true, declaration: decl({ primitives: ['ghost'] }) });
  assert.equal(can.ok, false);
  exactly(can.red, 'Line 3 uses "ghost", which this version cannot run yet.');
});

rtest('item 1: resolvePrimitives with no line reads `The job uses "<verb>", which this version cannot run yet.` / `... does not know.`', () => {
  const cat = [...CAT, { verb: 'ghost', component: 'x', package: 'x', symbol: 'x', tool: 'x', class: 'read', skill: 'core', desc: 'x' }];
  const dir = tmp('prim');
  const unwired = resolvePrimitives(cat, ['ghost'], { runDir: dir, inputs: [] });
  exactly(unwired.reds[0], 'The job uses "ghost", which this version cannot run yet.');
  const unknown = resolvePrimitives(CAT, ['nonesuch'], { runDir: dir, inputs: [] });
  exactly(unknown.reds[0], 'The job uses "nonesuch", which this version does not know.');
});

rtest('item 1: a job tool the job does not list reads `Line N uses the tool ...`; an MCP job with no tool call reads `No line of this job uses a tool of "<server>".`', () => {
  const stray = canFlowRun({ ok: true, declaration: decl({ mcpTools: ['issue_write'] }, { mcp: { server: 'github', tools: ['issue_read'] } }) });
  exactly(stray.red, 'Line 3 uses the tool "issue_write", which this job does not list for "github".');
  const none = canFlowRun({ ok: true, declaration: decl({}, { mcp: { server: 'github', tools: ['issue_read'] }, flowType: 'mcp' }) });
  exactly(none.red, 'No line of this job uses a tool of "github".');
});

rtest('item 1: a run id that already holds a question or an answer reads `The run "<id>" already holds <a question or an answer> from an earlier run. Use a new run id.` (real runFlow)', async () => {
  for (const [file, kind] of [['ask.json', 'a question'], ['answer.json', 'an answer']]) {
    const w = mkRun(`fresh-${kind.split(' ')[1]}`);
    mkdirSync(w.runDir, { recursive: true });
    writeFileSync(path.join(w.runDir, file), '{}');
    const r = await runFlow({ ...runArgs(w, stepFn()), sources: w.sources });
    exactly(r.red, `The run "run-1" already holds ${kind} from an earlier run. Use a new run id.`);
    assert.equal(r.outcome, 'preflight-red');
  }
});

rtest('item 1 guard: willNotRunSay reads a typed `whole` flag, not the words `This flow will not run:`', () => {
  const sentence = 'Line 2 uses "ghost", which this version cannot run yet.';
  // a plain red is framed; a red flagged whole is returned as it is, whatever words it starts with
  exactly(willNotRunSay('job2', sentence, false), `"job2" will not run: ${sentence}`);
  exactly(willNotRunSay('job2', sentence, true), sentence);
  // the words no longer decide: a red that starts with them but is not flagged whole is framed
  const s = unbuildableSay(3, { sections: [] });
  assert.match(s, /^This flow will not run: step 3's/);
  exactly(willNotRunSay('job2', s, false), `"job2" will not run: ${s}`);
  // the unbuildable-check result carries the flag (a step with a retired cell cite: green, no cite, no sheet)
  const can = canFlowRun({ ok: true, declaration: decl({ close: { class: 'green' } }) });
  assert.equal(can.ok, false);
  assert.equal(can.whole, true);
  const other = canFlowRun({ ok: true, declaration: decl({ primitives: ['ghost'] }) });
  assert.notEqual(other.whole, true);
});

// ---------------------------------------------------------------------------
// item 2: the run's inputs (through readRunSource, readRunSheets, closeCited, closeSheet, freezeInputs: the owners the run uses)
// ---------------------------------------------------------------------------
const PAGE_TEXT = 'Nonstop flight 12 costs 100 euros.';
const pageSeam = (text) => async (url) => ({ ok: true, text, url });
/** A run folder with one frozen page "flights" and one frozen sheet "t" recorded in run.json (the real freezer and writer). */
async function frozenRun(tag) {
  const run = tmp(`inp-${tag}`);
  const src = tmp(`inp-src-${tag}`);
  writeFileSync(path.join(src, 't.csv'), 'a,b\n1,2\n3,4\n');
  writeFileSync(path.join(src, 'u.csv'), 'a,b\n5,6\n7,8\n');
  const r = await freezeAndRecord(run, [{ id: 'flights', path: 'https://example.test/f' }, { id: 't', path: path.join(src, 't.csv') }, { id: 'u', path: path.join(src, 'u.csv') }], { fetchPage: pageSeam(PAGE_TEXT), tableRoles: ['t', 'u'] });
  assert.equal(r.ok, true, r.red);
  return { run, src, manifest: r.manifest };
}

rtest('item 2: no saved inputs / no input of that name / no recorded table / a missing copy, each in plain words (cited source and sheet readers)', async () => {
  const empty = tmp('inp-empty');
  exactly(readRunSource(empty, 'flights').red, 'The input "flights" cannot be read: this run saved no inputs.');
  exactly(readRunSheets(empty, [{ table: 't' }]).red, 'This run saved no inputs.');
  const { run, manifest } = await frozenRun('plain');
  exactly(readRunSource(run, 'hotels').red, 'This run has no input called "hotels".');
  exactly(readRunSheets(run, [{ table: 'nope' }]).red, 'This run has no input called "nope".');
  // a sheet entry with no recorded table
  const rec = JSON.parse(readFileSync(path.join(run, 'run.json'), 'utf8'));
  const keep = rec.inputs.find((e) => e.id === 't').tableSha;
  delete rec.inputs.find((e) => e.id === 't').tableSha;
  writeFileSync(path.join(run, 'run.json'), JSON.stringify(rec));
  exactly(readRunSheets(run, [{ table: 't' }]).red, 'The run did not record the table of the input "t" when it started.');
  rec.inputs.find((e) => e.id === 't').tableSha = keep;
  writeFileSync(path.join(run, 'run.json'), JSON.stringify(rec));
  // a missing frozen copy reads am5's sentence
  unlinkSync(manifest.find((e) => e.id === 'flights').frozen);
  exactly(readRunSource(run, 'flights').red, 'The input "flights" is missing.');
  unlinkSync(manifest.find((e) => e.id === 't').frozen);
  exactly(readRunSheets(run, [{ table: 't' }]).red, 'The input "t" is missing.');
});

rtest('item 2: a changed input reads `The input "<id>" changed after this run started.` (several: `The inputs "a", "b" changed after ...`)', async () => {
  const { run, manifest } = await frozenRun('changed');
  writeFileSync(manifest.find((e) => e.id === 'flights').frozen, `${PAGE_TEXT} Edited.`);
  exactly(readRunSource(run, 'flights').red, 'The input "flights" changed after this run started.');
  // a sheet whose frozen copy no longer gives the recorded table: the closing check stops
  const tCheck = { id: 'nodup', rule: 'table', table: 't', op: 'noDuplicates', column: 'a' };
  const uCheck = { id: 'nodupu', rule: 'table', table: 'u', op: 'noDuplicates', column: 'a' };
  writeFileSync(manifest.find((e) => e.id === 't').frozen, 'a,b\n9,9\n');
  const v = await closeSheet([tCheck], { done: true }, readRunSheets(run, [tCheck]));
  assert.equal(v.verdict, 'crash');
  exactly(v.red, 'The input "t" changed after this run started.');
  writeFileSync(manifest.find((e) => e.id === 'u').frozen, 'a,b\n9,9\n');
  const two = await closeSheet([tCheck, uCheck], { done: true }, readRunSheets(run, [tCheck, uCheck]));
  assert.equal(two.verdict, 'crash');
  exactly(two.red, 'The inputs "t", "u" changed after this run started.');
});

rtest('item 2: a check handed no saved copy reads `The check could not read the input "<role>": the run kept no copy of it.` / `... the table of this run\'s inputs ...`', async () => {
  const v = await closeCited({ source: 'flights' }, { results: [] }, null);
  exactly(v.red, 'The check could not read the input "flights": the run kept no copy of it.');
  const s = await closeSheet([{ id: 'c1', table: 't' }], {}, null);
  exactly(s.red, 'The check could not read the table of this run\'s inputs: the run kept no copy of it.');
});

rtest('item 2: freezeInputs reads `The input "<id>" cannot be read at <path>.` / `... is not a proper table: ...` and the ticket reds keep `freeze: input "<id>": ` (signed)', async () => {
  const run = tmp('inp-freeze');
  const gone = path.join(run, 'nope.csv');
  const a = await freezeInputs(run, [{ id: 'sheet', path: gone }], {});
  exactly(a.red, `The input "sheet" cannot be read at ${gone}.`);
  const bad = path.join(run, 'bad.csv');
  writeFileSync(bad, 'a,b\n1,2,3\n');
  const b = await freezeInputs(run, [{ id: 'sheet', path: bad }], { tableRoles: ['sheet'] });
  exactly(b.red, 'The input "sheet" is not a proper table: a row has more or fewer cells than the header, or a column name repeats. Fix the sheet.');
  // item 14: the signed ticket forms keep their frame
  const c = await freezeInputs(run, [{ id: 'sheet', path: 'https://example.test/x', ticket: { number: 1 } }], {});
  exactly(c.red, 'freeze: input "sheet": the job lists no MCP tools');
  const d = await freezeInputs(run, [{ id: 'page', path: 'https://example.test/x' }], { fetchPage: async () => ({ ok: false, error: 'came back as an error page (HTTP 404), so there is nothing to read' }) });
  exactly(d.red, 'freeze: input "page": came back as an error page (HTTP 404), so there is nothing to read');
});

rtest('item 3: a record of the inputs that cannot be read says which defect, in plain words (run.json file name gone)', async () => {
  const bad = (text) => { const d = tmp('inp-rec'); writeFileSync(path.join(d, 'run.json'), text); return d; };
  const nv = readRunSource(bad('{nope'), 'x').red;
  says(nv, 'This run\'s record of its inputs cannot be read: it is not valid JSON — ');
  if (/run\.json/.test(nv)) MISS.push(`\n  the run file's name is still in the sentence: ${nv}`);
  says(readRunSource(bad('[1]'), 'x').red, 'This run\'s record of its inputs cannot be read: it is not a JSON object.');
  says(readRunInputs(bad('{}')).red, 'This run\'s record of its inputs cannot be read: it has no inputs.');
  exactly(readRunSource(bad('{}'), 'x').red, 'The input "x" cannot be read: this run saved no inputs.');
  says(readRunSource(bad('{"inputs": 3}'), 'x').red, 'This run\'s record of its inputs cannot be read: its inputs are not a list.');
  says(readRunSheets(bad('{"inputs": 3}'), [{ table: 't' }]).red, 'This run\'s record of its inputs cannot be read: its inputs are not a list.');
});

// the .docx forms (NEW), through the run's own frozen copy (readRunSource with docx on: what the cited check does)
function zipOf({
  name = 'word/document.xml', method = 0, data = Buffer.from('<w:p><w:r><w:t>hi</w:t></w:r></w:p>'), comp, uncomp, crc, cut = 0,
}) {
  const body = comp ?? data;
  const nm = Buffer.from(name);
  const c = crc ?? crc32(data);
  const u = uncomp ?? data.length;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt32LE(c, 14); local.writeUInt32LE(body.length + cut, 18); local.writeUInt32LE(u, 22); local.writeUInt16LE(nm.length, 26);
  const cd = Buffer.alloc(46);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(method, 10); cd.writeUInt32LE(c, 16); cd.writeUInt32LE(body.length + cut, 20); cd.writeUInt32LE(u, 24); cd.writeUInt16LE(nm.length, 28);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(46 + nm.length, 12); eocd.writeUInt32LE(30 + nm.length + body.length, 16);
  return Buffer.concat([local, nm, body, cd, nm, eocd]);
}
function crc32(buf) {
  let crc = ~0;
  for (const b of buf) { crc ^= b; for (let j = 0; j < 8; j += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (~crc) >>> 0;
}
async function docxRead(bytes) {
  const run = tmp('inp-docx');
  const src = tmp('inp-docx-src');
  writeFileSync(path.join(src, 'd.docx'), bytes);
  const r = await freezeAndRecord(run, [{ id: 'doc', path: path.join(src, 'd.docx') }], {});
  assert.equal(r.ok, true, r.red);
  return readRunSource(run, 'doc', { docx: true });
}

rtest('item 2: each .docx fault keeps its facts in a plain sentence, with the input role named', async () => {
  const R = 'doc';
  exactly((await docxRead(Buffer.from('not a zip at all, just text, long enough to hold a record'))).red, `The input "${R}" is not a valid .docx file (its zip directory is missing or damaged).`);
  exactly((await docxRead(zipOf({ name: 'other.xml' }))).red, `The .docx input "${R}" has no word/document.xml part.`);
  exactly((await docxRead(zipOf({ cut: 500 }))).red, `The .docx input "${R}" is cut short (truncated).`);
  exactly((await docxRead(zipOf({ method: 9 }))).red, `The .docx input "${R}" uses a compression this version cannot read (method 9; it reads stored and deflate).`);
  const body = Buffer.from('<w:p><w:r><w:t>hi</w:t></w:r></w:p>');
  exactly((await docxRead(zipOf({ uncomp: body.length + 5 }))).red, `The .docx input "${R}" does not unpack to its stated size (expected ${body.length + 5} bytes, got ${body.length}).`);
  exactly((await docxRead(zipOf({ crc: 123 }))).red, `The .docx input "${R}" is damaged: its content does not match its checksum.`);
  exactly((await docxRead(zipOf({ uncomp: DOCX_MAX_UNCOMPRESSED_BYTES + 1 }))).red, `The .docx input "${R}" is too large to read (${DOCX_MAX_UNCOMPRESSED_BYTES + 1} bytes; the limit is ${DOCX_MAX_UNCOMPRESSED_BYTES}).`);
  // an inflate that fails: the system's own message is kept
  const junk = Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
  let msg = '';
  try { inflateRawSync(junk); } catch (e) { msg = e.message; }
  exactly((await docxRead(zipOf({ method: 8, comp: junk, uncomp: 10 }))).red, `The .docx input "${R}" could not be unpacked: ${msg}.`);
  // a deflate stream that unpacks past the limit
  const bomb = deflateRawSync(Buffer.alloc(DOCX_MAX_UNCOMPRESSED_BYTES + 1024, 0x61));
  exactly((await docxRead(zipOf({ method: 8, comp: bomb, uncomp: 10 }))).red, `The .docx input "${R}" unpacks to more than the limit of ${DOCX_MAX_UNCOMPRESSED_BYTES} bytes.`);
});

rtest('item 2: a .docx that cannot be opened at all reads `The input "<role>" could not be read: <message>.` (the system message kept)', async () => {
  assert.notEqual(process.getuid?.(), 0, 'chmod stops nothing as root');
  const run = tmp('inp-docx-perm');
  const src = tmp('inp-docx-perm-src');
  writeFileSync(path.join(src, 'd.docx'), makeDocx('<w:p><w:r><w:t>hi</w:t></w:r></w:p>'));
  const r = await freezeAndRecord(run, [{ id: 'doc', path: path.join(src, 'd.docx') }], {});
  chmodSync(r.manifest[0].frozen, 0o000);
  const got = readRunSource(run, 'doc', { docx: true });
  chmodSync(r.manifest[0].frozen, 0o644);
  assert.equal(got.ok, false);
  assert.match(got.red, /^The input "doc" could not be read: EACCES: permission denied, open '[^']*'\.$/);
});

// ---------------------------------------------------------------------------
// item 4: checks and the answers they judge (the closers, through the owners the run calls)
// ---------------------------------------------------------------------------
rtest('item 4: a check that could not finish keeps its fault, message, id and kind and loses only its class name', async () => {
  // cited: a stopped check (the part has no source role) and a crash (a throwing answer)
  const stopped = await closeCited({}, { results: [] }, { ok: true, text: 'x' });
  exactly(stopped.red, 'A check of this step could not finish: the facts to check are not valid: a fact part needs the role of the input its quotes come from.');
  const crashed = await closeCited({ source: 'a' }, { get results() { throw new Error('boom'); } }, { ok: true, text: 'x' });
  exactly(crashed.red, 'A check of this step could not finish: boom.');
  // itemShape and softgreen: a rubric bareguard cannot build
  const shape = await closeItemShape({ close: { itemShape: {} } }, { results: [] });
  exactly(shape.red, 'A check of this step could not finish: invalid rubric: spec.checkpoints.close.checks[0].fields must hold at least one field.');
  const soft = await closeSoftgreen({ text: 'x' }, { sections: [] });
  exactly(soft.red, 'A check of this step could not finish: invalid rubric: spec.checkpoints.close.checks[1].names must be a non-empty array of non-blank strings.');
  // sheet: a check that stopped (id, kind, detail kept) and a crash
  const { run } = await frozenRun('ck1');
  const bad = { id: 'nodup', rule: 'table', table: 't', op: 'noDuplicates', column: 'zz' };
  const sheetStopped = await closeSheet([bad], { d: 1 }, readRunSheets(run, [bad]));
  exactly(sheetStopped.red, 'A check of this step could not finish: the nodup check stopped (check-invalid: column "zz" is not in the table).');
  const sheetCrash = await closeSheet([{ id: 'c' }], { d: 1 }, { ok: true, tables: {}, inputs: [] });
  says(sheetCrash.red, 'A check of this step could not finish: invalid rubric: ');
  // the numbers tie: no quotes to read
  exactly(closeNumbers({ fromLine: 3 }, { text: 'x' }, [1], undefined).red, 'The quotes of line 1 are not available to this run, so its numbers could not be checked.');
  // the wrapped reds read their inner sentence: a source the cited check could not read says only that sentence
  const wrapped = await closeCited({ source: 'flights' }, { results: [] }, { ok: false, red: 'The input "flights" is missing.' });
  exactly(wrapped.red, 'The input "flights" is missing.');
});

rtest('item 4: the answer\'s shape reads `The answer must be an object shaped ...` in all four forms', async () => {
  exactly((await closeCited({ source: 'a' }, 5, { ok: true, text: 'x' })).red, 'The answer must be an object shaped {results: [{quote, values}]}.');
  exactly((await closeItemShape({ close: { itemShape: { fields: [] } } }, 5)).red, 'The answer must be an object shaped {results: [...]}.');
  exactly((await closeSoftgreen(5, { maxWords: 5 })).red, 'The answer must be an object shaped {text: string}, got 5.');
  exactly(closeNumbers({ fromLine: 3 }, 5, [1], { quotes: {}, missing: [] }).red, 'The answer must be an object shaped {text: string} so its numbers can be read, got 5.');
});

rtest('item 4: extra keys and the lines per invoice read in plain words, with every count kept', async () => {
  exactly((await closeSoftgreen({ text: 'x', foo: 1, bar: 2 }, { maxWords: 5 })).red, 'The answer has key(s) "foo", "bar" besides "text"; the check reads "text" only, so put the whole answer in "text".');
  const none = await closeSoftgreen({ text: '' }, { linesPerInvoice: 2, mustCarry: ['a'] });
  exactly(none.red, 'The text has no non-empty lines to check against the lines per invoice.');
  const three = await closeSoftgreen({ text: 'a\nb\nc' }, { linesPerInvoice: 2, mustCarry: ['a'] });
  exactly(three.reds[0], 'The text has 3 non-empty line(s), not a multiple of the 2 lines per invoice.');
  // item 14: the other gaps of the same closer are unchanged, and `the <check> check failed (<kind>)` too
  exactly(three.reds[1], 'invoice block starting at line 3 is missing "a"');
});

rtest('item 4: an unknown or retired kind of check reads in plain words', async () => {
  const ctx = { reads: {}, businessDate: '2026-06-01' };
  exactly((await closeByClass({ close: { class: 'green' } }, {}, ctx)).red, 'This step\'s check is the retired cell cite, which no longer runs. Draft the job again.');
  exactly((await closeByClass({ close: { class: 'purple' } }, {}, ctx)).red, 'This step has an unknown kind of check ("purple").');
});

// ---------------------------------------------------------------------------
// items 4 and 6, through the run (real runFlow, a scripted model step): a step's happened and done reds, how a step ends, and what the step is told on its next try
// ---------------------------------------------------------------------------
const STEP3 = 'Draft the summary';
/** Run job #2 with a scripted answer for line 3 (`answer(ctx, n)` returns the model step's result); the other lines answer well. Returns the result, the goal and the gap told on each try. */
async function runStep3(tag, answer) {
  const w = mkRun(tag);
  const base = stepFn();
  const told = [];
  let goal = '';
  let n = 0;
  const modelStep = async (ctx, ...rest) => {
    if (!ctx.goal.includes(STEP3)) return base(ctx, ...rest);
    goal = ctx.goal;
    n += 1;
    told.push(ctx.gap);
    return answer(ctx, n);
  };
  const result = await runFlow({ ...runArgs(w, modelStep, { askStep: makeParkingAskStep() }), sources: w.sources });
  return {
    w, result, goal, told,
  };
}
const GOOD3 = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';

rtest('item 4: a step that did not say whether it finished, or says it did not, reads `Step "<goal>" ...` and ends the run', async () => {
  const a = await runStep3('nd1', () => ({ ok: true, costUsd: 0.001, artifact: { text: GOOD3 } }));
  exactly(a.result.red, `Step "${a.goal}" did not say whether it finished.`);
  assert.equal(a.result.outcome, 'not-done');
  const b = await runStep3('nd2', () => ({ ok: true, costUsd: 0.001, artifact: { text: GOOD3, done: false, blocker: 'the JD is empty' } }));
  exactly(b.result.red, `Step "${b.goal}" says it did not finish: the JD is empty.`);
});

// M21 am13 item 3 (F301): the blocker the model wrote ends in a full stop already; the owner adds none. A blocker without one reads as before; the stored blocker is never trimmed.
rtest('am13 item 3: `says it did not finish: <blocker>.` ends in one full stop, through the owner and through the run', async () => {
  const { stepSaysNotDoneText } = await import('../src/refusalwords.js');
  exactly(stepSaysNotDoneText('G', 'Bad.'), 'Step "G" says it did not finish: Bad.');
  exactly(stepSaysNotDoneText('G', 'Bad'), 'Step "G" says it did not finish: Bad.');
  const r = await runStep3('nd3', () => ({ ok: true, costUsd: 0.001, artifact: { text: GOOD3, done: false, blocker: 'the JD is empty.' } }));
  exactly(r.result.red, `Step "${r.goal}" says it did not finish: the JD is empty.`);
});

rtest('item 4: a step that produced nothing says so by its goal, the step is told the same words on its next try, and a second time ends it (same problem again)', async () => {
  const cases = [
    [null, 'produced nothing'], ['', 'produced an empty string'], [{ text: '', done: true }, 'produced empty text'],
    [{ fields: {}, done: true }, 'produced no fields'], [{ done: true }, 'produced an empty object'],
  ];
  for (const [artifact, words] of cases) {
    const r = await runStep3(`hp-${words.split(' ').slice(1).join('')}`, () => ({ ok: true, costUsd: 0.001, artifact }));
    // a null artifact is not a boolean done: it ends as not done; the others are retried
    if (artifact === null || typeof artifact === 'string') {
      exactly(r.result.red, `Step "${r.goal}" did not say whether it finished.`);
      continue;
    }
    const told = `Step "${r.goal}" ${words}.`;
    exactly(r.told[1], told);
    exactly(r.result.red, `Step "${r.goal}" had the same problem again, so it stopped: ${told}`);
    assert.equal(r.result.outcome, 'struck-out');
  }
});

rtest('item 6: a step that ran out of tries, or had the same problem again, or whose check could not judge, reads its frame, with the outcome codes unchanged', async () => {
  // four different reds: ran out of tries
  const out = await runStep3('end-out', (_c, n) => ({ ok: false, costUsd: 0.001, red: ['alpha broke', 'bravo failed', 'charlie jammed', 'delta stalled'][n - 1] }));
  assert.equal(out.result.outcome, 'attempt-fallback');
  exactly(out.result.red, `Step "${out.goal}" ran out of tries: delta stalled`);
  // the same red twice: the same problem again
  const same = await runStep3('end-same', () => ({ ok: false, costUsd: 0.001, red: 'same answer' }));
  assert.equal(same.result.outcome, 'struck-out');
  exactly(same.result.red, `Step "${same.goal}" had the same problem again, so it stopped: same answer`);
  exactly(same.told[1], 'same answer');
  // a closer red (the answer's keys): told on the next try with the same names
  const keys = await runStep3('end-keys', () => ({ ok: true, costUsd: 0.001, artifact: { text: GOOD3, foo: 1, bar: 2, done: true } }));
  const sentence = 'The answer has key(s) "foo", "bar" besides "text"; the check reads "text" only, so put the whole answer in "text".';
  exactly(keys.told[1], sentence);
  exactly(keys.result.red, `Step "${keys.goal}" had the same problem again, so it stopped: ${sentence}`);
  // a check that cannot judge: casualty
  const cas = await runStep3('end-cas', () => ({ ok: true, costUsd: 0.001, artifact: { foo: 1, done: true } }));
  assert.equal(cas.result.outcome, 'close-casualty');
  exactly(cas.result.red, `Step "${cas.goal}": a check could not judge the answer: The answer must be an object shaped {text: string}, got {"foo":1}. (the answer could not be read)`);
});

// ---------------------------------------------------------------------------
// item 5: the model's own failures (real makeLiveModelStep, a scripted provider, $0)
// ---------------------------------------------------------------------------
const MCTX = { goal: 'draft a thing', primitives: [], reads: {}, gap: null };
const RATES = { in: 0.001, out: 0.002 };
const USAGE = { inputTokens: 10, outputTokens: 5 };
const textRound = (text = 'here is the answer') => ({ text, toolCalls: [], usage: USAGE, stopReason: 'stop', model: 'deepseek-flash' });
const saveRound = () => ({
  text: null, toolCalls: [{ id: 't1', name: 'emit_artifact', arguments: { text: 'saved', done: true } }], usage: USAGE, stopReason: 'tool_calls', model: 'deepseek-flash',
});
function scriptedProvider(script) {
  const calls = [];
  const p = {
    calls,
    generate: async (messages, tools, options = {}) => {
      calls.push({ options: { ...options } });
      if (messages[messages.length - 1]?.role === 'tool') return textRound('saved');
      return script(calls.length, options, p);
    },
  };
  return p;
}
const liveStep = (provider) => makeLiveModelStep({
  spendPath: path.join(tmp('model'), 'spend.jsonl'), provider, rates: RATES, modelId: 'deepseek-flash',
});

rtest('item 5: a cut-off round, a bad JSON answer, an answer in text, an unpriced round: plain words, every number and message kept', async () => {
  const cut = { text: '', toolCalls: [], usage: { inputTokens: 100, outputTokens: 16000, reasoningTokens: 15000 }, stopReason: 'max_tokens', model: 'deepseek-flash' };
  exactly((await liveStep(scriptedProvider(() => cut))(MCTX, {}, { class: 'hitl' })).red,
    'The model\'s answer was cut off at the output limit before it saved an answer: 16000 output tokens, 15000 of them thinking; the limit was 16000.');
  const cutNoThinking = { ...cut, usage: { inputTokens: 100, outputTokens: 16000 } };
  exactly((await liveStep(scriptedProvider(() => cutNoThinking))(MCTX, {}, { class: 'hitl' })).red,
    'The model\'s answer was cut off at the output limit before it saved an answer: 16000 output tokens, thinking tokens not reported; the limit was 16000.');
  const bad = scriptedProvider(() => {
    bad.lastMalformedToolCall = { name: 'emit_artifact', rawArguments: '{"a":1}}', error: 'bad json at 8' };
    return { ...textRound(''), stopReason: 'tool_use', malformedToolCall: bad.lastMalformedToolCall };
  });
  exactly((await liveStep(bad)(MCTX, {}, { class: 'hitl' })).red, 'The model\'s answer was not valid JSON twice in a row (bad json at 8); raw: {"a":1}}.');
  // text on every round, a provider that refuses forcing: asked again without being made to
  const refuses = scriptedProvider((n, options) => { if (options.toolChoice) throw new Error('400 Bad Request: tool_choice not supported'); return textRound('still text'); });
  exactly((await liveStep(refuses)(MCTX, {}, { class: 'hitl' })).red,
    'The model ended its round (stop) with text and did not save its answer, even when it was made to save and when it was asked again without being made to. Text: "still text"');
  const always = scriptedProvider(() => textRound('text again'));
  exactly((await liveStep(always)(MCTX, {}, { class: 'hitl' })).red, 'The model ended its round (stop) with text and did not save its answer, even when it was made to save and when it was asked again without being made to. Text: "text again"');
  // an unpriced round 2
  const unpriced = scriptedProvider((n) => (n === 1 ? textRound() : saveRound()));
  const orig = unpriced.generate;
  unpriced.generate = async (...a) => { const r = await orig(...a); return unpriced.calls.length === 2 ? { ...r, usage: undefined } : r; };
  const u = await liveStep(unpriced)(MCTX, {}, { class: 'hitl' });
  exactly(u.red, 'A model round was not priced: cost unknown.');
  assert.equal(u.costUsd, null);
});

rtest('item 5: a provider that fails or does not answer in time reads `The model\'s provider failed: <msg>` / `The model did not answer in time: <msg>`', async () => {
  const failing = { generate: async () => { throw new Error('400 bad request: nope'); } };
  exactly((await liveStep(failing)(MCTX, {}, { class: 'hitl' })).red, 'The model\'s provider failed: 400 bad request: nope');
  const slow = { generate: async () => { const e = new Error('deadline exceeded'); e.code = 'EDEADLINE'; throw e; } };
  exactly((await liveStep(slow)(MCTX, {}, { class: 'hitl' })).red, 'The model did not answer in time: deadline exceeded');
});

rtest('item 5: the run\'s own frames: a model that gave no answer, an unpriced try, a provider that failed twice (real runFlow)', async () => {
  const none = await runStep3('ms-none', () => ({ ok: false, costUsd: 0.001 }));
  assert.equal(none.result.outcome, 'struck-out');
  exactly(none.told[1], 'The model gave no answer.');
  const unpriced = await runStep3('ms-unpriced', () => ({ ok: true, costUsd: null, artifact: { text: GOOD3, done: true } }));
  assert.equal(unpriced.result.outcome, 'pricing-red');
  exactly(unpriced.result.red, `Step "${unpriced.goal}", try 1: a model round was not priced: cost unknown (never counted as $0).`);
  const down = await runStep3('ms-down', () => ({ ok: false, transport: true, costUsd: null, red: 'The model\'s provider failed: socket hang up' }));
  assert.equal(down.result.outcome, 'provider-red');
  exactly(down.result.red, `Step "${down.goal}", try 1: The model's provider failed: socket hang up.`);
  const twice = await runStep3('ms-down2', () => ({ ok: false, transport: true, costUsd: null }));
  exactly(twice.result.red, `Step "${twice.goal}", try 1: the model's provider failed twice in a row.`);
});

// ---------------------------------------------------------------------------
// items 3 and 6: a run's saved records, resume and continue (real parked and cap-halted runs, edited the way a bad disk would)
// ---------------------------------------------------------------------------
const like = (actual, re) => { if (!(typeof actual === 'string' && re.test(actual))) MISS.push(`\n  want (matching): ${re}\n  got:             ${actual}`); };
const lacks = (actual, word) => { if (typeof actual === 'string' && actual.includes(word)) MISS.push(`\n  still says "${word}": ${actual}`); };
/** A run parked at its Ask (real runFlow, fake model step), with an accepted answer when `accept`. */
async function parkedRun(tag, accept = false) {
  const w = mkRun(tag);
  const model = stepFn();
  const r = await runFlow({ ...runArgs(w, model, { askStep: makeParkingAskStep() }), sources: w.sources });
  assert.equal(r.outcome, 'paused', r.red);
  if (accept) assert.equal(answerAsk({ runDir: r.runDir, askId: r.askId, decision: 'accept' }).ok, true);
  return {
    w, model, runDir: r.runDir, askId: r.askId,
  };
}
const editState = (run, fn) => { const f = path.join(run.runDir, 'state.json'); writeFileSync(f, JSON.stringify(fn(JSON.parse(readFileSync(f, 'utf8'))))); };
const resumeOf = (run) => resumeRun(runArgs(run.w, run.model));
function signCap(w, version, capUsd) {
  const values = { capUsd, destination: w.dest, askWaits: { 4: '30m' } };
  const sig = JSON.parse(readFileSync(path.join(w.flowDir, 'signature.json'), 'utf8')).flow;
  const hash = valuesHash({
    flow: 'job2', flowSignatureHash: sig, runId: 'run-1', version, values,
  });
  const r = writeRunValues(w.runDir, {
    version, runId: 'run-1', flow: 'job2', flowSignatureHash: sig, values, hash, signedBy: 'hamr', at: '2026-10-06T00:00:00Z',
  });
  assert.equal(r.ok, true, JSON.stringify(r));
}
/** A run stopped at its cap (halt record kept), the cap raised by a signed value, ready to continue. */
async function haltedRun(tag) {
  const w = mkRun(tag, '0.0105');
  const model = stepFn();
  const r1 = await runFlow({ ...runArgs(w, model, { askStep: makeParkingAskStep() }), sources: w.sources });
  assert.equal(r1.outcome, 'cap-halt', r1.red);
  signCap(w, 1, 0.25);
  return { w, model, runDir: w.runDir };
}
const continueOf = (run) => continueRun(runArgs(run.w, run.model));
const editHalt = (run, fn) => { const f = path.join(run.runDir, 'halt.json'); writeFileSync(f, JSON.stringify(fn(JSON.parse(readFileSync(f, 'utf8'))))); };
const artifactFile = (run, i) => path.join(run.runDir, 'artifacts', `${JSON.parse(readFileSync(path.join(run.w.flowDir, 'declaration.json'), 'utf8')).steps[i].emits}.json`);

rtest('item 3: a resume whose saved spend or deadline is impossible says what is wrong in plain words', async () => {
  const a = await parkedRun('rc2', true);
  editState(a, (s) => ({ ...s, spent: -0.5 }));
  exactly((await resumeOf(a)).red, 'resume: This run\'s saved spend is below zero (-0.5), so it cannot be resumed.');
  const b = await parkedRun('rc3', true);
  editState(b, (s) => ({ ...s, expiresAt: 'sometime' }));
  exactly((await resumeOf(b)).red, 'resume: This run\'s saved ask deadline ("sometime") is not a date, so it cannot be resumed.');
});

rtest('item 3: a continue with a bad stop record says so in plain words, and the file facts leave to `detail`', async () => {
  const none = await haltedRun('rc4a');
  unlinkSync(path.join(none.runDir, 'halt.json'));
  exactly((await continueOf(none)).red, 'continue: This run did not stop at its cap or by Stop (no stop record was kept), so there is nothing to resume. Start a new run instead.');
  const torn = await haltedRun('rc4b');
  writeFileSync(path.join(torn.runDir, 'halt.json'), '{not json');
  const t = await continueOf(torn);
  exactly(t.red, 'continue: This run\'s saved state cannot be read.');
  like(t.detail, /not valid JSON/);
  const nostep = await haltedRun('rc4c');
  editHalt(nostep, (h) => ({ ...h, stepIndex: 'x' }));
  exactly((await continueOf(nostep)).red, 'continue: This run\'s saved stop record names no step number, so it cannot be continued.');
  const past = await haltedRun('rc4d');
  editHalt(past, (h) => ({ ...h, stepIndex: 99 }));
  exactly((await continueOf(past)).red, 'continue: This run\'s saved stop record names step 99, but the job has only 5 steps.');
});

rtest('item 6: a continue under another job, or whose job copy changed, names the jobs (the two root paths go to `detail`)', async () => {
  const other = await haltedRun('rs3');
  editHalt(other, (h) => ({ ...h, flow: { ...h.flow, name: 'elsewhere' } }));
  const r = await continueOf(other);
  exactly(r.red, 'continue: This run was stopped under the job "elsewhere", not under "job2".');
  like(String(r.detail), /\/job2/);
  const changed = await haltedRun('rs4');
  editHalt(changed, (h) => ({ ...h, signatureHash: 'not-the-signature' }));
  exactly((await continueOf(changed)).red, 'continue: The job saved with this run is not the job it was stopped under.');
});

rtest('item 3: a saved result that is missing or cannot be read says which result and what to do (resume and continue)', async () => {
  const a = await parkedRun('rc7a', true);
  unlinkSync(artifactFile(a, 0));
  exactly((await resumeOf(a)).red, 'resume: The saved result "resume-text" of this run is missing, so it cannot be resumed.');
  const b = await parkedRun('rc7b', true);
  writeFileSync(artifactFile(b, 0), '{not json');
  const rb = (await resumeOf(b)).red;
  like(rb, /^resume: The saved result "resume-text" of this run cannot be read \(.*\), so it cannot be resumed\.$/);
  lacks(rb, 'refusing rather than');
  lacks(rb, 'artifact "');
  const c = await haltedRun('rc7c');
  unlinkSync(artifactFile(c, 0));
  exactly((await continueOf(c)).red, 'continue: The saved result "resume-text" of this run is missing, so it cannot be continued.');
  const d = await haltedRun('rc7d');
  writeFileSync(artifactFile(d, 0), '{not json');
  like((await continueOf(d)).red, /^continue: The saved result "resume-text" of this run cannot be read \(.*\), so it cannot be continued\.$/);
});

rtest('item 6: a rerun answer with no reason, and a new run that already exists, read plain sentences', async () => {
  const a = await parkedRun('rn2');
  writeFileSync(path.join(a.runDir, 'answer.json'), JSON.stringify({
    askId: a.askId, decision: 'rerun', reason: '   ', answeredAt: new Date().toISOString(),
  }));
  const r = await resumeOf(a);
  exactly(r.red, 'resume: Please write a reason for the rerun.');
  const b = await parkedRun('rn3');
  mkdirSync(path.join(b.w.flowDir, 'runs', 'run-1-rerun-1'), { recursive: true });
  writeFileSync(path.join(b.runDir, 'answer.json'), JSON.stringify({
    askId: b.askId, decision: 'rerun', reason: 'again please', answeredAt: new Date().toISOString(),
  }));
  const r2 = await resumeOf(b);
  like(r2.red, /^resume: The new run "run-1-rerun-1" for this rerun already exists\.$/);
});

// ---------------------------------------------------------------------------
// item 7: the destination (checkSendDestination, the one owner) and the two readers that stripped its frame by its words
// ---------------------------------------------------------------------------
rtest('item 7: every destination refusal is one plain sentence naming the destination, with no `destination:` frame', () => {
  const base = tmp('dest');
  const root = path.join(base, 'flows');
  const runDir = path.join(root, 'job2', 'runs', 'run-1');
  const flowDir = path.join(root, 'job2');
  mkdirSync(runDir, { recursive: true });
  writeFileSync(path.join(flowDir, 'prose.txt'), 'x');
  mkdirSync(path.join(root, '.drafts', 'd1'), { recursive: true });
  mkdirSync(path.join(root, '.starts', 's1'), { recursive: true });
  const at = (target, ctx = {}) => checkSendDestination(target, { root, runDir, ...ctx }).red;
  exactly(at('ftp:somewhere'), 'The destination "ftp:somewhere" is not a "file:<path>" destination.');
  says(at('file:../../../outside'), 'The destination "file:../../../outside" has no full path, so it must stay inside the fwdloop folder, and it does not (');
  exactly(at(`file:${path.join(base, 'nope')}`), `The destination "file:${path.join(base, 'nope')}" is not an existing folder (${path.join(base, 'nope')}).`);
  const real = (p) => realpathSync(p);
  exactly(at(`file:${root}`), `The destination "file:${root}" is the flow root (${real(root)}), which fwdloop keeps for its own files.`);
  exactly(at(`file:${runDir}`), `The destination "file:${runDir}" is the run's own folder (its records and inputs) (${real(runDir)}), which fwdloop keeps for its own files.`);
  exactly(at(`file:${flowDir}`), `The destination "file:${flowDir}" is a flow folder (${real(flowDir)}), which fwdloop keeps for its own files.`);
  exactly(at(`file:${path.join(root, '.drafts', 'd1')}`), `The destination "file:${path.join(root, '.drafts', 'd1')}" is the panel drafts folder (${real(path.join(root, '.drafts', 'd1'))}), which fwdloop keeps for its own files.`);
  exactly(at(`file:${path.join(root, '.starts', 's1')}`), `The destination "file:${path.join(root, '.starts', 's1')}" is the panel starts folder (${real(path.join(root, '.starts', 's1'))}), which fwdloop keeps for its own files.`);
  assert.notEqual(process.getuid?.(), 0, 'chmod stops nothing as root');
  const ro = path.join(base, 'readonly');
  mkdirSync(ro);
  chmodSync(ro, 0o555);
  const w = at(`file:${ro}`);
  chmodSync(ro, 0o755);
  exactly(w, `The destination folder "${ro}" is not writable (EACCES).`);
});

rtest('item 7 guard: the card and the run id readers no longer strip a frame by matching its words', () => {
  const card = readFileSync(path.join(HERE, '..', 'src', 'panel', 'authorcard.js'), 'utf8');
  const start = readFileSync(path.join(HERE, '..', 'src', 'panel', 'authorstart.js'), 'utf8');
  const resume = readFileSync(path.join(HERE, '..', 'src', 'panel', 'authorresume.js'), 'utf8');
  if (/replace\(\/\^destination: \//.test(card)) MISS.push('\n  authorcard.js still strips `destination: ` by its words');
  for (const [name, src] of [['authorstart.js', start], ['authorresume.js', resume]]) {
    if (/replace\(\/\^run: \//.test(src)) MISS.push(`\n  ${name} still strips \`run: \` by its words`);
  }
});

// ---------------------------------------------------------------------------
// item 8: the run id, the job copy, signatures and signed values (the owners the doors call)
// ---------------------------------------------------------------------------
rtest('item 8: a bad run id says which rule it broke, with the value and position', () => {
  exactly(checkRunId(5).red, 'A run id must be text.');
  exactly(checkRunId('').red, 'A run id cannot be empty.');
  exactly(checkRunId('a'.repeat(129)).red, 'A run id has 129 characters; it must have 1 to 128.');
  exactly(checkRunId('-bad').red, 'The run id "-bad" must start with a letter or digit; it starts with "-".');
  exactly(checkRunId('ab c').red, 'In the run id "ab c", character 2 (" ") is not a letter, a digit, ".", "-" or "_".');
  exactly(checkRunId('a..b').red, 'The run id "a..b" must not contain "..".');
});

rtest('item 8: a run id or runs folder that points outside, or a folder that cannot be found, reads plain sentences', () => {
  const base = tmp('runid');
  const outside = tmp('runid-out');
  const flowDir = path.join(base, 'job');
  mkdirSync(flowDir, { recursive: true });
  symlinkSync(outside, path.join(flowDir, 'runs'));
  says(resolveRunDir(flowDir, 'run-1').red, `The "runs" folder of this job is a link that points outside the job's folder (${realpathSync(outside)}), so it was refused.`);
  const flow2 = path.join(base, 'job2');
  mkdirSync(path.join(flow2, 'runs'), { recursive: true });
  symlinkSync(outside, path.join(flow2, 'runs', 'run-9'));
  exactly(resolveRunDir(flow2, 'run-9').red, `The run id "run-9" is a link that points outside the runs folder (${realpathSync(outside)}), so it was refused.`);
  // the first rule of resolveRunDir is checkRunId's, said once
  exactly(resolveRunDir(flow2, 'a..b').red, 'The run id "a..b" must not contain "..".');
  // a run name that cannot be reserved: the runs folder is a file
  const flow3 = path.join(base, 'job3');
  mkdirSync(flow3, { recursive: true });
  writeFileSync(path.join(flow3, 'runs'), 'a file where the runs folder should be');
  like(claimRunId(flow3).red, /^A name for the new run could not be reserved( after \d+ tries|: .+)\.$|^The folder ".+" could not be found: .+\.$/);
});

rtest('item 8: a job that cannot be copied into the run, or does not match its signature, says so without file names', async () => {
  const w = mkRun('rj');
  const sig = JSON.parse(readFileSync(path.join(w.flowDir, 'signature.json'), 'utf8')).flow;
  // a job file that cannot be read
  const gone = tmp('rj-gone');
  mkdirSync(path.join(gone, 'job'), { recursive: true });
  like(writeRunJobCopy(gone, tmp('rj-run'), sig).red, /^The job could not be copied into this run: a job file could not be read \(.+\)\.$/);
  // already has its copy
  const run = tmp('rj-run2');
  assert.equal(writeRunJobCopy(w.flowDir, run, sig).ok, true);
  exactly(writeRunJobCopy(w.flowDir, run, sig).red, 'This run already has its own copy of the job (never overwritten).');
  // a signature that is not JSON; a job that does not match
  const bad = tmp('rj-bad');
  for (const f of ['prose.txt', 'declaration.json']) writeFileSync(path.join(bad, f), readFileSync(path.join(w.flowDir, f)));
  writeFileSync(path.join(bad, 'signature.json'), '{nope');
  exactly(writeRunJobCopy(bad, tmp('rj-run3'), sig).red, 'The job\'s signature is not valid JSON.');
  writeFileSync(path.join(bad, 'signature.json'), readFileSync(path.join(w.flowDir, 'signature.json')));
  writeFileSync(path.join(bad, 'prose.txt'), `${readFileSync(path.join(w.flowDir, 'prose.txt'), 'utf8')}\nextra`);
  like(writeRunJobCopy(bad, tmp('rj-run4'), sig).red, /^The job does not match its signature \(.+\)\.$/);
  // item 14 / unchanged third form
  exactly(writeRunJobCopy(w.flowDir, tmp('rj-run5'), 'another-hash').red, 'the job was replaced while this run was starting');
});

rtest('item 8: a signature that does not match the job text or plan reads in plain words (verifyFlow, the one owner)', () => {
  const w = mkRun('sg1');
  const read = (f) => readFileSync(path.join(w.flowDir, f), 'utf8');
  const signature = JSON.parse(read('signature.json'));
  const ra = verifyFlow({ proseText: `${read('prose.txt')}\nextra`, declarationText: read('declaration.json'), signature });
  assert.equal(ra.ok, false);
  says(ra.reds.join('\n'), 'The job text does not match what was signed.');
  const rb = verifyFlow({ proseText: read('prose.txt'), declarationText: JSON.stringify({ ...JSON.parse(read('declaration.json')), tampered: true }), signature });
  assert.equal(rb.ok, false);
  says(rb.reds.join('\n'), 'The job\'s plan does not match what was signed.');
  lacks(`${ra.reds.join('\n')}${rb.reds.join('\n')}`, 'signed hash');
});

rtest('item 8: signed values that cannot be saved or read say what is wrong in plain words', () => {
  const w = mkRun('rv');
  const dir = tmp('rv-run');
  const sig = JSON.parse(readFileSync(path.join(w.flowDir, 'signature.json'), 'utf8')).flow;
  const values = { capUsd: 0.25, destination: w.dest, askWaits: { 4: '30m' } };
  const rec = (version) => ({
    version, runId: 'run-1', flow: 'job2', flowSignatureHash: sig, values, hash: valuesHash({ flow: 'job2', flowSignatureHash: sig, runId: 'run-1', version, values }), signedBy: 'hamr', at: '2026-10-06T00:00:00Z',
  });
  exactly(writeRunValues(dir, { ...rec(1), hash: 'wrong' }).red, 'The values you signed do not match their record, so nothing was written.');
  assert.equal(writeRunValues(dir, rec(1)).ok, true);
  exactly(writeRunValues(dir, rec(1)).red, 'Signed values version 1 of this run already exist (never overwritten).');
  // read: not JSON, wrong shape, changed after signing
  writeFileSync(path.join(dir, 'signed-values-r1.json'), '{nope');
  like(pickRunValues(dir).red, /^The values signed for this run cannot be read \(not valid JSON — .+\)\.$/);
  writeFileSync(path.join(dir, 'signed-values-r1.json'), '{}');
  exactly(pickRunValues(dir).red, 'The values signed for this run cannot be read (not in the form of a signed values record).');
  writeFileSync(path.join(dir, 'signed-values-r1.json'), JSON.stringify({ ...rec(1), values: { ...values, capUsd: 9 } }));
  exactly(pickRunValues(dir).red, 'The values signed for this run were changed after you signed them.');
  // another job; a destination that does not fit; ask waits that do not name the asks
  const sigRead = readFlow({ root: w.root, name: 'job2', catalogue: CAT });
  const ok = (v) => ({ ok: true, version: 1, record: { ...rec(1), values: v, flow: 'job2', flowSignatureHash: sig } });
  exactly(applyRunValues(sigRead.arbiter, 'other', sig, ok(values)).red, 'The values signed for this run belong to another job or another signature of this job.');
  exactly(applyRunValues(sigRead.arbiter, 'job2', sig, ok({ ...values, destination: null })).red, 'The signed destination does not fit this job (it has no single send folder to change).');
  exactly(applyRunValues(sigRead.arbiter, 'job2', sig, ok({ ...values, askWaits: { 9: '30m' } })).red, 'The signed ask waits do not name this job\'s Asks.');
});

// ---------------------------------------------------------------------------
// item 6: the write step's refusals (sendViaPrimitive, the one writer) and a step whose earlier result cannot be read
// ---------------------------------------------------------------------------
rtest('item 6: the write refusals read plain sentences ending "so nothing was written."', async () => {
  const dest = tmp('wr');
  const artifact = { text: 'x' };
  const ctx = { root: path.dirname(dest), runDir: path.join(dest, 'run'), report: { runNo: 1, now: new Date(2026, 10, 18, 12), body: 'Answer: accepted' } };
  mkdirSync(ctx.runDir, { recursive: true });
  exactly((await sendViaPrimitive(`file:${dest}`, 'job', undefined, 'f'.repeat(64), ctx)).red, 'There is no result to write (it is missing, or reading it was refused), so nothing was written.');
  exactly((await sendViaPrimitive(`file:${dest}`, 'job', [1], 'f'.repeat(64), ctx)).red, 'The result to write is not an object (got [1]), so nothing was written.');
});

rtest('item 6: a step whose earlier result cannot be read ends `Step "<goal>": <the inner sentence>` (no `artifact "<id>" —` frame)', async () => {
  const w = mkRun('fr3');
  const base = stepFn();
  let goal = '';
  const modelStep = async (ctx, ...rest) => {
    if (ctx.goal.includes('job description markdown')) writeFileSync(path.join(w.runDir, 'artifacts', 'resume-text.json'), '{not json');
    if (ctx.goal.includes(STEP3)) goal = ctx.goal;
    return base(ctx, ...rest);
  };
  const r = await runFlow({ ...runArgs(w, modelStep), sources: w.sources });
  assert.equal(r.outcome, 'red');
  like(r.red, new RegExp(`^Step "${goal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') || '.+'}": The saved result "resume-text" of this run cannot be read: it is not valid JSON — .+\\.$`));
  lacks(r.red, 'artifact "');
});

// ---------------------------------------------------------------------------
// item 9: MCP, tickets, the schedule
// ---------------------------------------------------------------------------
rtest('item 9: the ticket look\'s login red reads the signed words (the same as the run\'s)', async () => {
  const dir = tmp('mcp');
  const calls = path.join(dir, 'calls.jsonl');
  const listFile = path.join(dir, 'list.json');
  const configPath = path.join(dir, 'mcp.json');
  writeFileSync(listFile, '[]');
  writeFileSync(configPath, JSON.stringify({ mcpServers: { github: { command: process.execPath, args: [path.join(HERE, 'fixtures', 'fake-mcp-server.mjs')], env: { FAKE_MCP_SERVER: '1', FAKE_CALLS: calls, FAKE_LIST: listFile, FAKE_REPLY: 'device' } } } }));
  const r = await lookTickets({
    listUrl: 'https://github.com/flutter/flutter/issues', mcp: { server: 'github', tool: 'list_issues' }, configPath, seen: new Set([1]), last: new Map(), watch: [], perPage: 10,
  });
  exactly(r.error, 'GitHub token unavailable — the server asked for a login (is pass locked?)');
});

rtest('item 9: the three MCP sentences are written once (src/ticket-mcp.js), not typed again in runner.js or trigger-tickets.js', () => {
  const read = (f) => readFileSync(path.join(HERE, '..', 'src', f), 'utf8');
  for (const f of ['runner.js', 'trigger-tickets.js']) {
    for (const frag of ['is not in ~/.mcp.json', 'did not start: ', 'does not offer ']) {
      if (read(f).includes(frag)) MISS.push(`\n  src/${f} still types "${frag}"`);
    }
  }
  for (const frag of ['is not in ~/.mcp.json', 'did not start: ', 'does not offer ']) if (!read('ticket-mcp.js').includes(frag)) MISS.push(`\n  src/ticket-mcp.js does not hold "${frag}"`);
});

rtest('item 9: a schedule record written twice reads `The schedule\'s record <id> was already written.`', () => {
  const f = path.join(tmp('led'), 'schedule-ledger.jsonl');
  assert.equal(appendTriggerLedger(f, { id: 'row-1' }, 's'), true);
  let msg = '';
  try { appendTriggerLedger(f, { id: 'row-1' }, 's', { throwIfWritten: true }); } catch (e) { msg = e.message; }
  exactly(msg, 'The schedule\'s record row-1 was already written.');
});

// ---------------------------------------------------------------------------
// item 10: the thrown reds a real input can trigger
// ---------------------------------------------------------------------------
rtest('item 10: an Ask that cannot be saved and a result saved twice read plain sentences', () => {
  assert.notEqual(process.getuid?.(), 0, 'chmod stops nothing as root');
  const runDir = tmp('th1');
  mkdirSync(path.join(runDir, 'asks'));
  chmodSync(path.join(runDir, 'asks'), 0o555);
  const r = writeAskArchive({
    runDir, askId: 'a1', question: 'q', askedAt: 'x', expiresAt: 'y', evidence: null,
  });
  chmodSync(path.join(runDir, 'asks'), 0o755);
  like(r.red, /^The Ask could not be saved: .+\.$/);
  lacks(r.red, 'writeAskArchive');
  const dir = tmp('th2');
  writeArtifact(dir, 'out', { text: 'x' });
  let msg = '';
  try { writeArtifact(dir, 'out', { text: 'y' }); } catch (e) { msg = e.message; }
  exactly(msg, 'The result "out" of this run was already saved, so it was not written again.');
});

// ---------------------------------------------------------------------------
// the sites a working run cannot be driven to from a test (a race, a second writer, a build that cannot reach them): the signed sentence is in the source and the old words are gone
// ---------------------------------------------------------------------------
const SRC = (f) => readFileSync(path.join(HERE, '..', 'src', f), 'utf8');
const ALL_SRC = () => readdirSync(path.join(HERE, '..', 'src')).filter((f) => f.endsWith('.js')).map(SRC).join('\n');
rtest('items 2-9: every sentence the tests above cannot drive is in src/ as signed, and its old words are gone from its file', () => {
  const all = ALL_SRC();
  const present = [
    'The model used all its rounds without giving a clean answer.', 'before it saved an answer.', 'with text and did not save its answer, ',
    'has no destination signed for it, so nothing was written.', 'has no earlier step to write out, so nothing was written.',
    'The accepted answer is not the whole job', 's text, so nothing was written.', 'Every name for today\'s report of', 'was written with 0 bytes.',
    'has more than one accepted answer', 'The report cannot read the saved sheet of this run:', 'so the whole job cannot be shown.',
    'The resume could not start: ', 'The ticket look could not save its result: ', 'holds no text data.', 'could not be set up for this run.',
    'The files this step may use could not be set up:', 'A file of this run is a link, so it was not read.', 'A file of this run is outside its folder, so it was not read.',
    'A file of this run could not be found: ', 'A file of this run could not be read: ', 'The input "', 'Please write a reason for the redo.',
  ];
  for (const frag of present) if (!all.includes(frag)) MISS.push(`\n  src/ has no "${frag}"`);
  const gone = [
    ['runner.js', 'send: no arbiter slot bound'], ['runner.js', 'refusing to send'], ['runner.js', 'redo: step "'], ['runner.js', 'struck-out: '],
    ['runner.js', 'close-casualty: '], ['runner.js', 'provider-red: '], ['runner.js', 'pricing-red: '], ['model-step.js', 'provider-red: '], ['model-step.js', 'wall-halt: '],
    ['model-step.js', 'pricing-red: '], ['model-step.js', 'exhausted rounds without'], ['model-step.js', 'a FINISHED round'], ['send.js', 'send: no content'], ['send.js', 'wrote 0 bytes'],
    ['panel/resume.js', 'spawn failed:'], ['panel/resume.js', 'the panel could not start the resume'], ['panel/scheduler.js', 'ticket look: its result could not be saved'],
    ['inside.js', 'is a symlink, refused'],
  ];
  // item 10 leaves src/runner.js's one unreachable `attempt-fallback: ... exhausted attempts` as it is
  if ((read2('runner.js').match(/attempt-fallback: /g) ?? []).length !== 1) MISS.push('\n  src/runner.js holds more than the one unreachable `attempt-fallback: ` line');
  for (const [f, frag] of gone) if (frag !== '' && read2(f).includes(frag)) MISS.push(`\n  src/${f} still holds "${frag}"`);
});
const read2 = (f) => readFileSync(path.join(HERE, '..', 'src', f), 'utf8');

// ---------------------------------------------------------------------------
// item 14: signed or plain, checked, unchanged (these pass before and after)
// ---------------------------------------------------------------------------
test('item 14: the signed "This flow will not run" sentence keeps its words, and a whole red is returned as it is', () => {
  const s = unbuildableSay(3, { sections: [] });
  assert.match(s, /^This flow will not run: step 3's section list is empty\./);
  assert.equal(canFlowRun({ ok: true, declaration: decl({ close: { class: 'green' } }) }).red.startsWith('This flow will not run: Line 3\'s check cannot cite cells any more.'), true);
});

test('item 14: a ticket red keeps `freeze: input "<id>": `, a page that did not say whether it loaded and an error page keep their signed words', async () => {
  const run = tmp('i14');
  const a = await freezeInputs(run, [{ id: 'p', path: 'https://example.test/x', ticket: { number: 1 } }], {});
  assert.equal(a.red, 'freeze: input "p": the job lists no MCP tools');
  const b = await freezeInputs(run, [{ id: 'p', path: 'https://example.test/x' }], { fetchPage: async () => ({ ok: false, error: 'https://example.test/x came back as an error page (HTTP 404), so there is nothing to read' }) });
  assert.equal(b.red, 'freeze: input "p": https://example.test/x came back as an error page (HTTP 404), so there is nothing to read');
});

test('item 14: the model step\'s refused-no-bill and stopped-by-you reds, the stop and redo words, and the closer\'s `<check> check failed (<kind>)` stay', async () => {
  const stopped = { ok: false, stopped: true, costUsd: 0, red: 'stopped by you' };
  assert.equal(stopped.red, 'stopped by you');
  // M21 am12 9d: these words moved into src/refusalwords.js (same words)
  const src = SRC('refusalwords.js');
  assert.ok(src.includes('refused, no bill returned'));
  assert.ok(src.includes("'stopped by you'"));
  assert.ok(SRC('refusalwords.js').includes('check failed ('), 'the closer\'s own words');
  assert.ok(src.includes('redo cap ') && src.includes('stopped by you before step'));
  assert.ok(src.includes('stopped at the ask of step'));
});

// ---------------------------------------------------------------------------
// what the step is told on its next try, and the stored Audit row
// ---------------------------------------------------------------------------
rtest('retry text: the red a try ends with (a close red, a happened red, a model red) is what the step is told next, with the same names, numbers and kinds', async () => {
  // a model red, from the real model step (a cut-off round): told on the next try
  const cut = { text: '', toolCalls: [], usage: { inputTokens: 100, outputTokens: 16000, reasoningTokens: 15000 }, stopReason: 'max_tokens', model: 'deepseek-flash' };
  const live = await runStep3('retry-model', (ctx, n) => (n === 1 ? liveStep(scriptedProvider(() => cut))(ctx, {}, { class: 'softgreen' }) : { ok: true, costUsd: 0.001, artifact: { text: GOOD3, done: true } }));
  exactly(live.told[1], 'The model\'s answer was cut off at the output limit before it saved an answer: 16000 output tokens, 15000 of them thinking; the limit was 16000.');
  assert.equal(live.told[0], null);
  // a happened red and a close red: the same sentences the run ends with, told on try 2 (tested above for every kind: produced nothing, empty text, extra keys)
  const happened = await runStep3('retry-happened', (_c, n) => (n === 1 ? { ok: true, costUsd: 0.001, artifact: { text: '', done: true } } : { ok: true, costUsd: 0.001, artifact: { text: GOOD3, done: true } }));
  exactly(happened.told[1], `Step "${happened.goal}" produced empty text.`);
  assert.equal(happened.result.outcome, 'paused');
  const closeRed = await runStep3('retry-close', (_c, n) => (n === 1 ? { ok: true, costUsd: 0.001, artifact: { text: GOOD3, extra: 1, done: true } } : { ok: true, costUsd: 0.001, artifact: { text: GOOD3, done: true } }));
  exactly(closeRed.told[1], 'The answer has key(s) "extra" besides "text"; the check reads "text" only, so put the whole answer in "text".');
});

test('stored Audit row: a row already written keeps its words byte for byte when a new run row is appended', async () => {
  const w = mkRun('audit-old');
  const old = { step: 'resume-summary', attempt: 1, class: 'softgreen', verdict: 'red', gap: 'happened: "Draft" produced empty text', usd: 0.001, spendComplete: true, wallMs: 1, model: null, modelMatch: null, strike: true, at: '2026-11-01T10:00:00.000Z', tokens: null, tools: null, refused: [] };
  mkdirSync(w.runDir, { recursive: true });
  const f = path.join(w.runDir, 'audit.jsonl');
  const before = `${JSON.stringify(old)}\n`;
  writeFileSync(f, before);
  appendAudit(w.runDir, { ...old, attempt: 2, gap: 'Step "Draft" produced empty text.' });
  const after = readFileSync(f, 'utf8');
  assert.ok(after.startsWith(before), 'every earlier byte is unchanged');
  assert.equal(readAudit(w.runDir)[0].gap, 'happened: "Draft" produced empty text');
});

rtest('item 6: a redo or rerun answered with no reason writes the plain sentence on its new Audit row', async () => {
  for (const decision of ['redo', 'rerun']) {
    const w = mkRun(`rn1-${decision}`);
    let n = 0;
    const askStep = async () => { n += 1; return n === 1 ? { decision, reason: '   ' } : { decision: 'accept' }; };
    await runFlow({ ...runArgs(w, stepFn(), { askStep }), sources: w.sources });
    const row = readAudit(w.runDir).find((r) => r.verdict === 'refused');
    exactly(row?.gap, `Please write a reason for the ${decision === 'redo' ? 'redo' : 'rerun'}.`);
  }
});

// hamr 2026-11-30 picked A: a red part's trailing period is dropped before a "; " join (the last part keeps its period)
rtest('joined reds: no ".;" in the softgreen red or in two signature reds joined (the last part keeps its period)', async () => {
  const r = await closeSoftgreen({ text: 'a\nb\nc' }, { linesPerInvoice: 2, mustCarry: ['a'] });
  exactly(r.red, 'The text has 3 non-empty line(s), not a multiple of the 2 lines per invoice; invoice block starting at line 3 is missing "a"');
  exactly(r.reds[0], 'The text has 3 non-empty line(s), not a multiple of the 2 lines per invoice.');
  const none = await closeSoftgreen({ text: '' }, { linesPerInvoice: 2, mustCarry: ['a'] });
  exactly(none.red, 'The text has no non-empty lines to check against the lines per invoice.');
  const w = mkRun('joinr');
  const read = (f) => readFileSync(path.join(w.flowDir, f), 'utf8');
  const v = verifyFlow({ proseText: `${read('prose.txt')}\nx`, declarationText: JSON.stringify({ t: 1 }), signature: JSON.parse(read('signature.json')) });
  exactly(joinReds(v.reds), 'The job text does not match what was signed; The job\'s plan does not match what was signed.');
});
