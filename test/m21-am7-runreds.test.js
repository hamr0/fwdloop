// M21 am7 (signed 2026-11-30): a run's red, stop and ending reasons (am1 batch 3). Each am7 item 1-10 sentence has one assertion on its exact signed "after" text,
// through the real owner or door the batch file names (.claude/scratch/m21-scan/am1-batch3-runreds.md); the item 14 sentences are asserted unchanged; the retry text the
// step is told (a close red, a happened red, a model red) keeps its names, numbers and kinds; a stored Audit row is byte-identical; two guards (item 1 `whole` flag, item 7 no
// word-stripping). Written red on purpose (F294): every changing row and both guards must FAIL on the code as it stood before the build and pass on the build.
// $0: no provider (scripted answers); every scratch folder is a tracked mkdtemp.
// Must fail when: a row passes on the old code (it does not test the change); an item 14 sentence changes; a fact is lost; a stored Audit row changes; an outcome code changes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  chmodSync, mkdirSync, readFileSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { loadCatalogue } from '../src/catalogue.js';
import { writeFlow } from '../src/flow.js';
import { runFlow, freezeInputs } from '../src/runner.js';
import { freezeAndRecord } from './freeze-fixture.mjs';
import { makeDocx } from './fixtures/docx-make.mjs';
import { readRunSource } from '../src/cited-source.js';
import { readRunSheets, closeSheet } from '../src/sheetrun.js';
import { closeCited } from '../src/closers.js';
import { DOCX_MAX_UNCOMPRESSED_BYTES } from '../src/docx.js';
import { sendViaPrimitive } from '../src/send.js';
import { canFlowRun, willNotRunSay, unbuildableSay } from '../src/canrun.js';
import { resolvePrimitives } from '../src/primitives.js';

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
  says(readRunSource(bad('{}'), 'x').red, 'This run\'s record of its inputs cannot be read: it has no inputs.');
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
