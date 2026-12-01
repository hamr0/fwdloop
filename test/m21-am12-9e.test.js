// M21 am12 batch 9e (signed 2026-12-01): every person-facing sentence of the CLI (bin/fwdloop, src/launcher.js) moves into an owner (src/refusalwords.js) with the SAME words; its `key=value` lines and usage lines stay as they are.
// Red first: test/fixtures/m21-am12-9e-rows.json lists the old file:line literals (HEAD 8c8fbb93); this file fails while any of them stands in its old file.
// Left where they are (the CLI's key=value / key: value lines that scripts and tests read, M21 am12 item 2 9e: "its `key=value` lines stay as they are"): bin/fwdloop:567 (inbox legacy row), :1040 (draft dir), :1081 and :1084 (signed), :1097 (learn seed counts). Reported to hamr.
// Must fail when: a listed literal still stands in its file; a moved sentence changes by a byte.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { wordlist } from '../scripts/wordlist.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const KEY_VALUE_LINES = new Set([567, 1040, 1081, 1084, 1097]);
const OLD = JSON.parse(readFileSync(path.join(HERE, 'fixtures', 'm21-am12-9e-rows.json'), 'utf8')).filter((r) => !(r.file === 'bin/fwdloop' && KEY_VALUE_LINES.has(r.line)));

test('9e: no old literal stands in its file (every CLI sentence lives in an owner)', () => {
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

// the same sentence, byte for byte: what the owner says now, and the old sentence as the site built it (copied from HEAD with sample facts)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as W from '../src/refusalwords.js';
import { installState } from '../src/launcher.js';

test('9e: owner words are the old sentences, byte for byte', () => {
  const PAIRS = [
    [W.cliVerbText('run', 'x'), 'run: x'],
    [W.cliFailLine('x'), 'fwdloop: x\n'],
    [W.NO_CONFIG_HOME_REFUSAL, 'NODE_ENV=test is set without FWDLOOP_CONFIG_HOME, so the keys file, prices and monthly limit would be skipped. Nothing spent. Unset NODE_ENV, or set FWDLOOP_CONFIG_HOME.'],
    [W.draftRefusedAtZeroText('w'), 'draft refused at $0 — w'],
    [W.rootProblemText('run', W.rootNamedText(undefined, '/p'), ''), 'run: the jobs folder "/p" does not exist'],
    [W.rootProblemText('run', W.rootNamedText(undefined, undefined), 'EACCES'), 'run: the jobs folder "~/.config/fwdloop/flows" cannot be resolved: EACCES'],
    [W.rootProblemText('run', W.rootNamedText('r', undefined), ''), 'run: --root "r" does not exist'],
    [W.rootNeedsFolderText('draft'), 'draft: --root needs a folder'],
    [W.runModelKeptText(true, { model: 'm', slot: 's' }), 'This run started on m; a resume keeps it. Nothing spent.'],
    [W.runModelKeptText(false, { model: 'm', slot: 's' }), 'This run was signed with its model (s · m); --model cannot change it.'],
    [W.NO_MODEL_RECORDED, 'This job has no model recorded. Name one with --model <id>, a model ticked in Settings > Providers with both prices.'],
    [W.sourceNotPairText('e'), '--source "e" is not "role=path"'],
    [W.sourceEmptyPathText('e'), '--source "e" has an empty path'],
    [W.RUN_NEEDS_FLOW, 'run: a flow name is required — fwdloop run <flow> [--root <dir>] --source <role>=<path> ...'],
    [W.runRoleUndeclaredText('F', 'r'), 'run: flow "F" declares source role "r" — pass --source r=<path>'],
    [W.runRoleUnknownText('r', 'F', ['a', 'b']), 'run: --source role "r" is not declared by flow "F" (known roles: a, b)'],
    [W.runRoleUnknownText('r', 'F', []), 'run: --source role "r" is not declared by flow "F" (known roles: (none))'],
    [W.runManyTicketListsText('F', ['a', 'b']), 'run: flow "F" has more than one ticket list (a, b); a run reads one. Nothing started.'],
    [W.RUN_ANYWAY_NEEDS_TICKET, 'run: --anyway belongs with --ticket <number>. Nothing started.'],
    [W.runNoTicketListText('4', 'F'), 'run: --ticket 4, but flow "F" has no ticket-list input. Nothing started.'],
    [W.runNoLookToolText('F', 'T'), 'run: flow "F" does not list T among its signed tools, so the newest ticket cannot be found. Nothing started.'],
    [W.runNewestTicketRedText('No.'), 'run: No. Nothing started.'],
    [W.runNewestTicketRedText('No'), 'run: No. Nothing started.'],
    [W.runBadTicketText('x', 'w'), 'run: --ticket "x" is not a ticket number (w). Nothing started.'],
    [W.runSourceUnreadableText('i', '/p'), 'run: source "i" is unreadable at /p'],
    [W.runDirExistsText('/d'), 'run: run dir "/d" already exists — use a new --run-id'],
    [W.INBOX_EMPTY, 'inbox: no open asks\n'],
    [W.SHOW_NEEDS_ASKID, 'show: an askId is required — fwdloop show <askId> [--root <dir>]'],
    [W.showNoOpenAskText('a', '/r'), 'show: no open ask found for askId "a" under /r'],
    [W.showNoAskOnFileText('a'), 'show: no ask on file for askId "a"'],
    [W.showAskRedText('a', 'r'), 'show: the ask for askId "a" — r'],
    [W.showAskNotJsonText('a', 'm'), 'show: the ask for askId "a" is not valid JSON — m'],
    [W.noEvidenceOnAskText('w'), '\n(no evidence recorded on this ask — w)\n'],
    [W.ANSWER_NEEDS_ASKID, 'answer: an askId is required — fwdloop answer <askId> accept|redo "<reason>"|rerun "<reason>"'],
    [W.answerNeedsDecisionText('a'), 'answer: a decision (accept|redo|rerun) is required for askId "a"'],
    [W.answerNoOpenAskText('a', '/r'), 'answer: no open ask found for askId "a" under /r'],
    [W.runIdRequiredText('resume'), 'resume: a runId is required — fwdloop resume <runId> --flow <name> [--root <dir>]'],
    [W.runIdRequiredText('continue'), 'continue: a runId is required — fwdloop continue <runId> --flow <name> [--root <dir>]'],
    [W.flowRequiredText('resume'), 'resume: --flow <name> is required'],
    [W.flowRequiredText('continue'), 'continue: --flow <name> is required'],
    [W.noRunDirText('resume', 'r', 'F'), 'resume: no run dir for runId "r" under flow "F"'],
    [W.noRunDirText('continue', 'r', 'F'), 'continue: no run dir for runId "r" under flow "F"'],
    [W.runInputsRedText('resume', 'r', 'x'), 'resume: run "r": x'],
    [W.runInputsRedText('continue', 'r', 'x'), 'continue: run "r": x'],
    [W.draftActionText('g'), 'draft: --action takes check or known, got "g"'],
    [W.draftFlowTypeText('g'), 'draft: --flow-type takes plain, mcp or tickets, got "g"'],
    [W.DRAFT_MCP_WITH_TYPE, 'draft: --mcp goes with --flow-type mcp or tickets'],
    [W.draftTypeNeedsMcpText('mcp'), 'draft: --flow-type mcp needs --mcp <server>'],
    [W.DRAFT_NEEDS_PROSE, 'draft: a prose file is required — fwdloop draft <prose.txt> --out <draftDir> --root <flowsDir> --name <flow>'],
    [W.draftOptionRequiredText('out'), 'draft: --out is required'],
    [W.draftLeftText('g'), 'draft: --left takes <line>.<rule> pairs like 1.2,3.1, got "g"'],
    [W.DRAFT_COLUMNS_SHAPE, 'draft: --columns takes a JSON list of {line, word, column}'],
    [W.DRAFT_PICKS_SHAPE, 'draft: --picks takes a JSON list of {line, rule, check|null, added?, own?}'],
    [W.cliFailLine(W.draftFailedText('r')), 'fwdloop: the draft failed — r\n'],
    [W.DRAFTED_WITH_QUESTION, 'DRAFTED — NOT SIGNABLE YET: the plan raised a question. Answer it in the panel (fwdloop panel); the panel drafts again with your answers.\n'],
    [W.SIGN_NEEDS_DIR, 'sign: a draft dir is required — fwdloop sign <dir> --approve <hash>'],
    [W.signRefusedText('x'), 'sign refused — x'],
    [W.signRefusedText(W.DRAFT_TARGET_UNNAMED), "sign refused — the draft's target has no readable name"],
    [W.LEARN_EXPECTS_SEED, 'learn: expected "seed" — fwdloop learn seed --root <flows folder>'],
    [W.LEARN_SEED_VERB, 'learn seed'],
    [W.LEARN_SEED_NO_HOME, 'learn seed: a test process has no config home (set FWDLOOP_CONFIG_HOME)'],
    [W.learnSeedStoppedText('p'), 'learn seed: stopped, the ledger is not usable — p'],
    [W.unknownVerbText('v'), 'unknown verb "v" — expected draft | sign | run | inbox | show | answer | resume | continue | panel | learn | start | stop | restart | status | install | update (or none, for the menu)'],
    // the launcher
    [W.UPDATE_LATER, 'Not updated. To update later: npm install -g fwdloop@latest'],
    [Object.values(['no-folder', 'no-settings', 'settings-unreadable', 'no-keys', 'keys-open', 'keys-unreadable']).map((c) => W.installProblemText(c)).join('|'),
      'no fwdloop folder yet|no settings file yet|config.json cannot be read|no keys file yet|the keys file is readable by other users|the keys file cannot be read'],
    [W.installProblemText('node', 22), 'node 22 or newer is needed'],
    [W.panelVersionHintText('1', '2'), ' (version 1 — stop and start to use 2)'],
    [W.runListUnreadableText('runs:'), 'runs: the run list could not be read'],
    [W.nodeTooOldText(22, '18.0.0'), 'fwdloop needs node 22 or newer; this is node 18.0.0. Nothing was changed.'],
    [W.installMadeText('folder', '/d'), '/d (only you can open it)'],
    [W.installMadeText('keys', '/k'), '/k (the keys file, only you can read it)'],
    [W.installMadeText('keys-locked', '/k'), '/k set so only you can read it'],
    [W.installMadeText('settings', '/c'), '/c (your settings)'],
    [W.installUntouchedText('m'), 'm. Install did not touch it.'],
    [W.NPM_UNREACHABLE, 'Could not reach npm to check. Try again later.'],
    [W.haveNewestText('1.0.0'), 'You have the newest fwdloop (1.0.0).'],
    [W.newerOutText('2', '1'), 'fwdloop 2 is out. You have 1.'],
    [W.UPDATE_NOT_FINISHED, 'The update did not finish. Run it yourself: npm install -g fwdloop@latest'],
    [W.updatedToText('2', true), 'Updated to 2. Then pick 3 restart.'],
    [W.updatedToText('2', false), 'Updated to 2. Then run fwdloop restart.'],
    [W.openingPageText('s', true), 's — opening the page.'],
    [W.openingPageText('s', false), 's — open it in your browser.'],
    [W.panelAlreadyRunningText('u'), 'Panel already running at u'],
    [W.panelOtherVersionText('1', '2'), 'It is version 1; this fwdloop is 2. Run fwdloop stop, then fwdloop start, to use 2.'],
    [W.portSilentText(4800), 'Port 4800 is taken and not answering. To see what holds it: lsof -i :4800. If it is a stuck fwdloop, end it: kill <pid>'],
    [W.portsAllTakenText(4800, 4809), 'Every port from 4800 to 4809 is taken by something else, so the panel was not started.'],
    [W.portTakenUsingText(4800, 4801), '4800 is taken, using 4801.'],
    [W.panelNotStartedText('m'), 'Could not start the panel: m'],
    [W.panelNoAnswerText(10, '/l'), 'The panel did not answer within 10 seconds. See /l.'],
    [W.unknownOptionText('"--x"', 'stop'), 'Unknown option "--x" — fwdloop stop takes only --yes. It stops every panel it finds.'],
    [W.draftsLostText(1), '1 draft is open in the panel and will be lost.'],
    [W.draftsLostText(3), '3 drafts are open in the panel and will be lost.'],
    [W.panelNoPidText('u'), 'The panel at u reported no usable pid, so it was not stopped.'],
    [W.panelStopFailedText('u', 7, 'm'), 'Could not stop the panel at u (pid 7): m'],
    [W.panelStoppedText('u', 7), 'The panel at u (pid 7) stopped.'],
    [W.panelNotStoppedText('u', 7), 'The panel at u (pid 7) did not stop.'],
    [W.panelStillAnswersText('u', 5, 7), 'The panel at u still answers after 5 seconds (pid 7).'],
    [W.panelsStoppedText(2), '2 panels stopped.'],
    [W.unknownChoiceText('"x"'), 'unknown choice "x" — one of: 1, 2, 3, 4, 5, 6, q'],
  ];
  for (const [now, old] of PAIRS) assert.equal(now, old);
});

test('9e: the real launcher and CLI say the same words', () => {
  const home = mkdtempSync(path.join(tmpdir(), 'fwd-9e-'));
  try {
    assert.deepEqual(installState({ home: path.join(home, 'none') }), { ok: false, problem: 'no fwdloop folder yet' });
    assert.deepEqual(installState({ home, nodeVersion: '18.0.0' }), { ok: false, problem: 'no settings file yet' });
    const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'fwdloop'), ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, FWDLOOP_CONFIG_HOME: path.join(home, 'cfg') }, timeout: 30000 });
    let r = run('run');
    assert.equal(r.stderr, 'fwdloop: run: a flow name is required — fwdloop run <flow> [--root <dir>] --source <role>=<path> ...\n');
    r = run('nonsense');
    assert.equal(r.stderr, 'fwdloop: unknown verb "nonsense" — expected draft | sign | run | inbox | show | answer | resume | continue | panel | learn | start | stop | restart | status | install | update (or none, for the menu)\n');
    r = run('show');
    assert.equal(r.stderr, 'fwdloop: show: an askId is required — fwdloop show <askId> [--root <dir>]\n');
    r = run('resume');
    assert.equal(r.stderr, 'fwdloop: resume: a runId is required — fwdloop resume <runId> --flow <name> [--root <dir>]\n');
    r = run('inbox', '--root', path.join(home, 'nope'));
    assert.equal(r.stderr, `fwdloop: inbox: --root "${path.join(home, 'nope')}" does not exist\n`);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
