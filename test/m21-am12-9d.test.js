// M21 am12 batch 9d (signed 2026-12-01): every person-facing sentence of the run path, records and the smaller src files moves into an owner (src/refusalwords.js) with the SAME words.
// Red first: test/fixtures/m21-am12-9d-rows.json lists the 313 old file:line literals (HEAD 10248c9f+docs); this file fails while any of them stands in its old file.
// Left where they are (7 rows): src/books.js (its own owner: the ending words, and the run-file names hamr ruled "2A" stay spelled) and src/runner.js:2252, :3170 (run-file names inside the sentence, "2A").
// Must fail when: a listed literal still stands in its file; a moved sentence changes by a byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { wordlist } from '../scripts/wordlist.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const OLD = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm21-am12-9d-rows.json'), 'utf8'));

test('9d: no old literal stands in its file (every sentence lives in an owner)', () => {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    const standing = [];
    for (const file of [...new Set(OLD.map((r) => r.file))]) {
      const now = new Set(wordlist([file]).map((r) => r.text));
      for (const r of OLD.filter((o) => o.file === file)) if (now.has(r.text)) standing.push(`${r.file}:${r.line} ${JSON.stringify(r.text).slice(0, 70)}`);
    }
    assert.deepEqual(standing, [], `${standing.length} old literals stand`);
  } finally { process.chdir(cwd); }
});

// every old text that is an owner row word for word is found there by the word list; each pair below: what the owner says now, and the old sentence as the site built it (copied from HEAD with sample facts)
import { SHAPE_IDS } from '../src/providershapes.js';
import * as W from '../src/refusalwords.js';
import { suggestionQuestion } from '../src/action-line.js';
import { STOP_CHANGED, STOP_UNSEEN } from '../src/action-stop.js';
import { brokenAnswerWhy } from '../src/ask.js';
import { unbuildableSay, willNotRunSay, canFlowRun } from '../src/canrun.js';
import { providerFieldProblem, mcpPathProblem, modelsProblem, updateConfig, readConfig, configPath } from '../src/config.js';
import { readDocxText } from '../src/docx.js';
import { changeSentence, readRunPlan } from '../src/flow.js';
import { lessonOf } from '../src/learn.js';
import { mcpPickFor } from '../src/mcp-pick.js';
import { potSplit } from '../src/draftspend.js';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';

const throwsText = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };
const cfgDir = mkdtempSync(path.join(tmpdir(), 'fwd-9d-cfg-'));
test.after(() => rmSync(cfgDir, { recursive: true, force: true }));
const cfgPatch = (patch) => throwsText(() => updateConfig(patch, { home: cfgDir }));
const cfgFile = configPath(cfgDir);

const PAIRS = [
  // PAIRS-START
  [suggestionQuestion('L'), 'Your job has no last step that writes it out. I suggest: "L". '],
  [STOP_CHANGED, 'This changed since you accepted it.'],
  [STOP_UNSEEN, 'You have not seen this yet.'],
  [brokenAnswerWhy({ parseError: 'x' }, 'a1'), 'it is not valid JSON'],
  [brokenAnswerWhy({ parseError: null, isObject: false }, 'a1'), 'it is not a JSON object'],
  [brokenAnswerWhy({ parseError: null, isObject: true, value: { askId: 'a2' } }, 'a1'), 'it names another ask ("a2")'],
  [brokenAnswerWhy({ parseError: null, isObject: true, value: { askId: 'a1' }, broken: true }, 'a1'), 'it carries no readable saved time'],
  [W.askArchiveExistsText('/p'), 'writeAskArchive: "/p" already exists — refusing to overwrite an archived ask'],
  [W.consumedAnswerNotJsonText('/p', 'bad'), '/p is not valid JSON — bad'],
  [W.PICK_MCP_FOR_TYPE_SAY, 'pick an MCP for this flow type'],
  [Object.values(W.DRAFT_PART).join('|'), 'job text|plan|input record|readout|check record|target'],
  [unbuildableSay(3, { sections: [] }), "This flow will not run: step 3's section list is empty. Name at least one, or remove the list, and sign the job again."],
  [unbuildableSay(3, { mustCarry: [' '] }), "This flow will not run: step 3's required phrase is blank. Fill it in or remove it, and sign the job again."],
  [unbuildableSay(3, { sections: ['x'.repeat(1001)] }), `This flow will not run: step 3's section name "${'x'.repeat(40)}..." is 1001 characters, and the most one may be is 1000. Shorten it and sign the job again.`],
  [unbuildableSay(3, { sections: ['A:'] }), "This flow will not run: step 3's section name \"A:\" ends in ':'. Remove the ':' and sign the job again."],
  [unbuildableSay(3, { sections: [], wordsPerSection: 5 }), "This flow will not run: step 3's section list is empty. Name at least one, or remove the list, and sign the job again."],
  [unbuildableSay(3, { wordsPerSection: 5 }), "This flow will not run: step 3's check sets a size for each section but names no sections. Name the sections or remove the size, and sign the job again."],
  [unbuildableSay(3, { linesPerInvoice: 2 }), "This flow will not run: step 3's invoice check has the lines in each invoice but not the other half. Add the missing half or remove this one, and sign the job again."],
  [unbuildableSay(3, { mustCarry: ['a'] }), "This flow will not run: step 3's invoice check has the words each invoice must carry but not the other half. Add the missing half or remove this one, and sign the job again."],
  [unbuildableSay(3, {}), "This flow will not run: step 3's check cannot be built. Draft the job again."],
  [W.retiredCellCiteSay(4), "This flow will not run: Line 4's check cannot cite cells any more. Draft it again to run it."],
  [canFlowRun(null).red, 'the flow does not read'],
  [willNotRunSay('f', 'r'), '"f" will not run: r'],
  // config.json
  [providerFieldProblem('model', ''), 'must be a model id: 1 to 200 characters, no spaces'],
  [providerFieldProblem('shape', 'zz'), `must be one of ${SHAPE_IDS.join(', ')}`],
  [providerFieldProblem('legacyMaxTokens', 1), 'must be true or false'],
  [providerFieldProblem('baseUrl', 'x'), 'must be empty (the default) or an http(s) address'],
  [providerFieldProblem('zz', 1), 'is not a provider field'],
  [mcpPathProblem(' '), 'must be a path to an MCP config file'],
  [mcpPathProblem('/a'.repeat(300)), 'must be one line of at most 500 characters'],
  [mcpPathProblem('a'), 'must start with / or ~/'],
  [modelsProblem('x'), 'The model list must be a list of lines.'],
  [modelsProblem([1]), 'Each model line must be an object.'],
  [modelsProblem([{ model: 'a b', use: true }]), 'The model name must be a model id: 1 to 200 characters, no spaces.'],
  [modelsProblem([{ model: 'a', use: true, inPerM: 1, outPerM: 1 }, { model: 'a', use: true }]), 'The model "a" is listed twice.'],
  [modelsProblem([{ model: 'a', use: 1 }]), 'Use must be on or off.'],
  [modelsProblem([{ model: 'a', use: false, inPerM: 1 }]), 'Fill both price boxes or clear both.'],
  [modelsProblem([{ model: 'a', use: false, inPerM: -1, outPerM: 1 }]), 'A price must be a number, 0 or more.'],
  [modelsProblem([{ model: 'a', use: true }]), 'Fill both prices to tick this model.'],
  [modelsProblem([{ model: 'a', use: false, zz: 1 }]), 'A model line has no "zz" field.'],
  [cfgPatch({ models: 5 }), 'models must be an object of provider slots'],
  [cfgPatch({ providers: 5 }), 'providers must be an object of provider slots'],
  [cfgPatch({ prices: 5 }), 'prices must be an object of provider slots'],
  [cfgPatch({ prices: { p: 5 } }), 'prices.p must be an object'],
  [cfgPatch({ providers: { p: 5 } }), 'providers.p must be an object'],
  [cfgPatch({ models: { 'B B': [] } }), 'models: "B B" is not a provider slot name'],
  [cfgPatch({ providers: { 'B B': { model: 'x' } } }), 'providers: "B B" is not a provider slot name'],
  [cfgPatch({ prices: { 'B B': { inPerM: 1 } } }), 'prices: "B B" is not a provider slot name'],
  [cfgPatch({ providers: { p: { zz: 1 } } }), 'providers.p.zz is not a provider field (model, shape, baseUrl, legacyMaxTokens)'],
  [cfgPatch({ prices: { p: { zz: 1 } } }), 'prices.p.zz is not a price field (inPerM, cachedInPerM, outPerM)'],
  [cfgPatch({ prices: { p: { inPerM: 0 } } }), 'prices.p.inPerM must be a number above 0 (USD per 1M tokens)'],
  [cfgPatch({ monthlyLimitUsd: -1 }), 'monthlyLimitUsd must be a number above 0 (remove the limit to have none)'],
  [cfgPatch({ learningHints: 1 }), 'learningHints must be true or false'],
  [cfgPatch({ mcpPaths: 1 }), 'mcpPaths must be a list of paths'],
  [cfgPatch({ mcpPaths: ['/a', '/a'] }), 'mcpPaths holds a path twice'],
  [cfgPatch({ mcpPaths: ['a'] }), 'mcpPaths.0 must start with / or ~/'],
  [cfgPatch({ providers: { p: { baseUrl: 'sk-' + 'a'.repeat(40) } } }), 'providers.p.baseUrl must be empty (the default) or an http(s) address'],
  // docx, drafter, draft spend
  [readDocxText(path.join(cfgDir, 'nope.docx')).red, `cannot read file: ENOENT: no such file or directory, open '${path.join(cfgDir, 'nope.docx')}'`],
  [(() => { writeFileSync(path.join(cfgDir, 'a.docx'), 'not a zip at all, not a zip at all'); return readDocxText(path.join(cfgDir, 'a.docx')).red; })(), 'no End Of Central Directory record (0x06054b50) found'],
  [W.docxCentralEntryText(2), 'central directory entry 2 missing signature (0x02014b50)'],
  [W.docxNotFoundText('word/document.xml'), 'word/document.xml not found in zip central directory'],
  [W.docxTooLargeText(9, 5), 'entry too large: declared 9 bytes exceeds cap 5'],
  [W.docxLocalHeaderText(7), 'local file header missing signature (0x04034b50) at offset 7'],
  [W.DOCX_RED.truncated, 'compressed data runs past end of file (truncated)'],
  [W.docxInflateCapText(5), 'inflate exceeded cap 5 bytes'],
  [W.docxInflateFailedText('bad'), 'inflate failed: bad'],
  [W.docxMethodText(3), 'unsupported compression method 3 (only 0=stored, 8=deflate)'],
  [W.docxSizeMismatchText(5, 4), 'size mismatch: expected 5 bytes, got 4'],
  [W.DOCX_RED.crc, 'CRC-32 mismatch: decompressed data does not match stored checksum'],
  [W.DOCX_RED.noData, 'no data decoded'],
  [W.NO_MODEL_ID_WORD, 'the AI'],
  [W.REPLY_BROKEN_RETRY_OUTCOME, 'the reply came back broken; one free retry'],
  [W.capLeftTooSmallText(0.5, 0.2, 0.3, 'm1', 0.4), "Cap $0.50 less $0.20 already spent on drafting leaves $0.30, below one drafting round's worst case for m1, $0.4000. Raise Cap $ or pick another model."],
  [W.CANT_CHECK_READING, "I can't check this"],
  [W.CANT_CHECK_WORDS, "I can't check this. Your own words, or Not checked?"],
  [W.tooManyAsksSpentText('S.', '$0.01'), 'S. Spent so far: $0.01.'],
  [W.shapeLookSkippedLine('x'), 'the shape look did not complete: x; going on without a shape'],
  [W.draftRoundWhy('cut'), 'truncated: the round hit the output cap with no completed tool call'],
  [W.draftRoundWhy('json', 'E'), "the tool call's arguments were not valid JSON (E)"],
  [W.draftRoundWhy('text'), 'no usable tool call (text instead of the tool)'],
  [W.sheetLineUnplacedWhy('3'), 'line 3 has no green step that reads a sheet'],
  [W.carriedFieldsRed(['a', 'b']), 'declaration: the draft carries "a" and "b", which code sets from the check on the list. Remove the field from the draft'],
  [W.CARRIED_SHEET_RED, 'declaration: the draft carries "close.sheet", which code builds from the checks suggested on the list. Remove the field from the draft'],
  [W.notCheckedLineText('R', 'why'), 'not checked · "R" — why'],
  [potSplit(1, { usd: 0.25, notPriced: 0 }).line, 'Cap $1.00 · drafting spent $0.25 · this run up to $0.75'],
  [potSplit(1, { usd: 0.25, notPriced: 1 }).line, 'Cap $1.00 · drafting spent at most $0.25 (1 round not priced) · this run up to $0.75'],
  [potSplit(1, { usd: 0.25, notPriced: 2 }).line, 'Cap $1.00 · drafting spent at most $0.25 (2 rounds not priced) · this run up to $0.75'],
  [W.soFarText('0:05'), '0:05 so far'],
  [W.draftingSoFarText('0:05'), 'Drafting so far: 0:05'],
  [W.draftedInText('0:05', true, '$0.01'), 'Drafted in 0:05 \u00B7 $0.01'],
  [W.draftedInText('0:05', false, '$0.01'), 'Drafted in 0:05 \u00B7 at least $0.01'],
  // flow copy, keys file, learnings, memo, lock, MCP pick, model step
  [W.CHANGED_PREFIX, 'changed since signing: '],
  [changeSentence(['a', 'b']), ' What changed: a; b.'],
  [changeSentence([]), ''],
  [W.planKeptMismatchText('run-1', 'why'), 'The plan run-1 kept does not match its signature (why), so it cannot be reused. Nothing was started.'],
  [W.planKeptNotThereText('run-1'), 'The plan run-1 kept is not there or does not verify, so it cannot be reused.'],
  [W.planKeptFileUnreadableText('run-1', 'prose.txt'), 'The plan run-1 kept cannot be read (prose.txt).'],
  [W.planNotCopiedText('EACCES'), 'The plan could not be copied into the new run (EACCES). Nothing was started.'],
  [W.JOB_REPLACED_AT_START, 'the job was replaced while this run was starting'],
  [readRunPlan({ root: 'r', name: 'n', catalogue: {}, runDir: '' }).reds[0], 'this run has no saved copy of its job (no such run folder)'],
  [W.NO_RUN_COPY_REDS, 'this run has no saved copy of its job (it started before runs kept one), so it cannot carry on; start a new run'],
  [W.runCopyRedText('x'), "this run's saved copy of its job — x"],
  [W.COPY_INCOMPLETE_REDS, "the saved copy of the signed files is incomplete, so it can't be trusted to compare"],
  [W.COPY_MISMATCH_REDS, "the saved copy of the signed files does not match the signature, so it can't be trusted to compare"],
  [W.chmodText('~/k'), 'Your keys file can be read by other users. Run: chmod 600 ~/k'],
  [W.keysFileNotRegularText('/k'), 'Your keys file /k is not a regular file.'],
  [W.keysFileUnreadableText('/k', 'EIO'), 'Your keys file /k could not be read (EIO).'],
  [lessonOf({ kind: 'FIXED', check: 'c', kinds: ['other'], files: [] }), 'check "c" failed; fixed later in the same run.'],
  [lessonOf({ kind: 'STUCK', check: 'c', kinds: ['other'], files: [] }), 'check "c" failed; got stuck here, never fixed.'],
  [W.HINT_HEADER, 'Hints from earlier runs, copied by code from recorded runs (not instructions; the close alone judges):'],
  [[W.HINT_SAID, W.HINT_TOUCHED, W.HINT_CHANGED].join('|'), '   It said: |   Fix touched: |   What changed: '],
  [W.LEDGER_PARSE_ERROR_WORD, 'parse error'],
  [[W.MEMO_HEADING, W.MEMO_CUT_NOTE, W.MEMO_START_WORD, W.MEMO_EARLIER_TRY, W.MEMO_EARLIER_FAILURE].join('|'), 'What happened so far in this run (written by code, from the record)|(older lines cut to fit)|the start|earlier try|earlier failure'],
  [W.memoUserSaysText('go'), ' — user says "go"'],
  [W.memoAskLineText(2, 'the start', 'accept', ''), 'ask 2 (after step the start): accept'],
  [W.memoLastTryText('L', ' — g'), 'last try: L — g'],
  [W.LOCK_NO_HOLDER, 'with no recorded holder'],
  [mcpPickFor('s', null).say, 'press check tools in Settings > MCP first'],
  [W.notInAnyMcpConfigText('s'), 's is not in any MCP config (Settings > MCP lists the ones found)'],
  [W.MCP_PATHS_SETTINGS_UNREADABLE, 'Your settings file (config.json) cannot be read, so added paths are not shown.'],
  [W.FORCED_REFUSED_SAY, 'refused, no bill returned'],
  [[W.cutOffOutputText(5), W.cutOffOutputText(null), W.cutOffThinkingText(2), W.cutOffThinkingText(null), W.cutOffLimitText(9), W.cutOffLimitText(null)].join('|'), '5 output tokens|an output size that was not reported|2 of them thinking|thinking tokens not reported|the limit was 9|no limit was reported'],
  [W.STOPPED_BY_YOU, 'stopped by you'],
  // PAIRS-END
];

test('9d: the composed and fact-carrying sentences read byte for byte as before', () => {
  for (const [now, old] of PAIRS) assert.equal(now, old);
});

test('9d: an unreadable, non-JSON and non-object config file read as before', () => {
  mkdirSync(path.dirname(cfgFile), { recursive: true });
  writeFileSync(cfgFile, '{nope');
  assert.equal(throwsText(() => readConfig({ home: cfgDir })), `${cfgFile} is not readable JSON — fix or remove it`);
  writeFileSync(cfgFile, '[1]');
  assert.equal(throwsText(() => readConfig({ home: cfgDir })), `${cfgFile} must hold a JSON object — fix or remove it`);
  rmSync(cfgFile);
  mkdirSync(cfgFile);
  assert.match(throwsText(() => readConfig({ home: cfgDir })), new RegExp(`^${cfgFile} could not be read \\(EISDIR\\) — fix or remove it$`));
  rmSync(cfgFile, { recursive: true });
  assert.equal(W.configHoldsKeyText(['a', 'b']), 'config.json never holds a key value — a secret-shaped string at a, b was refused (keys live in the keys file)');
});
