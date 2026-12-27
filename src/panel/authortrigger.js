// M9 pieces 3 and 4 (docs/wiki/the-module-ladder.md, "M9" items 1-6, am1, am2) and M9 am20: the SCHEDULE door of the panel's backend.
//
//   prepare(body)  POST /api/author/trigger-prepare  { flow, trigger }        the first click: every $0 check, signs nothing, returns the hash
//   set(body)      POST /api/author/trigger          { flow, trigger, hash }  the second click: writes `<flow>/schedule.json` (signed by the human) and arms it;
//                                                                             trigger null = Cancel. The JOB is never opened for writing: its signature never changes.
//   read(flow)     the one read function the cards use: the trigger, whether it is armed, the next slot, the last outcome. No words.
//   fire(...)      one fire's outcome, in order: busy -> monthly -> sources -> the ONE start. Every outcome is a `triggers.jsonl` row.
//
// ONE WRITER PER FIELD: `set` writes the schedule (through `writeSchedule` in src/schedule.js); `armFor` writes the armed row and the baseline;
// `recordFire` / the file trigger's `poll` write the fire / ran rows BEFORE a start (a crash loses a run, never doubles one); `appendOutcome` writes
// `triggers.jsonl`. Nothing here is read from a model: the schedule is typed data signed by a human.
//
// Files, per job, under `<flowDir>/`:
//   schedule.json                        the current signed schedule (M9 am20): the trigger and what a fire uses (plan, inputs, model, destination)
//   schedule-ledger.jsonl                ONE queue file for the life of the job: clock and file rows, each with `sig` = the signing that wrote it
//   triggers.jsonl                       append-only history of every fire outcome (rows of this signing carry its `sig`)
// An old trigger LINE inside a job's prose (signed before am20) is never read by this door: nothing fires, nothing arms.
import {
  monthlyUnreadableText, TOOLS_UNREADABLE, SHOWN_CARD_CHANGED, TAIL, FLOWS_FOLDER_MISSING, notSignedFlowText, inputNeededText, inputNotTakenText,
  NO_GREEN_SAY, ticketInputNotListText, NO_MCP_SERVER_SAY, NEW_TICKET_ONLY_TICKETS_UNCHANGED, ticketLookToolMissingText, nothingChangedText, fileTriggerPageChangedText, fileTriggerPageSignedText,
  NO_SEND_STEP_SAY, notARunNameChangedText, redNothingChangedText, planKeptUnreadableText, planNoLongerSignedText, noEarlierRunInputText, inputNotThereText, NO_MODEL_RECORDED_SAY,
  scheduleNotSignedText, MONTH_NO_ROOM_SAY, RUN_DID_NOT_START, RUN_DID_NOT_START_SAY, ticketStartedNowText, ONE_TICKET_LIST_SAY, PICK_WHEN_IT_RUNS_SIGNED, PICK_WHEN_IT_RUNS, NEW_TICKET_ONLY_TICKETS, startedByTriggerText,
} from '../refusalwords.js';
import { realpathSync } from 'node:fs';
import { sha256Hex } from '../sha256.js';
import { userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';

import { flowValues, valuesHash } from '../runvalues.js';
import { destinationRefusal, checkInputRows, runInputRows } from './authorcard.js';
import { endRow, readHistory, isGoodEnding } from '../books.js';
import { readRunInputs } from '../runfile.js';
import { compareNatural } from '../natural.js';
import { lastRowCarried } from '../lastrow.js';
import { appendRow, parseJsonl, readTriggerLedger } from '../jsonl-append.js';
import { loadCatalogue } from '../catalogue.js';
import { canFlowRun, willNotRunSay } from '../canrun.js';
import { FLOW_FILES, checkFlowName, listFlowNames, listRunIds, planForReuse, sameJob, readRunJobCopy, readSignedFlow, realRootOrNull, resolveRunDir, signedHashOf } from '../flow.js';
import { readFileInside } from '../inside.js';
import { SCHEDULE_WAITING_SAY, scheduleHead, scheduledWords } from '../summary-words.js';
import { armTrigger, isClockKind, nextSlot, validateSchedule, ticksOfTrigger } from '../trigger-clock.js';
import { createFileTrigger, fileTriggerWhy, isFileKind } from '../trigger-files.js';
import { shapeOf } from '../schedule-shape.js';
import { allowsTrigger } from '../schedule-choices.js';
import { lookProblemOf } from '../trigger-tickets.js';
import { WATCHABLE, ticketListsOf } from '../ticket-shape.js';
import { LOOK_TOOL } from '../ticket-draft.js';
import { flowTypeOf } from '../declaration.js';
import { readModelRecord } from '../flowmodel.js';
import { pageAddressesOf, pageAddressRefusals } from '../pagefetch.js';
import {
  carryQueue, dropQueue, finishCarry, isArmed, ledgerOf, readSchedule, recordCancelled, removeSchedule, sameTarget, sigOf, writeSchedule,
} from '../schedule.js';
import { triggerHash, triggerLine } from '../trigger-line.js';

/** @typedef {import('../trigger-line.js').Trigger} Trigger */
/** @typedef {import('../schedule.js').Schedule} Schedule */
/** @typedef {Extract<Trigger, {kind: 'file-updated' | 'new-file'}>} FileTrigger */
/** M23 am1: one job's reads in a tick's pass (`armed` is read when first asked). @typedef {{flow: string, flowDir: string, sc: Schedule, read: any, armed: boolean|undefined}} PassJob */
/** M23 am1: what one scheduler tick has read. @typedef {{realRoot: string|null, flows: string[], jobs: Map<string, PassJob|null>}} Pass */

/** A trigger in the words a row and a run reason use: `daily 09:00`, `new-file jd = file:/home/you/inbox`. @param {Trigger} t */
const describe = (t) => triggerLine(t).replace('guardrail: trigger ', '');

/** M12: the tool a ticket schedule's look uses. M13 piece 4: it must be in the job's signed `mcp.tools` (item 9b.1), and the schedule's two clicks sign it again. */
export const TICKET_LOOK_TOOL = LOOK_TOOL;
export { NO_GREEN_SAY };
const HISTORY_FILE = 'triggers.jsonl';

/** Every fire outcome of a job, oldest first, through the safe gateway. @param {string} flowDir @returns {any[]} */
export function readOutcomes(flowDir) {
  const f = readFileInside(flowDir, HISTORY_FILE, 'named');
  if (!f.ok) return [];
  return parseJsonl(f.text);
}

/** The ONE writer of `triggers.jsonl`: append-only, one line per fire outcome. @param {string} flowDir @param {Record<string, any>} row */
export function appendOutcome(flowDir, row) {
  appendRow(join(flowDir, HISTORY_FILE), row, { mode: 0o600 });
}

/**
 * M9 item 1 and 2: the runs that count as "one green run" for this job, in run-name order. THE decider: a passed run counts when the job it ran (its own
 * `job/` copy) is the job as it is now (prose and declaration, byte for byte: a schedule is its own file, so setting one never changes the job).
 * A run from before runs kept a job copy has none to compare, so it counts only when its history row's signature is the job's current one.
 * @param {string} flowDir @returns {Generator<{runId: string, runDir: string, at: string}>}
 */
export function* greenRuns(flowDir) {
  const cur = {};
  for (const f of FLOW_FILES) {
    const r = readFileInside(flowDir, f, 'named');
    if (!r.ok) return;
    cur[f] = r.text;
  }
  const sig = signedHashOf(flowDir);   // the one reader of the signature's `.flow`: none (no usable hash) counts no green run
  if (sig === null) return;
  const cat = loadCatalogue();
  if (!cat.ok) return;
  const history = readHistory(flowDir);
  for (const id of listRunIds(flowDir)) {
    const r = resolveRunDir(flowDir, id);
    if (!r.ok) continue;
    const end = endRow(history, r.runDir, id);
    if (end === null || !isGoodEnding(end.outcome)) continue;
    const job = sameJob({ flowDir, runDir: r.runDir, catalogue: cat.primitives });   // a copy that fails its signature reads as no job: not green
    const at = typeof end.at === 'string' ? end.at : '';
    if (job.present) { if (job.ok && job.same) yield { runId: id, runDir: r.runDir, at }; } else if (end.signatureHash === sig) yield { runId: id, runDir: r.runDir, at };
  }
}

/** M9 item 1 and 2: does this job have "one green run"? @param {string} flowDir */
export function hasGreenRunForJob(flowDir) {
  return !greenRuns(flowDir).next().done;
}

/**
 * M13 piece 5: the first green run of this job (the earliest one to end), or null. A resume that ends green counts: the history row is the run's last. The one reader of
 * "which run turned the schedule on".
 * @param {string} flowDir @returns {{runId: string, runDir: string, at: string}|null}
 */
export function firstGreenRunFor(flowDir) {
  let first = null;
  for (const g of greenRuns(flowDir)) if (first === null || g.at < first.at) first = g;
  return first;
}

/**
 * The ONE writer of "this schedule was set": the starting point (am2 item 2). Idempotent per signing. A file kind records what is already there first
 * (never runs; `baseline: false` = the folder is the same as the earlier signing's, whose rows were carried), then the armed row. Throws, naming why,
 * when the target is not usable now.
 * M13 piece 5: `ticketN` (the first green run's ticket number) rides the armed row of a ticket schedule, for its first look's cut.
 * @param {string} flowDir @param {Schedule} schedule @param {number} now epoch ms @param {{baseline?: boolean, ticketN?: number}} [o]
 * @returns {{armed: boolean, already: boolean}}
 */
export function armFor(flowDir, schedule, now, o = {}) {
  const ledger = ledgerOf(flowDir);
  const { sig, trigger } = schedule;
  if (isArmed(flowDir, sig)) return { armed: true, already: true };
  if (o.baseline !== false) {
    if (trigger.kind === 'file-updated') createFileTrigger({ mode: 'updated', target: trigger.path, ledger, sig }).arm();
    else if (trigger.kind === 'new-file') createFileTrigger({ mode: 'new', target: trigger.folder, ledger, sig }).arm();
  }
  armTrigger(ledger, now, sig, o.ticketN);
  return { armed: true, already: false };
}

/**
 * A `new-ticket` trigger filled from the SIGNED job: the list address of its ticket input, the job's server, the look's tool (one of the job's signed tools) and the fields to watch.
 * Both the Run card's two clicks and the New job card's sign build it here. `{ok:false, say}` names what is wrong, and says nothing was changed.
 * @param {any} read the signed job @param {{role: string, watch?: string[]}} trigger
 * @returns {{ok: true, trigger: Trigger} | {ok: false, say: string}}
 */
function newTicketTrigger(read, trigger) {
  const no = (/** @type {string} */ say) => ({ ok: /** @type {false} */ (false), say });
  // M12 piece 2 (items 8; PRD ruling "a tool counts as used if a step or the signed schedule uses it"): the look's tool is `list_issues` on the server the job names
  const list = ticketListsOf(read.arbiter)[trigger.role];
  if (list === undefined) return no(ticketInputNotListText(trigger.role));
  const server = read.declaration?.mcp?.server;
  if (typeof server !== 'string') return no(NO_MCP_SERVER_SAY);
  if (flowTypeOf(read.declaration) !== 'tickets') return no(NEW_TICKET_ONLY_TICKETS_UNCHANGED);
  // M13 piece 4 (item 9b.1): the look's tool is one of the job's signed tools, like every other tool; a job whose list lacks it cannot be scheduled by "a new ticket arrives"
  const lookTool = (Array.isArray(read.declaration.mcp.tools) ? read.declaration.mcp.tools : []).find((/** @type {string} */ t) => t === TICKET_LOOK_TOOL);
  if (lookTool === undefined) return no(ticketLookToolMissingText(TICKET_LOOK_TOOL));
  // signed M12 item 7: the fields to watch come from the signed job (`ticketWatch`) unless the click itself names them; a job that names none watches nothing
  const jobWatch = read.declaration?.ticketWatch;
  const watch = trigger.watch ?? (Array.isArray(jobWatch) && jobWatch.length > 0 ? jobWatch : undefined);
  return { ok: true, trigger: { kind: 'new-ticket', role: trigger.role, list, server, tool: lookTool, ...(watch ? { watch } : {}) } };
}

/**
 * THE builder of a Schedule record (the Run card's second click and the New job card's sign both call it): the hash binds exactly what the human was shown.
 * @param {{flow: string, flowSignatureHash: string, trigger: Trigger, model: Schedule['model'], destination: string|null, inputs: Schedule['inputs'], plan: Schedule['plan'], from: string|null, signedBy: string, at: number}} o
 * @returns {Schedule}
 */
function buildSchedule(o) {
  const signedAt = new Date(o.at).toISOString();
  const bound = triggerHash({
    flow: o.flow, flowSignatureHash: o.flowSignatureHash, trigger: o.trigger, model: o.model, destination: o.destination, inputs: o.inputs, plan: o.plan,
  });
  return {
    v: 1, flow: o.flow, trigger: o.trigger, flowSignatureHash: o.flowSignatureHash, bound, sig: sigOf(bound, signedAt), signedBy: o.signedBy, signedAt,
    model: o.model, destination: o.destination, inputs: o.inputs, plan: o.plan, from: o.from,
  };
}

/**
 * @param {{ root: string, flowsDoor: ReturnType<typeof import('./authorflows.js').createFlowsDoor>, starter: ReturnType<typeof import('./authorstart.js').createStarter>, loadEnv: () => any, monthlyClaim: (usd: number) => any, modelRefusal: (card: any, loaded: any) => { field: string, say: string }[], now?: () => number }} opts
 */
export function createTriggerDoor(opts) {
  const {
    root, flowsDoor, starter, loadEnv, monthlyClaim, modelRefusal, now = Date.now,
  } = opts;

  /**
   * Every $0 check of a trigger change, shared by both clicks. `{ok:false, reply}` or the facts a change needs.
   * @param {any} body
   */
  function inspect(body) {
    const reply = (/** @type {number} */ status, /** @type {Record<string, any>} */ b) => ({ ok: /** @type {false} */ (false), reply: { status, body: { ok: false, ...b } } });
    const realRoot = realRootOrNull(root);
    if (realRoot === null) return reply(400, { refused: 'root', say: FLOWS_FOLDER_MISSING });
    const flow = typeof body?.flow === 'string' ? body.flow : '';
    const named = checkFlowName(flow);
    if (!named.ok) return reply(400, { refused: 'flow', say: named.red });
    const read = readSignedFlow(realRoot, flow);
    if (!read.ok) return reply(400, { refused: 'flow', say: nothingChangedText(notSignedFlowText(flow, 'trigger')) });
    const roles = (read.arbiter.sources ?? []).map((s) => s.role);
    const shaped = shapeOf(body?.trigger === undefined ? 'missing' : body.trigger, roles);
    if (!shaped.ok) return reply(400, { refused: 'bad-trigger', say: shaped.say });
    let { trigger } = shaped;
    // M22 am3 Must fail: a choice outside the job type's list is refused here too (a new ticket has its own words, `newTicketTrigger`)
    if (trigger !== null && trigger.kind !== 'new-ticket' && !allowsTrigger(flowTypeOf(read.declaration), trigger)) return reply(400, { refused: 'bad-trigger', say: nothingChangedText(PICK_WHEN_IT_RUNS) });
    if (trigger !== null && trigger.kind === 'new-ticket') {
      const filled = newTicketTrigger(read, trigger);
      if (!filled.ok) return reply(400, { refused: 'bad-trigger', say: filled.say });
      trigger = filled.trigger;
    }
    const flowDir = join(realRoot, flow);
    if (trigger !== null && !hasGreenRunForJob(flowDir)) return reply(409, { refused: 'no-green-run', say: NO_GREEN_SAY });
    // M9 am20 item 3: neither Cancel nor a new schedule is refused because a run is starting, working or waiting: a run carries on from its own copy and
    // keeps its own signed values; the next fire uses the new schedule. (A schedule never touches the job, so there is nothing for a run to collide with.)
    const fileTrigger = trigger !== null && isFileKind(trigger.kind) ? /** @type {FileTrigger} */ (trigger) : null;
    if (fileTrigger !== null && Object.hasOwn(pageAddressesOf(read.arbiter), fileTrigger.role)) {
      return reply(400, { refused: 'bad-trigger', say: fileTriggerPageChangedText(fileTrigger.role) }); // M10 am3
    }
    if (fileTrigger !== null) {
      const why = fileTriggerWhy(fileTrigger);
      if (why !== null) return reply(400, { refused: 'bad-trigger', say: nothingChangedText(why) });
    }
    // M6 am5 item 3: a schedule may carry the model of the run it was made from (a run field). Checked now by the Run door's own model check; the same as
    // the job's recorded model is no change (null). It is bound into the hash, written beside the trigger's ledger, and read by the fire.
    let scheduledModel = null;
    if (trigger !== null && (typeof body?.provider === 'string' || typeof body?.model === 'string') && (body.provider !== '' || body.model !== '')) {
      const loaded = loadEnv();
      if (!loaded.ok) return reply(409, { refused: 'keys-file', say: String(loaded.refusal) });
      const says = modelRefusal({ provider: body.provider, model: body.model }, loaded);
      if (says.length > 0) return reply(400, { refused: 'bad-model', say: says[0].say, refusals: says });
      const rec0 = readModelRecord(flowDir);
      if (rec0 === null || rec0.slot !== body.provider || rec0.model !== body.model) scheduledModel = { slot: body.provider, model: body.model };
    }
    // M6 am5 item 3, the rest: the scheduled run's DESTINATION and INPUTS, bound the same way (hash, then a file beside the ledgers, then each fired run's values).
    // A destination equal to the flow's is no change. The same checks as Sign & run (M4e am5 item 4); the input roles are exactly the job's.
    let scheduledDestination = null;
    let scheduledInputs = null;
    if (trigger !== null) {
      const own = flowValues(read.arbiter).destination;
      if (typeof body?.destination === 'string' && body.destination.trim() !== '' && body.destination.trim() !== own) {
        if (own === null) return reply(400, { refused: 'bad-destination', say: NO_SEND_STEP_SAY });
        const why = destinationRefusal(body.destination.trim(), realRoot);
        if (why !== null) return reply(400, { refused: 'bad-destination', say: nothingChangedText(why) });
        scheduledDestination = body.destination.trim();
      }
      if (Array.isArray(body?.inputs)) {
        // M10 am3: a page input's address is the job's, signed: a blank row is the signed one, any other address is refused naming the input
        const pages = pageAddressesOf(read.arbiter);
        const rows = runInputRows(body.inputs).map((r) => (Object.hasOwn(pages, r.role) && r.path === '' ? { ...r, path: pages[r.role] } : r));
        const declared = roles;
        const bad = [...checkInputRows(rows)];
        bad.push(...pageAddressRefusals(rows, pages));
        for (const role of declared) if (!Object.hasOwn(pages, role) && !rows.some((r) => r.role === role)) bad.push({ field: 'inputs', say: inputNeededText(role) });
        for (const r of rows) if (!declared.includes(r.role)) bad.push({ field: 'inputs', say: inputNotTakenText(r.role, declared.join(', ') || 'none') });
        if (bad.length > 0) return reply(400, { refused: 'bad-inputs', say: nothingChangedText(bad[0].say), refusals: bad });
        scheduledInputs = declared.map((role) => ({ role, path: Object.hasOwn(pages, role) ? pages[role] : /** @type {{path: string}} */ (rows.find((r) => r.role === role)).path }));
      }
    }
    // M6 am9: the schedule uses the plan of the run it was set from. The workflow's own plan = nothing to bind; a different kept plan is verified now and
    // bound into the hash (the run, that plan's signature and the sha of its declaration), so the second click signs exactly this plan.
    let scheduledPlan = null;
    let scheduledFrom = null;
    const planOf = typeof body?.planOf === 'string' ? body.planOf.trim() : '';
    if (trigger !== null && planOf !== '') {
      const rr = resolveRunDir(flowDir, planOf);
      if (!rr.ok) return reply(400, { refused: 'plan', say: notARunNameChangedText(planOf) });
      const cat = loadCatalogue();
      if (!cat.ok) return reply(500, { refused: 'catalogue', say: nothingChangedText(TOOLS_UNREADABLE) });
      const pf = planForReuse({ root: realRoot, name: flow, runDir: rr.runDir, catalogue: cat.primitives });
      if (!pf.ok) return reply(409, { refused: 'plan', say: redNothingChangedText(pf.red) });
      scheduledFrom = planOf;
      if (!pf.same) {
        const declText = pf.read.declarationText;
        if (typeof declText !== 'string') return reply(409, { refused: 'plan', say: planKeptUnreadableText(planOf) });
        scheduledPlan = { run: planOf, flowHash: String(pf.read.signature.flow), declSha: sha256Hex(declText) };
      }
    }
    return {
      ok: /** @type {true} */ (true), flow, read, trigger, flowDir, realRoot,
      model: scheduledModel, destination: scheduledDestination, inputs: scheduledInputs, plan: scheduledPlan, from: scheduledFrom,
      hash: triggerHash({ flow, flowSignatureHash: read.signature.flow, trigger, model: scheduledModel, destination: scheduledDestination, inputs: scheduledInputs, plan: scheduledPlan }),
    };
  }

  /**
   * The schedule of this job as it counts NOW: its `schedule.json`, read and checked, and only while it was set for THIS job as it is (an Edit signs a new job,
   * M9 am1: the job is By hand again; the scheduler cancels the stale file with Cancel's own words). `null` = By hand. `sc`: the schedule already read (M23 am1: a tick's pass). @param {string} flowDir @param {string} jobHash @param {Schedule|null} [sc]
   */
  function liveSchedule(flowDir, jobHash, sc = readSchedule(flowDir)) {
    return sc !== null && sc.flowSignatureHash === jobHash ? sc : null;
  }

  /**
   * M23 am1: what ONE scheduler tick has read: the flow folders and, per job with a schedule, its schedule, its signed job and its armed state, each read at most once.
   * `retireStale`, `armWaiting` and `scan` share it; a job one of them changed (cancel, arm) is dropped from it and read again by the next. It lives for one tick: the
   * scheduler asks for a new one at the top of every tick, and a call with none (a card, a test) makes its own. @returns {Pass}
   */
  function readPass() {
    const realRoot = realRootOrNull(root);
    return { realRoot, flows: realRoot === null ? [] : listFlowNames(realRoot), jobs: new Map() };
  }

  /** The one read of a job's schedule, signed job and armed state in this pass; `null` = no valid schedule (By hand). @param {Pass} pass @param {string} flow */
  function passJob(pass, flow) {
    if (!pass.jobs.has(flow)) {
      const realRoot = /** @type {string} */ (pass.realRoot);
      const flowDir = join(realRoot, flow);
      const sc = readSchedule(flowDir);
      pass.jobs.set(flow, sc === null ? null : { flow, flowDir, sc, read: readSignedFlow(realRoot, flow), armed: undefined });
    }
    return pass.jobs.get(flow) ?? null;
  }

  /** @param {PassJob} j */
  function passArmed(j) {
    j.armed ??= isArmed(j.flowDir, j.sc.sig);
    return j.armed;
  }

  /**
   * THE one cancel: every waiting file leaves its queue with am16's row, a `cancelled` row is written, then `schedule.json` is removed. Used by the Cancel
   * click and by the scheduler for a schedule whose job was Edited. @param {string} flow @param {string} flowDir @param {Schedule} cur
   */
  function cancelSchedule(flow, flowDir, cur) {
    const at = now();
    dropQueue(flowDir, cur.sig, at, (row) => appendOutcome(flowDir, { at: new Date(at).toISOString(), flow, trigger: 'By hand', sig: cur.sig, ...row }));
    recordCancelled(flowDir, cur.sig, at);
    removeSchedule(flowDir);
  }

  /**
   * Every check a start from a job's schedule makes, in the ONE order, shared by `fire` and `startAnyway` (the by-hand start of a named ticket): busy -> the kept plan ->
   * canFlowRun -> monthly -> the sources -> the keys -> the model. A refusal is the outcome row's fields (`{outcome, ...}`); else what the ONE start needs.
   * @param {{flow: string, flowDir: string, read: any, trigger: Trigger, schedule: Schedule}} job
   * @param {{kind: string, role?: string, number?: number, anyway?: boolean, path?: string}} cause
   * @returns {Record<string, any>}
   */
  function startChecks(job, cause) {
    const { flow, flowDir, read: flowRead, trigger, schedule } = job;
    let read = flowRead;   // the plan this start runs: the workflow's own, or (M6 am9) the kept plan of the run the schedule was set from
    const busy = flowsDoor.scheduleBusy(flow);   // M9 am8: one WORKING run at a time per job; a run waiting at its ask does not block
    if (busy !== null) return ({ outcome: 'busy', say: busy });
    // M6 am9: a schedule set from a run that kept another plan runs THAT plan; it is re-verified now, against what the second click signed
    let planRun = null;
    const planRec = schedule.plan;
    if (planRec !== null) {
      const cat = loadCatalogue();
      const rr = resolveRunDir(flowDir, planRec.run);
      const kept = rr.ok && cat.ok ? readRunJobCopy(rr.runDir, cat.primitives) : null;
      const good = kept && kept.present && kept.ok && kept.signature.flow === planRec.flowHash && typeof kept.declarationText === 'string' && sha256Hex(kept.declarationText) === planRec.declSha;
      if (!good) return ({ outcome: 'refused', why: planNoLongerSignedText(planRec.run) });
      read = /** @type {any} */ (kept);
      planRun = planRec.run;
    }
    // the Run door's own `canFlowRun` (a retired check form, an unwired verb), on the plan this fire runs, in the Run door's own sentence: refused at $0, nothing started
    const can = canFlowRun(read);
    if (!can.ok) return ({ outcome: 'refused', why: willNotRunSay(flow, String(can.red), can.whole) });
    const claim = monthlyClaim(read.arbiter.capUsd);   // the same check the Run door decides on
    if (claim && 'problem' in claim) return ({ outcome: 'refused', why: monthlyUnreadableText(claim.problem) });
    if (claim && !claim.ok) return ({ outcome: 'monthly-exhausted', leftUsd: claim.room.leftUsd, needUsd: claim.room.needUsd, atLeast: claim.room.atLeast === true });
    const roles = (read.arbiter.sources ?? []).map((x) => x.role);
    // M6 am5 item 3: the scheduled run's inputs, when the schedule carries them; else the newest run's (as before). A file trigger's own role is always the arriving file.
    let last = flowsDoor.lastSourcesOf(flow, roles).sources;
    if (schedule.inputs !== null) last = { ...last, ...Object.fromEntries(schedule.inputs.map((r) => [r.role, r.path])) };
    const sources = [];
    const pages = pageAddressesOf(read.arbiter);
    for (const role of roles) {
      if (cause.kind === 'ticket' && cause.role === role) { sources.push({ role, path: pages[role], ticket: cause.number, ...(cause.anyway === true ? { anyway: true } : {}) }); continue; }   // M12: this run's input is ONE ticket of the signed list
      if (Object.hasOwn(pages, role)) { sources.push({ role, path: pages[role] }); continue; } // M10 am3: a page input is its signed address, never an earlier run's or an arriving file
      const p = 'role' in trigger && trigger.role === role && cause.kind === 'file' ? cause.path : last[role];
      if (!p) return ({ outcome: 'refused', why: noEarlierRunInputText(role) });
      try { sources.push({ role, path: realpathSync(p) }); } catch { return ({ outcome: 'refused', why: inputNotThereText(role, p) }); }
    }
    const loaded = loadEnv();
    if (!loaded.ok) return ({ outcome: 'refused', why: String(loaded.refusal) });
    // the Run door's model check (its one `modelRefusal`), on the job's recorded model: a trigger picks no model, so a job without a record, or whose
    // line is no longer ticked / priced / keyed in Settings, is refused here at $0, never started
    const jobRec = readModelRecord(flowDir);
    if (jobRec === null) return ({ outcome: 'refused', why: NO_MODEL_RECORDED_SAY });
    // M6 am5 item 3: the model this schedule was signed with (a run field) wins over the job's recorded one; it is signed into the run's own values
    let rec = jobRec; let values = null;
    if (schedule.model !== null) rec = schedule.model;
    const destination = schedule.destination;
    if (destination !== null) {
      const why = destinationRefusal(destination, realpathSync(root));   // the Sign & run checks, again at the moment of use
      if (why !== null) return ({ outcome: 'refused', why: `${why} ${TAIL.started}` });
    }
    if (rec !== jobRec || destination !== null) {
      const vals = { ...flowValues(read.arbiter), ...(destination !== null ? { destination } : {}), ...(rec !== jobRec ? { model: rec } : {}) };
      values = { flow, flowSignatureHash: read.signature.flow, version: 0, values: vals, hash: valuesHash({ flow, flowSignatureHash: read.signature.flow, runId: null, version: 0, values: vals }), signedBy: userInfo().username, at: new Date(now()).toISOString() };
    }
    const modelSays = modelRefusal({ provider: rec.slot, model: rec.model }, loaded);
    if (modelSays.length > 0) return ({ outcome: 'refused', why: modelSays[0].say.replace(/ Nothing spent\.$/, `. ${TAIL.started}`) });
    // M28 item 2: a start nobody can answer uses the last run's answer (a "Run it anyway": that ticket's last run), and counts the row when there is none
    const lastRow = lastRowCarried(sources, earlierInputs(flowDir, roles, cause));
    return { read, planRun, sources, loaded, values, rec, jobRec, lastRow };
  }

  /** the inputs record of the run a start nobody can answer takes its answers from: the newest run that froze inputs; for "Run it anyway", that ticket's newest run when it has one
   * @param {string} flowDir @param {string[]} roles @param {{kind: string, number?: number, anyway?: boolean}} cause @returns {any[]} */
  function earlierInputs(flowDir, roles, cause) {
    const entriesOf = (/** @type {string|null} */ id) => {
      const r = id ? resolveRunDir(flowDir, id) : null;
      const got = r && r.ok ? readRunInputs(r.runDir) : null;
      return got && got.ok ? got.entries : [];
    };
    if (cause.anyway === true) {
      const ofTicket = listRunIds(flowDir).filter((id) => entriesOf(id).some((e) => e?.ticket?.number === cause.number)).sort(compareNatural);
      if (ofTicket.length > 0) return entriesOf(ofTicket[ofTicket.length - 1]);
    }
    return entriesOf(flowsDoor.lastSourcesOf(basename(flowDir), roles).runId);
  }

  return {
    /** `POST /api/author/trigger-prepare`: the first click. Checks, signs and writes nothing. @param {any} body */
    prepare(body) {
      const s = inspect(body);
      if (!s.ok) return s.reply;
      return { status: 200, body: { ok: true, flow: s.flow, trigger: s.trigger, words: scheduledWords(s.trigger), hash: s.hash } };
    },

    /**
     * `POST /api/author/trigger`: the second click, carrying the hash it was shown. Writes `schedule.json` (signed by the human who clicked) and arms it, or
     * (trigger null) cancels. The job's files are never opened for writing. $0: no drafter, no run. A run that is starting, working or waiting is never touched.
     * @param {any} body
     */
    set(body) {
      const s = inspect(body);
      if (!s.ok) return s.reply;
      if (typeof body.hash !== 'string' || body.hash !== s.hash) {
        return { status: 409, body: { ok: false, refused: 'stale-hash', say: SHOWN_CARD_CHANGED } };
      }
      const cur = readSchedule(s.flowDir);
      if (s.trigger === null) {
        if (cur !== null) cancelSchedule(s.flow, s.flowDir, cur);
        return { status: 200, body: { ok: true, flow: s.flow, trigger: null, words: scheduledWords(null), armed: true } };
      }
      const at = now();
      const signedAt = new Date(at).toISOString();
      const schedule = buildSchedule({
        flow: s.flow, flowSignatureHash: s.read.signature.flow, trigger: s.trigger, model: s.model, destination: s.destination, inputs: s.inputs, plan: s.plan, from: s.from, signedBy: userInfo().username, at,
      });
      const keep = cur !== null && sameTarget(cur.trigger, s.trigger);
      try {
        if (cur !== null && keep) carryQueue(s.flowDir, cur.sig, schedule.sig);
        armFor(s.flowDir, schedule, at, { baseline: !keep });
      } catch (e) {
        return { status: 409, body: { ok: false, refused: 'not-armed', say: scheduleNotSignedText(/** @type {Error} */ (e).message) } };
      }
      writeSchedule(s.flowDir, schedule);
      if (cur !== null && keep) finishCarry(s.flowDir, cur.sig, at);
      // a changed folder drops the queue of the earlier signing, with am16's row, in this same click, but only now that the new schedule is armed and
      // written: everything that can refuse (arm) came first, so "Nothing was changed" is true. A crash between the write and the drop leaves the old
      // signing's files unrun (the old sig is not live) without their row; it never runs one twice and never fires unsigned.
      if (cur !== null && !keep) dropQueue(s.flowDir, cur.sig, at, (row) => appendOutcome(s.flowDir, { at: signedAt, flow: s.flow, trigger: describe(cur.trigger), sig: cur.sig, ...row }));
      return { status: 200, body: { ok: true, flow: s.flow, trigger: s.trigger, words: scheduledWords(s.trigger), flowHash: s.read.signature.flow, sig: schedule.sig, armed: true } };
    },

    /** Every job with a live schedule, as the scheduler needs it: `{flow, flowDir, read, schedule, trigger, sig}`. Reads each job the way the CLI will (signature verified). */
    scan(pass = readPass()) {
      const jobs = [];
      for (const flow of pass.flows) {
        const j = passJob(pass, flow);   // the cheap test first: most jobs have no schedule
        if (j === null || !j.read.ok) continue;
        const schedule = liveSchedule(j.flowDir, j.read.signature.flow, j.sc);
        if (schedule !== null && passArmed(j)) jobs.push({ flow, flowDir: j.flowDir, read: j.read, schedule, trigger: schedule.trigger, sig: schedule.sig });
      }
      return jobs;
    },

    /**
     * M13 am3: `Run it anyway` on a skipped ticket while the job's ticket schedule is OFF (signed, waiting for its first green run): start that ticket's run at once, by hand
     * (kind `run`, the job's normal cap), after the same checks `fire` makes (`startChecks`, the one function). `null` = not this door's case (no ticket schedule, or it is
     * armed: the queue takes it, M12). Else `{ok, say}`; a refusal starts nothing and spends $0. It writes no ledger row: a skipped run never arms, a green one does (the existing path).
     * @param {{flow: string, number: number}} a
     * @returns {{ok: boolean, say: string} | null}
     */
    startAnyway({ flow, number }) {
      const realRoot = realRootOrNull(root);
      if (realRoot === null || !checkFlowName(flow).ok) return null;
      const flowDir = join(realRoot, flow);
      if (readSchedule(flowDir) === null) return null;
      const read = readSignedFlow(realRoot, flow);
      if (!read.ok) return null;
      const schedule = liveSchedule(flowDir, read.signature.flow);
      if (schedule === null || schedule.trigger.kind !== 'new-ticket' || isArmed(flowDir, schedule.sig)) return null;
      const trigger = schedule.trigger;
      const prep = startChecks({ flow, flowDir, read, trigger, schedule }, { kind: 'ticket', role: trigger.role, number, anyway: true });
      if ('outcome' in prep) {
        const say = prep.outcome === 'busy' ? `${prep.say} ${TAIL.started}`
          : prep.outcome === 'monthly-exhausted' ? MONTH_NO_ROOM_SAY
            : String(prep.why);
        return { ok: false, say };
      }
      const started = starter.start({ kind: 'run', flow, runId: '', sources: prep.sources, values: prep.values, planOf: prep.planRun, lastRow: prep.lastRow }, prep.loaded);
      if (started.status !== 202) return { ok: false, say: String(started.body.say ?? RUN_DID_NOT_START_SAY) };
      return { ok: true, say: ticketStartedNowText(number) };
    },

    /** A schedule whose job was Edited since (M9 am1: By hand again) is cancelled the way Cancel does it, once. Called at the top of every scheduler tick. */
    retireStale(pass = readPass()) {
      for (const flow of pass.flows) {
        const j = passJob(pass, flow);
        if (j === null) continue;
        if (j.read.ok && j.sc.flowSignatureHash !== j.read.signature.flow) { cancelSchedule(flow, j.flowDir, j.sc); pass.jobs.delete(flow); }
      }
    },

    /** M23 am1: a new pass for one scheduler tick: pass it to `retireStale`, `armWaiting` and `scan`, in that order. */
    readPass,

    /**
     * M13 piece 5 (signed item 7), the $0 check of the New job card's Schedule row, before anything is signed: the trigger it becomes, built from the plan that is about to be
     * signed (`arbiter` and `declaration` of the draft). Every day at HH:MM is the card's own data; a new ticket is filled from the plan (one ticket-list input, the job's
     * server and signed look tool). `{ok:false, say}` names what is wrong. Writes nothing.
     * @param {any} spec the card's `schedule` @param {{arbiter: any, declaration: any}} plan
     * @returns {{ok: true, trigger: Trigger} | {ok: false, say: string}}
     */
    cardSchedule(spec, plan) {
      // M20 am5 item 1: the card's choice is checked as the Run card checks its own (`shapeOf`, `fileTriggerWhy`, the web-page input refusal), on the plan about to be signed
      const roles = (plan.arbiter.sources ?? []).map((/** @type {any} */ s) => s.role);
      const unsigned = (/** @type {string} */ say) => ({ ok: /** @type {false} */ (false), say: say.replace(/ Nothing was changed\.$/, ` ${TAIL.signed}`) });
      if (spec.kind === 'new-ticket') {
        if (!allowsTrigger(flowTypeOf(plan.declaration), spec)) return { ok: false, say: `${NEW_TICKET_ONLY_TICKETS} ${TAIL.signed}` };
        const lists = Object.keys(ticketListsOf(plan.arbiter));
        if (lists.length !== 1) return { ok: false, say: ONE_TICKET_LIST_SAY };
        return newTicketTrigger(plan, { role: lists[0] });
      }
      const shaped = shapeOf(spec, roles);
      if (!shaped.ok) return unsigned(shaped.say);
      const trigger = shaped.trigger;
      if (trigger !== null && !allowsTrigger(flowTypeOf(plan.declaration), trigger)) return { ok: false, say: PICK_WHEN_IT_RUNS_SIGNED };
      if (trigger !== null && isFileKind(trigger.kind)) {
        const fileTrigger = /** @type {FileTrigger} */ (trigger);
        if (Object.hasOwn(pageAddressesOf(plan.arbiter), fileTrigger.role)) return { ok: false, say: fileTriggerPageSignedText(fileTrigger.role) };
        const why = fileTriggerWhy(fileTrigger);
        if (why !== null) return { ok: false, say: `${why} ${TAIL.signed}` };
      }
      return trigger === null ? { ok: false, say: PICK_WHEN_IT_RUNS_SIGNED } : { ok: true, trigger };
    },

    /**
     * M13 piece 5 (signed item 7): the New job card's sign writes `schedule.json` for the job it just signed, in the same sign action. OFF: no `armed` row. The one turn-on is
     * `armWaiting` (a green run); `from` = the run the sign started. The job and its signature are not touched. @param {{flow: string, flowSignatureHash: string, trigger: Trigger, from: string|null, signedBy: string}} o
     */
    signSchedule(o) {
      const realRoot = realRootOrNull(root);
      if (realRoot === null) return;
      writeSchedule(join(realRoot, o.flow), buildSchedule({
        flow: o.flow, flowSignatureHash: o.flowSignatureHash, trigger: o.trigger, model: null, destination: null, inputs: null, plan: null, from: o.from, signedBy: o.signedBy, at: now(),
      }));
    },

    /**
     * M13 piece 5 (signed item 7): THE turn-on. A schedule signed with the job is off until the job's first green run (`firstGreenRunFor`: a resume that ends green counts, a red
     * run does not); the panel's next check then writes its one `armed` row through `armFor`. A ticket schedule keeps the ticket number that run read (`ticketN`), so its first
     * look baselines only tickets up to it and a ticket that came in during the wait still runs (F114f). Called at the top of every scheduler tick; idempotent.
     */
    armWaiting(pass = readPass()) {
      for (const flow of pass.flows) {
        const j = passJob(pass, flow);
        if (j === null || passArmed(j)) continue;
        const { flowDir, sc, read } = j;
        if (!read.ok || sc.flowSignatureHash !== read.signature.flow) continue;   // an Edited job's schedule is retired, not turned on
        const green = firstGreenRunFor(flowDir);
        if (green === null) continue;
        let ticketN;
        if (sc.trigger.kind === 'new-ticket') {
          const got = readRunInputs(green.runDir);
          const n = got.ok ? got.entries.find((e) => Number.isInteger(e?.ticket?.number))?.ticket.number : undefined;
          if (Number.isInteger(n)) ticketN = n;
        }
        try { armFor(flowDir, sc, now(), { ticketN }); } catch { /* the target is not usable now; tried again next tick */ }
        pass.jobs.delete(flow);   // armed (or tried): `scan` reads it again
      }
    },

    /** M9 am3/am8: is a run of this job starting or still working? A run waiting at its ask is not busy. (the same check `fire` makes first) @param {{flow: string}} job */
    busy(job) {
      return flowsDoor.scheduleBusy(job.flow) !== null;
    },

    /** M9 am3: one row for a queued file that is not a fire (deleted / changed before its turn). @param {{flow: string, flowDir: string, trigger: Trigger, sig: string}} job @param {Record<string, any>} row */
    note(job, row) {
      appendOutcome(job.flowDir, { at: new Date(now()).toISOString(), flow: job.flow, trigger: describe(job.trigger), sig: job.sig, ...row });
    },

    /**
     * One row in `triggers.jsonl` that is not a fire (the trigger could not be watched). @param {{flow: string, flowDir: string, trigger: Trigger, sig: string}} job @param {string} why
     */
    refuse(job, why) {
      appendOutcome(job.flowDir, {
        at: new Date(now()).toISOString(), flow: job.flow, trigger: describe(job.trigger), sig: job.sig, outcome: 'refused', why,
      });
    },

    /**
     * M9 item 3-5: one fire, in this order, each outcome ONE row in `triggers.jsonl`: busy -> monthly-exhausted -> refused (an input or the keys
     * are missing) -> started through the ONE start path (kind `trigger`; the reason and the catch-up mark go into the run's own folder first).
     * The fire / ran ledger row was written by the caller BEFORE this, so a crash loses a run and never doubles one.
     * @param {{flow: string, flowDir: string, read: any, trigger: Trigger, schedule: Schedule}} job
     * @param {{kind: 'clock', slot: number, catchUp: boolean, missed: number} | {kind: 'file', path: string, sha: string} | {kind: 'ticket', number: number, sha: string, role: string, list: string, why?: string, anyway?: boolean}} cause
     * @param {{ told?: (row: Record<string, any>) => boolean, beforeStart?: () => void, holdIfCannotStart?: boolean }} [hooks] M9 am3 (a queued file): `told(row)` true = this file
     *   already has a row for that outcome and reason (`why`), so none is written again (the outcome is still returned); `beforeStart` runs right before the ONE
     *   start, once every check has passed: the scheduler writes the file's `ran` row there. `holdIfCannotStart` (a queued file, M9 am17): the starter's `canStart` is asked first, and a no writes nothing
     *   (no row, no `beforeStart`) and returns outcome `cannot-start`.
     */
    fire(job, cause, hooks = {}) {
      const {
        flow, flowDir, read: flowRead, trigger, schedule,
      } = job;
      let read = flowRead;   // the plan this fire runs: the workflow's own, or (M6 am9) the kept plan of the run the schedule was set from
      const desc = describe(trigger);
      const base = {
        at: new Date(now()).toISOString(), flow, trigger: desc, sig: schedule.sig,
        ...(cause.kind === 'clock' ? { slot: new Date(cause.slot).toISOString(), catchUp: cause.catchUp, missed: cause.missed } : cause.kind === 'ticket' ? { ticket: cause.number, sha: cause.sha, catchUp: false } : { file: cause.path, sha: cause.sha, catchUp: false }),
      };
      const done = (/** @type {Record<string, any>} */ r) => { const row = /** @type {Record<string, any>} */ ({ ...base, ...r }); if (!(row.outcome !== 'started' && hooks.told?.(row))) appendOutcome(flowDir, row); return row; };
      const prep = startChecks(job, cause);
      if ('outcome' in prep) return done(prep);
      read = prep.read; const { planRun, sources, loaded, values } = prep;
      const catchUp = base.catchUp === true;
      const record = {
        kind: cause.kind, trigger: desc, reason: startedByTriggerText(desc, catchUp), catchUp, ...(cause.kind === 'clock' ? { slot: new Date(cause.slot).toISOString(), missed: cause.missed } : cause.kind === 'ticket' ? { ticket: cause.number, sha: cause.sha, ...(cause.why ? { why: cause.why } : {}) } : { file: cause.path, sha: cause.sha }),
        // M9 am6: typed facts for the run's Job tab and Audit (their words are built from these, in src/summary-words.js, never here)
        triggerKind: trigger.kind, words: scheduleHead(trigger), at: base.at, ...(cause.kind === 'clock' ? { lateMin: Math.max(0, Math.round((now() - cause.slot) / 60_000)) } : {}),
        sig: schedule.sig, ...(schedule.from ? { fromRun: schedule.from } : {}),
      };
      if (hooks.holdIfCannotStart === true && starter.canStart({ flow, runId: '', planRun: false }, loaded) !== null) return { ...base, outcome: 'cannot-start' };   // M9 am17: nothing written, the file stays queued for the next turn
      hooks.beforeStart?.();
      const started = starter.start({
        kind: 'trigger', flow, runId: '', sources, trigger: record, values, planOf: planRun, lastRow: prep.lastRow,
      }, loaded);
      if (started.status !== 202) return done({ outcome: 'refused', why: String(started.body.say ?? RUN_DID_NOT_START) });
      return done({ outcome: 'started', runId: started.body.runId, startId: started.body.startId });
    },

    /**
     * What a card shows of a job's schedule, as data (no words): the trigger (null = By hand), whether it is armed, the next slot (clock kinds), the last
     * fire outcome of THIS signing (rows with its `sig`, never a wall-clock compare). `null` when the job is not a readable signed job.
     * @param {string} flow
     */
    read(flow) {
      const realRoot = realRootOrNull(root);
      if (realRoot === null || !checkFlowName(flow).ok) return null;
      const r = readSignedFlow(realRoot, flow);
      if (!r.ok) return null;
      const flowDir = join(realRoot, flow);
      const sc = liveSchedule(flowDir, r.signature.flow);
      const trigger = sc === null ? null : sc.trigger;
      const armedRow = sc === null ? undefined : readTriggerLedger(ledgerOf(flowDir), sc.sig).find((x) => x.kind === 'armed');
      const outcomes = sc === null ? [] : readOutcomes(flowDir).filter((o) => o.sig === sc.sig);
      const hasGreenRun = hasGreenRunForJob(flowDir);
      const clockKind = trigger !== null && isClockKind(trigger.kind);
      return {
        flow, trigger, flowHash: r.signature.flow, sig: sc === null ? null : sc.sig, armed: armedRow !== undefined, armedAt: armedRow ? armedRow.at : null,
        nextSlotMs: clockKind && armedRow ? nextSlot(/** @type {any} */ (trigger), now()) : null,
        lastOutcome: outcomes.length > 0 ? outcomes[outcomes.length - 1] : null,
        hasGreenRun,
        // M13 item 9b.3: the cause when the newest look of a ticket schedule could not read (pass locked, a server error), else null
        lookProblem: sc !== null && trigger !== null && trigger.kind === 'new-ticket' ? lookProblemOf(readTriggerLedger(ledgerOf(flowDir), sc.sig)) : null,
        // M13 piece 5: signed with the job and still off, because no run has been green yet (a green run not yet turned on by the next check is not waiting for one)
        waiting: sc !== null && armedRow === undefined && !hasGreenRun,
      };
    },

    /** `read` for the Scheduled section: no schedule file, no card, so that job's signed files are not read or verified. @param {string} flow */
    readScheduled(flow) {
      const realRoot = realRootOrNull(root);
      if (realRoot === null || !checkFlowName(flow).ok || readSchedule(join(realRoot, flow)) === null) return null;
      return this.read(flow);
    },

    /**
     * M9 am6/am7: every fact the Job tab's Schedule field, a run's Audit schedule rows and the Run tab's SCHEDULE block are built from, for one job: the
     * schedule, what it is bound to (the run it was set from, model, destination, inputs: what the fire reads from `schedule.json`), the fires of this signing
     * (each one `triggers.jsonl` row with its `sig`) and the newest one. Data only; the words are `src/summary-words.js`'s. `null` when the job is not a readable signed job.
     * @param {string} flow
     */
    facts(flow) {
      const base = this.read(flow);
      if (base === null) return null;
      const realRoot = /** @type {string} */ (realRootOrNull(root));
      const flowDir = join(realRoot, flow);
      const read = readSignedFlow(realRoot, flow);
      const sc = base.sig === null ? null : readSchedule(flowDir);
      const rec = readModelRecord(flowDir);
      const roles = read.ok ? (read.arbiter.sources ?? []).map((x) => x.role) : [];
      const sources = sc !== null && sc.inputs !== null ? sc.inputs.map((x) => x.path) : Object.values(flowsDoor.lastSourcesOf(flow, roles).sources).filter(Boolean);
      return {
        ...base,
        from: sc ? sc.from : null,
        model: sc && sc.model ? sc.model.model : (rec ? rec.model : null),
        destination: sc && sc.destination ? sc.destination : (read.ok ? flowValues(read.arbiter).destination : null),
        // M10: a page input shows its FULL signed address (the page cuts it with an ellipsis, the whole on hover); a file shows its name
        inputs: sources.map((p) => (Object.values(read.ok ? pageAddressesOf(read.arbiter) : {}).includes(String(p)) ? String(p) : basename(String(p)))),
        fires: base.sig === null ? [] : readOutcomes(flowDir).filter((o) => o.sig === base.sig),
        allFires: readOutcomes(flowDir),   // M9 am9 item 4: the Audit's `tries` span every signing
      };
    },

    /**
     * What the Run card's dropdown needs of one job (M9 piece 5): the typed trigger, its words, whether it is armed, and, when the job has had
     * no good run, the server's refusal sentence (the page shows it and disables the dropdown; it invents no words). `null` when the job is not a readable signed job.
     * @param {string} flow
     */
    card(flow) {
      const r = this.read(flow);
      if (r === null) return null;
      return {
        // M22 piece I: a day kind's `ticks` are the days it stands for, so a schedule signed before opens on the tick boxes (display only, never stored; its own field: `trigger` is what was signed)
        trigger: r.trigger, ticks: ticksOfTrigger(r.trigger), words: scheduledWords(r.trigger), armed: r.armed, hasGreenRun: r.hasGreenRun,
        // M13 piece 5: a schedule signed with the job waits for a green run; the card can still Cancel it, and says so in the signed grey words
        refusal: r.hasGreenRun || r.waiting ? null : NO_GREEN_SAY,
        ...(r.waiting ? { waitingSay: SCHEDULE_WAITING_SAY } : {}),
      };
    },
  };
}
