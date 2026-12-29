// borrowed-from: bareloop src/panel/authorroutes.js@524a244 (the one-at-a-time rule `hasLiveSession` + terminal phases,
// the `/api/author/{live,start,:id,:id/abandon}` route set, the monthly/keys refusals before any spawn) and
// bareloop src/panel/authorsession.js@524a244 (the state's `card` field, kept so a refresh re-attaches).
// M4e piece 2a (docs/wiki/the-module-ladder.md, "M4e", scope 5, 6, 7, 11, 12): the DRAFT side of the panel's backend.
//
// Differences from bareloop, all signed: fwdloop's draft is a DETACHED CLI CHILD (`fwdloop draft <prose> --out <dir>
// --root <root> --name <flow>`), not an in-memory session, so every fact lives in FILES under
// `<root>/.drafts/<draftId>/` and the panel's memory holds NOTHING a restart would lose. No scouting, repo copy,
// install pause, revise menu or questions (fwdloop's drafter is one forced call with no questions back).
//
//   card.json     the typed card fields (what the human typed; never a key — checkCard refuses one)
//   prose.txt     the prose file `fwdloop draft` reads, built from the card by `cardToProse` (src/panel/authorcard.js)
//   child.log     the child's stdout+stderr, mode 0600 (quoted to the page only after `scrub`)
//   pid.json      { pid, procStart } written right after the spawn; the ONE liveness fact (`childState` in spawn.js, M4c / M20 am3 item 8)
//   draft/        the CLI's own output (spec.hash, readout.txt, log.json, spend.jsonl, draft-spend.json ...)
//   card-<n>.json the card as the human submitted it for revise <n> (M4e amendment 14 item 2), written by `revise`, write-once ('wx'), never a key
//   prose-<n>.txt the prose file built from card-<n>.json (the ONE `cardToProse`); the model gets this card only, never the old plan
//   draft-<n>/    the CLI's output for revise <n> (`fwdloop draft prose-<n>.txt --out draft-<n>`, a plain fresh draft): its own full draft dir;
//                 `revise-<n>.log` is that child's log. The plan to sign is the NEWEST of draft, draft-1, ... and only if it is green (`withRevises`).
//   abandoned.json  written by Abandon, after the child is gone
//   signed.json   written by `sign` (piece 2b) right after `signDraft` succeeds; the phase reader reads it
//
// ONE WRITER PER FIELD: `start` writes card.json, prose.txt, pid.json (and, through the one spawn helper, child.log);
// `abandon` writes abandoned.json; `sign` writes signed.json; the CLI child writes everything under draft/. The phase is never stored — it is
// READ from those files each time (`readDraft`), so a refresh or a panel restart cannot disagree with the disk.
//
// One at a time with no lock table: `start` is fully synchronous (check live -> create the folder -> spawn ->
// write pid.json, no await between), so two requests that arrive together run one after the other and the second
// sees the first's live child and is refused. A dead child never blocks (its pid is read, never assumed).
import { isRec } from '../isrec.js';
import { ticksOfTrigger } from '../trigger-clock.js';
import { LOOK, ncRowsOf } from '../checklook.js';
import { planCard } from '../checkrows.js';
import { randomBytes } from 'node:crypto';
import {
  mkdirSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PANEL_DRAFTS_DIR, claimPlanDir, readTargetName, readoutHeadIndexes, signDraft, writePlanFiles } from '../authoring.js';
import { ANSWER_FILE, draftVerdict, readQuestions, readNotCheckedFile, readCard, cardFileName, readRedraftMarker, redraftFileName, readPlanTexts, scrub } from '../draftfiles.js';
import { rowEditPlan } from '../planrebuild.js';
import { lastRowDoor, lastRowArgv } from '../lastrow.js';
import { cardLinesOf } from '../checklistsign.js';
import { appendSpendRow } from '../provider.js';
import { ruleOfAnswer, panelQuestionText, DROP_IT, TIE_PICK_SAY } from '../pageask.js';
import { checkFlowName, nextRunId, readJsonFile, readDraftLog } from '../flow.js';
import { readFileInside, readdirInside } from '../inside.js';
import { readModelRecord } from '../flowmodel.js';
import {
  checkMonthlyRoom, ConfigError, monthlyNote, monthlyRefusalText,
} from '../monthly.js';
import {
  applyAnswers, capFloorFor, capFloorOf, capFloorUsd, cardFields, checkCard, checkInputRows, parseInputLines, parseJobBox,
} from './authorcard.js';
import { checkedLines, notCheckedView } from '../checked.js';
import { EVERY_STEP_TEXTS } from '../try-checks.js';
import { recordPath, RECORD_FILE, KEPT_WORDS, readKept, isRowChoice } from '../pickrecord.js';
import { csvRolesOf } from '../sheetblock.js';
import {
  readPriceConfig, resolveSlot, resolveUsableModel, tickedLines,
} from '../provider.js';
import { thinkingSupport as bareagentThinkingSupport, THINKING_FIXED_SAY, THINKING_UNVERIFIED_SAY } from '../thinking.js';
import { parseSignedText } from '../signed-text.js';
import { draftStepList, reviseStepList, CARD_RE, LOG_TAIL_CHARS, draftLogName } from '../draft-steps.js';
import {
  capTooSmallText, draftedLine, draftingSpent, EARLIER_MISSING_SAY, potSplit, STARTED_OVER_FILE, STEP_LINE_PREFIXES, usdText, withDraftTimes,
} from '../draftspend.js';
import { jobKeyOfCard } from '../jobkey.js';
import { flowValues, valuesHash, parseWaitMs } from '../runvalues.js';
import { DEFAULT_ACTION_WAIT_MS } from '../action-stop.js';
import { capAboveSpentText, capNotAboveSpent } from './authorvalues.js';
import { createFlowsDoor } from './authorflows.js';
import { createTriggerDoor } from './authortrigger.js';
import { createResumeDoor } from './authorresume.js';
import {
  TAIL, monthlyUnreadableText, OPEN_QUESTION_PANEL, SHOWN_PLAN_CHANGED, DRAFT_RED_SAY, FLOWS_FOLDER_MISSING, draftAlreadyRunningText, DRAFT_STILL_FINISHING, STALE_QUESTION, CHOICE_NOT_OFFERED,
  DRAFT_STOPPED_SAY, ANSWERS_NOT_DRAFTED_SAY, REDRAFT_RED_SAY, draftCallFailedText, BLANK_ANSWER_SAY, LOOK_BLANK_ANSWER_SAY, ONE_LINE_ANSWER_SAY, REVISE_RED_SAY, capBelowOneRoundText, draftNotGreenSignText, NO_FLOW_NAME_SAY,
  SETTINGS_UNREADABLE, SETTINGS_UNREADABLE_SPENT, TICK_A_MODEL, TICK_A_MODEL_SPENT, PICK_A_MODEL_SPENT, providerNotSetUpText, reuseNotSignedText, NO_JOB_FIELD_CHANGED, STARTED_OVER_FROM_BAD,
  draftNotStartedText, RUN_NAME_NOT_TYPED, SCHEDULE_PLAN_UNREADABLE, SIGN_CHECKS_FAILED, signedNotStartedText, REVISE_NOTE_REFUSED, PLAN_BEING_DRAFTED, QUESTION_STILL_OPEN, notRevisableText,
  noRevisesLeftText, reviseNotStartedText, NO_QUESTION_WAITING, PAGE_OUT_OF_DATE, ANSWER_NOT_A_CHOICE, ANSWER_HAS_KEY, QUESTION_NOT_A_RULE, ANSWER_LINE_GONE, ANSWER_EXISTS, ANSWER_NOT_SAVED,
  redraftFailText, checksNotChangeableText, NOT_A_CHOICE_NOTHING_CHANGED, CHECK_NOT_ON_LIST, changedPlanNotSavedText, draftAlreadyText, CANNOT_TELL_RUNNING, DRAFT_DID_NOT_STOP,
} from '../refusalwords.js';
import { createStarter } from './authorstart.js';
import {
  childAlive, childRunning as childRunningNow, childState, providerKeys, spawnDetached, writePidFile,
} from './spawn.js';
import { plainReds } from '../plain-checks.js';
import { SPEND_FILE } from '../runnames.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const BIN = join(HERE, '..', '..', 'bin', 'fwdloop');
/** M19 am14b: the prefix of the one log line `bin/fwdloop`'s `refuseDraft` writes (JSON `{box, words}`). */
const REFUSAL_RECORD = 'fwdloop: refusal-record ';

/** A draft id: `d-` + the start time in base 36 (so ids sort oldest to newest) + 4 random hex. */
const ID_RE = /^d-[0-9a-z]{10}-[0-9a-f]{4}$/;
const newId = () => `d-${Date.now().toString(36).padStart(10, '0')}-${randomBytes(2).toString('hex')}`;
/** The phases that end a card's life: Abandon or a sign. Everything else is still on the card (to read, to sign, to retry). */
const FINISHED = new Set(['abandoned', 'signed']);
/** M6 am9: written once into a draft folder when the draft is a red run's redraft of an UNCHANGED job: `{flow, fromRun}`. Sign reads it; nothing else decides. */
const RUN_OF_FILE = 'run-of.json';
const RED_SAY = DRAFT_RED_SAY;
/** Up to 2 revises per draft (amendment 14 item 3); a revise is used once its `draft-<n>/` exists (a refusal at $0 makes none). */
export const MAX_REVISES = 2;
/** M20 am8a: the phases in which a revise or the redraft after the human's answers is running over an existing plan (a first draft is `drafting`: another refusal). The panel hands the list to the page. */
export const REVISE_PHASES = Object.freeze(['revising', 'redrafting']);
/** M20 am8a: the phases where the draft ended not green, red or stopped (the card is open to fix and draft again). The panel hands the list to the page. */
export const NOT_GREEN_PHASES = Object.freeze(['red', 'stopped']);
/** The phases in which a draft child is running (a first draft, a revise, or the redraft after the human's answers). */
const LIVE_PHASES = new Set(['drafting', ...REVISE_PHASES]);
/** M10 am2 item 1: the sentence for a blank answer to a question the page look raised (bareloop's words). */
const PLAN_DIR_RE = /^draft-(\d+)$/;
const KILL_WAIT_MS = 3000;
const KILL_HARD_WAIT_MS = 2000;
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

/**
 * @param {{ root: string, home?: string, skipMonthly?: boolean, loadEnv: () => { ok: boolean, env: Record<string, string|undefined>, refusal: string|null, keyNames?: string[] }, bin?: string, childRunning?: (dir: string) => boolean, thinkingSupport?: typeof bareagentThinkingSupport, now?: () => number }} opts
 *   `loadEnv` is the keys-file door (`keysForDoor`): called before EVERY spawn and every reply that quotes a log, so editing
 *   the file needs no restart. Its `env` is BOTH the child's spawn env AND the scrub list (POC (a), M4d wiring rule).
 */
export function createAuthor(opts) {
  const {
    root, loadEnv, home, skipMonthly = false, bin = BIN, childRunning = childRunningNow, thinkingSupport = bareagentThinkingSupport, now = Date.now,
  } = opts;
  // the ONE run-start path (sign and run both end in `starter.start`) and the Run-a-signed-flow door built on it
  const starter = createStarter({ root, bin });
  const flowsDoor = createFlowsDoor({
    root, home, skipMonthly, loadEnv, starter, monthlyClaim: (usd) => monthlyClaim(usd), modelRefusal: (card, loaded) => modelRefusal(card, loaded),
  });

  // M9: the trigger door (set the signed trigger, read it) and the one fire path the panel's scheduler calls
  const triggerDoor = createTriggerDoor({
    root, flowsDoor, starter, loadEnv, monthlyClaim: (usd) => monthlyClaim(usd), modelRefusal: (card, loaded) => modelRefusal(card, loaded), now,
  });

  /** The ONE monthly check, defined below (a function declaration, so the doors above may take it now). */
  const resumeDoor = createResumeDoor({
    root, home, loadEnv, monthlyClaim: (usd) => monthlyClaim(usd), starter,
  });

  /** The drafts folder's real path, or null when the flows root does not exist. */
  const draftsDir = () => {
    try { return join(realpathSync(root), PANEL_DRAFTS_DIR); } catch { return null; }
  };

  /** every file text scrubbed of the keys, as the draft child writes them @param {Record<string, string>} files @param {string[]} keys */
  const scrubbed = (files, keys) => Object.fromEntries(Object.entries(files).map(([f, t]) => [f, scrub(t, keys)]));

  /**
   * The monthly room for a cap, from the ONE read-only check the CLI's door also decides on (`checkMonthlyRoom`, src/monthly.js).
   * `null` when this process has no config home (the CLI skips its check there too); `{ problem }` when config.json cannot be read.
   * @param {number} capUsd
   */
  function monthlyClaim(capUsd) {
    if (skipMonthly) return null;
    try { return checkMonthlyRoom({ capUsd, home }); } catch (e) {
      if (e instanceof ConfigError) return { problem: e.message };
      throw e;
    }
  }

  /**
   * The draft's state, READ from its files. `keys` = the provider key values to scrub from anything quoted.
   * @param {string} dir the draft folder @param {string} id @param {string[]} keys
   */
  function readDraft(dir, id, keys) {
    const v = readDraftState(dir, id, keys);
    // M20 am1 items 5-6: the times of every draft's list (the first, each revise and answer redraft: each reads its own child log) and the session's "Drafted in" line,
    // from the step lines (src/draftspend.js, the one owner); an old draft has none
    const sc = (x) => scrub(String(x), keys);
    const out = { ...v };
    if ((v.phase === 'drafting' || Array.isArray(v.stepList)) && !(v.phase === 'questions-open' && v.plan !== 'draft')) {
      // `stepList` is the FIRST draft's list in every phase but an open question on a later plan (that one is its own plan's list, which child.log does not hold)
      const timed = withDraftTimes({ dir, running: v.phase === 'drafting', list: Array.isArray(v.stepList) ? v.stepList : null });
      if (timed.list !== null) out.stepList = timed.list.map((l) => ({ ...l, label: sc(l.label) }));
      if (timed.draftSoFar !== null) out.draftSoFar = timed.draftSoFar;
    }
    if (Array.isArray(v.revises)) {
      out.revises = v.revises.map((rv) => {
        const file = draftLogName(rv.kind, rv.n);
        if (rv.phase === 'running') {
          const t = withDraftTimes({ dir, file, running: true, list: null });
          if (t.draftSoFar !== null) out.draftSoFar = t.draftSoFar;
          return t.list === null ? rv : { ...rv, lines: t.list.map((l) => ({ ...l, label: sc(l.label) })) };
        }
        if (!Array.isArray(rv.lines)) return rv;
        return { ...rv, lines: withDraftTimes({ dir, file, running: false, list: rv.lines, wholeId: 'plan' }).list };
      });
    }
    if (v.phase === 'green') {
      // the money is the session's drafting spend from the one session reader; a session none of whose plans knew its cost shows no line (never a number made of ceilings)
      const known = readdirInside(dir, '.').some((n) => (n === 'draft' || PLAN_DIR_RE.test(n)) && typeof readDraftLog(dir, n)?.costUsd === 'number');
      const spent = draftingSpent(dir, { ceilingUsd: capFloorFor(true, home, v.card) });
      const line = draftedLine({ dir, spentUsd: known ? spent.usd : null, complete: spent.complete });
      if (line !== null) out.draftedLine = line;
    }
    return out;
  }

  function readDraftState(dir, id, keys) {
    const card = readCard(dir);
    const base = { draftId: id, card };
    if (readJsonFile(dir, 'abandoned.json')) return { ...base, phase: 'abandoned' };
    const signed = readJsonFile(dir, 'signed.json');
    if (signed) return { ...base, phase: 'signed' };

    // C9: ask "is it still running" FIRST, then read the result. A child that finishes between the two reads is then seen as finished
    // with its result on disk; the other order could see no result, then no child, and call a finished draft stopped.
    const running = childRunning(dir);
    const first = resultOf(dir, 'draft', keys);
    // a first plan that asked questions (green or red) is read by `withRevises` too: it is the ONE function that decides the phase of every plan
    const firstQs = first && first.phase !== 'green' ? readQuestions(join(dir, 'draft')) : undefined; // read once; withRevises reuses it
    if (first && (first.phase === 'green' || (firstQs?.questions.length ?? 0) > 0)) return withRevises(base, dir, first, keys, firstQs);
    if (first) return { ...base, ...first };
    // no result yet: the child is the only thing that can still produce one
    if (running) return { ...base, phase: 'drafting' };
    return { ...base, phase: 'stopped', say: logTail(dir, 'child.log', keys) || DRAFT_STOPPED_SAY, refusal: refusalOf(dir, 'child.log', keys) };
  }

  /** The tail of a child's log, scrubbed and without its `fwdloop: ` prefix; '' when there is none. */
  function logTail(dir, rel, keys) {
    const logText = readFileInside(dir, rel, 'named');
    // the typed refusal record (`refusalOf` reads it) is machine text, never part of what the person is told
    return logText.ok ? scrub(logText.text, keys).split('\n').filter((l) => !l.startsWith(REFUSAL_RECORD) && !STEP_LINE_PREFIXES.some((p) => l.startsWith(p))).join('\n').trim().slice(-LOG_TAIL_CHARS).replace(/^fwdloop: /, '') : '';
  }

  /**
   * M19 am14b: the typed refusal `{box, words}` the child's `refuseDraft` wrote as its last `fwdloop: refusal-record {...}` log line (scrubbed), or null when the child
   * stopped for any other reason. The box is what the refusing check named; the words are never read to find it. `say` stays the whole tail.
   */
  function refusalOf(dir, rel, keys) {
    const log = readFileInside(dir, rel, 'named');
    if (!log.ok) return null;
    const lines = scrub(log.text, keys).split('\n').filter((l) => l.startsWith(REFUSAL_RECORD));
    if (lines.length === 0) return null;
    try {
      const r = JSON.parse(lines[lines.length - 1].slice(REFUSAL_RECORD.length));
      return { box: typeof r.box === 'string' ? r.box : null, words: String(r.words) };
    } catch { return null; }
  }

  /**
   * M4d am10: the Chat list of what this plan's draft really did, READ from its log.json and declaration (never from the readout, which is signed text),
   * built by the ONE function `draftStepList`; every string scrubbed. `null` when the draft left no log (the page then lists what it always did).
   * `questionOpen`: the plan asked a question and the draft has not ended (am15 item 3), so its plan-checks line is not red.
   * @param {string} dir @param {string} rel @param {string[]} keys @param {boolean} [questionOpen]
   */
  function stepListOf(dir, rel, keys, questionOpen = false) {
    const declaration = readJsonFile(dir, `${rel}/declaration.json`) ?? readJsonFile(dir, `${rel}/declaration.rejected.json`);
    const list = draftStepList({ log: readDraftLog(dir, rel), declaration, questionOpen });
    if (list === null) return null;
    const sc = (x) => scrub(String(x), keys);
    return list.map((st) => ({ ...st, label: sc(st.label), details: st.details.map(sc) }));
  }

  /** M4d am19: what ALL of this job's drafting already spent (the session folder and any Start-over chain behind it), unpriced rounds at their worst case. @param {string} dir @param {any} card */
  function draftedSoFar(dir, card) {
    return draftingSpent(dir, { ceilingUsd: capFloorFor(true, home, card) }).usd;
  }

  /**
   * M4d am16: the split of the card's Cap $ at Sign & run, from ALL of this job's drafting (the one writer of that total, `draftingSpent`). Unpriced rounds count at their
   * worst case (the picked model's Settings ceiling). `refusal` = what is left cannot pay one run round at its worst case: refused at $0.
   * @param {string} dir the draft folder @param {any} card
   */
  function potOf(dir, card) {
    const ceilingUsd = capFloorFor(true, home, card);
    const spentRead = draftingSpent(dir, { ceilingUsd });
    const split = potSplit(Number(card.capUsd), spentRead);
    const floorUsd = capFloorUsd(typeof card.job === 'string' ? card.job : '', home, card);
    const refusal = spentRead.missingEarlier ? EARLIER_MISSING_SAY : split.leftUsd < floorUsd
      ? capBelowOneRoundText(split.line, usdText(floorUsd))
      : null;
    return { split, refusal };
  }

  /**
   * One plan folder's result, READ from its files: green (spec.hash), red (a log that says not ok, or a leak marker), or null (no result yet).
   * @param {string} dir the draft folder @param {string} rel `draft` or `draft-<n>` @param {string[]} keys
   * @returns {any}
   */
  function resultOf(dir, rel, keys) {
    const v = draftVerdict(dir, rel);
    if (v.verdict === 'green') {
      const readout = readFileInside(dir, `${rel}/readout.txt`, 'named');
      const text = readout.ok ? scrub(readout.text, keys) : '';
      return { phase: 'green', hash: v.hash, readout: text, readoutHeads: readoutHeadIndexes(text), stepList: stepListOf(dir, rel, keys) };
    }
    if (v.verdict === 'red') {
      // M28 am4: the draft's own typed stop says the AI call failed; its error is the typed `callError` of the last round that threw
      const thrown = v.log?.stop === 'provider-red' ? (Array.isArray(v.log.log) ? v.log.log : []).findLast((e) => typeof e?.callError === 'string') : undefined;
      const callError = thrown === undefined ? undefined : scrub(thrown.callError, keys);
      return { phase: 'red', reds: v.reds.map((r) => scrub(r, keys)), say: callError === undefined ? RED_SAY : draftCallFailedText(callError, undefined), ...(callError === undefined ? {} : { callError }), stepList: stepListOf(dir, rel, keys) };
    }
    return null;
  }

  /**
   * A first plan (green, or red with questions), plus its revises and answer redrafts (amendments 14, 24). The ONE function that decides
   * what is signable and what phase a draft is in: the plan to look at is the NEWEST of `draft`, `draft-1`, ...; it is signable ONLY if it is
   * green AND has no question open. A newest plan with an unanswered question is `questions-open` (nothing is signable, a reload keeps it open).
   * A red or stopped newest plan means nothing is signable (an older green plan was drafted from a different card), and the card shown is the one
   * last submitted. `phase` is `revising` / `redrafting` only while the newest plan's child runs. A revise uses one of the 2; an answer redraft
   * (marked by `redraft-<n>.json`) uses none. One reader of every such fact: each `card-<n>.json`, its folder and log, its questions and answers.
   * @param {any} base @param {string} dir @param {any} first the first plan's result (green, or red that asked questions) @param {string[]} keys @param {ReturnType<typeof readQuestions>} [firstQsRead] the first plan's questions when the caller already read them
   */
  function withRevises(base, dir, first, keys, firstQsRead) {
    const names = readdirInside(dir, '.');
    const ns = names.map((n) => CARD_RE.exec(n)?.[1]).filter((x) => x !== undefined).map(Number).sort((a, b) => a - b);
    const redrafts = new Set(ns.filter((n) => readRedraftMarker(dir, n) !== null));
    const used = names.filter((n) => PLAN_DIR_RE.test(n) && !redrafts.has(Number(PLAN_DIR_RE.exec(n)?.[1]))).length;
    const revisesLeft = Math.max(0, MAX_REVISES - used);
    const newest = ns.length > 0 ? ns[ns.length - 1] : 0;
    const card = newest > 0 ? (readCard(dir, newest) ?? base.card) : base.card;
    // M4d am40: the thinking line is the newest draft's. A Drop or an Add back asks no AI (its log is a copy of the plan's it came from), so it is no newer draft.
    const newestAsked = ns.filter((n) => !readRedraftMarker(dir, n)?.rowEdit).at(-1);
    const olderDraft = (list) => (newestAsked === undefined || !Array.isArray(list) ? list : list.filter((l) => l.id !== 'thinking'));
    let reviseNo = 0;
    const revises = ns.map((n) => {
      const kind = redrafts.has(n) ? 'answers' : 'revise';
      if (kind === 'revise') reviseNo += 1;
      // M4d am15 (every line of the list): this plan's own line, from its own log, built by `reviseStepList`; the try history is in the Audit Draft group
      const rowEdit = kind === 'answers' ? readRedraftMarker(dir, n)?.rowEdit : undefined;
      const name = rowEdit ? (rowEdit.op === 'drop' ? 'a check dropped' : 'a check added') : kind === 'answers' ? 'drafted again with your answers' : `revise ${reviseNo}`;
      const running = n === newest && childRunning(dir); // C9: running first, then the result
      // the result BEFORE the log: the child writes log.json first and the result (spec.hash, or the red log itself) after, so a result we see has its log already on disk
      const res = resultOf(dir, `draft-${n}`, keys);
      const lines = reviseStepList({ log: readDraftLog(dir, `draft-${n}`), name, thinking: n === newestAsked });
      const scrubbed = lines === null ? null : lines.map((l) => ({ ...l, label: scrub(l.label, keys) }));
      if (res && res.phase === 'green') return { n, kind, phase: 'green', hash: res.hash, name, lines: scrubbed };
      if (res) return { n, kind, phase: 'red', reds: res.reds, say: res.callError !== undefined ? draftCallFailedText(res.callError, kind) : kind === 'answers' ? REDRAFT_RED_SAY : REVISE_RED_SAY, ...(res.callError !== undefined ? { callError: res.callError } : {}), name, lines: scrubbed };
      if (running) return { n, kind, phase: 'running', name };
      const logRel = draftLogName(kind, n);
      return { n, kind, name, phase: 'stopped', say: logTail(dir, logRel, keys) || DRAFT_STOPPED_SAY, refusal: refusalOf(dir, logRel, keys) };
    });
    const cur = /** @type {{ phase: string, kind: string, say?: string, refusal?: {box: string|null, words: string} | null }} */ (newest > 0 ? revises[revises.length - 1] : { phase: first.phase, kind: 'first' });
    // a first plan that asked questions did not end red, it ended by asking (open or answered): its plan-checks line is never the red one (am15 item 3)
    const firstQs = firstQsRead ?? readQuestions(join(dir, 'draft')); // the first plan's questions, read once per poll
    const asked = firstQs.questions.length > 0;
    // M22 piece I: a draft whose Schedule was saved as an old day kind (daily, weekdays, weekly) also tells the ticks it stands for, so the page opens it on the tick boxes (display only, a field of its own: the saved card is not touched)
    const scheduleTicks = card?.schedule ? ticksOfTrigger(card.schedule) : null;
    const shared = { ...base, card, ...(scheduleTicks ? { scheduleTicks } : {}), revises, revisesLeft, stepList: olderDraft(asked ? stepListOf(dir, 'draft', keys, true) : (first.stepList ?? null)) };
    const rel = newest > 0 ? `draft-${newest}` : 'draft';
    if (cur.phase === 'running') return { ...shared, phase: cur.kind === 'answers' ? 'redrafting' : 'revising' };
    if (cur.phase === 'stopped') return { ...shared, phase: 'stopped', say: cur.say, refusal: cur.refusal ?? null };
    const res = newest > 0 ? resultOf(dir, rel, keys) : first;
    // the plan's questions: any open one makes the phase `questions-open`, whatever colour the plan is (the answers are what it was waiting for)
    const q = rel === 'draft' ? firstQs : readQuestions(join(dir, rel));
    if (q.open.length > 0) {
      // the child writes its questions, THEN exits; `answer` refuses `draft-live` while it is alive, so a question is offered only once it has ended (one decider: what the phase offers, the answer door takes).
      // A child never comes back to life, so a stale "alive" only delays the offer; asked AFTER the files were read, the questions are already on disk (C9's order is for a missing result)
      if (childRunning(dir)) return { ...shared, phase: newest > 0 ? (cur.kind === 'answers' ? 'redrafting' : 'revising') : 'drafting' };
      const lineText = (line) => parseJobBox(typeof card?.job === 'string' ? card.job : '').steps[line - 1]?.text ?? null;
      const questions = q.questions.map((x) => ({ k: x.k, line: x.line, lineText: lineText(x.line), question: scrub(x.question, keys), answered: x.answer !== null, ...(x.source === 'look' ? { source: 'look', ask: x.ask, proposes: typeof x.proposal === 'string' && (x.ask === 'reading' || x.ask === 'check' || x.ask === 'action'), drops: Number.isInteger(x.ruleNo), shown: scrub(panelQuestionText(x), keys), ...(Array.isArray(x.columns) && x.columns.length > 0 ? { columns: x.columns.map((c) => scrub(c, keys)) } : {}) } : {}) }));
      return { ...shared, stepList: olderDraft(stepListOf(dir, rel, keys, true)), phase: 'questions-open', plan: rel, questions, openK: q.open[0].k, total: q.questions.length };
    }
    if (q.questions.length > 0) return { ...shared, phase: 'stopped', say: ANSWERS_NOT_DRAFTED_SAY };
    if (res.phase === 'green') {
      const answers = newest > 0 && redrafts.has(newest) ? answersOf(dir, newest, keys) : [];
      return { ...shared, phase: 'green', hash: res.hash, readout: res.readout, readoutHeads: res.readoutHeads, plan: rel, answers, ...planChecks(dir, rel) };
    }
    return { ...shared, phase: 'red', reds: res.reds, say: newest === 0 ? res.say : cur.say, ...(res.callError !== undefined ? { callError: res.callError } : {}) };
  }

  /**
   * M10 am17: `--carry <record>` for a draft that follows an earlier plan. A Revise follows the newest plan folder that has a record (`draft-<n>` newest first, then `draft`);
   * the redraft after the answers follows the plan that asked (`only`). No record, no flag: every guardrail is asked, as before.
   * @param {string} dir @param {number[]} ns the plans' numbers @param {string} [only] the one plan folder (relative)
   * @returns {string[]}
   */
  /**
   * The ONE writer of an answer-style redraft (M4e am24): `card-<n>.json`, `prose-<n>.txt` and the marker `redraft-<n>.json` written once ('wx'), then
   * `fwdloop draft` as a detached child. A failure removes what it wrote (and `undoToo`) and says so; the redraft uses none of the revises.
   * @param {{id: string, dir: string, v: any, vet: any, env: any, marker: any, argvOf: (n: number, proseFile: string, realRoot: string) => string[], failSay: (code: string) => string, undoToo?: string[]}} o
   */
  function startRedraft({
    id, dir, v, vet, env, marker, argvOf, failSay, undoToo = [],
  }) {
    const n = Math.max(0, ...v.revises.map((x) => x.n)) + 1;
    const files = [cardFileName(n), `prose-${n}.txt`, redraftFileName(n)].map((f) => join(dir, f));
    const undo = () => { for (const f of [...files, ...undoToo]) rmSync(f, { force: true }); };
    let child;
    try {
      writeFileSync(files[0], `${JSON.stringify(vet.card, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
      writeFileSync(files[1], vet.prose, { mode: 0o600, flag: 'wx' });
      writeFileSync(files[2], `${JSON.stringify(marker)}\n`, { mode: 0o600, flag: 'wx' });
      child = spawnDetached({ bin, argv: argvOf(n, files[1], realpathSync(root)), env, logPath: join(dir, draftLogName('answers', n)) });
    } catch (e) {
      undo();
      return { status: 500, body: { ok: false, refused: 'spawn', say: failSay(String(/** @type {any} */ (e)?.code ?? 'error')), draftId: id } };
    }
    child.on('error', () => {});
    writePidFile(dir, child);
    return { status: 202, body: { ok: true, draftId: id, n, redrafting: true } };
  }

  function carryArgv(dir, ns, only) {
    const rels = only === undefined ? [...ns].sort((a, b) => b - a).map((x) => `draft-${x}`).concat('draft') : [only];
    const rel = rels.find((r) => readFileInside(join(dir, r), RECORD_FILE, 'named').ok);
    return rel === undefined ? [] : ['--carry', recordPath(join(dir, rel))];
  }

  /**
   * What the human is shown beside a green plan at sign: "Checked" (built by `checkedLines` from the plan's typed closes, never model text) and
   * "Not checked" (the drafter's own list, always with its label). Read-only; neither is signed or in the hash. @param {string} dir @param {string} rel
   */
  function planChecks(dir, rel) {
    const { declaration: decl, parsed } = readPlanTexts(dir, rel);
    const kept = readKept(dir, rel).kept;
    const opts = {
      ...(parsed?.ok === true ? { askLines: parsed.arbiter.asks.map((x) => x.line), lines: parsed.lines, csvRoles: csvRolesOf(parsed.arbiter) } : { hasAsk: true }),
      ...(Array.isArray(kept) ? { keptChecks: kept.filter((k) => k && k.check).map((k) => ({ line: k.line, check: k.check })), keptWords: KEPT_WORDS } : {}),
    };
    const ncFile = readNotCheckedFile(dir, rel);
    const view = notCheckedView(ncFile.notChecked, decl);
    // M16 item 5: the plan card's list - the rows with their tags and Drop, the suggestions with Add - read from the card the draft saved (src/cardlist.js); a plan without a list has none
    // M19 am6: a saved draft with a signed list draws its card rows read from the plan (a card saved with the old words is rebuilt); the suggestions, the restorable rows and the Drop flags are the saved card's
    const savedLog = cardLinesOf(decl).size > 0 ? readDraftLog(dir, rel) : undefined;
    const card = savedLog?.checkCard && parsed?.ok === true && Array.isArray(savedLog.checkCard.rows)
      ? planCard(savedLog.checkCard, { declaration: decl, lines: parsed.lines, csvRoles: csvRolesOf(parsed.arbiter), kept: Array.isArray(kept) ? kept.filter((/** @type {any} */ k) => k && Number.isInteger(k.line)) : [], log: savedLog.log })
      : savedLog?.checkCard;
    const list = card && Array.isArray(card.rows) && Array.isArray(card.suggested) ? { lines: [...cardLinesOf(decl)].sort((a, b) => a - b), rows: card.rows, notChecked: Array.isArray(card.notChecked) ? card.notChecked : [], suggested: card.suggested, restorable: Array.isArray(card.restorable) ? card.restorable : [] } : null;
    // M16 P4c (bareloop's plan view): the job's lines with their `~` rules (the signed text's own, split at its "; " joins) and the two checks every step has; a plan with a list draws them
    const planLines = parsed?.ok === true ? parsed.lines.map((/** @type {any} */ l) => ({ n: l.n, text: l.text, rules: l.guardrail ? l.guardrail.split('; ') : [] })) : [];
    // M13 am11: the job's action (its last line, when the AI named it or the person agreed or typed it), drawn as `› line <n> writes everything before it [agent]` (no Drop, am11c)
    const act = readDraftLog(dir, rel)?.action;
    const action = isRec(act) && Number.isInteger(act.line) && act.dropped !== true ? { line: act.line, ...(act.by === 'agent' || act.by === 'you' ? { by: act.by } : {}) } : null;
    return {
      ...(action ? { action } : {}), checked: checkedLines(decl, opts), notChecked: { ...view, notCheckedWord: LOOK.notCheckedTail, ...(ncFile.by ? { by: ncFile.by } : {}), rows: ncRowsOf(view.items, ncFile.by ?? {}) }, ...(list ? { list, planLines, always: [...EVERY_STEP_TEXTS] } : {}),
    };
  }

  /** The answers an answer-redraft was drafted with, as the marker recorded them: `[{ line, lineText, question, answer }]` (scrubbed). @param {string} dir @param {number} n @param {string[]} keys */
  function answersOf(dir, n, keys) {
    const rec = readRedraftMarker(dir, n);
    const card = readCard(dir, n);
    const steps = parseJobBox(typeof card?.job === 'string' ? card.job : '').steps;
    return (Array.isArray(rec?.answers) ? rec.answers : []).map((a) => ({
      line: a.line, lineText: steps[a.line - 1]?.text ?? null, question: scrub(String(a.question), keys), answer: scrub(String(a.answer), keys),
    }));
  }

  /** the card as kept: a plan with no sheet to ask about keeps the card as typed @param {any} card @param {Record<string, any>} answers */
  const withLastRow = ({ lastRow: _old, ...card }, answers) => (Object.keys(answers).length === 0 ? card : { ...card, lastRow: answers });

  /** Draft ids, newest first. */
  const listIds = () => {
    const d = draftsDir();
    return d === null ? [] : readdirInside(d, '.').filter((n) => ID_RE.test(n)).sort().reverse();
  };

  const view = (id, keys) => {
    const d = draftsDir();
    return d === null ? null : readDraft(join(d, id), id, keys);
  };

  /** The one request-time read of the keys door: the merged env (scrub list + child env) or null on its refusal. */
  const keysNow = () => {
    const loaded = loadEnv();
    return { loaded, keys: providerKeys(loaded) };
  };

  /**
   * The one reader both sign calls share: a well-formed id, a readable draft, phase `green` (so not abandoned, signed, red,
   * drafting or stopped), and the flow name from its own `target.json`.
   * @param {string} id
   */
  function greenDraft(id) {
    const no = (status, refused, say) => ({ ok: false, reply: { status, body: { ok: false, refused, ...(say ? { say } : {}) } } });
    if (!ID_RE.test(id)) return no(404, 'no-such-draft');
    const dd = draftsDir();
    const dir = dd === null ? null : join(dd, id);
    const v = dir === null ? null : readDraft(dir, id, keysNow().keys);
    if (dir === null || v === null || v.card === null) return no(404, 'no-such-draft');
    // amendments 24/25: a plan with a question open is never signed from here; signDraft refuses it again from the plan folder (the same check)
    if (v.phase === 'questions-open') return no(409, 'question-open', OPEN_QUESTION_PANEL);
    if (v.phase !== 'green') return no(409, 'not-green', draftNotGreenSignText(v.phase));
    const name = readTargetName(join(dir, v.plan));
    if (name === null) return no(409, 'no-name', NO_FLOW_NAME_SAY);
    return {
      ok: true, v: /** @type {any} */ (v), name, dir,
    };
  }

  /**
   * M4d amendment 6 item 6: the model the card picked must still be a ticked, priced line of a provider that has its key set up; nothing ticked says
   * what to do. `[]` = fine. Reads Settings now, at the click: a line unticked since Chat drew its menu is refused by name, at $0.
   * @param {any} card @param {{ keyNames?: string[] }} loaded @returns {{ field: string, say: string }[]}
   */
  function modelRefusal(card, loaded) {
    const no = (say) => [{ field: 'model', say }];
    let config;
    try { config = readPriceConfig(home); } catch { return no(SETTINGS_UNREADABLE_SPENT); }
    const rows = loaded.keyNames ?? [];
    if (typeof card.provider !== 'string' || card.provider === '' || typeof card.model !== 'string' || card.model === '') {
      return no(tickedLines(config, rows).length === 0 ? TICK_A_MODEL_SPENT : PICK_A_MODEL_SPENT);
    }
    if (!rows.includes(card.provider)) return no(providerNotSetUpText(card.provider));
    const u = resolveUsableModel(card.provider, { config, model: card.model });
    return u.ok ? [] : no(`${u.say} ${TAIL.spent}`);
  }

  /** M13 am11: with a Destination on the card the prose carries a tentative send on the last line; the draft child asks the AI whether it is the action. @param {any} card */
  const actionArgv = (card) => (typeof card.destination === 'string' && card.destination !== '' ? ['--action', 'check'] : []);

  /** The flags that make a draft child use the card's model and thinking choice. @param {any} card */
  const modelArgv = (card) => ['--model', card.model, '--provider', card.provider, ...(card.thinking === true ? ['--thinking'] : []),
    // M13 piece 4: the card's Flow type and MCP ride every draft of the job (first, revised, redrafted)
    ...(card.flowType ? ['--flow-type', card.flowType, '--mcp', card.mcp] : [])];

  /**
   * The $0 checks both a first draft and a revise run on the card as submitted: the card's own checks (a key value, the flow name,
   * every field), then the monthly room for its cap. `{ ok: true, card, prose }` or `{ ok: false, reply }`. Writes nothing.
   * M4d am19 items 2-3: `priorUsd` = what this job's drafting already spent; the month is checked for what is LEFT of the cap, not the whole cap again.
   * @param {any} body @param {{ ok: boolean, env: Record<string, string|undefined>, keyNames?: string[] }} loaded @param {number} [priorUsd]
   * @returns {{ ok: true, card: any, prose: string }|{ ok: false, reply: { status: number, body: any } }}
   */
  function vetCard(body, loaded, priorUsd = 0, runOf = /** @type {string|undefined} */ (undefined)) {
    const card = cardFields(body);
    const checked = checkCard(card, { root: realpathSync(root), keys: providerKeys(loaded), home, runOf });
    const modelSays = modelRefusal(card, loaded);
    if (!checked.ok || modelSays.length > 0) return { ok: false, reply: { status: 400, body: { ok: false, refused: 'card', refusals: [...(checked.ok ? [] : checked.refusals), ...modelSays] } } };
    // M4d am24: a Cap at or below what the earlier draft already spent is refused with the Cap note's words, before anything is made
    if (capNotAboveSpent(Number(card.capUsd), priorUsd)) {
      return { ok: false, reply: { status: 400, body: { ok: false, refused: 'card', refusals: [{ field: 'capUsd', say: capAboveSpentText(priorUsd, capFloorFor(true, home, card)) }] } } };
    }
    // amendment 4 item 1: a cap that does not fit this month refuses here too, at $0, with the one refusal text (the page's red note is only a courtesy)
    const claim = monthlyClaim(Math.max(0, Number(card.capUsd) - priorUsd));
    if (claim && 'problem' in claim) return { ok: false, reply: { status: 409, body: { ok: false, refused: 'monthly', say: monthlyUnreadableText(claim.problem) } } };
    if (claim && !claim.ok) return { ok: false, reply: { status: 400, body: { ok: false, refused: 'card', refusals: [{ field: 'capUsd', say: monthlyRefusalText(claim.room) }] } } };
    return { ok: true, card, prose: checked.prose };
  }

  return {
    /** `GET /api/author/flows`, each listed job carrying its trigger card (M9 piece 5): the typed trigger, its words, and why it cannot be set (no good run yet). */
    flows() {
      const r = flowsDoor.flows();
      if (r.status !== 200 || !Array.isArray(r.body.flows)) return r;
      return { ...r, body: { ...r.body, flows: r.body.flows.map((f) => ({ ...f, trigger: triggerDoor.card(f.flow) })) } };
    },
    /** `GET /api/author/run-again`, its flow entry carrying the trigger card like the list's entries do. @param {string|null} flow @param {string|null} runId */
    runAgain(flow, runId) {
      const r = /** @type {any} */ (flowsDoor.runAgain(flow, runId));
      if (r.status !== 200 || !r.body.flow) return r;
      return { ...r, body: { ...r.body, flow: { ...r.body.flow, trigger: triggerDoor.card(r.body.flow.flow) } } };
    },
    /** M4b am4 item 7: how many drafts are open for `whoami` and the launcher's stop warning: the card `live()` returns (the newest draft not abandoned or signed), 0 or 1. */
    openDrafts() { return this.live().body.draft ? 1 : 0; },
    run: flowsDoor.run,
    reuseCheck: (b) => flowsDoor.reuseCheck(b),
    runPrepare: flowsDoor.runPrepare,
    trigger: triggerDoor,
    resumePrepare: resumeDoor.prepare,
    resumeForm: resumeDoor.form,
    resume: resumeDoor.resume,

    /**
     * `GET /api/author/monthly-check?cap=<usd>`: the note under Cap, one read-only check. `{ text, red }` is what to show (red =
     * the cap does not fit this month); `floorUsd` is the smallest cap that funds one round of a model step, for the page's
     * floor line (am20: `Cap $X is below one drafting|run round's worst case for <model>, $Y. …`, `kind` picks the word). A cap that is not a number above 0 gets no note. Never spends, never writes.
     * @param {unknown} cap @param {string|null} [spent] what a resumed run has already spent (amendment 4 item 4) @param {{ provider?: string, model?: string, flow?: string }|null} [pick] the card's picked model, or (a Run / Resume) the flow whose recorded model it @param {string} [kind] 'run' for Run a signed flow and Resume, else the Chat card's 'drafting' is: its own prices are the floor (M4d am6)
     */
    monthlyCheck(cap, spent = null, pick = null, kind = 'drafting', draftId = /** @type {string|null} */ (null)) {
      const n = Number(cap);
      // a Resume / Run names its flow: the model recorded beside the signed job is the one whose prices are the floor
      const recorded = pick?.flow !== undefined && checkFlowName(pick.flow).ok ? readModelRecord(join(root, pick.flow)) : null;
      const floor = capFloorOf(true, home, recorded ?? pick);
      const floorUsd = floor.usd;
      // M4d am20: the sentence names the typed cap, so it is written here per cap (one writer, `capTooSmallText`); '' when the cap is not under the floor
      const floorText = Number.isFinite(n) && n > 0 && n < floorUsd ? capTooSmallText(kind === 'run' ? 'run' : 'drafting', n, floorUsd, String(floor.model)) : '';
      if (typeof cap !== 'string' || cap.trim() === '' || !Number.isFinite(n) || n <= 0) return { status: 200, body: { ok: true, text: '', red: false, floorUsd, floorText } };
      // a Resume (amendment 4 item 1): only what the run still has to spend is held, so the note asks for `cap - spent`; a cap not above
      // what is spent says so in the door's own words (red)
      const spentUsd = typeof spent === 'string' && spent.trim() !== '' && Number.isFinite(Number(spent)) && Number(spent) > 0 ? Number(spent) : 0;
      // M4d am21 item 1: a card that belongs to a draft (a revise, or the Start over about to be made) is checked for the pot LEFT, as the doors do
      const dd = draftsDir();
      const priorDir = typeof draftId === 'string' && ID_RE.test(draftId) && dd !== null && listIds().includes(draftId) ? join(dd, draftId) : null;
      const priorUsd = priorDir === null ? 0 : draftingSpent(priorDir, { ceilingUsd: floorUsd }).usd;
      // M4d am23: a cap at or below what is already spent (a Resume's run, or the earlier draft's drafting) is red in the one sentence
      const alreadyUsd = spentUsd + priorUsd;
      if (capNotAboveSpent(n, alreadyUsd)) {
        return { status: 200, body: { ok: true, text: capAboveSpentText(alreadyUsd, floorUsd), red: true, floorUsd, floorText } };
      }
      const claim = monthlyClaim(Math.max(0, n - alreadyUsd));
      if (claim === null || 'problem' in claim) return { status: 200, body: { ok: true, text: '', red: false, floorUsd, floorText } };
      return { status: 200, body: { ok: true, ...monthlyNote(claim), floorUsd, floorText } };
    },

    /**
     * `GET /api/author/models` (M4d amendment 6 item 6): what Chat's Model menu offers - every ticked, priced line of a provider whose key is set up, as
     * "provider · model" - and, per line, whether "Thinking on" can change (`canChange`; bareagent's answer through `src/thinking.js`, am7). Read-only.
     */
    models() {
      const { loaded } = keysNow();
      let config;
      try { config = readPriceConfig(home); } catch { return { status: 200, body: { ok: true, lines: [], say: SETTINGS_UNREADABLE } }; }
      const lines = tickedLines(config, loaded.keyNames ?? []).map((l) => {
        const row = resolveSlot(l.slot, { config });
        const support = thinkingSupport(row.shape, l.model, { baseUrl: row.baseUrl }); // the Base URL lets bareagent resolve the row by its host, as its request path does
        return { ...l, thinking: { support, canChange: support !== false, say: support === false ? THINKING_FIXED_SAY : (support === 'unverified' ? THINKING_UNVERIFIED_SAY : '') } };
      });
      return { status: 200, body: { ok: true, lines, say: lines.length === 0 ? TICK_A_MODEL : '' } };
    },

    /** The starter's "this run's start is in phase `starting`" for the Runs list and a run's page (`startingFor`, the ONE rule). @param {string} flow @param {string} runId */
    startingRun(flow, runId) { return starter.startingFor(flow, keysNow().keys, runId) !== null; },
    /** `startingRun` for a call that asks it about every run: the start folders are read once, now. @returns {(flow: string, runId: string) => boolean} */
    startingRuns() {
      const now = new Set([...starter.startingNow(keysNow().keys)].map((v) => `${v.flow}/${v.runId}`));
      return (flow, runId) => now.has(`${flow}/${runId}`);
    },

    /** `GET /api/author/start/:startId`: the start's phase, read from its files. @param {string} id */
    startGet(id) { return starter.get(id, keysNow().keys); },

    /** `POST /api/author/start/:startId/clear`: dismiss a refused start. @param {string} id */
    startClear(id) { return starter.clear(id, keysNow().keys); },

    /**
     * `POST /api/author/draft`: card -> $0 checks -> one detached `fwdloop draft` -> 202 { draftId }. Nothing is created
     * on a refusal. Synchronous on purpose (see the file header).
     * @param {any} body
     * @returns {{ status: number, body: any }}
     */
    start(body) {
      /** @type {{flow: string, fromRun: string}|null} */
      let runOf = null;
      // M6 am6: a Reuse card drafts only when a job field changed; the server compares the card's job with the signed one, here, before any money or folder
      if (body?.reuseOf && typeof body.reuseOf.flow === 'string') {
        const signedKey = flowsDoor.signedJobKey(body.reuseOf.flow);
        if (signedKey === null) return { status: 400, body: { ok: false, refused: 'reuse-flow', say: reuseNotSignedText(body.reuseOf.flow) } };
        if (jobKeyOfCard(String(body.job ?? '')) === signedKey) {
          // M6 am9: a RED run (`[✗]`, by the panel's own glyph rule, read here) always drafts, job changed or not; the unchanged job's new plan is a run of the SAME workflow
          if (!flowsDoor.runIsRed(body.reuseOf.flow, body.reuseOf.fromRun)) return { status: 409, body: { ok: false, refused: 'job-unchanged', say: NO_JOB_FIELD_CHANGED } };
          runOf = { flow: body.reuseOf.flow, fromRun: body.reuseOf.fromRun };
          body = { ...body, flowName: runOf.flow };
        }
      }
      const { loaded, keys } = keysNow();
      if (!loaded.ok) return { status: 409, body: { ok: false, refused: 'keys-file', say: String(loaded.refusal) } };
      const dd = draftsDir();
      if (dd === null) return { status: 400, body: { ok: false, refused: 'root', say: FLOWS_FOLDER_MISSING } };
      // M4d am19 item 3 / am21 items 1-2: a Start over keeps the pot. The month is checked for the cap LEFT after the earlier session's drafting (the chain behind it too);
      // an earlier draft that is gone is never counted as $0: refused here, at $0, in words
      const startedFrom = body?.startedOverFrom;
      let priorUsd = 0;
      /** @type {string[]} */
      let carryFrom = [];
      if (startedFrom !== undefined && startedFrom !== null && startedFrom !== '' && typeof startedFrom !== 'string') {
        return { status: 400, body: { ok: false, refused: 'started-over-from', say: STARTED_OVER_FROM_BAD } };
      }
      if (typeof startedFrom === 'string' && startedFrom !== '') {
        if (!ID_RE.test(startedFrom) || !listIds().includes(startedFrom)) return { status: 400, body: { ok: false, refused: 'earlier-missing', say: EARLIER_MISSING_SAY } };
        const spent = draftingSpent(join(dd, startedFrom), { ceilingUsd: capFloorFor(true, home, cardFields(body)) });
        if (spent.missingEarlier) return { status: 400, body: { ok: false, refused: 'earlier-missing', say: EARLIER_MISSING_SAY } };
        priorUsd = spent.usd;
        // M10 am20: a Start over carries the picks of the plan it starts over from, through the same record path as a Revise
        carryFrom = carryArgv(join(dd, startedFrom), (view(startedFrom, keys)?.revises ?? []).map((x) => x.n));
      }
      const vet = vetCard(body, loaded, priorUsd, runOf?.flow);
      if (!vet.ok) return vet.reply;
      const { card } = vet;
      for (const id of listIds()) {
        const v = view(id, keys);
        if (v && LIVE_PHASES.has(v.phase)) {
          return { status: 409, body: { ok: false, refused: 'draft-live', draftId: id, say: draftAlreadyRunningText('start') } };
        }
      }
      // M28 items 1-2: Draft and Start over ask about each sheet's last row before any AI call
      const asked = lastRowDoor(parseInputLines(card.inputs), body?.lastRow);
      if (asked.reply) return asked.reply;
      const id = newId();
      const dir = join(dd, id);
      mkdirSync(dd, { recursive: true, mode: 0o700 });
      mkdirSync(dir, { mode: 0o700 });
      const proseFile = join(dir, 'prose.txt');
      writeFileSync(join(dir, cardFileName()), `${JSON.stringify(withLastRow(card, asked.answers), null, 2)}\n`, { mode: 0o600 });
      // amendment 14 item 6: a Start over names the draft it started over from; write-once, here only. An id that is not one of this panel's drafts is ignored.
      const from = body?.startedOverFrom;
      if (typeof from === 'string' && ID_RE.test(from) && listIds().includes(from)) {
        writeFileSync(join(dir, STARTED_OVER_FILE), `${JSON.stringify({ startedOverFrom: from })}\n`, { mode: 0o600, flag: 'wx' });
      }
      if (runOf !== null) writeFileSync(join(dir, RUN_OF_FILE), `${JSON.stringify(runOf)}\n`, { mode: 0o600, flag: 'wx' });
      writeFileSync(proseFile, vet.prose, { mode: 0o600 });
      let child;
      try {
        child = spawnDetached({
          bin, argv: ['draft', proseFile, '--out', join(dir, 'draft'), '--root', realpathSync(root), '--name', card.flowName, ...carryFrom, ...modelArgv(card), ...actionArgv(card), ...lastRowArgv(asked.answers)], env: loaded.env, logPath: join(dir, 'child.log'),
        });
      } catch (e) {
        return { status: 500, body: { ok: false, refused: 'spawn', say: draftNotStartedText(/** @type {any} */ (e)?.code ?? 'error'), draftId: id } };
      }
      child.on('error', () => {}); // a later spawn failure leaves no pid-backed child: the draft then reads as stopped
      writePidFile(dir, child);
      return { status: 202, body: { ok: true, draftId: id } };
    },

    /**
     * `POST /api/author/:id/sign-prepare` (the first click of "Sign & run"): what the human is about to sign — the readout, the
     * hash, the flow name, the cap. GREEN drafts only. Writes nothing: the page holds the hash it was shown, and `sign`
     * re-reads everything from disk.
     * @param {string} id
     */
    signPrepare(id, body) {
      const seen = greenDraft(id);
      if (!seen.ok) return seen.reply;
      // M28 item 2: Sign & run uses the draft's answer, and asks again when the file changed since
      const asked = lastRowDoor(parseInputLines(seen.v.card.inputs ?? ''), body?.lastRow, seen.v.card.lastRow);
      if (asked.reply) return asked.reply;
      const pot = potOf(seen.dir, seen.v.card);
      if (pot.refusal !== null) return { status: 400, body: { ok: false, refused: 'pot-empty', say: pot.refusal, split: pot.split } };
      return {
        status: 200,
        body: {
          ok: true, split: pot.split, draftId: id, hash: seen.v.hash, flowName: seen.name, capUsd: seen.v.card.capUsd, readout: seen.v.readout, answers: seen.v.answers, checked: seen.v.checked, notChecked: seen.v.notChecked, runId: nextRunId(join(root, seen.name)),
        },
      };
    },

    /**
     * `POST /api/author/:id/sign` body `{ hash, runId? }`: sign and start the run — only when the draft is green and
     * not abandoned/signed and the hash is the one on disk (M4e amendment 2: the second click, no typed name). Then the SAME `signDraft` as `fwdloop sign`, `signed.json`, and the ONE run start. Any mismatch
     * refuses by name, signs nothing, writes nothing, spends nothing. Fully synchronous (no await between the checks and the
     * writes), so two sign POSTs together sign once: the second reads the first's `signed.json` and is refused.
     * @param {string} id @param {any} body
     */
    sign(id, body) {
      const { loaded } = keysNow();
      if (!loaded.ok) return { status: 409, body: { ok: false, refused: 'keys-file', say: String(loaded.refusal) } };
      const seen = greenDraft(id);
      if (!seen.ok) return seen.reply;
      const { v, name, dir } = seen;
      const b = body && typeof body === 'object' ? body : {};
      // amendment 4 item 2: a cap that cannot fund one round of the first model step is never signed (it would cap-halt at $0 spent)
      const floor = capFloorOf(parseJobBox(typeof v.card.job === 'string' ? v.card.job : '').steps.some((s) => s.ask === null), home, v.card);
      if (Number(v.card.capUsd) < floor.usd) return { status: 400, body: { ok: false, refused: 'cap-too-small', say: capTooSmallText('drafting', Number(v.card.capUsd), floor.usd, String(floor.model)) } };
      const pot = potOf(dir, v.card);
      if (pot.refusal !== null) return { status: 400, body: { ok: false, refused: 'pot-empty', say: pot.refusal, split: pot.split } };
      if (typeof b.hash !== 'string' || b.hash !== v.hash) {
        return { status: 409, body: { ok: false, refused: 'stale-hash', say: SHOWN_PLAN_CHANGED } };
      }
      // everything the run needs is checked BEFORE signing, so a refusal never leaves a signed flow with no run
      const inputs = parseInputLines(typeof v.card.inputs === 'string' ? v.card.inputs : '');
      const bad = checkInputRows(inputs);
      if (bad.length > 0) return { status: 400, body: { ok: false, refused: 'inputs', refusals: bad } };
      // '' = no typed id: the start claims the next `run-<n>` (M4e amendment 3); a typed one is checked here, before signing
      let runId = typeof b.runId === 'string' ? b.runId : '';
      if (runId !== '') {
        const run = starter.checkRun(name, runId);
        if (!run.ok) return { status: 400, body: { ok: false, refused: 'run-id', say: run.say } };
      }
      const asked = lastRowDoor(inputs, b.lastRow, v.card.lastRow);
      if (asked.reply) return asked.reply;
      const signedBy = userInfo().username;
      // M6 am9: a red run's redraft of an unchanged job is signed as the plan of a NEW run of the same workflow (the workflow's files are not written)
      const runOfRec = readJsonFile(dir, RUN_OF_FILE);
      const asRunOf = typeof runOfRec?.flow === 'string' ? { flow: runOfRec.flow } : undefined;
      if (asRunOf !== undefined && runId !== '') return { status: 400, body: { ok: false, refused: 'run-id', say: RUN_NAME_NOT_TYPED } };
      // M13 piece 5 (signed item 7): the card's Schedule row is checked now, on the plan about to be signed, so a refusal never leaves a signed job without its schedule. A plan that becomes the next
      // run of its workflow signs no job, so it signs no schedule: the workflow keeps the one it has.
      let cardSchedule = null;
      if (asRunOf === undefined && v.card.schedule) {
        const { declaration: planDecl, parsed: parsedPlan } = readPlanTexts(join(dir, v.plan));
        if (!parsedPlan || !parsedPlan.ok || !planDecl) return { status: 409, body: { ok: false, refused: 'schedule', say: SCHEDULE_PLAN_UNREADABLE } };
        const planned = triggerDoor.cardSchedule(v.card.schedule, { arbiter: parsedPlan.arbiter, declaration: planDecl });
        if (!planned.ok) return { status: 400, body: { ok: false, refused: 'schedule', say: planned.say } };
        cardSchedule = planned.trigger;
      }
      const result = signDraft({
        dir: join(dir, v.plan), approve: v.hash, signedBy, env: loaded.env, keyNames: loaded.keyNames, sessionDir: dir, surface: 'panel', ...(asRunOf ? { asRunOf } : {}),
      });
      if (!result.ok) {
        const keys = providerKeys(loaded);
        return { status: 409, body: { ok: false, refused: 'sign-refused', say: SIGN_CHECKS_FAILED, reds: plainReds(result.reds).map((r) => scrub(String(r), keys)) } };
      }
      if (asRunOf !== undefined) runId = result.runId;
      writeFileSync(join(dir, 'signed.json'), `${JSON.stringify({
        at: new Date().toISOString(), signedBy, hash: v.hash, flow: name, runId: runId === '' ? null : runId,
      })}\n`, { mode: 0o600 });
      // M4d am16 item 1: the first run gets what is LEFT of the card's cap after drafting, as its own signed values (the flow stays signed at the card's cap, and
      // every later run that does not draft gets the whole of it). Nothing spent on drafting = no values file = the whole cap.
      let values = null;
      // M13 am11a 2: a job with an action and no Ask line keeps the card's Ask wait (the stop before the action waits that long) in the same signed values as the Destination and the Cap
      const cardWait = typeof v.card?.askWait === 'string' ? v.card.askWait.trim().toLowerCase() : '';
      const parsedNow = readPlanTexts(join(dir, v.plan)).parsed;
      const actionWait = parsedNow && parsedNow.ok && parsedNow.arbiter.asks.length === 0 && parsedNow.arbiter.sends.length === 1 && parseWaitMs(cardWait) !== null ? { line: String(parsedNow.arbiter.sends[0].line), wait: cardWait } : null;
      if (pot.split.spentUsd > 0 || (actionWait !== null && parseWaitMs(actionWait.wait) !== DEFAULT_ACTION_WAIT_MS)) {
        const parsed = parsedNow;
        if (parsed && parsed.ok) {
          const own = flowValues(parsed.arbiter);
          const vals = { ...own, capUsd: pot.split.spentUsd > 0 ? pot.split.leftUsd : own.capUsd, ...(actionWait === null ? {} : { askWaits: { ...own.askWaits, [actionWait.line]: actionWait.wait } }) };
          values = { flow: name, flowSignatureHash: result.signature.flow, version: 0, values: vals, hash: valuesHash({ flow: name, flowSignatureHash: result.signature.flow, runId: null, version: 0, values: vals }), signedBy, at: new Date().toISOString() };
        }
      }
      const started = starter.start({
        kind: 'sign', flow: name, runId, sources: inputs.map((r) => ({ role: r.role, path: r.path })), values, ...(asRunOf ? { planRun: true, pick: result.modelPick ?? null } : {}), lastRow: asked.answers,
      }, loaded);
      // M13 piece 5 (signed item 7): the same sign writes the job's schedule.json, OFF; the panel turns it on after the job's first green run. `from` = the run this sign started.
      if (cardSchedule !== null) triggerDoor.signSchedule({ flow: name, flowSignatureHash: result.signature.flow, trigger: cardSchedule, from: started.status === 202 && typeof started.body.runId === 'string' ? started.body.runId : null, signedBy });
      if (started.status !== 202) return { status: started.status, body: { ...started.body, signed: true, flow: name, say: signedNotStartedText(started.body.say) } };
      return { status: 202, body: { ...started.body, signed: true } };
    },

    /**
     * `POST /api/author/:id/revise` body = the card fields, as `POST /api/author/draft` takes them (M4e amendment 14): the human's edited
     * card on a draft whose first plan was green -> the same $0 checks as a first draft -> `card-<n>.json` + `prose-<n>.txt` (write-once)
     * -> one detached plain `fwdloop draft prose-<n>.txt --out draft-<n>` -> 202. The model gets the card only. Up to MAX_REVISES per
     * draft; a refusal makes no model call and writes nothing. A body carrying a note (`text`/`note`) is refused: nothing the human types
     * goes to the model as a note. Synchronous, like `start`.
     * @param {string} id @param {any} body
     */
    revise(id, body) {
      const { loaded, keys } = keysNow();
      if (!loaded.ok) return { status: 409, body: { ok: false, refused: 'keys-file', say: String(loaded.refusal) } };
      if (!ID_RE.test(id)) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      if (body && typeof body === 'object' && ('text' in body || 'note' in body)) {
        return { status: 400, body: { ok: false, refused: 'note', say: REVISE_NOTE_REFUSED } };
      }
      const dd = draftsDir();
      const dir = dd === null ? null : join(dd, id);
      const v = dir === null ? null : /** @type {any} */ (readDraft(dir, id, keys));
      if (dir === null || v === null || v.card === null) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      if (REVISE_PHASES.includes(v.phase)) return { status: 409, body: { ok: false, refused: 'draft-live', say: PLAN_BEING_DRAFTED } };
      if (v.phase === 'questions-open') return { status: 409, body: { ok: false, refused: 'question-open', say: QUESTION_STILL_OPEN } };
      // only a draft whose first plan was green has revises (`withRevises` is the one reader that sets them)
      if (!Array.isArray(v.revises)) return { status: 409, body: { ok: false, refused: 'not-revisable', say: notRevisableText(v.phase) } };
      if (v.revisesLeft <= 0) return { status: 409, body: { ok: false, refused: 'no-revises-left', say: noRevisesLeftText(MAX_REVISES) } };
      if (childRunning(dir)) return { status: 409, body: { ok: false, refused: 'draft-live', say: DRAFT_STILL_FINISHING } };
      if (draftingSpent(dir).missingEarlier) return { status: 400, body: { ok: false, refused: 'earlier-missing', say: EARLIER_MISSING_SAY } };
      const vet = vetCard(body, loaded, draftedSoFar(dir, v.card), readJsonFile(dir, RUN_OF_FILE)?.flow);
      if (!vet.ok) return vet.reply;
      for (const other of listIds()) {
        if (other === id) continue;
        const ov = view(other, keys);
        if (ov && LIVE_PHASES.has(ov.phase)) {
          return { status: 409, body: { ok: false, refused: 'draft-live', draftId: other, say: draftAlreadyRunningText('revise') } };
        }
      }
      // M28 item 2: Revise asks again
      const asked = lastRowDoor(parseInputLines(vet.card.inputs), body?.lastRow);
      if (asked.reply) return asked.reply;
      const n = Math.max(0, ...v.revises.map((x) => x.n)) + 1;
      const proseFile = join(dir, `prose-${n}.txt`);
      writeFileSync(join(dir, cardFileName(n)), `${JSON.stringify(withLastRow(vet.card, asked.answers), null, 2)}\n`, { mode: 0o600, flag: 'wx' });
      writeFileSync(proseFile, vet.prose, { mode: 0o600, flag: 'wx' });
      let child;
      try {
        child = spawnDetached({
          bin,
          argv: ['draft', proseFile, '--out', join(dir, `draft-${n}`), '--root', realpathSync(root), '--name', vet.card.flowName, ...carryArgv(dir, v.revises.map((x) => x.n)), ...modelArgv(vet.card), ...actionArgv(vet.card), ...lastRowArgv(asked.answers)],
          env: loaded.env,
          logPath: join(dir, draftLogName('revise', n)),
        });
      } catch (e) {
        return { status: 500, body: { ok: false, refused: 'spawn', say: reviseNotStartedText(/** @type {any} */ (e)?.code ?? 'error'), draftId: id } };
      }
      child.on('error', () => {});
      writePidFile(dir, child);
      return { status: 202, body: { ok: true, draftId: id, n } };
    },

    /**
     * `POST /api/author/:id/answer` body `{ k, answer }` (M4e amendments 24, 25): the human's answer to the plan's question `k` of `n`, one at a time.
     * A blank answer is refused and the question stays open; there is no skip. The answer is written ONCE ('wx') as `<plan>/answer-<k>.json`. After
     * the LAST answer the plan is drafted again as a fresh plain `fwdloop draft --no-questions` child (it never asks), from the submitted card with
     * each answer added word for word as a `~` guardrail under its line (the one `applyAnswers`, then the one `cardToProse`). It is booked as
     * an answer redraft (`redraft-<n>.json`), not a revise: it uses none of the 2. Synchronous, like `revise`; a refusal at $0 writes nothing.
     * @param {string} id @param {any} body
     */
    answer(id, body) {
      const { loaded, keys } = keysNow();
      if (!loaded.ok) return { status: 409, body: { ok: false, refused: 'keys-file', say: String(loaded.refusal) } };
      if (!ID_RE.test(id)) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      const dd = draftsDir();
      const dir = dd === null ? null : join(dd, id);
      const v = dir === null ? null : /** @type {any} */ (readDraft(dir, id, keys));
      if (dir === null || v === null || v.card === null) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      if (v.phase !== 'questions-open') return { status: 409, body: { ok: false, refused: 'no-question-open', say: NO_QUESTION_WAITING } };
      const b = body && typeof body === 'object' ? body : {};
      if (b.k !== v.openK) return { status: 409, body: { ok: false, refused: 'stale-question', say: STALE_QUESTION } };
      const planDir = join(dir, v.plan);
      const full = readQuestions(planDir).questions;
      const q = full.find((x) => x.k === v.openK);
      if (q === undefined) return { status: 409, body: { ok: false, refused: 'stale-question', say: STALE_QUESTION } };
      // M10 piece 3 (am2): a question the page look raised takes bareloop's answer words. A blank answer gets bareloop's sentence; a newline is folded to a
      // space (one `~` line is one line) instead of refused. Every other question keeps its own gate (blank, one line).
      const look = q.source === 'look';
      // hamr 2026-11-07 (ruling 2A): a leading `~` the person typed is dropped quietly (the job line adds its own); the ONE place, so a tilde-only answer is a blank answer
      // M10 am29: the button used rides as a typed `choice`. agree needs a proposal, drop/agree are look asks only.
      const choice = b.choice;
      // M10 am32 A: every new answer carries its button's choice; an answer with none is refused before anything is written (old answer files are still read by the readers)
      if (choice === undefined) return { status: 400, body: { ok: false, refused: 'bad-choice', say: PAGE_OUT_OF_DATE } };
      {
        const proposes = look && typeof q.proposal === 'string' && (q.ask === 'reading' || q.ask === 'check' || q.ask === 'action');
        if (choice !== 'agree' && choice !== 'drop' && choice !== 'rule' && choice !== 'column') return { status: 400, body: { ok: false, refused: 'bad-choice', say: ANSWER_NOT_A_CHOICE } };
        // M17 am9 item 3: a column tie is a closed question. `column` is taken only as the name of one of ITS OWN tied columns; `rule` and `agree` are refused on it; `column` on any other question is not offered
        if (Array.isArray(q.columns) && q.columns.length > 0) {
          if (choice === 'rule' || choice === 'agree' || (choice === 'column' && !(typeof b.answer === 'string' && q.columns.includes(b.answer)))) return { status: 400, body: { ok: false, refused: 'bad-choice', say: TIE_PICK_SAY } };
        } else if (choice === 'column') return { status: 400, body: { ok: false, refused: 'bad-choice', say: CHOICE_NOT_OFFERED } };
        if ((choice === 'agree' && !proposes) || (choice === 'drop' && !look)) return { status: 400, body: { ok: false, refused: 'bad-choice', say: CHOICE_NOT_OFFERED } };
      }
      const answer = choice === 'column' ? /** @type {string} */ (b.answer) : choice === 'agree' ? 'agree' : choice === 'drop' ? DROP_IT : typeof b.answer === 'string' ? (look ? b.answer.replace(/\s*\n\s*/g, ' ') : b.answer).trim().replace(/^(?:~\s*)+/, '') : '';
      if (answer === '') return { status: 400, body: { ok: false, refused: 'blank-answer', say: look ? LOOK_BLANK_ANSWER_SAY : BLANK_ANSWER_SAY } };
      if (!look && /[\r\n]/.test(answer)) return { status: 400, body: { ok: false, refused: 'one-line', say: ONE_LINE_ANSWER_SAY } };
      if (keys.some((k) => k.length >= 8 && answer.includes(k))) return { status: 400, body: { ok: false, refused: 'key', say: ANSWER_HAS_KEY } };
      if (childRunning(dir)) return { status: 409, body: { ok: false, refused: 'draft-live', say: DRAFT_STILL_FINISHING } };
      const last = v.questions.filter((x) => !x.answered).length === 1;
      const answerFile = join(planDir, ANSWER_FILE(v.openK));
      const at = new Date().toISOString();
      // what this answer does (ruleOfAnswer, the one place): the `~` rule it adds, or the rule it leaves Not checked
      const effect = ruleOfAnswer(q, answer, choice);
      // M10 am30: a rule left Not checked is a `<line>.<rule>` pair, so only a question about one of the person's `~` rules (an integer ruleNo) can be dropped; any other drop is refused here, nothing written, nothing sent to the drafter
      if (effect.left && !Number.isInteger(q.ruleNo)) return { status: 400, body: { ok: false, refused: 'bad-choice', say: QUESTION_NOT_A_RULE } };
      // the whole redraft is checked at $0 BEFORE the answer is written, so a refusal leaves the question open and nothing on disk
      /** @type {any} */
      let redraft = null;
      if (last) {
        const all = full.map((x) => {
          const typed = x.k === v.openK ? answer : x.answer;
          const ch = x.k === v.openK ? choice : x.choice;
          const eff = ruleOfAnswer(x, typed, ch);
          // M17 am9a: a picked column is the agreed column rule, the same shape an Agree to one offered column has, so applyAnswers rewrites the `~` rule in place
          return { line: x.line, question: x.question, answer: typed, ...eff, ruleNo: x.ruleNo, ruleText: x.ruleText, ask: x.ask, proposal: ch === 'column' ? eff.rule : x.proposal };
        });
        const adds = all.filter((x) => x.rule !== null);
        // M13 am11 rule 2: the answer to the action question adds the agreed or typed line as the job's LAST line (numbered by the card), (there is no Drop it: the answer door refuses it); the redraft is told
        const act = all.find((x) => x.ask === 'action');
        const baseJob = typeof v.card.job === 'string' ? v.card.job : '';
        const jobWithAction = act !== undefined && act.action === 'known' && typeof act.actionLine === 'string' && act.actionLine !== '' ? `${baseJob.replace(/\s+$/, '')}\n${act.actionLine}` : baseJob;
        const grown = applyAnswers(jobWithAction, all);
        if (grown.added !== adds.length) return { status: 409, body: { ok: false, refused: 'no-such-line', say: ANSWER_LINE_GONE } };
        const vet = vetCard({ ...v.card, job: grown.job }, loaded, draftedSoFar(dir, v.card), readJsonFile(dir, RUN_OF_FILE)?.flow);
        if (!vet.ok) return vet.reply;
        for (const other of listIds()) {
          if (other === id) continue;
          const ov = view(other, keys);
          if (ov && LIVE_PHASES.has(ov.phase)) return { status: 409, body: { ok: false, refused: 'draft-live', draftId: other, say: draftAlreadyRunningText('answer') } };
        }
        // M28 item 2: the redraft after the answers uses the draft's answer, and asks again when the file changed since
        const asked = lastRowDoor(parseInputLines(vet.card.inputs), b.lastRow, v.card.lastRow);
        if (asked.reply) return asked.reply;
        // M10 am16 (4): what a shape guardrail's answers picked, for the redraft: the check an agree took, or the person's own words (a `~` rule, no check). A rule left Not checked rides `left`.
        redraft = { vet: { ...vet, card: withLastRow(vet.card, asked.answers) }, lastRow: asked.answers, all, picks: grown.picks, left: grown.left, columns: grown.columns, agreed: grown.agreed, action: act === undefined ? (vet.card.destination === '' ? null : 'check') : act.action };
      }
      try {
        // the human row of the draft log (am2 item 4): the question, the answer, the line, the time; a look ask also carries what code proposed and the rule the answer added, as their own fields
        writeFileSync(answerFile, `${JSON.stringify({
          k: v.openK, line: q.line, question: q.question, answer, ...(choice === undefined ? {} : { choice }), at,
          ...(look ? { source: 'look', ask: q.ask, ruleNo: q.ruleNo, ruleText: q.ruleText, proposal: q.proposal ?? null, rule: effect.rule ?? (effect.action === 'known' ? effect.actionLine : null) } : {}),
        })}\n`, { mode: 0o600, flag: 'wx' });
      } catch (e) {
        return { status: 409, body: { ok: false, refused: 'already-answered', say: /** @type {any} */ (e)?.code === 'EEXIST' ? ANSWER_EXISTS : ANSWER_NOT_SAVED } };
      }
      if (!last) return { status: 200, body: { ok: true, draftId: id, next: v.openK + 1 } };
      return startRedraft({
        id, dir, v, vet: redraft.vet, env: loaded.env, undoToo: [answerFile],
        marker: { fromPlan: v.plan, answers: redraft.all.map((x) => ({ line: x.line, question: x.question, answer: x.answer })), ...(redraft.left.length ? { left: redraft.left } : {}) },
        argvOf: (n, proseFile, realRoot) => ['draft', proseFile, '--out', join(dir, `draft-${n}`), '--root', realRoot, '--name', redraft.vet.card.flowName, '--no-questions', ...(redraft.action === null ? [] : ['--action', redraft.action]), ...carryArgv(dir, [], v.plan), ...(redraft.picks.length ? ['--picks', JSON.stringify(redraft.picks)] : []), ...(redraft.left.length ? ['--left', redraft.left.map((x) => `${x.line}.${x.rule}`).join(',')] : []), ...(redraft.columns.length ? ['--columns', JSON.stringify(redraft.columns)] : []), ...(redraft.agreed.length ? ['--agreed', JSON.stringify(redraft.agreed)] : []), ...modelArgv(redraft.vet.card), ...lastRowArgv(redraft.lastRow)],
        failSay: (code) => redraftFailText(code),
      });
    },

    /**
     * `POST /api/author/:id/row-edit` body `{ op: 'drop'|'add', key }` (M16 item 5, am3 (4); hamr 2026-11-13 N-2): the plan card's Drop and Add. $0 and instant: the panel REBUILDS the list from the
     * newest green plan's saved files (src/planrebuild.js), applies the choice through the block's own `rowChoice`, and writes a NEW plan folder `draft-<n>` (records are write-once, the old plan is
     * never touched) booked as a plan of its own with a $0 spend row. It spawns no `fwdloop draft`, builds no provider, makes no call. Signing then reads the new plan (its hash). A refusal is plain
     * words and writes nothing.
     * @param {string} id @param {any} body
     */
    rowEdit(id, body) {
      const { keys } = keysNow();
      if (!ID_RE.test(id)) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      const dd = draftsDir();
      const dir = dd === null ? null : join(dd, id);
      const v = dir === null ? null : /** @type {any} */ (readDraft(dir, id, keys));
      if (dir === null || v === null || v.card === null) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      if (v.phase !== 'green' || typeof v.plan !== 'string' || !Array.isArray(v.revises)) return { status: 409, body: { ok: false, refused: 'not-green', say: checksNotChangeableText(v.phase) } };
      const b = body && typeof body === 'object' ? body : {};
      if (!isRowChoice(b.op)) return { status: 400, body: { ok: false, refused: 'bad-choice', say: NOT_A_CHOICE_NOTHING_CHANGED } };
      if (typeof b.key !== 'string' || b.key === '' || b.key.length > 200) return { status: 400, body: { ok: false, refused: 'bad-row', say: CHECK_NOT_ON_LIST } };
      if (childRunning(dir)) return { status: 409, body: { ok: false, refused: 'draft-live', say: DRAFT_STILL_FINISHING } };
      // the plan was drafted with questions on, unless it is the redraft after answers (it never asks); a plan made by a Drop or an Add keeps the one it came from
      const cur = PLAN_DIR_RE.exec(v.plan)?.[1];
      const marker = cur === undefined ? null : readRedraftMarker(dir, Number(cur));
      const asks = marker === null ? true : (marker.rowEdit ? marker.rowEdit.asks !== false : false);
      const planDir = join(dir, v.plan);
      const made = rowEditPlan({ planDir, op: b.op, key: b.key, asks });
      if (!made.ok) return { status: 409, body: { ok: false, refused: made.refused ?? 'row-edit', say: made.say } };
      const n = Math.max(0, ...v.revises.map((x) => x.n)) + 1;
      const at = new Date().toISOString();
      const newDir = join(dir, `draft-${n}`);
      const proseText = readPlanTexts(planDir).proseText;
      try {
        claimPlanDir(newDir);
        if (Object.keys(made.pages).length > 0) claimPlanDir(join(newDir, 'pages'));
        writePlanFiles(newDir, scrubbed(made.files, keys));
        writePlanFiles(newDir, scrubbed(made.pages, keys));
        // the $0 book of this plan: no call was made, so no round and no cost (a known $0, not an unknown one)
        appendSpendRow(join(newDir, SPEND_FILE), {
          kind: 'draft', provider: null, price: null, model: readModelRecord(planDir)?.model ?? null, modelReturned: null, tokens: null, costUsd: 0, rounds: 0, calls: 0, spendComplete: true, stop: null, budgetUsd: null, startedAt: at, wallMs: 0,
        });
        writePlanFiles(dir, {
          [cardFileName(n)]: `${JSON.stringify(v.card, null, 2)}\n`, [`prose-${n}.txt`]: proseText ?? '',
          [redraftFileName(n)]: `${JSON.stringify({ fromPlan: v.plan, answers: [], rowEdit: { op: b.op, key: b.key, at, asks } })}\n`,
        }, { flag: 'wx', mode: 0o600 });
      } catch (e) {
        return { status: 500, body: { ok: false, refused: 'write', say: changedPlanNotSavedText(/** @type {any} */ (e)?.code ?? 'error') } };
      }
      return { status: 200, body: { ok: true, draftId: id, n, plan: `draft-${n}`, hash: made.hash } };
    },

    /**
     * `GET /api/author/live`: the newest draft that is not abandoned or signed, and the newest panel start the human has not cleared
     * (`starting` or `refused`; a `started` one is in Runs) — read from files, never memory.
     */
    live() {
      const { keys } = keysNow();
      /** @type {any} */
      let draft = null;
      for (const id of listIds()) {
        const v = view(id, keys);
        if (v && !FINISHED.has(v.phase)) draft = v;
        break; // only the NEWEST draft can be the card's: an older one was replaced by it
      }
      return { status: 200, body: { ok: true, draft, start: starter.newestOpen(keys) } };
    },

    /** `GET /api/author/:id`. @param {string} id */
    get(id) {
      if (!ID_RE.test(id)) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      const { keys } = keysNow();
      const v = view(id, keys);
      if (v === null || v.card === null) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      return { status: 200, body: { ok: true, ...v } };
    },

    /**
     * `POST /api/author/:id/abandon`: stop the child (by its recorded pid, only after `childState` says it is ours),
     * confirm it is gone, then write `abandoned.json`. No further model call; the spend already booked stays booked.
     * @param {string} id
     */
    async abandon(id) {
      if (!ID_RE.test(id)) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      const dd = draftsDir();
      const dir = dd === null ? null : join(dd, id);
      const { keys } = keysNow();
      const v = dir === null ? null : readDraft(dir, id, keys);
      if (dir === null || v === null || v.card === null) return { status: 404, body: { ok: false, refused: 'no-such-draft' } };
      if (FINISHED.has(v.phase)) return { status: 409, body: { ok: false, refused: 'not-abandonable', say: draftAlreadyText(v.phase) } };
      const child = childState(dir);
      let killed = false;
      if (child) {
        const { alive } = child;
        if (alive === null) return { status: 409, body: { ok: false, refused: 'cannot-tell', say: CANNOT_TELL_RUNNING } };
        if (alive === true) {
          // the child leads its own process group (detached), so one signal to the group reaches it and nothing else
          for (const { sig, wait } of [{ sig: 'SIGTERM', wait: KILL_WAIT_MS }, { sig: 'SIGKILL', wait: KILL_HARD_WAIT_MS }]) {
            try { process.kill(-child.pid, /** @type {NodeJS.Signals} */ (sig)); } catch { /* already gone */ }
            const t0 = Date.now();
            // eslint-disable-next-line no-await-in-loop
            while (childAlive(child) === true && Date.now() - t0 < wait) await sleep(25);
            if (childAlive(child) !== true) break;
          }
          if (childAlive(child) === true) {
            return { status: 500, body: { ok: false, refused: 'still-running', say: DRAFT_DID_NOT_STOP } };
          }
          killed = true;
        }
      }
      writeFileSync(join(dir, 'abandoned.json'), `${JSON.stringify({ at: new Date().toISOString(), killed, phaseWas: v.phase })}\n`, { mode: 0o600 });
      return { status: 200, body: { ok: true, phase: 'abandoned', stopped: killed } };
    },
  };
}
