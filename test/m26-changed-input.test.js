// M26 and M26 am1 (docs/wiki/the-module-ladder.md): a changed input file shows at the Ask. Real runFlow / resumeRun / answerAsk, real bin/fwdloop show, fake modelStep, $0.
// Each test names the Done when / Must fail when line it holds. M26 am3: the person's surfaces say "NOTE: " in front (bold in the file); the record and the Audit keep the sentence alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  readFileSync, writeFileSync, unlinkSync, chmodSync, mkdirSync, utimesSync, readdirSync, rmSync,
} from 'node:fs';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { writeFlow } from '../src/flow.js';
import { loadCatalogue } from '../src/catalogue.js';
import { runFlow, resumeRun, makeParkingAskStep, readAsk, auditSpend } from '../src/runner.js';
import { answerAsk } from '../src/ask.js';
import { sendViaPrimitive } from '../src/send.js';
import { readAudit } from '../src/books.js';
import { runRecordTime, writeRunStart } from '../src/runfile.js';
import { shortStamp } from '../src/summary-words.js';
import { changedInputLines, inputStates } from '../src/changedinput.js';
import { getRunAsks, getRunAudit, getRunResult, getRunDetail, groupStateText } from '../src/panel/data.js';
import { sandboxSend, SEND_DIR } from './send-sandbox.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const CATALOGUE = loadCatalogue().primitives;
const GOOD = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';
const tmp = () => mkdtempSync(path.join(tmpdir(), 'fwdloop-m26-'));
const clean = () => { for (const f of readdirSync(SEND_DIR)) rmSync(path.join(SEND_DIR, f), { force: true }); };

const changed = (name, at) => `The file ${name} changed since this run started. These results are from the copy taken at ${at}.`;
const gone = (name, p, at) => `The file ${name} is no longer at ${p}. These results are from the copy taken at ${at}.`;
const unchecked = (name) => `The file ${name} could not be checked for changes.`;
const note = (line) => `NOTE: ${line}`; // am3 items 1 and 3
const bold = (line) => `**NOTE: ${line}**`; // am3 item 2

/** job2 parked at its Ask, with real input files. `two`: a second signed Ask after the first. `same`: both are named aging.csv, in folders a and b (am4). */
async function park({ two = false, same = false } = {}) {
  clean();
  const root = tmp();
  const src = tmp();
  let prose = sandboxSend(fixture('job2-with-sources.signed.txt'));
  const declaration = JSON.parse(fixture('job2.m1.declaration.json'));
  if (two) {
    prose = prose.replace('5. and once I accept, write it out.', '5. ask: one more look before it goes,\n6. and once I accept, write it out.').replace('send at line 5', 'send at line 6');
    const send = declaration.steps.pop();
    declaration.steps.push({ goal: 'one more look', primitives: [], reads: ['resume-summary-approved'], emits: 'resume-summary-approved-2', fromLine: 5, close: { class: 'hitl' } });
    declaration.steps.push({ ...send, fromLine: 6, reads: ['resume-summary', 'resume-summary-approved-2'] });
    declaration.guardrailClasses = { 3: 'softgreen', 4: 'hitl' };
  }
  const w = writeFlow({ root, name: 'job2', proseText: prose, declaration, signedBy: 'hamr', signedAt: '2026-09-25T12:00:00Z', catalogue: CATALOGUE });
  assert.equal(w.ok, true, JSON.stringify(w.reds));
  const files = same ? { resume: path.join(src, 'a', 'aging.csv'), jd: path.join(src, 'b', 'aging.csv') } : { resume: path.join(src, 'resume.docx'), jd: path.join(src, 'jd.md') };
  if (same) for (const f of Object.values(files)) mkdirSync(path.dirname(f));
  writeFileSync(files.resume, 'Resume text goes here.');
  writeFileSync(files.jd, 'JD text goes here.');
  const calls = [];
  const modelStep = async (ctx) => {
    calls.push(ctx.goal);
    const text = ctx.goal.includes('resume .docx') ? 'resume text' : ctx.goal.includes('job description markdown') ? 'jd text' : GOOD;
    return { ok: true, costUsd: 0.001, artifact: { text, done: true } };
  };
  const args = {
    root, name: 'job2', runId: 'run-1', catalogue: CATALOGUE, modelStep, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01',
  };
  const p = await runFlow({ ...args, askStep: makeParkingAskStep(), sources: [{ id: 'resume', path: files.resume }, { id: 'jd', path: files.jd }] });
  assert.equal(p.outcome, 'paused', p.red);
  return {
    root, src, files, args, calls, runDir: p.runDir, askId: p.askId, spent: p.spentUsd, at: shortStamp(runRecordTime(p.runDir)),
  };
}

/** the sentences the Ask tab's data carries, per ask in run order (am2: only the waiting one has any) */
const askSentences = (w) => getRunAsks(q(w)).asks.map((a) => a.changed ?? []);
/** how often code opened one of the run's live input files while `fn` ran */
function looksDuring(w, fn) {
  const real = fs.openSync;
  const live = new Set(Object.values(w.files));
  let n = 0;
  fs.openSync = (p, ...rest) => { if (live.has(p)) n += 1; return real(p, ...rest); };
  syncBuiltinESMExports();
  try { fn(); } finally { fs.openSync = real; syncBuiltinESMExports(); }
  return n;
}
const q = (w) => ({ root: w.root, flow: 'job2', runId: 'run-1', catalogue: CATALOGUE });
const rowsOf = (w) => readAudit(w.runDir).filter((r) => r.verdict === 'input-changed');
const reportFiles = () => readdirSync(SEND_DIR).filter((f) => f.endsWith('.md'));
const reportText = () => { const f = reportFiles(); assert.equal(f.length, 1, f.join()); return readFileSync(path.join(SEND_DIR, f[0]), 'utf8'); };
const showOut = (w, askId = w.askId) => {
  const r = spawnSync(process.execPath, [BIN, 'show', askId, '--root', w.root], { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
};
async function accept(w) {
  assert.equal(answerAsk({ runDir: w.runDir, askId: readAsk(w.runDir).askId, decision: 'accept' }).ok, true);
  return resumeRun(w.args);
}

test('untouched (Must fail when: an untouched file shows a sentence): no key anywhere, no row, the report is the old shape', async () => {
  const w = await park();
  utimesSync(w.files.resume, new Date('2019-01-01'), new Date('2019-01-01')); // same bytes, another time: not a change
  assert.deepEqual(changedInputLines(w.runDir), []);
  const asks = getRunAsks(q(w));
  assert.equal(asks.asks.some((a) => 'changed' in a), false);
  assert.equal('changed' in getRunResult(q(w)).door, false);
  assert.doesNotMatch(showOut(w), /since this run started|could not be checked|no longer at|NOTE/);
  const done = await accept(w);
  assert.equal(done.outcome, 'complete', done.red);
  assert.deepEqual(rowsOf(w), []);
  assert.deepEqual(readAudit(w.runDir).map((r) => r.verdict), ['hitl', 'hitl', 'green', 'paused', 'green', 'green']);
  assert.equal('changed' in getRunResult(q(w)), false);
  assert.match(reportText(), /^# job2 — run-1\nPassed · \d{1,2} [A-Z][a-z]{2} \d{4}\n\n## 3\./);
  assert.doesNotMatch(reportText(), /NOTE/);
});

test('Done when: edited while parked: the sentence at every surface; Accept writes the result, one grey $0 row and the line under Passed; the rest of the file is letter for letter', async () => {
  const plain = await park();
  assert.equal((await accept(plain)).outcome, 'complete');
  const before = reportText();

  const w = await park();
  writeFileSync(w.files.resume, 'EDITED WHILE PARKED');
  const line = changed('resume.docx', w.at);
  assert.match(w.at, /^\d\d\/\d\d \d\d:\d\d$/);
  assert.deepEqual(askSentences(w), [[note(line)]]);
  assert.deepEqual(getRunResult(q(w)).door.changed, [note(line)]);
  const out = showOut(w);
  assert.ok(out.includes(`\n${note(line)}\n`), out);
  assert.ok(out.indexOf(line) < out.indexOf('--- artifact under review ---'));

  const n = w.calls.length;
  const done = await accept(w);
  assert.equal(done.outcome, 'complete', done.red);
  assert.equal(w.calls.length, n, 'nothing reruns');
  assert.equal(done.spentUsd, w.spent, 'nothing is spent');
  assert.equal(auditSpend(w.runDir).total, w.spent);
  const rows = rowsOf(w);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].gap, line);
  assert.equal(rows[0].usd, 0);

  const file = reportText();
  const lines = file.split('\n');
  assert.match(lines[1], /^Passed · /);
  assert.equal(lines[2], bold(line), 'right under the Passed line, bold');
  assert.equal([...lines.slice(0, 2), ...lines.slice(3)].join('\n'), before, 'every other byte is the untouched run\'s');
  assert.ok(!file.includes('EDITED'), 'the frozen copy is what was accepted');
  assert.deepEqual(getRunResult(q(w)).changed, [note(line)]);

  const audit = getRunAudit({ ...q(w), home: process.env.HOME });
  const row = audit.rows.find((r) => r.verdict === 'input-changed');
  assert.deepEqual([row.sign, row.word, row.tone, row.gap, row.usd, row.blocked], [null, line, 'grey', '', 0, false], 'the page gets the sentence once, as the word');
  assert.equal(rows[0].gap, line, 'the record on disk keeps it');
  assert.doesNotMatch(JSON.stringify(audit), /NOTE/, 'am3 item 4: the Audit row stays the sentence alone');
  assert.doesNotMatch(readFileSync(path.join(w.runDir, 'audit.jsonl'), 'utf8'), /NOTE/);
  const group = audit.groups.find((g) => g.rows.some((r) => r.verdict === 'input-changed'));
  assert.equal(group.state, 'done', 'the step still reads done');
  assert.equal(group.tryCount, 1, 'the sentence is not a try');
  assert.deepEqual(group.tryMarks, ['✓']);
  if (group.fold) assert.equal(group.fold.rows.filter((r) => r.decision === line).length, 1, 'the folded step draws the sentence too');
  assert.ok(getRunDetail(q(w)));
  assert.equal(groupStateText([row]), line, 'a drawn group that ends on this row still says the sentence');
});

test('gone: the sentence names the path; Accept still writes the frozen results; row and line carry it', async () => {
  const w = await park();
  unlinkSync(w.files.resume);
  const line = gone('resume.docx', w.files.resume, w.at);
  assert.deepEqual(askSentences(w), [[note(line)]]);
  const done = await accept(w);
  assert.equal(done.outcome, 'complete', done.red);
  assert.deepEqual(rowsOf(w).map((r) => r.gap), [line]);
  assert.equal(reportText().split('\n')[2], bold(line));
});

const UNREADABLE = {
  'no permission': (p) => chmodSync(p, 0o000),
  'a directory': (p) => { unlinkSync(p); mkdirSync(p); },
  'a named pipe': (p) => { unlinkSync(p); assert.equal(spawnSync('mkfifo', [p], { timeout: 5000 }).status, 0); },
  'a link to a device': (p) => { unlinkSync(p); assert.equal(spawnSync('ln', ['-s', '/dev/zero', p], { timeout: 5000 }).status, 0); },
};
for (const [name, spoil] of Object.entries(UNREADABLE)) {
  test(`unreadable (Must fail when: it reads as unchanged): ${name}; it does not block`, { timeout: 20000, skip: name === 'no permission' && process.getuid?.() === 0 && 'root reads anything' }, async () => {
    const w = await park();
    spoil(w.files.resume);
    assert.deepEqual(changedInputLines(w.runDir), [unchecked('resume.docx')]);
    assert.equal(inputStates(w.runDir)[0].state, 'unreadable');
    const done = await accept(w);
    assert.equal(done.outcome, 'complete', done.red);
    assert.deepEqual(rowsOf(w).map((r) => r.gap), [unchecked('resume.docx')]);
    assert.equal(reportText().split('\n')[2], bold(unchecked('resume.docx')));
  });
}

test('am1 item 5: two files give two sentences, two rows, two lines, in the inputs\' order', async () => {
  const w = await park();
  writeFileSync(w.files.resume, 'new resume');
  unlinkSync(w.files.jd);
  const lines = [changed('resume.docx', w.at), gone('jd.md', w.files.jd, w.at)];
  assert.deepEqual(askSentences(w), [lines.map(note)]);
  assert.equal((await accept(w)).outcome, 'complete');
  assert.deepEqual(rowsOf(w).map((r) => r.gap), lines);
  assert.deepEqual(reportText().split('\n').slice(2, 4), lines.map(bold));
  assert.deepEqual(getRunResult(q(w)).changed, lines.map(note));
});

test('a second accept of the same ask and a second resume write no second row', async () => {
  const w = await park();
  writeFileSync(w.files.resume, 'new resume');
  assert.equal(answerAsk({ runDir: w.runDir, askId: w.askId, decision: 'accept' }).ok, true);
  assert.equal(answerAsk({ runDir: w.runDir, askId: w.askId, decision: 'accept' }).ok, false);
  assert.equal((await resumeRun(w.args)).outcome, 'complete');
  await resumeRun(w.args);
  assert.equal(rowsOf(w).length, 1);
});

test('am2 item 2: two Asks accepted after one change: two Audit rows, the line once in the file and on the Result tab; only the waiting Ask shows it', async () => {
  const w = await park({ two: true });
  writeFileSync(w.files.resume, 'new resume');
  const line = changed('resume.docx', w.at);
  const second = await accept(w);
  assert.equal(second.outcome, 'paused', second.red);
  assert.equal(rowsOf(w).length, 1);
  assert.deepEqual(askSentences(w), [[], [note(line)]], 'the answered Ask shows none, the waiting one does');
  assert.deepEqual(getRunResult(q(w)).door.changed, [note(line)]);
  const done = await accept(w);
  assert.equal(done.outcome, 'complete', done.red);
  assert.deepEqual(rowsOf(w).map((r) => r.gap), [line, line]);
  const file = reportText().split('\n');
  assert.equal(file[2], bold(line));
  assert.equal(file.filter((l) => l.includes(line)).length, 1, 'once in the written file');
  assert.deepEqual(getRunResult(q(w)).changed, [note(line)]);
});

test('am2 item 2: two different sentences are both kept, in order', async () => {
  const w = await park({ two: true });
  writeFileSync(w.files.resume, 'new resume');
  assert.equal((await accept(w)).outcome, 'paused');
  unlinkSync(w.files.resume);
  assert.equal((await accept(w)).outcome, 'complete');
  const lines = [changed('resume.docx', w.at), gone('resume.docx', w.files.resume, w.at)];
  assert.deepEqual(rowsOf(w).map((r) => r.gap), lines);
  assert.deepEqual(reportText().split('\n').slice(2, 4), lines.map(bold));
  assert.deepEqual(getRunResult(q(w)).changed, lines.map(note));
});

test('am2 item 1 (Done when): a finished run whose input is edited later shows no sentence on its Ask, and no file is opened', async () => {
  const w = await park();
  assert.ok(looksDuring(w, () => getRunAsks(q(w))) > 0, 'the spy sees the look while the Ask waits');
  assert.equal((await accept(w)).outcome, 'complete');
  writeFileSync(w.files.resume, 'edited after the run ended');
  let asks;
  let result;
  assert.equal(looksDuring(w, () => { asks = getRunAsks(q(w)); result = getRunResult(q(w)); }), 0, 'no look at all');
  assert.deepEqual(asks.asks.map((a) => a.changed ?? []), [[]]);
  assert.equal(result.changed, undefined);
  assert.doesNotMatch(showOut(w), /since this run started/);
});

test('am2 item 1: an answer saved and not yet resumed: no sentence, no look', async () => {
  const w = await park();
  writeFileSync(w.files.resume, 'new resume');
  assert.equal(answerAsk({ runDir: w.runDir, askId: w.askId, decision: 'accept' }).ok, true);
  assert.equal(looksDuring(w, () => { assert.deepEqual(askSentences(w), [[]]); getRunResult(q(w)); }), 0);
  assert.doesNotMatch(showOut(w), /since this run started/);
});

test('am2 item 1: an expired Ask (no Accept to give) shows no sentence and takes no look', async () => {
  const w = await park();
  writeFileSync(w.files.resume, 'new resume');
  for (const f of ['ask.json', path.join('asks', `${w.askId}.json`)]) {
    const p = path.join(w.runDir, f);
    writeFileSync(p, JSON.stringify({ ...JSON.parse(readFileSync(p, 'utf8')), expiresAt: '2020-01-01T00:00:00Z' }));
  }
  assert.equal(looksDuring(w, () => { assert.deepEqual(askSentences(w), [[]]); getRunResult(q(w)); }), 0);
  assert.doesNotMatch(showOut(w), /since this run started/);
});

test('the stop before the write (no signed Ask): the sentence shows there, and its Accept writes the row and the line', async () => {
  clean();
  const root = tmp(); const src = tmp();
  const step = (goal, fromLine, emits, reads, primitives) => ({ goal, primitives, reads, emits, fromLine, close: { class: 'hitl' } });
  const prose = `1. Write the note\n2. Write it out\n\nArbiter guardrails (belong to no line; human-signed, tighten-only):\nguardrail: cap $1 per run\nguardrail: send at line 2 to file:${SEND_DIR}\n`;
  const w = writeFlow({ root, name: 'job2', proseText: prose, declaration: { guardrailClasses: {}, unjudgeable: {}, refused: [], inputFacts: {}, steps: [step('Write the note', 1, 'n1', [], ['read']), step('Write it out', 2, 'out', ['n1'], ['write'])] }, signedBy: 'hamr', signedAt: '2026-11-20T10:00:00Z', catalogue: CATALOGUE });
  assert.equal(w.ok, true, JSON.stringify(w.reds));
  const file = path.join(src, 'aging.csv');
  writeFileSync(file, 'a,b\n1,2\n');
  const args = {
    root, name: 'job2', runId: 'run-1', catalogue: CATALOGUE, modelStep: async () => ({ ok: true, costUsd: 0.001, artifact: { text: 'NOTE', done: true } }), sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-11-20',
  };
  const p = await runFlow({ ...args, askStep: makeParkingAskStep(), sources: [{ id: 'note', path: file }] });
  assert.equal(p.outcome, 'paused', p.red);
  assert.equal(readAsk(p.runDir).kind, 'action-stop');
  writeFileSync(file, 'a,b\n1,3\n');
  const run = { root, runDir: p.runDir };
  const line = changed('aging.csv', shortStamp(runRecordTime(p.runDir)));
  assert.deepEqual(askSentences(run), [[note(line)]]);
  assert.ok(showOut(run, p.askId).includes(`\n${note(line)}\n`));
  assert.equal(answerAsk({ runDir: p.runDir, askId: p.askId, decision: 'accept' }).ok, true);
  const done = await resumeRun(args);
  assert.equal(done.outcome, 'complete', done.red);
  assert.deepEqual(rowsOf(run).map((r) => r.gap), [line]);
  assert.equal(reportText().split('\n')[2], bold(line));
});

// M26 am4: two file inputs with the same name are told apart by their full paths
const both = (w) => [w.files.resume, w.files.jd];
/** the two sentences at every surface: the Ask tab's data and `show`, then after the Accept two Audit rows, two lines in the file and on the Result tab */
async function twoEverywhere(w, lines) {
  assert.deepEqual(changedInputLines(w.runDir), lines);
  assert.deepEqual(askSentences(w), [lines.map(note)]);
  assert.deepEqual(getRunResult(q(w)).door.changed, lines.map(note));
  const out = showOut(w);
  for (const l of lines) assert.ok(out.includes(`\n${note(l)}\n`), out);
  const done = await accept(w);
  assert.equal(done.outcome, 'complete', done.red);
  assert.deepEqual(rowsOf(w).map((r) => r.gap), lines);
  assert.deepEqual(reportText().split('\n').slice(2, 4), lines.map(bold));
  assert.deepEqual(getRunResult(q(w)).changed, lines.map(note));
}

test('am4 item 1 and 3 (Must fail when: two changed files give one line): same name, both changed: each sentence shows its full path', async () => {
  const w = await park({ same: true });
  for (const f of both(w)) writeFileSync(f, 'EDITED WHILE PARKED');
  await twoEverywhere(w, both(w).map((f) => changed(f, w.at)));
});

test('am4 item 1: same name, only one changed: one sentence, with that file\'s path', async () => {
  const w = await park({ same: true });
  writeFileSync(w.files.jd, 'EDITED WHILE PARKED');
  const line = changed(w.files.jd, w.at);
  assert.deepEqual(askSentences(w), [[note(line)]]);
  assert.equal((await accept(w)).outcome, 'complete');
  assert.deepEqual(rowsOf(w).map((r) => r.gap), [line]);
  assert.equal(reportText().split('\n')[2], bold(line));
  assert.deepEqual(getRunResult(q(w)).changed, [note(line)]);
});

test('am4 item 1: same name, both unreadable: each \'could not be checked\' sentence shows its full path', async () => {
  const w = await park({ same: true });
  for (const f of both(w)) { unlinkSync(f); mkdirSync(f); }
  await twoEverywhere(w, both(w).map(unchecked));
});

test('am4 item 2: same name, both gone: the \'is no longer at\' sentence is unchanged', async () => {
  const w = await park({ same: true });
  for (const f of both(w)) unlinkSync(f);
  await twoEverywhere(w, both(w).map((f) => gone('aging.csv', f, w.at)));
});

test('am4 item 4 (Must fail when: different names show a path in the changed sentence)', async () => {
  const w = await park();
  for (const f of both(w)) writeFileSync(f, 'EDITED WHILE PARKED');
  const lines = [changed('resume.docx', w.at), changed('jd.md', w.at)];
  assert.deepEqual(changedInputLines(w.runDir), lines);
  for (const l of lines) assert.equal(l.includes(w.src), false, l);
});

test('am4 item 3 (Must fail when: the same line is in the written file twice): same name, two Accepts: each line once', async () => {
  const w = await park({ two: true, same: true });
  for (const f of both(w)) writeFileSync(f, 'EDITED WHILE PARKED');
  const lines = both(w).map((f) => changed(f, w.at));
  assert.equal((await accept(w)).outcome, 'paused');
  assert.deepEqual(askSentences(w), [[], lines.map(note)]);
  assert.equal((await accept(w)).outcome, 'complete');
  assert.deepEqual(rowsOf(w).map((r) => r.gap), [...lines, ...lines]);
  const file = reportText().split('\n');
  assert.deepEqual(file.slice(2, 4), lines.map(bold));
  for (const l of lines) assert.equal(file.filter((x) => x.includes(l)).length, 1, l);
  assert.deepEqual(getRunResult(q(w)).changed, lines.map(note));
});

test('web pages and MCP inputs are not re-read; a run with no inputs record names no file', () => {
  const dir = tmp();
  assert.deepEqual(changedInputLines(dir), []);
  writeRunStart(dir, {
    model: null, thinking: false, inputs: [
      { id: 'page', source: 'https://example.invalid/page', frozen: 'x', sha256: 'none', bytes: 1 },
      { id: 'tk', source: 'https://example.invalid/issues', frozen: 'y', sha256: 'none', bytes: 1, mcp: {}, ticket: { number: 7 } },
    ],
  });
  assert.deepEqual(inputStates(dir), []);
});
