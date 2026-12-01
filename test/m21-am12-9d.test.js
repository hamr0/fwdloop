// M21 am12 batch 9d (signed 2026-12-01): every person-facing sentence of the run path, records and the smaller src files moves into an owner (src/refusalwords.js) with the SAME words.
// Red first: test/fixtures/m21-am12-9d-rows.json lists the 314 old file:line literals (HEAD 10248c9f+docs); this file fails while any of them stands in its old file.
// Left where they are: src/books.js:66, :318, :517 (the other two books.js rows moved) and src/runner.js:2252, :3170 (run-file names inside the sentence, hamr's "2A"), and src/runner.js:1250 `attempt-fallback: ...` (am7 item 10 signs it as it is: the one unreachable line; test/m21-am7-runreds.test.js).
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
import { describeChange } from '../src/signed-diff.js';
import { THINKING_FIXED_SAY, THINKING_UNVERIFIED_SAY, thinkingSay, thinkingTryWords } from '../src/thinking.js';
import { shapeOf } from '../src/schedule-shape.js';
import { ticketReds } from '../src/ticket-draft.js';
import { decideTicket } from '../src/ticket-labels.js';
import { recheck, checkTarget } from '../src/trigger-files.js';
import { parseTrigger } from '../src/trigger-line.js';
import { pageAddressRefusal, fetchPageText } from '../src/pagefetch.js';
import { confirmTypedName } from '../src/sign-confirm.js';
import { runResultReport } from '../src/runreport.js';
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
  // what changed, thinking, schedule shape, tickets, triggers, page reader
  [W.capChangedText('$1.00', '$2.00'), 'the cap changed (from $1.00 to $2.00)'],
  [W.redoCapChangedText(1, 2), 'the redo cap changed (from 1 to 2)'],
  [W.roundTimeChangedText('1m', '2m'), 'the round time changed (from 1m to 2m)'],
  [describeChange({ oldProse: 'x', newProse: 'x', oldDecl: '{"a":1}', newDecl: '{"a":2}' }).join('|'), 'the plan changed'],
  [W.jobTextNotSignedJobText('r'), 'the job text no longer reads as a signed job (r)'],
  [[W.lineRemovedText(1), W.lineChangedText(1), W.lineGuardrailChangedText(1), W.lineAddedText(1)].join('|'), "line 1 was removed|line 1 changed|line 1's guardrail changed|line 1 was added"],
  [[W.askRemovedText(2), W.askWaitChangedText(2, 'a', 'b'), W.askQuestionChangedText(2), W.askAddedText(2)].join('|'), 'the ask at line 2 was removed|the wait of the ask at line 2 changed (from a to b)|the question of the ask at line 2 changed|an ask was added at line 2'],
  [[W.sendRemovedText(3), W.sendDestinationChangedText(3), W.sendAddedText(3)].join('|'), 'the send at line 3 was removed|the send destination at line 3 changed|a send was added at line 3'],
  [[W.inputRemovedText('r'), W.inputChangedText('r'), W.inputAddedText('r')].join('|'), 'the input "r" was removed|the input "r" changed|an input "r" was added'],
  [[W.CHANGE.cannotCompare, W.CHANGE.skills, W.CHANGE.wordingOnly].join('|'), 'the signed text could not be compared with the saved copy|the skills changed|the job text changed in wording or spacing (no job line, guardrail or signed setting differs)'],
  [THINKING_FIXED_SAY, "can't change this for this model"],
  [THINKING_UNVERIFIED_SAY, 'thinking off (not verified for this model)'],
  [[thinkingSay('ignored'), thinkingSay('unsupported'), thinkingSay('unknown'), thinkingSay('applied')].join('|'), "thinking on (the model thought anyway)|thinking on (this model can't change it)|thinking off (not confirmed)|"],
  [thinkingTryWords({ asked: 'on' }), 'thinking on (no reply)'],
  [shapeOf('x', []).say, 'Pick when it runs from the choices. A schedule is not typed as text. Nothing was changed.'],
  [shapeOf({ kind: 'new-file', role: 'r', folder: '/f', z: 1 }, ['r']).say, 'A "new-file" trigger takes a kind, a role and a folder, not "z". Nothing was changed.'],
  [shapeOf({ kind: 'file-updated', role: 'q', path: '/f' }, ['a', 'b']).say, 'This job has no input named "q" (it takes: a, b). Pick one of those. Nothing was changed.'],
  [shapeOf({ kind: 'file-updated', role: 'q', path: '/f' }, []).say, 'This job has no input named "q" (it takes: none). Pick one of those. Nothing was changed.'],
  [shapeOf({ kind: 'file-updated', role: 'a', path: 'rel' }, ['a']).say, 'The path must be a full path on one line, like /home/you/inbox. Nothing was changed.'],
  [shapeOf({ kind: 'new-ticket', role: 'a', z: 1 }, ['a']).say, 'A "new-ticket" trigger takes a kind and a role, not "z". Nothing was changed.'],
  [shapeOf({ kind: 'new-ticket', role: 'q' }, ['a']).say, 'This job has no input named "q" (it takes: a). Pick one of those. Nothing was changed.'],
  [shapeOf({ kind: 'new-ticket', role: 'a', watch: ['zz'] }, ['a']).say, 'A ticket schedule can watch only state and labels. Nothing was changed.'],
  [shapeOf({ kind: 'bogus' }, []).say.endsWith('. Nothing was changed.'), true],
  [W.droppedWaitingText('a.txt'), 'a.txt was waiting when the schedule changed, so it will not run. Drop it in again to run it.'],
  [[W.PLAN_NO_PASS_GAP, W.NO_RESULT_GAP].join('|'), 'the plan did not pass the checks|no result was recorded'],
  [W.setupExistsText('setup.jsonl'), 'setup: setup.jsonl already exists — never overwritten'],
  [W.setupNotWrittenText('setup.jsonl', 'EACCES'), 'setup: could not write setup.jsonl (EACCES)'],
  [[W.NEEDS_TTY, W.NAME_MISMATCH, W.nameMismatchNoAnswerText(), W.signingFlowPromptText('f')].join('|'), 'sign needs an interactive terminal — run it yourself|typed name does not match|typed name does not match (no answer)|Signing flow "f". Type the flow name to confirm: '],
  [ticketReds({ flowType: 'tickets', ticketSources: [], pick: null, servers: [] })[0], 'Tickets needs the ticket list address as an Inputs line (for example issues: https://github.com/owner/repo/issues)'],
  [ticketReds({ flowType: 'mcp', ticketSources: [], pick: null, servers: [] })[0], 'press check tools in Settings > MCP first'],
  [ticketReds({ flowType: 'mcp', ticketSources: [], pick: { ok: true, server: 's' }, servers: ['a', 'b'] })[0], 'the MCP "s" is not a server fwdloop can start (a, b)'],
  [ticketReds({ flowType: 'mcp', ticketSources: [], pick: { ok: true, server: 's' }, servers: [] })[0], 'the MCP "s" is not a server fwdloop can start (none found)'],
  [decideTicket({ text: '', filter: null }).unsure, 'the ticket text is not readable as fields, so no label could be checked'],
  [W.PRIORITY_OFF_SCALE_UNSURE, 'a priority label is not on the P0-P3 scale, or two priorities are present'],
  [W.noOpenTicketText('u'), 'No open ticket at u.'],
  [W.nothingNewTicketText(4), 'Nothing new: no ticket newer than #4 has come in.'],
  [recheck({ path: path.join(cfgDir, 'gone', 'f'), sha: 'x' }).say, 'its folder is gone'],
  [recheck({ path: path.join(cfgDir, 'f-gone'), sha: 'x' }).say, 'it was deleted'],
  [throwsText(() => checkTarget('new', path.join(cfgDir, 'no-such'))), `the folder to watch ${path.join(cfgDir, 'no-such')} does not exist`],
  [throwsText(() => checkTarget('new', cfgDir + '/../' + path.basename(cfgDir) + '/.')) ?? 'ok', 'ok'],
  [W.watchNotFolderText('t'), 't is not a folder'],
  [W.watchNotFileText('t'), 't is not a file'],
  [W.watchFileIsLinkText('t'), 'the file to watch t is a link, which is refused'],
  [W.triggerFolderMissingText('/p'), 'The folder of /p does not exist.'],
  [[W.WATCH_NOT_REGULAR, W.REFUSED_LINK, W.REFUSED_NOT_REGULAR].join('|'), 'it is no longer a regular file (a link is refused)|a link is refused|not a regular file'],
  [parseTrigger('new-file r = file:').error, 'has an empty path'],
  [[W.labelAddedText('x'), W.labelRemovedText('x')].join('|'), 'label added: x|label removed: x'],
  [[W.NO_TICKET_LIST_CAUSE, W.NO_TICKET_LIST_EMPTY_CAUSE, W.noTicketListCauseText('Hi')].join('|'), 'no ticket list in the answer|no ticket list in the answer (it was empty)|no ticket list in the answer: Hi'],
  [W.ticketListEmptyText('u'), 'the list at u came back empty; an empty list is unreadable, not "no new tickets"'],
  [W.tooManyPagesText(20), 'more than 20 pages of new tickets in one look'],
  [W.LOOK_UNREADABLE_WHY, 'it could not read the list'],
  [W.ignoredTicketsText(1, 9_999_999_999, [1]), 'ignored 1 ticket number over 9,999,999,999: 1'],
  [W.ignoredTicketsText(2, 9_999_999_999, [1, 2]), 'ignored 2 ticket numbers over 9,999,999,999: 1, 2'],
  [W.ticketAlreadyQueuedText(5), 'Ticket #5 is already queued. Nothing more was queued.'],
  [pageAddressRefusal('r', 'http://x'), 'the input "r" is a web page signed as http://x; a run cannot name a different address (a changed address is a changed job, a new workflow). Nothing started.'],
  [W.pageReaderTooOldText('0.1.0'), 'the page reader (barebrowse 0.1.0) is too old: a web page needs 0.30.0 or newer, which keeps the browser private, off the local network, closed when the run ends, and says whether the page loaded'],
  [W.pageReaderNotLoadedText('m'), 'the page reader (barebrowse) could not be loaded: m'],
  [W.notWebAddressText('u'), 'u is not a web address fwdloop can read'],
  [W.notHttpText('u'), 'u is not an http or https address'],
  [W.PAGE_ADDRESS_HAS_SECRET, 'the web address carries a known secret shape - secrets never enter a job'],
  [W.PAGE_ADDRESS_HAS_CREDENTIALS, 'a web address with a user name or password in it is refused - fwdloop reads a page with no credentials at all'],
  [W.pageNoStatusText('h'), 'h did not say whether it loaded (no HTTP status), so it is not read'],
  [W.pageErrorStatusText('h', 404), 'h came back as an error page (HTTP 404), so there is nothing to read'],
  [W.pageNoAnswerText(90), 'no answer inside 90 seconds'],
  [W.pageNotTextText('h'), 'h did not come back as text'],
  [W.pageBotBlockedText('h'), 'h asked for a human check (a bot challenge), so the page could not be read'],
  [W.pageTooLittleText('h', 0, 200), 'h came back with no text (less than 200) - the page did not load, or holds nothing to read'],
  [W.pageTooLittleText('h', 5, 200), 'h came back with only 5 characters of text (less than 200) - the page did not load, or holds nothing to read'],
  [W.pageOnlyChromeText('h'), "h came back with only the site's own header and menus - the page did not load its content, so there is nothing to read"],
  [W.pageCouldNotReadText('h', 'm'), 'h could not be read: m'],
  [W.PROCESS_GONE_WHY, 'process gone'],
  [W.OVER_MONTHLY_LIMIT_WHY, 'over the monthly limit'],
  // the run path
  [[W.NO_RECORDED_TIME, W.NO_BLOCKER_GIVEN, W.FREEZE_NO_MCP_TOOLS, W.TRANSPORT_FAULT_TWICE, W.STOP_BEFORE_ACTION_QUESTION, W.STOPPED_BEFORE_STEP_1].join('|'), 'an unrecorded time|no blocker given|the job lists no MCP tools|transport fault twice|stop before the action|stopped before step 1'],
  [W.freezeInputRedText('i', 'why'), 'freeze: input "i": why'],
  [[W.DEST_REFUSED_RUN_FOLDER, W.DEST_REFUSED_CONFIG_FOLDER, W.DEST_REFUSED_FLOW_FOLDER, W.DEST_REFUSED_DRAFTS_FOLDER, W.DEST_REFUSED_STARTS_FOLDER].join('|'), "the run's own folder (its records and inputs)|the fwdloop config folder|a flow folder|the panel drafts folder|the panel starts folder"],
  [W.stoppedAfterTurnText(2, 3, 4), 'stopped after turn 2 of try 3 of step 4'],
  [W.stoppedAfterTryText(3, 4), 'stopped after try 3 of step 4'],
  [W.stoppedAfterStepText(4), 'stopped after step 4'],
  [W.stoppedByYouWhereText('stopped before step 1'), 'stopped by you — stopped before step 1'],
  [W.cappedStepText('G', 2, '$1.00', '$0.50'), 'capped — money cap: step "G" try 2 could not fit under the cap ($1.00; $0.50 spent so far)'],
  [W.stoppedAtAskWhereText(2), 'stopped at the ask of step 2'],
  [W.redoCapReachedText(3, 'G', 4), 'redo cap 3 reached at step "G" after 4 redos'],
  [W.stoppedByYouBeforeStepText(2, 'G'), 'stopped by you before step 2 ("G")'],
  [[W.resumeRedText('x'), W.resumeRunRedText('r', 'x'), W.continueRedText('x'), W.stopRedText('x')].join('|'), 'resume: x|resume: run "r" — x|continue: x|stop: x'],
  [[W.runNotWaitingText('r'), W.runAlreadyTookAnswerText('r'), W.runHasEndedText('r')].join('|'), 'run "r" is not waiting at an ask|run "r" already took its answer|run "r" has ended'],
  [W.STOPPED_BY_YOU, 'stopped by you'],
  [W.typeBaseUrlText('p'), 'Type a Base URL for p in Settings.'],
  [W.unknownProviderText('p', 'RULE'), 'unknown provider "p" — a provider is the name of a key in your keys file; RULE'],
  [W.modelServedWarning('a', 'b') + W.MODEL_SERVED_WARNING_TAIL, 'asked for model "a" but the provider served "b" — what you signed records the request, not what ran'],
  [W.askLineAcceptedText(3), 'Line 3: you accepted this at the Ask.'],
  [W.reportRenamedText('x.md'), 'saved under a new name because x.md was already taken'],
  [W.valuesNotJsonText('m'), 'not valid JSON — m'],
  [W.VALUES_NOT_SIGNED_FORM, 'not in the form of a signed values record'],
  [W.REBUILD_CHANGED_SAY, 'The inputs of this plan have changed since it was drafted, so its checks cannot be changed here. Draft again from the card. Nothing was changed.'],
  [W.NO_LIST_SAY, 'This plan has no list of checks to change. Nothing was changed.'],
  [W.changedListFailedText('r'), "The changed list did not pass the plan's checks (r). Nothing was changed."],
  [W.rowRefusalNothingChangedText('that check is gone'), 'That check is gone. Nothing was changed.'],
  [W.rowRefusalNothingChangedText('Done.'), 'Done. Nothing was changed.'],
  [W.PLAN_NOT_HASHED, 'The changed plan could not be hashed. Nothing was changed.'],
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

test('9d: the page reader and the typed-sign prompt say the same words through the real functions', async () => {
  assert.equal((await fetchPageText('nope')).error, 'nope is not a web address fwdloop can read');
  assert.equal((await fetchPageText('ftp://x.test/')).error, 'ftp://x.test/ is not an http or https address');
  assert.equal((await fetchPageText('https://u:p@x.test/')).error, 'a web address with a user name or password in it is refused - fwdloop reads a page with no credentials at all');
  const ok = (html) => async () => ({ goto: async () => ({ status: 200 }), waitForNetworkIdle: async () => {}, snapshot: async () => html, close: async () => {} });
  assert.equal((await fetchPageText('https://x.test/', { connect: ok('') })).error, 'https://x.test/ came back with no text (less than 200) - the page did not load, or holds nothing to read');
  assert.equal((await fetchPageText('https://x.test/', { connect: async () => ({ goto: async () => ({ status: 500 }), close: async () => {} }) })).error, 'https://x.test/ came back as an error page (HTTP 500), so there is nothing to read');
  const { Readable, Writable } = await import('node:stream');
  let said = '';
  const out = new Writable({ write(c, _e, cb) { said += c; cb(); } });
  const got = await confirmTypedName({ name: 'f', input: Readable.from(['g\n']), output: out });
  assert.equal(said, 'Signing flow "f". Type the flow name to confirm: ');
  assert.deepEqual(got, { ok: false, red: 'typed name does not match' });
  const rep = (result) => ({ lines: runResultReport(result, { rootArg: null }).lines.map((l) => l.text) });
  assert.ok(rep({ outcome: 'stopped', red: 'R', spentUsd: 0.5 }).lines.includes('stopped: spentUsd=0.5 — R'));
  assert.ok(rep({ outcome: 'ask-expired', spentUsd: 0.25 }).lines.includes('fwdloop: ask-expired — run cancelled, spentUsd=0.25'));
  assert.ok(rep({ outcome: 'cap-halt', red: 'capped — x', code: 'cap-halt' }).lines.includes('fwdloop: capped — x'));
  assert.ok(rep({ outcome: 'refused', red: 'resume: x' }).lines.includes('fwdloop: refused — resume: x'));
  assert.ok(rep({ outcome: 'refused' }).lines.includes('fwdloop: refused'));
});
