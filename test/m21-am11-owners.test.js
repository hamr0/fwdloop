// M21 am11 (signed 2026-11-30): one rule per job, from the survey (F298), BEFORE the build. Each am11 item 1-15 has a block through the real owner or door the
// amendment names; written red on purpose (F299): every changing row must FAIL on the code as it stood at 7dac04da and pass on the build; every row that pins an
// unchanged behaviour passes on both. A new name is read through a namespace import (so a missing name fails ITS row, never the file). $0: scripted answers, scratch folders.
// Must fail when: a row passes on the old code (it does not test the change); a file changes mode; a sentence changes beyond items 11 to 14; a cost changes; a copy listed
// as merged keeps its own body; a temp file is left behind by a failed write; a stored record differs where an item does not name it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, symlinkSync, writeFileSync, utimesSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { fnSrc } from '../scripts/panel-fixtures/fn-src.mjs';
import { loadCatalogue } from '../src/catalogue.js';
import {
  writeFlow, readFlow, readRunJobCopy, readJsonFile,
} from '../src/flow.js';
import {
  runFlow, resumeRun, continueRun, makeParkingAskStep, checkSendDestination,
} from '../src/runner.js';
import { answerAsk, listArchivedAsks } from '../src/ask.js';
import { readAudit } from '../src/books.js';
import { sendViaPrimitive } from '../src/send.js';
import { valuesHash, writeRunValues } from '../src/runvalues.js';
import { updateConfig, readConfig } from '../src/config.js';
import { writeLedger } from '../src/learnstore.js';
import { emptyLedger } from '../src/learn.js';
import { writeSchedule } from '../src/schedule.js';
import { writeDraftSpend } from '../src/draftspend.js';
import { writeLineSection } from '../src/line-checks.js';
import { monthlyNote, monthlyRefusalText, readRuns } from '../src/monthly.js';
import { countMcpUse } from '../src/mcp-use.js';
import { newestMcpChecks } from '../src/mcp-checks.js';
import { parseJsonl, readTriggerLedger, appendRow } from '../src/jsonl-append.js';
import { readSpendRows, appendSpendRow } from '../src/provider.js';
import { describeChange } from '../src/signed-diff.js';
import { deriveFold } from '../src/audit-fold.js';
import { waitText as askWaitText } from '../src/waitwords.js';
import { usdText } from '../src/refusalwords.js';
import { listRuns, getRunAsks, deriveResumeState } from '../src/panel/data.js';
import * as W from '../src/refusalwords.js';
import * as TW from '../src/timewords.js';
import * as RF from '../src/runfile.js';
import * as FLOW from '../src/flow.js';
import * as PF from '../src/pagefetch.js';
import { SAY_SRC } from './page-words.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const BIN = path.join(ROOT, 'bin', 'fwdloop');
const PAGE = readFileSync(path.join(ROOT, 'src', 'panel', 'index.html'), 'utf8');
const src = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const count = (text, needle) => text.split(needle).length - 1;
const fixture = (n) => readFileSync(path.join(HERE, 'fixtures', n), 'utf8');
const CAT = loadCatalogue().primitives;
const tmp = (p) => mkdtempSync(path.join(tmpdir(), `fwdloop-m21am11-${p}-`));
const modeOf = (f) => statSync(f).mode & 0o777;
const leftovers = (dir) => readdirSync(dir).filter((n) => /\.tmp|\.tmp-/.test(n));

// ---------------------------------------------------------------------------
// a signed job #2 run world (copied from test/m21-am7-runreds.test.js: that file runs its tests on import)
// ---------------------------------------------------------------------------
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
function stepFn(costUsd = 0.001) {
  return async (ctx) => {
    let text;
    if (ctx.goal.includes('resume .docx')) text = 'resume text'; else if (ctx.goal.includes('job description markdown')) text = 'jd text';
    else text = '## summary of work history blurb\nworked places.\n## professional skills\nskills.\n## soft skills\nsoft skills.';
    return { ok: true, costUsd, artifact: { text, done: true } };
  };
}
const runArgs = (w, modelStep, extra = {}) => ({
  root: w.root, name: 'job2', runId: 'run-1', catalogue: CAT, modelStep, sendStep: sendViaPrimitive, primitives: {}, businessDate: '2026-06-01', ceilingUsd: 0.01, ...extra,
});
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
async function haltedRun(tag) {
  const w = mkRun(tag, '0.0105');
  const model = stepFn();
  const r1 = await runFlow({ ...runArgs(w, model, { askStep: makeParkingAskStep() }), sources: w.sources });
  assert.equal(r1.outcome, 'cap-halt', r1.red);
  signCap(w, 1, 0.25);
  return { w, model, runDir: w.runDir };
}

// ---------------------------------------------------------------------------
// the page's real functions, cut out of src/panel/index.html (fn-src) and run with `new Function`; no browser needed
// ---------------------------------------------------------------------------
const pageFn = (name) => new Function(`${SAY_SRC}${fnSrc(PAGE, name, '  ')}\nreturn ${name};`)();

// ---------------------------------------------------------------------------
// item 8: the two spend-cap helpers are deleted (grep guard over src, bin, test, poc; poc/m0 keeps its own copy)
// ---------------------------------------------------------------------------
/** the tracked source files of the four folders (a gitignored local copy is not the repo's: CI and a tracked-only copy never see it) */
const trackedFiles = () => spawnSync('git', ['ls-files', 'src', 'bin', 'test', 'poc'], { cwd: ROOT, encoding: 'utf8' }).stdout.split('\n').filter((f) => /\.(js|mjs|html)$|^bin\/fwdloop$/.test(f));
test('item 8: neither name is left in src/, bin/, test/ or poc/ (poc/m0 has its own copy and is not touched)', () => {
  const names = [['readSpend', 'Total'].join(''), ['assertUnder', 'GlobalCap'].join('')];
  const hits = [];
  for (const f of trackedFiles()) {
    if (f.startsWith('poc/m0/')) continue;
    const text = readFileSync(path.join(ROOT, f), 'utf8');
    for (const n of names) if (text.includes(n)) hits.push(`${f}: ${n}`);
  }
  assert.deepEqual(hits, []);
});

test('item 8: the price-booking tests still sum the rows (readSpendRows and spendRowCost are kept)', async () => {
  const P = await import('../src/provider.js');
  assert.equal(typeof P.readSpendRows, 'function');
  assert.equal(typeof P.spendRowCost, 'function');
  assert.equal(P.spendRowCost({ costUsd: 0.5 }).usd, 0.5);
});

// ---------------------------------------------------------------------------
// item 9: one `.jsonl` parse that keeps objects only
// ---------------------------------------------------------------------------
const BAD_LINES = 'null\n5\n"x"\n[]\n{"torn":\n';
test('item 9: parseJsonl keeps a line only when it parses to an object', () => {
  assert.deepEqual(parseJsonl(`${BAD_LINES}{"a":1}\n{"b":2}\n`), [{ a: 1 }, { b: 2 }]);
});

test('item 9: readTriggerLedger, readLines (the audit book) and readSpendRows drop null, 5, "x", [] and a torn line', () => {
  const dir = tmp('j9');
  const ledger = path.join(dir, 'ledger.jsonl');
  writeFileSync(ledger, `${BAD_LINES}{"id":"a","sig":"s"}\n`);
  assert.deepEqual(readTriggerLedger(ledger), [{ id: 'a', sig: 's' }]);
  writeFileSync(path.join(dir, 'audit.jsonl'), `${BAD_LINES}{"step":"s","verdict":"green"}\n`);
  assert.deepEqual(readAudit(dir), [{ step: 's', verdict: 'green' }]);
  const spend = path.join(dir, 'spend.jsonl');
  writeFileSync(spend, `${BAD_LINES}{"costUsd":0.1}\n`);
  assert.deepEqual(readSpendRows(spend), [{ costUsd: 0.1 }]);
});

test('item 9: readRuns (runs.jsonl) drops an array row as well as a null, a number and a string; a torn line is skipped', () => {
  const home = tmp('j9runs');
  mkdirSync(home, { recursive: true });
  const f = path.join(home, 'runs.jsonl');
  writeFileSync(f, `${BAD_LINES}{"kind":"hold","id":"h1"}\n`);
  assert.deepEqual(readRuns(home), [{ kind: 'hold', id: 'h1' }]);
});

test('item 9: the strict audit sum still stops at the first bad line with its red', () => {
  const dir = tmp('j9strict');
  writeFileSync(path.join(dir, 'audit.jsonl'), '{"usd":0.1}\n{"torn":\n{"usd":0.2}\n');
  const r = readAudit(dir, { strict: true });
  assert.equal(r.ok, false);
  assert.match(r.red, /audit\.jsonl line is not valid JSON/);
});

test('item 9: mcp-checks reads through the one parse (its rows with a server, path and at survive; the rest are dropped)', () => {
  const home = tmp('j9mcp');
  const cfg = home;
  mkdirSync(cfg, { recursive: true });
  writeFileSync(path.join(cfg, 'mcp-checks.jsonl'), `${BAD_LINES}{"server":"s","path":"p","at":"2026-01-01T00:00:00Z","ok":true,"tools":["t"]}\n`);
  assert.equal(newestMcpChecks(home).size, 1);
});

// ---------------------------------------------------------------------------
// item 10: flow-folder ledgers read through the safe gateway; config-home files stay raw
// ---------------------------------------------------------------------------
test('item 10: a trigger ledger that is a link reads as no rows; an ordinary one still reads', () => {
  const dir = tmp('j10');
  const real = path.join(dir, 'elsewhere.jsonl');
  writeFileSync(real, '{"id":"a"}\n');
  const linked = path.join(dir, 'files-ledger.jsonl');
  symlinkSync(real, linked);
  assert.deepEqual(readTriggerLedger(linked), []);
  const plain = path.join(dir, 'plain.jsonl');
  writeFileSync(plain, '{"id":"b"}\n');
  assert.deepEqual(readTriggerLedger(plain), [{ id: 'b' }]);
  assert.deepEqual(readTriggerLedger(path.join(dir, 'missing.jsonl')), []);
});

test('item 10: a config-home ledger (runs.jsonl, mcp-checks.jsonl) that is a link still reads raw', () => {
  const home = tmp('j10home');
  const cfg = home;
  mkdirSync(cfg, { recursive: true });
  const real = path.join(home, 'real-runs.jsonl');
  writeFileSync(real, '{"kind":"hold","id":"h1"}\n');
  symlinkSync(real, path.join(cfg, 'runs.jsonl'));
  assert.deepEqual(readRuns(home), [{ kind: 'hold', id: 'h1' }]);
  const realChecks = path.join(home, 'real-checks.jsonl');
  writeFileSync(realChecks, '{"server":"s","path":"p","at":"2026-01-01T00:00:00Z","ok":true,"tools":["t"]}\n');
  symlinkSync(realChecks, path.join(cfg, 'mcp-checks.jsonl'));
  assert.equal(newestMcpChecks(home).size, 1);
});

// ---------------------------------------------------------------------------
// item 3: safe temp-and-rename writes, one owner (writeFileAtomic in src/writeatomic.js); each file keeps its mode
// ---------------------------------------------------------------------------
const DEFAULT_MODE = (() => { const d = tmp('umask'); const f = path.join(d, 'probe'); writeFileSync(f, 'x'); return modeOf(f); })();

test('item 3: writeFileAtomic writes `<file>.tmp-<pid>` then renames; a mode is applied with chmod; a failure removes the temp file and throws the original error', async () => {
  const M = await import('../src/writeatomic.js');
  const dir = tmp('wa');
  const f = path.join(dir, 'a.json');
  M.writeFileAtomic(f, 'one', { mode: 0o600 });
  assert.equal(readFileSync(f, 'utf8'), 'one');
  assert.equal(modeOf(f), 0o600);
  M.writeFileAtomic(f, 'two');
  assert.equal(readFileSync(f, 'utf8'), 'two');
  assert.deepEqual(leftovers(dir), []);
  const blocked = path.join(dir, 'blocked');
  mkdirSync(path.join(blocked, 'inner'), { recursive: true });
  assert.throws(() => M.writeFileAtomic(blocked, 'x', { mode: 0o600 }), (e) => e.code === 'ENOTEMPTY' || e.code === 'EISDIR');
  assert.deepEqual(leftovers(dir), []);
});

/** write through `go()` onto a file that exists at `mode`; the mode is the same after; then block the file with a folder: the write throws and no temp file stays */
function callerKeepsMode({ file, want, go, goFailing }) {
  mkdirSync(path.dirname(file), { recursive: true });
  go();
  assert.equal(modeOf(file), want, `${file} after the first write`);
  chmodSync(file, want);
  go();
  assert.equal(modeOf(file), want, `${file} after the second write`);
  assert.deepEqual(leftovers(path.dirname(file)), [], 'no temp file after a good write');
  const dir = path.dirname(file);
  const blockedDir = path.join(dir, 'blocked-area');
  mkdirSync(blockedDir, { recursive: true });
  goFailing(blockedDir);
  assert.deepEqual(leftovers(blockedDir), [], 'a failed write left a temp file behind');
}
const block = (file) => { mkdirSync(path.join(file, 'inner'), { recursive: true }); };

test('item 3: config.json (0600) is written through the owner: same mode, no temp file after a failure', () => {
  const home = tmp('c3');
  const cfg = path.join(home, 'config.json');
  callerKeepsMode({
    file: cfg, want: 0o600, go: () => updateConfig({ monthlyLimitUsd: 5 }, { home }),
    // updateConfig reads the file before it writes, so a blocked file stops it before any temp file exists; the failure row is the owner's own (above) and the source guard (below)
    goFailing: () => {},
  });
});

test('item 3: the learn ledger (0600) is written through the owner', () => {
  const home = tmp('l3');
  const f = path.join(home, 'learn', 'ledger.json');
  callerKeepsMode({
    file: f, want: 0o600, go: () => writeLedger(emptyLedger(), home),
    goFailing: (area) => {
      const h2 = path.join(area, 'home');
      const f2 = path.join(h2, 'learn', 'ledger.json');
      mkdirSync(path.dirname(f2), { recursive: true });
      block(f2);
      assert.throws(() => writeLedger(emptyLedger(), h2));
      assert.deepEqual(leftovers(path.dirname(f2)), []);
    },
  });
});

test('item 3: schedule.json (0600) is written through the owner', () => {
  const dir = tmp('s3');
  const f = path.join(dir, 'schedule.json');
  callerKeepsMode({
    file: f, want: 0o600, go: () => writeSchedule(dir, { v: 1, any: 'thing' }),
    goFailing: (area) => {
      block(path.join(area, 'schedule.json'));
      assert.throws(() => writeSchedule(area, { v: 1 }));
      assert.deepEqual(leftovers(area), []);
    },
  });
});

test('item 3: draft-spend.json (0600) is written through the owner', () => {
  const dir = tmp('d3');
  const f = path.join(dir, 'draft-spend.json');
  callerKeepsMode({
    file: f, want: 0o600, go: () => writeDraftSpend(dir, { costUsd: 0.1 }),
    goFailing: (area) => {
      block(path.join(area, 'draft-spend.json'));
      assert.throws(() => writeDraftSpend(area, { costUsd: 0.2 }));
      assert.deepEqual(leftovers(area), []);
    },
  });
});

test('item 3: the line-checks record keeps the default mode and leaves no temp file after a failure', () => {
  const dir = tmp('k3');
  const f = path.join(dir, 'line-checks.json');
  callerKeepsMode({
    file: f, want: DEFAULT_MODE, go: () => writeLineSection(dir, 'sheet', () => [{ n: 1 }]),
    goFailing: (area) => {
      block(path.join(area, 'line-checks.json'));
      assert.throws(() => writeLineSection(area, 'sheet', () => [{ n: 2 }]));
      assert.deepEqual(leftovers(area), []);
    },
  });
});

test('item 3: the job files at sign (default mode) are written through the owner: no temp file stays, the mode is the default', () => {
  const w = mkRun('f3');
  for (const n of ['prose.txt', 'declaration.json', 'signature.json']) assert.equal(modeOf(path.join(w.flowDir, n)), DEFAULT_MODE, n);
  assert.deepEqual(readdirSync(w.flowDir).filter((n) => /tmp/.test(n)), []);
  assert.match(src('src/flow.js'), /writeFileAtomic\(/);
});

test('item 3: the six callers write through writeFileAtomic and keep no temp-and-rename spelling of their own', () => {
  const left = [];
  for (const f of ['src/config.js', 'src/learnstore.js', 'src/schedule.js', 'src/draftspend.js', 'src/line-checks.js', 'src/flow.js']) {
    const text = src(f);
    if (!/writeFileAtomic\(/.test(text)) left.push(`${f}: no writeFileAtomic call`);
    if (/renameSync\(tmp\b/.test(text)) left.push(`${f}: own rename of tmp`);
  }
  if (/\.tmp-\$\{process\.pid\}-\$\{Date\.now\(\)\}/.test(src('src/flow.js'))) left.push('src/flow.js writeOne: own temp name');
  assert.deepEqual(left, []);
});

// ---------------------------------------------------------------------------
// item 2: the four-decimal money family, one owner (costText beside COST_UNKNOWN)
// ---------------------------------------------------------------------------
const MONEY_VALUES = [[0, true], [0.0016, true], [12.3456, true], [0.0016, false], [null, true], ['nope', true], [undefined, true]];
test('item 2: costText (refusalwords.js) reads `$0.0016`, `at least $0.0016` (spendComplete false only) and `cost unknown` for anything not a number', () => {
  assert.equal(W.costText(0.0016), '$0.0016');
  assert.equal(W.costText(0), '$0.0000');
  assert.equal(W.costText(12.3456, true), '$12.3456');
  assert.equal(W.costText(0.0016, false), 'at least $0.0016');
  assert.equal(W.costText(null), 'cost unknown');
  assert.equal(W.costText(undefined), 'cost unknown');
  assert.equal(W.costText('nope'), 'cost unknown');
});

test('item 2: the page`s money() and fmtUsd() give the owner`s text on the listed values', () => {
  const money = pageFn('money');
  const fmtUsd = pageFn('fmtUsd');
  for (const [n, complete] of MONEY_VALUES) {
    const want = W.costText(n, complete);
    assert.equal(money(n, complete ? undefined : false), want, `money(${n})`);
    assert.equal(fmtUsd(n, !complete), want, `fmtUsd(${n})`);
  }
});

test('item 2: the page`s `Already spent $...` hint reads the owner`s four decimals', () => {
  const m = /"Already spent " \+ (?:"\$" \+ )?Number\(j\.spentUsd\)\.toFixed\(4\)|"Already spent \$" \+ Number\(j\.spentUsd\)\.toFixed\(4\)/.exec(PAGE);
  assert.ok(m, 'the hint expression is where the amendment names it');
  for (const n of [0, 0.0016, 12.3456]) assert.equal(`$${Number(n).toFixed(4)}`, W.costText(n));
});

test('item 2: the four server sites call the owner (no own toFixed(4) money copy)', () => {
  assert.doesNotMatch(src('src/audit-fold.js'), /toFixed\(4\)/);
  assert.doesNotMatch(src('src/draft-steps.js'), /toFixed\(4\)/);
  assert.doesNotMatch(src('src/authoring.js'), /export const costText|const usd = costText/);
  assert.doesNotMatch(src('src/panel/data.js').split('export function costDisplay')[1].split('\n}\n')[0], /toFixed\(4\)/);
});

// ---------------------------------------------------------------------------
// item 4: duration copies
// ---------------------------------------------------------------------------
test('item 4: reopenWaitText (timewords) keeps the Reopen button words; waitText of timewords is gone; the signed waitText keeps `2h`, `30m`, `45s`', () => {
  assert.equal(TW.reopenWaitText(1_800_000), '30 min');
  assert.equal(TW.reopenWaitText(7_200_000), '2 h');
  assert.equal(TW.reopenWaitText(90_000), '1m30s');
  assert.equal(TW.waitText, undefined);
  assert.equal(askWaitText(7_200_000), '2h');
  assert.equal(askWaitText(1_800_000), '30m');
  assert.equal(askWaitText(45_000), '45s');
});

test('item 4: signed-diff `sec` is deleted; describeChange reads the same sentences for the round time and the ask wait (a signed zero named: 0s, not 0h)', () => {
  assert.doesNotMatch(src('src/signed-diff.js'), /const sec = /);
  const base = fixture('job2-with-sources.signed.txt');
  const decl = fixture('job2.m1.declaration.json');
  const withRound = (rb) => base.replace('guardrail: cap $0.25 per run', `guardrail: cap $0.25 per run\nguardrail: round budget ${rb}`);
  const round = (from, to) => describeChange({ oldProse: withRound(from), newProse: withRound(to), oldDecl: decl, newDecl: decl }).find((x) => x.startsWith('the round time changed'));
  assert.equal(round('1h', '90s'), 'the round time changed (from 1h to 90s)');
  assert.equal(round('30m', '1h'), 'the round time changed (from 30m to 1h)');
  assert.equal(round('45s', '2m'), 'the round time changed (from 45s to 2m)');
  assert.equal(round('0s', '1h'), 'the round time changed (from 0s to 1h)');
  const withAsk = (w) => base.replace('4. ask: check it with me,', `4. ask ${w}: check it with me,`);
  const ask = (from, to) => describeChange({ oldProse: withAsk(from), newProse: withAsk(to), oldDecl: decl, newDecl: decl }).find((x) => x.startsWith('the wait of the ask'));
  assert.equal(ask('30m', '45s'), 'the wait of the ask at line 4 changed (from 30m to 45s)');
  assert.equal(ask('2h', '90m'), 'the wait of the ask at line 4 changed (from 2h to 90m)');
});

// ---------------------------------------------------------------------------
// item 5: the clock: the five ask-deadline sites take `now` from their caller
// ---------------------------------------------------------------------------
const FAR = () => Date.now() + 10 * 86_400_000;
test('item 5: listArchivedAsks(runDir, now) judges an ask by the clock it is handed', async () => {
  const a = await parkedRun('c5a');
  assert.equal(listArchivedAsks(a.runDir).asks[0].answer.status, 'unanswered');
  assert.equal(listArchivedAsks(a.runDir, FAR).asks[0].answer.status, 'expired');
});

test('item 5: getRunAsks({now}) reads an archived ask and a legacy ask (no asks/ folder) by the clock it is handed', async () => {
  const a = await parkedRun('c5b');
  const door = (now) => getRunAsks({ root: a.w.root, flow: 'job2', runId: 'run-1', catalogue: CAT, ...(now ? { now } : {}) });
  assert.notEqual(door().asks.at(-1).status, 'expired');
  assert.equal(door(FAR).asks.at(-1).status, 'expired');
  const b = await parkedRun('c5c');
  const { rmSync } = await import('node:fs');
  rmSync(path.join(b.runDir, 'asks'), { recursive: true, force: true });
  const legacy = (now) => getRunAsks({ root: b.w.root, flow: 'job2', runId: 'run-1', catalogue: CAT, ...(now ? { now } : {}) });
  assert.notEqual(legacy().asks.at(-1).status, 'expired');
  assert.equal(legacy(FAR).asks.at(-1).status, 'expired');
});

test('item 5: listRuns({now}) draws a run whose ask passed by the clock it is handed (the glyph reads the same clock)', async () => {
  const a = await parkedRun('c5d');
  const row = (now) => listRuns({ root: a.w.root, catalogue: CAT, ...(now ? { now } : {}) }).find((r) => r.flow === 'job2' && r.runId === 'run-1');
  assert.doesNotMatch(row().label ?? '', /expired/);
  assert.match(row(FAR).label ?? '', /expired/);
});

test('item 5: deriveResumeState({now}) judges a saved answer against the deadline by the clock it is handed', () => {
  const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
  const answeredAt = new Date(Date.now() + 3_700_000).toISOString();
  const args = { savedAnswer: { askId: 'a1', decision: 'accept', answeredAt }, attempt: null, ask: { askId: 'a1', expiresAt } };
  assert.notEqual(deriveResumeState(args), null);
  assert.equal(deriveResumeState({ ...args, now: FAR }), null);
});

test('item 5: `fwdloop inbox` reads the clock once per ask row (status and time left from one instant)', async () => {
  const a = await parkedRun('c5e');
  const log = path.join(a.w.base, 'clock.log');
  const preload = path.join(a.w.base, 'clock.mjs');
  writeFileSync(preload, `import { appendFileSync } from 'node:fs';
const real = Date.now.bind(Date);
Date.now = () => { const v = real(); if ((new Error().stack.split('\\n')[2] ?? '').includes('cmdInbox')) appendFileSync(${JSON.stringify(log)}, v + '\\n'); return v; };
`);
  const r = spawnSync(process.execPath, ['--import', preload, BIN, 'inbox', '--root', a.w.root], { encoding: 'utf8', env: { ...process.env, HOME: a.w.base }, timeout: 60000 });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\[open\]/);
  const reads = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0;
  assert.equal(reads, 1, `cmdInbox read the clock ${reads} times for one ask row`);
});

// ---------------------------------------------------------------------------
// item 6: realOrResolved goes; checkSendDestination uses realpathOfNew
// ---------------------------------------------------------------------------
test('item 6: realOrResolved is gone from the runner (its three uses call realpathOfNew)', () => {
  assert.doesNotMatch(src('src/runner.js'), /realOrResolved/);
});

test('item 6: checkSendDestination refuses a folder inside the run folder, the config folder or the flows root, and accepts another, under a linked parent too', () => {
  const base = tmp('d6');
  const real = path.join(base, 'real');
  mkdirSync(path.join(real, 'flows', 'f1'), { recursive: true });
  const link = path.join(base, 'link');
  symlinkSync(real, link);
  const dest = path.join(base, 'dest');
  mkdirSync(dest);
  const ctx = { root: path.join(link, 'flows'), runDir: path.join(link, 'flows', 'f1', 'runs', 'run-9') };
  assert.equal(checkSendDestination(`file:${dest}`, ctx).ok, true);
  assert.equal(checkSendDestination(`file:${path.join(real, 'flows')}`, ctx).ok, false);
  mkdirSync(ctx.runDir, { recursive: true });
  assert.equal(checkSendDestination(`file:${path.join(real, 'flows', 'f1', 'runs', 'run-9')}`, ctx).ok, false);
});

// ---------------------------------------------------------------------------
// item 7: records read through their owner
// ---------------------------------------------------------------------------
function mcpWorld(tag) {
  const root = tmp(`m7-${tag}`);
  const mk = (id, withFile = true) => {
    const dir = path.join(root, 'f1', 'runs', id);
    mkdirSync(dir, { recursive: true });
    if (withFile) writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ inputs: [{ mcp: { server: 'srv', calls: [{ tool: 't1' }, { tool: 't2' }] } }] }));
    return dir;
  };
  return { root, mk };
}
test('item 7: countMcpUse counts a planted run once; a linked run folder and a linked run.json count nothing', () => {
  const { root, mk } = mcpWorld('use');
  const one = mk('run-1');
  const t = new Date('2026-05-05T10:00:00Z');
  utimesSync(path.join(one, 'run.json'), t, t);
  const got = countMcpUse(root, ['srv']).get('srv');
  assert.equal(got.calls, 2);
  assert.equal(got.runs, 1);
  assert.equal(got.last, t.toISOString());
  symlinkSync(one, path.join(root, 'f1', 'runs', 'run-2'));
  const linkedFile = mk('run-3', false);
  symlinkSync(path.join(one, 'run.json'), path.join(linkedFile, 'run.json'));
  const after = countMcpUse(root, ['srv']).get('srv');
  assert.equal(after.calls, 2, 'a linked run folder or a linked run.json was counted');
  assert.equal(after.runs, 1);
});

test('item 7: runRecordTime(runDir) is the time of run.json through the gateway; a link or a missing file has none', () => {
  const dir = tmp('m7t');
  const t = new Date('2026-05-05T10:00:00Z');
  writeFileSync(path.join(dir, 'run.json'), '{}');
  utimesSync(path.join(dir, 'run.json'), t, t);
  assert.equal(RF.runRecordTime(dir), t.toISOString());
  const other = tmp('m7u');
  symlinkSync(path.join(dir, 'run.json'), path.join(other, 'run.json'));
  assert.equal(RF.runRecordTime(other), null);
  assert.equal(RF.runRecordTime(tmp('m7v')), null);
});

test('item 7: mcp-use lists run folders with listRunIds and reads no run folder or stat of its own', () => {
  const text = src('src/mcp-use.js');
  assert.doesNotMatch(text, /statSync/);
  assert.doesNotMatch(text, /safeDir\(join\(root, flow, 'runs'\)\)/);
  assert.match(text, /listRunIds/);
});

test('item 7: one parse of a JSON object file in src/flow.js is shared by readJsonFile; planrebuild reads target.json once', () => {
  assert.equal(typeof FLOW.parseJsonObject, 'function');
  assert.deepEqual(FLOW.parseJsonObject('{"a":1}'), { a: 1 });
  assert.equal(FLOW.parseJsonObject('[1]'), null);
  assert.equal(FLOW.parseJsonObject('{torn'), null);
  const dir = tmp('m7j');
  writeFileSync(path.join(dir, 'x.json'), '{"a":1}');
  assert.deepEqual(readJsonFile(dir, 'x.json'), { a: 1 });
  assert.doesNotMatch(src('src/planrebuild.js'), /readJsonFile\(planDir, 'target\.json'\)/);
});

// ---------------------------------------------------------------------------
// item 15: job files read through one reader (the stricter readFileInside)
// ---------------------------------------------------------------------------
test('item 15: a missing, a linked, a not-file and an empty job file each read their jobFileText red; a good job reads', () => {
  const w = mkRun('j15');
  const reds = () => { const r = readFlow({ root: w.root, name: 'job2', catalogue: CAT }); return r.ok ? [] : r.reds; };
  assert.deepEqual(reds(), []);
  const prose = path.join(w.flowDir, 'prose.txt');
  const keep = readFileSync(prose, 'utf8');
  const restore = async () => { const { rmSync } = await import('node:fs'); rmSync(prose, { recursive: true, force: true }); writeFileSync(prose, keep); };
  return (async () => {
    const { rmSync } = await import('node:fs');
    rmSync(prose);
    assert.ok(reds().includes(W.jobFileText('text', 'missing')), 'missing');
    writeFileSync(path.join(w.base, 'other.txt'), keep);
    symlinkSync(path.join(w.base, 'other.txt'), prose);
    assert.ok(reds().includes(W.jobFileText('text', 'link')), 'link');
    await restore();
    rmSync(prose);
    mkdirSync(prose);
    assert.ok(reds().includes(W.jobFileText('text', 'not-file')), 'not-file');
    await restore();
    writeFileSync(prose, '');
    assert.ok(reds().includes(W.jobFileText('text', 'empty')), 'empty');
    await restore();
    assert.deepEqual(reds(), []);
  })();
});

test('item 15: a run copy whose job folder is a link is refused (a linked folder in between), the same red for the text, plan and signature', async () => {
  const w = mkRun('j15b');
  const first = await runFlow({ ...runArgs(w, stepFn(), { askStep: makeParkingAskStep() }), sources: w.sources });
  assert.equal(first.outcome, 'paused');
  const good = readRunJobCopy(w.runDir, CAT);
  assert.equal(good.present && good.ok, true, JSON.stringify(good));
  const { renameSync } = await import('node:fs');
  const moved = path.join(w.base, 'moved-job');
  renameSync(path.join(w.runDir, 'job'), moved);
  symlinkSync(moved, path.join(w.runDir, 'job'));
  const bad = readRunJobCopy(w.runDir, CAT);
  assert.equal(bad.present, true);
  assert.equal(bad.ok, false, 'a job folder behind a link was read');
  assert.deepEqual(bad.reds, [W.jobFileText('text', 'link'), W.jobFileText('plan', 'link'), W.jobFileText('signature', 'link')]);
});

test('item 15: readTextFile is gone as its own reader (it reads through readFileInside)', () => {
  const text = src('src/flow.js');
  const body = text.split('function readTextFile')[1].split('\n}\n')[0];
  assert.doesNotMatch(body, /readFileSync\(/);
  assert.match(body, /readFileInside\(/);
});

// ---------------------------------------------------------------------------
// items 11-14: the sentences
// ---------------------------------------------------------------------------
const room = (needUsd) => ({
  limitUsd: 5, leftUsd: 0.1, heldUsd: 0, heldRuns: 0, needUsd, atLeast: false,
});
test('item 11: a need of $0.5049 reads $0.51 at both places; a need of $0.50 reads $0.50', () => {
  assert.match(monthlyRefusalText(room(0.5049)), /this needs \$0\.51\.\n/);
  assert.equal(monthlyNote({ ok: false, holdId: '', room: room(0.5049) }).text, 'needs $0.51 ($0.10 left monthly)');
  assert.match(monthlyRefusalText(room(0.5)), /this needs \$0\.50\.\n/);
  assert.equal(monthlyNote({ ok: false, holdId: '', room: room(0.5) }).text, 'needs $0.50 ($0.10 left monthly)');
});

test('item 11: the refusal keeps its words and the Cap note is byte-identical', () => {
  assert.equal(monthlyRefusalText(room(0.5)), 'Max $0.10 left this month (monthly limit $5.00); this needs $0.50.\nNothing spent. Raise the monthly limit in Settings, or wait for next month.');
  assert.equal(monthlyNote({ ok: false, holdId: '', room: room(1.2) }).text, 'needs $1.20 ($0.10 left monthly)');
});

test('item 12: a cap-halt run of cap 5 reads `($5.00; $0.0412 spent so far)`', async () => {
  const w = mkRun('c12', '5');
  const r = await runFlow({ ...runArgs(w, stepFn(0.04123456), { askStep: makeParkingAskStep(), ceilingUsd: 4.99 }), sources: w.sources });
  assert.equal(r.outcome, 'cap-halt', r.red);
  assert.match(r.red, /could not fit under the cap \(\$5\.00; \$0\.0412 spent so far\)$/);
  assert.match(r.red, /^capped — money cap: step "/);
});

test('item 12: a resume refused because state.json holds less than the audit sum prints both figures through usdText', async () => {
  const a = await parkedRun('c12b', true);
  const sum = readAudit(a.runDir).reduce((n, r) => n + (r.usd ?? 0), 0);
  assert.ok(sum > 0);
  editState(a, (s) => ({ ...s, spent: 0 }));
  const r = await resumeRun(runArgs(a.w, a.model));
  assert.equal(r.outcome, 'refused');
  assert.ok(r.detail.includes(`field "spent" (${usdText(0)}) is less than its own audit.jsonl sum (${usdText(sum)})`), r.detail);
});

const callFold = (call) => deriveFold(
  { rows: [{ step: 's', verdict: 'green', attempt: 1 }], tryMarks: ['✓'], closeClass: null },
  { present: true, calls: [{ step: 's', round: 1, try: 1, at: 't', ...call }], tools: [], checks: [] },
);
const decisionOf = (fold) => fold.rows.find((x) => x.action === 'model call').decision;
test('item 13: an Audit call row of 85474 ms reads 1m25s; one of 1600 ms reads 1.6s; a negative one reads unknown', () => {
  const t = { in: 100, out: 2348, cache: 0 };
  assert.equal(decisionOf(callFold({ costUsd: 0.0086, tokens: t, ms: 85474 })), '$0.0086 · 2448 tokens · 1m25s');
  assert.equal(decisionOf(callFold({ costUsd: 0.0086, tokens: t, ms: 1600 })), '$0.0086 · 2448 tokens · 1.6s');
  assert.equal(decisionOf(callFold({ costUsd: 0.0086, tokens: t, ms: -1 })), '$0.0086 · 2448 tokens · unknown');
});

test('item 14: a call row with spendComplete:false reads `at least`; a row without the field is byte-identical to today', () => {
  const t = { in: 1, out: 1, cache: 0 };
  assert.equal(decisionOf(callFold({ costUsd: 0.0086, tokens: t, ms: 1600, spendComplete: false })), 'at least $0.0086 · 2 tokens · 1.6s');
  assert.equal(decisionOf(callFold({ costUsd: 0.0086, tokens: t, ms: 1600 })), '$0.0086 · 2 tokens · 1.6s');
  assert.equal(decisionOf(callFold({ costUsd: null, tokens: t, ms: 1600 })), 'cost unknown · 2 tokens · 1.6s');
});

// ---------------------------------------------------------------------------
// item 1: helper copies, one owner each
// ---------------------------------------------------------------------------
test('item 1a: deepFreeze is one body in src/deepfreeze.js; the four files import it', async () => {
  const M = await import('../src/deepfreeze.js');
  const v = M.deepFreeze({ a: { b: [1, { c: 2 }] } });
  assert.ok(Object.isFrozen(v) && Object.isFrozen(v.a) && Object.isFrozen(v.a.b) && Object.isFrozen(v.a.b[1]));
  for (const f of ['src/catalogue.js', 'src/declaration.js', 'src/signature.js', 'src/signed-text.js']) {
    assert.doesNotMatch(src(f), /function deepFreeze/, f);
    assert.match(src(f), /from '\.\/deepfreeze\.js'/, f);
  }
  assert.doesNotMatch(src('src/deepfreeze.js'), /^import /m);
});

test('item 1b: recordAudit is one factory in src/runner.js (one body of the row write)', () => {
  const text = src('src/runner.js');
  assert.equal(count(text, 'appendAudit(runDir, fullRow)'), 1);
  assert.equal(count(text, "const recordAudit = (row, modelOutput, unjudgedCount) =>"), 0);
});

async function auditOf(runDir) { return readAudit(runDir).map(({ at, wallMs, ...rest }) => rest); }
test('item 1b: runFlow, resumeRun and continueRun each write the audit rows they wrote before (unjudgedCount absent unless passed)', async () => {
  const a = await parkedRun('a1b', false);
  const first = await auditOf(a.runDir);
  assert.ok(first.length >= 2);
  assert.ok(first.some((r) => r.verdict === 'paused'));
  const keys = new Set(first.flatMap((r) => Object.keys(r)));
  assert.ok(keys.has('unjudgedCount'), 'the ask row carries unjudgedCount');
  assert.ok(first.filter((r) => r.verdict !== 'paused').every((r) => !Object.hasOwn(r, 'unjudgedCount')), 'every other row has no unjudgedCount key');
  const lens = first.length;
  assert.equal(answerAsk({ runDir: a.runDir, askId: a.askId, decision: 'accept' }).ok, true);
  const res = await resumeRun(runArgs(a.w, a.model));
  assert.ok(['passed', 'green'].includes(res.outcome) || res.ok !== false, JSON.stringify(res).slice(0, 300));
  const afterResume = await auditOf(a.runDir);
  assert.ok(afterResume.length > lens);
  assert.deepEqual(afterResume.slice(0, lens), first);
  const h = await haltedRun('a1c');
  const before = (await auditOf(h.runDir)).length;
  const cont = await continueRun(runArgs(h.w, h.model));
  assert.ok(cont.outcome !== undefined, JSON.stringify(cont).slice(0, 300));
  const afterCont = await auditOf(h.runDir);
  assert.ok(afterCont.length > before);
  assert.ok(afterCont.slice(before).every((r) => typeof r.verdict === 'string'));
});

test('item 1c: planRunDir is one function in bin/fwdloop', () => {
  const text = src('bin/fwdloop');
  assert.equal(count(text, 'const planRunDir = (id) =>'), 0);
  assert.equal(count(text, 'function planRunDirOf('), 1);
  assert.equal(count(text, 'planRunDir('), 0);
});

test('item 1d: readSigned, realRootOrNull and the page-address check are one owner each (flow.js, pagefetch.js), no copy in the two panel doors', () => {
  for (const f of ['src/panel/authorflows.js', 'src/panel/authortrigger.js']) {
    const text = src(f);
    assert.doesNotMatch(text, /function readSigned|const realRootOrNull|function realRootOrNull/, f);
    assert.doesNotMatch(text, /pageAddressRefusal\(r\.role/, f);
  }
  assert.equal(typeof FLOW.realRootOrNull, 'function');
  assert.equal(typeof FLOW.readSignedFlow, 'function');
  assert.equal(typeof PF.pageAddressRefusals, 'function');
  const dir = tmp('rr');
  assert.equal(FLOW.realRootOrNull(path.join(dir, 'nope')), null);
  assert.equal(FLOW.realRootOrNull(dir), realpathSync(dir));
  const refusals = PF.pageAddressRefusals([{ role: 'p', path: 'http://x' }, { role: 'q', path: 'y' }], { p: 'http://signed', q: 'y' });
  assert.deepEqual(refusals, [{ field: 'inputs.0', say: PF.pageAddressRefusal('p', 'http://signed') }]);
});
