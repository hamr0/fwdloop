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
