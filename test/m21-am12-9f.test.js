// M21 am12 batch 9f (signed 2026-12-01): the page's refusal-like sentences leave src/panel/index.html. The server hands the word (src/page-words.js `pageSay`, built from src/refusalwords.js) and the page draws it, the words the same (M21 item 4).
// Red first: test/fixtures/m21-am12-9f-rows.json lists the 67 old file:line literals (HEAD 73241fec); the first test fails while any of them stands in the page.
// Left in the page (static labels, help text and button words, re-sorted `label` in 9a) are not in the fixture.
// Must fail when: a listed literal still stands in the page; a moved sentence changes by a byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { wordlist } from '../scripts/wordlist.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const OLD = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm21-am12-9f-rows.json'), 'utf8'));

test('9f: no old literal stands in the page (the server hands every refusal-like sentence)', () => {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    const now = new Set(wordlist(['src/panel/index.html']).map((r) => r.text));
    const standing = OLD.filter((r) => now.has(r.text)).map((r) => `${r.file}:${r.line} ${JSON.stringify(r.text).slice(0, 70)}`);
    assert.deepEqual(standing, [], `${standing.length} old literals stand`);
  } finally { process.chdir(cwd); }
});

// ---- byte for byte: what the server hands (src/page-words.js `pageSay`) against the sentence the page used to type, copied from HEAD 73241fec with a sample fact ----
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { killChildrenAfter, world } from './m4e-world.mjs';
import { after } from 'node:test';
import { pageSay } from '../src/page-words.js';
import * as W from '../src/refusalwords.js';
import { signedNotStartedText } from '../src/refusalwords.js';

const SAY = pageSay();
const fill = (t, v) => t.replace('{}', () => String(v));
const PAGE = readFileSync(path.join(ROOT, 'src', 'panel', 'index.html'), 'utf8');

const PAIRS = [
  // PAIRS-START
  ['loadOutsideRoot', "This flow is outside the panel's folder."],
  ['loadNotRecognised', 'The panel does not recognise this page. Reload it.'],
  ['loadRunGone', 'This run is no longer there.'],
  ['loadFailed', 'Could not load this; reload the page.'],
  ['costUnknown', 'cost unknown'],
  ['atLeast', 'at least '],
  ['runCostNotRecorded', ' a run, cost not recorded'],
  ['costAndTimeNotRecorded', ' · cost and time not recorded'],
  ['noPricedSpend', 'no priced spend yet'],
  ['reasonToRunAnyway', 'Please write a reason to run it anyway.'],
  ['notQueued', 'Not queued. Nothing started.'],
  ['unreachableNotStarted', 'Could not reach the panel. Nothing started.'],
  ['runNotStopped', 'The run could not be stopped.'],
  ['notAllowed', 'not allowed: '],
  ['notGrantedCalled', 'not granted, called anyway'],
  ['closeNotRun', 'not run (first-red-wins stopped the close)'],
  ['liveParked', 'the run is parked at a new ask — the doors above are for it'],
  ['liveFinished', 'run finished [✓] — the sent artifact is in the Run tab'],
  ['liveRerun', 'rerun: this run ended and a fresh run was started — find it in Runs'],
  ['answerApplied', 'answer applied'],
  ['askExpiredNoDoors', 'no answer doors: this ask expired — reopen it to answer'],
  ['answerStarting', 'Your answer is saved; the run is starting up.'],
  ['unreachableNotConfirmed', 'Could not reach the panel, so nothing is confirmed. Check it is still running; the header above shows what its records say.'],
  ['askDefault', 'That did not go through. Reload the page to see where this run stands.'],
  ['answerBrokenAside', 'your earlier saved answer was broken; it is kept aside. This answer is saved.'],
  ['answerSavedStopped', 'Your answer is saved; the run stopped before using it.'],
  ['filterUnsure', 'the filter was unsure about this ticket'],
  ['planCheckGeneric', 'One of the checks on the plan failed.'],
  ['fixMarkedBoxes', 'Not started. Fix the marked boxes. Nothing spent.'],
  ['requestFailedNotSent', 'The request failed. Nothing was sent.'],
  ['modelsRetry', 'Could not read your models. Trying again…'],
  ['modelsReload', 'Could not read your models. Reload the page.'],
  ['tickModel', 'Tick a model in Settings > Providers.'],
  ['noRevisesLeft', 'No revises left: Start over keeps the fields and gives 2 new ones.'],
  ['notDraftedPointer', 'Not drafted: fix the red line above.'],
  ['unreachableNotSent', 'Could not reach the panel. Nothing was sent.'],
  ['startNotFound', 'The panel could not find this start. Look in the Runs tab to see whether the run began.'],
  ['cannotResume', 'This run cannot be resumed.'],
  ['finishCardResume', 'Finish or clear what is on the card first, then Resume.'],
  ['cannotReuse', 'This run cannot be reused.'],
  ['finishCardReuse', 'Finish or clear what is on the card first, then Reuse workflow.'],
  ['modelsFailedTypeName', 'failed — type a name'],
  ['typePathFirst', 'Type a path first.'],
  // PAIRS-END
];

test('9f: every moved sentence the server hands is the old sentence, byte for byte', () => {
  for (const [key, old] of PAIRS) assert.equal(SAY[key], old, key);
  assert.deepEqual(SAY.reasons, { redo: 'Please write a reason for the redo.', rerun: 'Please write a reason for the rerun.' });
});

// a sentence with a fact: the page fills the one `{}`; the result is the old string the page built (a sample fact each)
const FILLED = [
  ['noOutcome', 5, 'no outcome after 5 minutes of watching — reload the page to check the run\'s records'],
  ['askNothingLeft', 'closed', 'This ask is closed. There is nothing left to answer.'],
  ['askNothingLeft', 'answered', 'This ask is answered. There is nothing left to answer.'],
  ['signedNotStarted', 'The run did not start.', 'The run did not start. The flow is signed; start it from "Run a signed flow".'],
  ['signedNotStarted', undefined, 'undefined The flow is signed; start it from "Run a signed flow".'],
  ['keysFolderNotOpened', '/home/x/.config/fwdloop', 'Could not open it here. Your keys folder: /home/x/.config/fwdloop'],
  ['keysFolderNotOpened', '(unknown)', 'Could not open it here. Your keys folder: (unknown)'],
  ['typeBaseUrl', 'DEEPSEEK_API_KEY', 'Type a Base URL for DEEPSEEK_API_KEY in Settings.'],
  ['typeBaseUrl', 'deepseek', 'Type a Base URL for deepseek in Settings.'],
];
test('9f: a sentence with one fact reads the old string once the page puts its fact in', () => {
  for (const [key, fact, old] of FILLED) assert.equal(fill(SAY[key], fact), old, `${key} ${fact}`);
  assert.equal(fill(SAY.signedNotStarted, 'a $& b'), 'a $& b The flow is signed; start it from "Run a signed flow".', 'a `$` in the fact is kept as typed');
});

test('9f: the owner functions are the one body (the server and the page say the same)', () => {
  assert.equal(SAY.signedNotStarted, signedNotStartedText('{}'));
  assert.equal(SAY.typeBaseUrl, W.typeBaseUrlText('{}'));
  assert.equal(W.refusedSay('origin-not-own'), SAY.loadNotRecognised);
  assert.equal(W.askRefusalText('ask-reason-needed', { decision: 'rerun' }), SAY.reasons.rerun);
});

test('9f: the page spells none of them and reads each key it uses from the list', () => {
  const used = [...PAGE.matchAll(/\bSAY\.(\w+)/g)].map((m) => m[1]);
  assert.ok(used.length >= 60, `the page reads ${used.length} words`);
  for (const k of used) assert.ok(Object.prototype.hasOwnProperty.call(SAY, k), `SAY.${k} is not handed`);
  for (const k of Object.keys(SAY)) assert.ok(used.includes(k), `SAY.${k} is handed but the page never reads it`);
  for (const [, old] of PAIRS) assert.ok(!PAGE.includes(`"${old}"`), `the page types ${JSON.stringify(old)}`);
});

// ---- the real page, in a real browser: it draws the sentences the server handed, the same text as before (the ones the click reaches) ----
killChildrenAfter();
const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';

for (const width of [1280, 390]) {
  test(`browser at ${width}: the page draws the handed words (empty path, unreachable panel, keys folder not opened)`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const w = await world();
    await chrome.open(`http://127.0.0.1:${w.h.port}/`, width);
    const text = (id) => chrome.ev(`document.getElementById(${JSON.stringify(id)}).textContent`);
    assert.equal(await chrome.ev('(document.getElementById("mcp-add-open").click(), document.getElementById("mcp-add-go").click(), true)'), true);
    assert.equal(await text('mcp-add-msg'), 'Type a path first.');
    await chrome.ev('(window.fetch = function(){ return Promise.reject(new Error("down")); }, document.getElementById("open-keys-folder").click(), true)');
    assert.ok(await chrome.waitFor('document.getElementById("keys-open-note").textContent !== ""'), 'the note shows');
    assert.equal(await text('keys-open-note'), 'Could not reach the panel, so nothing is confirmed. Check it is still running; the header above shows what its records say.');
    await chrome.ev('(window.fetch = function(){ return Promise.resolve({ status: 200, text: function(){ return Promise.resolve(JSON.stringify({ ok: true, opened: false, path: "/home/x/keys" })); } }); }, document.getElementById("open-keys-folder").click(), true)');
    assert.ok(await chrome.waitFor('document.getElementById("keys-open-note").textContent.indexOf("keys folder") !== -1'), 'the folder note shows');
    assert.equal(await text('keys-open-note'), 'Could not open it here. Your keys folder: /home/x/keys');
    const spill = await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    assert.ok(spill <= 0, 'no horizontal page scroll');
  });
}
