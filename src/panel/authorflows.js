// M4e piece 2b (docs/wiki/the-module-ladder.md, "M4e", scope 3 "Run a signed flow", 6, 9; negatives (iii) (iv) (v) (x)): the
// RUN-A-SIGNED-FLOW door of the panel's backend — `GET /api/author/flows` and `POST /api/author/run`. No spawn of its own: a
// run starts only through `authorstart.js`'s one `start`. Reads the disk; writes nothing.
//
//   flows()   only flows whose `readFlow` passes (a missing, unsigned or tampered flow is never listed), that `canFlowRun` accepts
//             (the one function shared with the run's own preflight: an unwired verb is not listed; amendment 22) and that have at least one
//             passed run (amendment 7 item 7; Run again reaches the rest), each with its signed
//             cap, its declared source roles, the source paths the NEWEST run of that flow used (its `run.json` inputs
//             manifest `source` field; blank when none) and what is left this month (a courtesy: the CLI's own monthly
//             check is what refuses).
//   run(body) { flow, inputs: [{role, path}], runId } -> the SAME $0 input checks as the card (`checkInputRows`), the role set
//             must equal the flow's declared roles exactly, the run id the CLI's own check and no such run yet — then `start`.
import { lstatSync } from 'node:fs';
import { join } from 'node:path';

import { scrub } from '../draftfiles.js';
import { durationText } from '../timewords.js';
import { ticketSourcesOf } from '../ticket-draft.js';
import { flowTypeOf } from '../declaration.js';
import { endRow, readHistory, isGoodEnding } from '../books.js';
import { canFlowRun, willNotRunSay } from '../canrun.js';
import { loadCatalogue } from '../catalogue.js';
import {
  TAIL, TOOLS_UNREADABLE, SHOWN_CARD_CHANGED, FLOWS_FOLDER_MISSING, notSignedFlowText, inputNeededText, inputNotTakenText,
  editBlockedSay, EDIT_STARTING_SAY, SETTINGS_FILE_UNREADABLE_SAY, MONTHLY_LIMIT_UNREADABLE_SAY, leftThisMonthText, notARunNameStartedText, SAY_WHICH_FLOW, SAY_WHICH_RUN, flowHasNoRunText, NEEDS_SIGN_SAY,
} from '../refusalwords.js';
import { ConfigError, readConfig } from '../config.js';
import {
  changeSentence, checkFlowName, listFlowNames, listRunIds, nextRunId, planForReuse, readFlow, readSignedFlow, realRootOrNull, resolveRunDir, suggestFlowName,
} from '../flow.js';
import { readRunId } from '../runid.js';
import { jobKeyOfCard, jobKeyOfSigned } from '../jobkey.js';
import { spendSummary } from '../monthly.js';
import { userInfo } from 'node:os';
import {
  applyRunValues, flowValues, pickRunValues, runModelOf, valuesHash,
} from '../runvalues.js';
import {
  capFloorOf, cardFromSigned, checkInputRows, runInputRows,
} from './authorcard.js';
import { checkValues } from './authorvalues.js';
import {
  flowFilesSig, getRunControls, getRunDetail, getRunGlyph, openRunMemory, runFilesSig,
} from './data.js';
import { SCHEDULE_BUSY_SAY } from '../summary-words.js';
import { providerKeys } from './spawn.js';
import { pageAddressesOf, pageAddressRefusals } from '../pagefetch.js';
import { readModelRecord, writeModelRecord } from '../flowmodel.js';
import { readRunInputs } from '../runfile.js';
import { lastRowDoor } from '../lastrow.js';
import { plainReds } from '../plain-checks.js';
import { RUN_FILE } from '../runnames.js';

const NO_LIMIT = 'no monthly limit set';
/** The body keys a run start takes (amendment 5 item 2): the open boxes plus the hash of the second click. Any other key is refused by name. */
const RUN_KEYS = ['flow', 'inputs', 'runId', 'destination', 'capUsd', 'askWaits', 'hash', 'provider', 'model', 'planOf'];

/**
 * What the Run / Resume forms show of a signed flow (read from its own files, never from a model): the job lines as the signed text has them
 * (an ask line carries its question and its wait), the values the open boxes start from, and the cap floor. Amendment 5 item 2: all the rest is dimmed.
 * @param {any} read `readFlow`'s ok result @param {string} [home] the config home Settings is read from @param {string} [flowDir] the signed flow's folder: the model recorded beside it is the one it runs with (M4d amendment 6)
 * @param {{ slot: string, model: string }|null} [picked] a flow with no record runs with the model picked in Chat (M4d amendment 7b): its price is the cap floor
 */
export function formFacts(read, home, flowDir, picked = null) {
  const asks = new Map((read.arbiter.asks ?? []).map((a) => [a.line, a]));
  const values = flowValues(read.arbiter);
  const jobLines = read.lines.map((l) => ({
    n: l.n, text: l.text, guardrail: l.guardrail || null, ask: asks.has(l.n) ? { wait: values.askWaits[String(l.n)] } : null,
  }));
  const hasRound = read.declaration.steps.some((st) => !asks.has(st.fromLine));
  const recorded = flowDir === undefined ? null : readModelRecord(flowDir);
  const pick = recorded ?? picked;
  return {
    values, jobLines, hasSend: values.destination !== null, capFloorUsd: capFloorOf(hasRound, home, pick).usd, floorModel: capFloorOf(hasRound, home, pick).model,
    model: recorded === null ? null : { slot: recorded.slot, model: recorded.model, label: `${recorded.slot} · ${recorded.model}` },
  };
}

/**
 * @param {{ root: string, home?: string, skipMonthly?: boolean, loadEnv: () => { ok: boolean, env: Record<string, string|undefined>, refusal: string|null }, starter: ReturnType<typeof import('./authorstart.js').createStarter>, monthlyClaim: (usd: number) => any, modelRefusal: (card: any, loaded: any) => { field: string, say: string }[] }} opts
 */
export function createFlowsDoor(opts) {
  const {
    root, home, skipMonthly = false, loadEnv, starter, monthlyClaim, modelRefusal,
  } = opts;

  /** What is left of the monthly limit, as a courtesy line: the limit minus this month's counted spend (holds are the CLI's business). */
  function leftThisMonth() {
    // a test process with no config home: the CLI skips its monthly check, so there is no limit to read (and no real home to touch)
    if (skipMonthly) return { limitUsd: null, leftUsd: null, atLeast: false, say: NO_LIMIT };
    let limit;
    try { limit = readConfig({ home }).monthlyLimitUsd ?? null; } catch (e) {
    return { limitUsd: null, leftUsd: null, atLeast: false, say: e instanceof ConfigError ? SETTINGS_FILE_UNREADABLE_SAY : MONTHLY_LIMIT_UNREADABLE_SAY };
    }
    if (limit === null) return { limitUsd: null, leftUsd: null, atLeast: false, say: NO_LIMIT };
    const month = spendSummary({ home }).month;
    const left = Math.max(0, Math.floor((limit - month.usd) * 100 + 1e-6) / 100);
    return {
    limitUsd: limit, leftUsd: left, atLeast: month.atLeast, say: leftThisMonthText(month.atLeast, left),
    };
  }

  /** The source paths one run froze: role -> path, from that run's `run.json` inputs. Blank = none. @param {string} runDir @param {string[]} roles @param {Record<string, string>} [pages] M10 am3: page role -> signed address */
  function sourcesOf(runDir, roles, pages = {}) {
    /** @type {Record<string, string>} */
    const out = Object.fromEntries(roles.map((r) => [r, pages[r] ?? ''])); // M10 am3: a page input shows its signed address, whatever a run froze
    if (runDir === '') return out;
    const f = readRunInputs(runDir);
    for (const row of f.ok ? f.entries : []) {
      if (row && typeof row.id === 'string' && roles.includes(row.id) && !Object.hasOwn(pages, row.id) && typeof row.source === 'string') out[row.id] = row.source;
    }
    return out;
  }

  /** The source paths the newest run of this flow used: role -> path, from that run's `run.json` inputs. Blank = none. @param {string} flowDir @param {string[]} roles @param {Record<string, string>} [pages] */
  function lastSources(flowDir, roles, pages = {}) {
    let newest = null;
    for (const id of listRunIds(flowDir)) {
      const r = resolveRunDir(flowDir, id);
      if (!r.ok) continue;
      let t;
      if (!readRunInputs(r.runDir).ok) continue; // a run that froze no inputs (a refusal at start) is not "the newest run that ran"
      try { t = lstatSync(join(r.runDir, RUN_FILE)).mtimeMs; } catch { continue; }
      if (newest === null || t > newest.t || (t === newest.t && id > newest.id)) newest = { t, id, runDir: r.runDir };
    }
    if (newest === null) return { runId: null, sources: sourcesOf('', roles, pages) };
    return { runId: newest.id, sources: sourcesOf(newest.runDir, roles, pages) };
  }

  /** The values one run ran with: the flow's own, with the run's newest signed version laid over (`applyRunValues`). Unreadable = the flow's own. @param {any} read @param {string} name @param {string} runDir */
  function runValuesOf(read, name, runDir) {
    const applied = applyRunValues(read.arbiter, name, read.signature.flow, pickRunValues(runDir));
    return { values: flowValues(applied.ok ? applied.arbiter : read.arbiter), model: runModelOf(pickRunValues(runDir)) };
  }

  /**
   * What the Signed flow list shows of a flow's runs, read from its books: the passed runs (each with the values and input paths it
   * ran with, so picking a run fills them in) and the track record (bareloop's reuse-estimate shape). An average reads only figures that
   * are exact: a run with an unpriced spend or no wall time is left out of it, never counted as $0 or 0 min (unknown is never zero).
   * @param {string} realRoot @param {string} flowDir @param {string} name @param {any} read @param {string[]} roles @param {ReturnType<typeof flowsMemory>} memory
   */
  function runsOf(realRoot, flowDir, name, read, roles, memory) {
    const cat = loadCatalogue();
    const flowSig = flowFilesSig(flowDir);
    const history = readHistory(flowDir);
    const passed = [];
    let green = 0; let notGreen = 0; let spendSum = 0; let spendN = 0; let wallSum = 0; let wallN = 0;
    for (const id of listRunIds(flowDir)) {
      const r = resolveRunDir(flowDir, id);
      if (!r.ok) continue;
      // one ended run's share of the list; nothing here reads the clock or what the panel holds in memory, so it is kept while the run's and the job's files are untouched
      const one = memory.answer(r.runDir, `${flowSig}|${runFilesSig(r.runDir)}`, false, () => {
        const end = endRow(history, r.runDir, id);
        if (end === null) return { keep: false, value: null };   // not ended (running, parked, died): neither green nor not green
        const pass = isGoodEnding(end.outcome) ? { runId: id, ...runValuesOf(read, name, r.runDir), sources: sourcesOf(r.runDir, roles, pageAddressesOf(read.arbiter)) } : null;
        const work = cat.ok ? (getRunDetail({ root: realRoot, flow: name, runId: id, catalogue: cat.primitives })?.wallMs ?? null) : null; // M21 am13e: a run's time is its working time, the ONE owner (src/worktime.js), read through the one loader
        return { keep: true, value: { end, pass, work } };
      });
      if (one === null) continue;
      const { end, pass, work } = one;
      if (pass !== null) { green += 1; passed.push({ ...pass }); } else notGreen += 1;
      if (end.spendComplete === true && Number.isFinite(end.spentUsd) && end.spentUsd >= 0) { spendSum += end.spentUsd; spendN += 1; }
      if (work !== null && work > 0) { wallSum += work; wallN += 1; }
    }
    const asks = new Set((read.arbiter.asks ?? []).map((a) => a.line));
    return {
      passed,
      stats: {
        steps: read.declaration.steps.filter((st) => !asks.has(st.fromLine)).length, asks: asks.size, green, notGreen,
        avgSpendUsd: spendN > 0 ? spendSum / spendN : null, avgWallMs: wallN > 0 ? wallSum / wallN : null, durationText: wallN > 0 ? durationText(wallSum / wallN) : null,
      },
    };
  }

  /**
   * Every $0 check of a run start, shared by `runPrepare` (the first click) and `run`. `{ok:false, reply}` or the facts a start needs.
   * Amendment 5 items 2-4: the open boxes are Inputs, Destination, Cap $ and each ask's wait; anything else in the body is refused by name.
   * @param {any} body @param {any} loaded the keys load
   */
  function inspect(body, loaded) {
    const keys = providerKeys(loaded);
    const reply = (status, b) => ({ ok: /** @type {false} */ (false), reply: { status, body: { ok: false, ...b } } });
    const realRoot = realRootOrNull(root);
    if (realRoot === null) return reply(400, { refused: 'root', say: FLOWS_FOLDER_MISSING });
    const flow = typeof body?.flow === 'string' ? body.flow : '';
    const named = checkFlowName(flow);
    if (!named.ok) return reply(400, { refused: 'flow', refusals: [{ field: 'flow', say: named.red }] });
    const read0 = readSignedFlow(realRoot, flow);
    if (!read0.ok) {
    return reply(400, { refused: 'flow', refusals: [{ field: 'flow', say: `${notSignedFlowText(flow, 'run')}${changeSentence((read0.changed ?? []).map((r) => scrub(String(r), keys)))}` }], reds: plainReds(read0.reds).map((r) => scrub(String(r), keys)) });
    }
    // M6 am9: a reuse of a run runs THAT run's plan. A plan that is the workflow's own changes nothing; a different kept plan is read (verified) and everything below
    // (the roles, the values, the hash the second click carries) is that plan's; the start then gives the new run a verified copy of it. One that does not verify refuses.
    let planFrom = null;
    let planRead = null;
    const planOf = typeof body?.planOf === 'string' ? body.planOf.trim() : '';
    if (planOf !== '') {
      const rr = resolveRunDir(join(realRoot, flow), planOf);
      if (!rr.ok) return reply(400, { refused: 'plan', say: notARunNameStartedText(planOf) });
      const cat = loadCatalogue();
      if (!cat.ok) return reply(500, { refused: 'catalogue', say: `${TOOLS_UNREADABLE} ${TAIL.started}` });
      const pf = planForReuse({ root: realRoot, name: flow, runDir: rr.runDir, catalogue: cat.primitives });
      if (!pf.ok) return reply(409, { refused: 'plan', say: scrub(pf.red, keys) });
      if (!pf.same) { planRead = pf.read; planFrom = planOf; }
    }
    const read = planRead ?? read0;
    const can = canFlowRun(read);   // amendment 21 item 1: a flow the list shows refused is refused here too, in the same sentence
    if (!can.ok) {
      const red = scrub(String(can.red), keys);
      return reply(409, { refused: 'flow', say: willNotRunSay(flow, red, can.whole), refusals: [{ field: 'flow', say: willNotRunSay(flow, red, can.whole) }] });
    }
    // M4d amendment 7b: a flow with no recorded model takes the one picked in Chat (checked now, at the click) and records it.
    // M6 am5/am6: a flow WITH a record keeps it unless the body names a different model: that is this run's own model (a run field, Sign & run).
    const record = readModelRecord(join(realRoot, flow));
    const noRecord = record === null;
    const namedModel = typeof body?.provider === 'string' && body.provider !== '' && typeof body?.model === 'string' && body.model !== '';
    const modelReds = noRecord || namedModel ? modelRefusal({ provider: body?.provider, model: body?.model }, loaded) : [];
    const newPick = noRecord && modelReds.length === 0 ? { slot: body.provider, model: body.model } : null;
    const runModel = !noRecord && namedModel && modelReds.length === 0 && (body.provider !== record.slot || body.model !== record.model) ? { slot: body.provider, model: body.model } : null;
    const floorFacts = formFacts(read, home, runModel === null ? join(realRoot, flow) : undefined, runModel ?? newPick);
    const checked = checkValues({
    allowedKeys: RUN_KEYS, body, base: flowValues(read.arbiter), realRoot, capOnly: false, floorUsd: floorFacts.capFloorUsd, floorModel: floorFacts.floorModel, monthlyClaim,
    });
    if (!checked.ok && checked.refused) return reply(checked.status, { refused: checked.refused, say: checked.say, refusals: checked.refusals });
    /** @type {{field: string, say: string}[]} */
    const refusals = checked.ok ? [...modelReds] : [...checked.refusals, ...modelReds];
    if (!checked.ok && checked.status === 409) return reply(409, { refused: 'monthly', say: checked.say });
    // M10 am3: a page input's address is the job's, signed; the page shows it read-only, a blank row is the signed one, and any other address is refused naming the input
    const pages = pageAddressesOf(read.arbiter);
    const rows = runInputRows(body?.inputs).map((r) => (Object.hasOwn(pages, r.role) && r.path === '' ? { ...r, path: pages[r.role] } : r));
    refusals.push(...checkInputRows(rows));
    refusals.push(...pageAddressRefusals(rows, pages));
    const declared = (read.arbiter.sources ?? []).map((s) => s.role);
    for (const role of declared) {
    if (!Object.hasOwn(pages, role) && !rows.some((r) => r.role === role)) refusals.push({ field: 'inputs', say: inputNeededText(role) });
    }
    rows.forEach((r, n) => {
    if (r.role !== '' && !declared.includes(r.role)) refusals.push({ field: `inputs.${n}`, say: inputNotTakenText(r.role, declared.join(', ') || 'none') });
    });
    const runId = typeof body?.runId === 'string' ? body.runId.trim() : '';
    if (runId !== '') {
    const run = starter.checkRun(flow, runId);
    if (!run.ok) refusals.push({ field: 'runId', say: String(run.say) });
    }
    if (refusals.length > 0 || !checked.ok) return reply(400, { refused: 'run', refusals });
    const values = runModel === null ? checked.values : { ...checked.values, model: runModel };   // the run's own model is part of what the second click signs
    const hash = valuesHash({
    flow, flowSignatureHash: read.signature.flow, runId: null, version: 0, values,
    });
    return {
    ok: /** @type {true} */ (true), flow, read, declared, rows: declared.map((role) => rows.find((r) => r.role === role) ?? { role, path: pages[role] }), runId, values, differs: checked.differs || runModel !== null, hash, newPick, flowDir: join(realRoot, flow), planFrom,
    };
  }

  /**
   * Why a job cannot be edited right now, in the sentence the page shows and the sign route refuses with; `null` when it can. M6 amendment 1:
   * the newest run that is running or waiting at its ask, by the panel's ONE decision (`runControls`, via `getRunControls`: `canStop`) ->
   * "finish or stop run-N first". M6 amendment 3: a start folder in phase `starting` for this flow whose child is alive (`starter.startingFor`,
   * the start door's own rule) -> "a run is starting"; a start that is done, refused or dead unlocks. A stopped, finished or expired run does not count.
   * @param {string} realRoot @param {string} name @returns {string|null}
   */
  function editBlockOf(realRoot, name) {
    return liveRunBlock(realRoot, name, EDIT_STARTING_SAY, editBlockedSay, (c) => c?.canStop === true);
  }

  /**
   * M9 am8 item 1: is a run of this job starting or still working? The SCHEDULE's own one decision (clock fires and the file queue), NOT Edit's: a run
   * waiting at its ask (`atAsk`) is not busy here, where `editBlockOf` still counts it (M6). Returns the sentence the busy row carries, or null.
   * @param {string} realRoot @param {string} name @returns {string|null}
   */
  function scheduleBusyOf(realRoot, name) {
    return liveRunBlock(realRoot, name, SCHEDULE_BUSY_SAY, () => SCHEDULE_BUSY_SAY, (c) => c?.canStop === true && c.atAsk !== true);
  }

  /**
   * The one walk both questions share: a start folder still `starting` for this flow answers `startingSay`; else the newest run whose controls satisfy `counts`
   * answers `sayFor(runId)`; else null. The callers differ only in what counts as live (the schedule does not count a run waiting at its ask).
   * @param {string} realRoot @param {string} name @param {string} startingSay @param {(id: string) => string} sayFor @param {(c: any) => boolean} counts @returns {string|null}
   */
  function liveRunBlock(realRoot, name, startingSay, sayFor, counts) {
    const cat = loadCatalogue();
    if (!cat.ok) return null;
    if (starter.startingFor(name, []) !== null) return startingSay;
    // newest first: `listRunIds` is in natural order, a rerun id (`run-1-rerun-1`) follows the run it reran
    const ids = listRunIds(join(realRoot, name)).filter((id) => readRunId(id) !== null).reverse();
    // `canStop` is false for any run with an end row (`runControls`: running and atAsk both need none), so a run that has ended is skipped by the
    // same `endRow` rule `loadRunContext` uses, read fresh each call (no cache), before a whole run context is built for it.
    const flowDir = join(realRoot, name);
    const history = readHistory(flowDir);
    for (const id of ids) {
      if (endRow(history, join(flowDir, 'runs', id), id) !== null) continue;
      if (counts(getRunControls({ root: realRoot, flow: name, runId: id, catalogue: cat.primitives }))) return sayFor(id);
    }
    return null;
  }

  /** The flows list's view of the one memory of finished runs. @param {string} realRoot */
  function flowsMemory(realRoot) {
    const cat = loadCatalogue();
    return openRunMemory('flows', realRoot, cat.ok ? cat.primitives : null);
  }

  /** One flow's record for the page: its signed values and facts, its last run's inputs, its passed runs and its track record. @param {string} realRoot @param {string} name @param {any} read @param {any} left */
  function entryFor(realRoot, name, read, left, memory) {
    const roles = (read.arbiter.sources ?? []).map((s) => s.role);
    const flowDir = join(realRoot, name);
    const last = lastSources(flowDir, roles, pageAddressesOf(read.arbiter));
    const { passed, stats } = runsOf(realRoot, flowDir, name, read, roles, memory);
    return {
      flow: name, capUsd: read.arbiter.capUsd, roles, pages: pageAddressesOf(read.arbiter), tickets: flowTypeOf(read.declaration) === 'tickets' ? ticketSourcesOf(read.arbiter.sources).map((x) => x.role) : [], flowType: flowTypeOf(read.declaration), mcp: read.declaration?.mcp?.server ?? null, nextRunId: nextRunId(flowDir), lastRunId: last.runId, lastSources: last.sources, leftThisMonth: left,
      runs: passed, stats,
      ...formFacts(read, home, flowDir),
      // M6 am5/am6: the job as the card Reuse workflow opens (`ok:true, card`), or why the card cannot hold it (`ok:false, say`). Nothing blocks it: a reuse never changes the job it is opened from.
      edit: (() => { const c = cardFromSigned(read); return c.ok ? { ok: true, card: { ...c.card, ...(flowTypeOf(read.declaration) === 'plain' ? {} : { flowType: flowTypeOf(read.declaration), mcp: read.declaration?.mcp?.server ?? '' }) } } : c; })(),
    };
  }

  return {
    /** M6 amendments 1 and 3: the sentence that says why this flow cannot be edited now, or null (the sign route's check). @param {string} name */
    editBlock(name) {
      const realRoot = realRootOrNull(root);
      return realRoot === null ? null : editBlockOf(realRoot, name);
    },

    /** M9 am8 item 1: the sentence that says why the SCHEDULE cannot start a run now (one is starting or still working; a run waiting at its ask does not count), or null. @param {string} name */
    scheduleBusy(name) {
      const realRoot = realRootOrNull(root);
      return realRoot === null ? null : scheduleBusyOf(realRoot, name);
    },

    /**
     * M6 am9: is this run red, as the panel's glyph rule reads it (`[✗]` and nothing else; stopped `[■]` and waiting are not; M13 9b.2: not a run that failed preflight)? The server decides this itself,
     * never from the page's word. False for a run that does not resolve.
     * @param {string} flow @param {unknown} runId
     */
    runIsRed(flow, runId) {
      const realRoot = realRootOrNull(root);
      if (realRoot === null || !checkFlowName(flow).ok || typeof runId !== 'string' || runId === '') return false;
      const cat = loadCatalogue();
      if (!cat.ok) return false;
      if (getRunGlyph({ root: realRoot, flow, runId, catalogue: cat.primitives })?.glyph !== '[✗]') return false;
      // M13 item 9b.2: a run that failed preflight never ran its plan (no step, $0), so its plan did not fail: reusing it unchanged is Run now, not a paid redraft
      const end = endRow(readHistory(join(realRoot, flow)), join(realRoot, flow, 'runs', runId), runId);
      return end?.outcome !== 'preflight-red';
    },

    /**
     * M6 am5/am6: the job key of the signed flow `name` (see src/jobkey.js), or null when it is not a signed flow that reads. The draft door compares a Reuse card with it.
     * @param {string} name
     */
    signedJobKey(name) {
      const realRoot = realRootOrNull(root);
      if (realRoot === null || !checkFlowName(name).ok) return null;
      const read = readSignedFlow(realRoot, name);
      return read.ok ? jobKeyOfSigned(read) : null;
    },

    /**
     * `POST /api/author/reuse-check` (M6 am6 item 2): what the ONE Reuse card's button is for the fields as typed, decided here, at $0, writes nothing.
     * Any job field changed (lines, guardrails, asks, steps) = `draft` (with the next free name); else a RED source run (`[✗]`, M6 am9) = `draft` with `runOf: true`; else a destination, cap or ask wait different from the
     * signed value = `sign-run` (with the hash the second click carries); else `run`. Only a red run's colour enters, and the server reads it. `fromRun` (the run the card was
     * opened from) is dropped before the run checks; `job` is read here and never reaches the run door.
     * @param {any} body
     */
    reuseCheck(body) {
      // M13 am4 item 1: `flowType` and `mcp` are job fields like the lines; read here, never reach the run door. An absent field = unchanged; plain has no server.
      const { job, fromRun, flowType, mcp, ...rest } = body && typeof body === 'object' ? body : /** @type {any} */ ({});
      const realRoot = realRootOrNull(root);
      if (realRoot !== null && typeof job === 'string' && typeof rest.flow === 'string' && checkFlowName(rest.flow).ok) {
        const read = readSignedFlow(realRoot, rest.flow);
        const signedType = read.ok ? flowTypeOf(read.declaration) : 'plain';
        const typeChanged = typeof flowType === 'string' && flowType !== signedType;
        const mcpChanged = typeof mcp === 'string' && (flowType ?? signedType) !== 'plain' && mcp !== (read.ok ? read.declaration?.mcp?.server ?? '' : '');
        if (read.ok && (jobKeyOfCard(job) !== jobKeyOfSigned(read) || typeChanged || mcpChanged)) {
          return { status: 200, body: { ok: true, kind: 'draft', suggestedName: suggestFlowName(realRoot, rest.flow) } };
        }
        // M6 am9: a RED run always drafts. The job is unchanged here, so the new plan is the next run of the SAME workflow (no new name). Only `[✗]` is red.
        if (read.ok && this.runIsRed(rest.flow, fromRun)) return { status: 200, body: { ok: true, kind: 'draft', runOf: true } };
      }
      const r = this.runPrepare(rest);
      if (r.status !== 200) return r;
      return { status: 200, body: { ...r.body, kind: r.body.needsSign ? 'sign-run' : 'run' } };
    },

    /** M9: the source paths the newest run of this job used, role -> path (blank = none), for a start a trigger fires. @param {string} name @param {string[]} roles */
    lastSourcesOf(name, roles) {
      const realRoot = realRootOrNull(root);
      return realRoot === null ? { runId: null, sources: Object.fromEntries(roles.map((r) => [r, ''])) } : lastSources(join(realRoot, name), roles);
    },

    /** `GET /api/author/flows`. */
    flows() {
      const realRoot = realRootOrNull(root);
      if (realRoot === null) return { status: 200, body: { ok: true, flows: [] } };
      const left = leftThisMonth();
      const flows = [];
      const memory = flowsMemory(realRoot);
      for (const name of listFlowNames(realRoot)) {
        const read = readSignedFlow(realRoot, name);
        if (!canFlowRun(read).ok) continue;   // a refused flow (unreadable, unwired verb, unbuildable check) is never listed
        const entry = entryFor(realRoot, name, read, left, memory);
        if (entry.runs.length === 0) continue;   // amendment 7 item 7: only a flow with a passed run is listed
        flows.push(entry);
      }
      memory.close();
      return { status: 200, body: { ok: true, flows, leftThisMonth: left } };
    },

    /**
     * `GET /api/author/run-again?flow=&runId=` (amendment 7 item 6): the Signed flow form for ONE run of a signed flow, any outcome, with that
     * run's values and input paths as `pick`. The list's rule (passed run, preflight accepts) does not apply here; a flow the run's own
     * preflight would refuse says why, in the preflight's words. Reads only.
     * @param {string|null} flow @param {string|null} runId
     */
    runAgain(flow, runId) {
      const no = (status, say, extra = {}) => ({ status, body: { ok: false, refused: 'run-again', say, ...extra } });
      const realRoot = realRootOrNull(root);
      if (realRoot === null) return no(400, FLOWS_FOLDER_MISSING);
      // a missing query value is refused by name, never passed on as null
      if (typeof flow !== 'string' || flow === '') return no(400, SAY_WHICH_FLOW);
      if (typeof runId !== 'string' || runId === '') return no(400, SAY_WHICH_RUN);
      const named = checkFlowName(flow);
      if (!named.ok) return no(400, named.red);
      const rr = resolveRunDir(join(realRoot, flow), runId);
      if (!rr.ok) return no(400, `${rr.red}.`);
      if (!listRunIds(join(realRoot, flow)).includes(runId)) return no(404, flowHasNoRunText(flow, runId));
      const readRaw = readSignedFlow(realRoot, flow);
      const can = canFlowRun(readRaw);
      if (!can.ok) {
        const red = scrub(String(can.red), providerKeys(loadEnv()));
        return no(409, willNotRunSay(flow, red, can.whole), { red });
      }
      const read = /** @type {Extract<typeof readRaw, { ok: true }>} */ (readRaw); // canFlowRun refuses every failed read above
      const roles = (read.arbiter.sources ?? []).map((s) => s.role);
      return {
        status: 200,
        body: {
          ok: true, flow: entryFor(realRoot, flow, read, leftThisMonth(), flowsMemory(realRoot)), pick: { runId, ...runValuesOf(read, flow, rr.runDir), sources: sourcesOf(rr.runDir, roles, pageAddressesOf(read.arbiter)) },
        },
      };
    },

    /**
     * `POST /api/author/run-prepare` (the first click of "Sign & run"): the same $0 checks as `run`, never starts anything and writes nothing.
     * `needsSign` = the Destination, Cap $ or an ask wait differs from the flow's signed value, so the start needs the human's second click
     * carrying `hash` (amendment 5 item 3); false = a plain Run (one click).
     * @param {any} body
     */
    runPrepare(body) {
      const s = inspect(body, loadEnv());
      if (!s.ok) return s.reply;
      return {
        status: 200, body: {
          ok: true, flow: s.flow, needsSign: s.differs, hash: s.differs ? s.hash : null, values: s.values, capUsd: s.values.capUsd,
        },
      };
    },

    /**
     * `POST /api/author/run`: $0 checks -> the one start. A refusal names the box, spends $0 and creates nothing. A run whose Destination, Cap $
     * or ask wait differs from the flow's signed values starts only with the `hash` of those values (the human's second click, like page
     * sign): none or a stale one signs nothing and starts nothing. The signed values are written once into the run's own folder first.
     * @param {any} body
     */
    run(body) {
      const loaded = loadEnv();
      if (!loaded.ok) return { status: 409, body: { ok: false, refused: 'keys-file', say: String(loaded.refusal) } };
      const { lastRow: given, ...fields } = body && typeof body === 'object' ? body : /** @type {any} */ ({});
      const s = inspect(fields, loaded);
      if (!s.ok) return s.reply;
      let values = null;
      if (s.differs) {
        if (typeof body.hash !== 'string' || body.hash === '') {
          return { status: 409, body: { ok: false, refused: 'needs-sign', say: NEEDS_SIGN_SAY } };
        }
        if (body.hash !== s.hash) {
          return { status: 409, body: { ok: false, refused: 'stale-hash', say: SHOWN_CARD_CHANGED } };
        }
        values = {
          flow: s.flow, flowSignatureHash: s.read.signature.flow, version: 0, values: s.values, hash: s.hash, signedBy: userInfo().username, at: new Date().toISOString(),
        };
      }
      const sources = s.declared.map((role) => ({ role, path: /** @type {{path: string}} */ (s.rows.find((r) => r.role === role)).path }));
      // M28 items 1-2: Run and Reuse ask about each sheet's last row before anything starts
      const asked = lastRowDoor(sources, given);
      if (asked.reply) return asked.reply;
      const started = starter.start({
        kind: 'run', flow: s.flow, runId: s.runId, sources, values, pick: s.newPick, planOf: s.planFrom, lastRow: asked.answers,
      }, loaded);
      // M4d amendment 7b: the pick of a flow that had no record is written only once the start succeeded (a refused start leaves none), beside the signed files, never in them
      if (started.status === 202 && s.newPick !== null) {
        try { writeModelRecord(s.flowDir, s.newPick); } catch { /* a record that appeared meanwhile stays: written once */ }
      }
      return started;
    },
  };
}
