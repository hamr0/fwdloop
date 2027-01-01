// M10 amendment 4 (docs/wiki/the-module-ladder.md): the Result tab's server side.
//
// borrowed-from: bareloop src/panel/server.js@2959217 (getRunResult :1347, getRunDownload :1470, readDelivered :1186, the strings :1165-1308), adjusted to
// fwdloop's books: a run is (flow, runId); the job lines are the run's own signed copy; the saved file is the send step's file, found by the accepted
// ask's recorded hash; a page link is a signed `page:` source. The tab only SHOWS what the books hold; it never decides a check.
//
// Every file read goes through `readFileInside` (src/flow.js); this module imports no fs.
// What it throws away: any file but the ones a signed send wrote; any record field this module does not name (the cited-check record is read by
// `readCitedChecks` and nothing else). A malformed cited-check record is "no record" for the tab (the lines say "no saved result to show").

// fwd: sha256Hex from src/sha256.js (M21 item 12)
import { lastRowNotesOfRun } from '../lastrow.js';
import { sha256Hex } from '../sha256.js';
import { basename, join } from 'node:path';

import { readFileInside } from '../inside.js';
import { isFailedEnding, redWhyOf, redStepOf, inputChangedRowsOf } from '../books.js';
import { isCellsPath } from '../closers.js';
import { readAcceptedHashesByEmits } from '../ask.js';
import { notCheckedLabelOf } from '../checked.js';
import { REPORT_RENAMED } from '../report.js';
import { checkSendDestination, readArtifactResult } from '../runner.js';
import { flowTypeOf } from '../declaration.js';
import { isAgree, readingOfQuestion } from '../pageask.js';
import { lineRules } from '../pagebits.js';
import { readLineSection } from '../line-checks.js';
import { readChecks, newestChecksOf } from '../diary.js';
import { attemptsOfRows, aiWasCalled, answerTextOf } from './trytext.js';
import { checkWordsOf, doneRowOf } from '../try-checks.js';
import { sheetLineBlocks, csvRolesOf } from '../sheetblock.js';
import { readSheetChecks } from '../sheet-record.js';
import { tagged } from '../checkwords.js';
import { shapeResultModel } from '../shaperesult.js';
import { shapeItemOfPlain } from '../shapewords.js';
import { SHAPE_TRUTH_WORDS } from '../shaperows.js';
import { lineRulesOf } from '../whole-job.js';
import {
  RESULT_FILE_GONE, RESULT_FILE_CHANGED, RESULT_WHY_HEAD, RESULT_NO_SUCH_FILE, CITED_LINE_NEEDS_FIELDS, citedPassedNotBoolText, citedFactsNotListText, citedFactNeedsNameText, citedFactKindBadText,
  citedRowsNotListText, citedRowNeedsFieldsText, citedCellsText, changedInputNoteText,
} from '../refusalwords.js';
import { LINE_CHECKS_FILE } from '../runnames.js';

/** the two sentences for a saved file that is no longer what the run wrote (code-owned, one spelling) */
export { RESULT_FILE_GONE, RESULT_FILE_CHANGED };
/** the words beside a Result-tab page link: the page is read again from the web, so it can differ from what the run read */
export const RESULT_PAGE_MAY_CHANGE = 'The page may have changed since this run.';
/** the words after a fact whose limit the person agreed to */
export const RESULT_YOU_CONFIRMED = '(you confirmed)';
/** the Your-call card's words (bareloop server.js@2959217 DOOR_WORDS.waiting.head and RESULT_DOOR_ASK); the page types none of them */
export const RESULT_DOOR_HEAD = 'waiting for you';
export const RESULT_DOOR_ASK = 'the checks passed; is this what you wanted?';

const FACT_KINDS = new Set(['phrase', 'value']);
const isInt = (x) => Number.isInteger(x);
const isStr = (x) => typeof x === 'string';

/**
 * M10 job = the run reads a web page, a CSV or a .docx (ladder, M10 am4 item 1). Read off the signed arbiter, never the run's files.
 * @param {any} arbiter @returns {boolean}
 */
export function isResultRun(arbiter) {
  const sources = Array.isArray(arbiter?.sources) ? arbiter.sources : [];
  return sources.some((s) => s && (s.kind === 'page' || (isStr(s.path) && (isCellsPath(s.path) || s.path.toLowerCase().endsWith('.docx')))));
}

/**
 * M15 item 1: the ONE decider of the Result tab and of its cards. Every job has it; a Tickets MCP job keeps what it had (M13 am2: the grid, and M10's cards only when
 * it reads a page, a CSV or a .docx). Read off the signed declaration and arbiter.
 * @param {any} arbiter @param {any} declaration @returns {boolean}
 */
export function hasResultCards(arbiter, declaration) {
  return flowTypeOf(declaration) === 'tickets' ? isResultRun(arbiter) : true;
}

/** The run's check type: its distinct close classes, in step order (`hitl + softgreen`). `—` for a declaration with none.
 *  @param {any} declaration @returns {string} */
export function checkTypeOf(declaration) {
  const seen = [];
  for (const s of Array.isArray(declaration?.steps) ? declaration.steps : []) {
    const c = s?.close?.class;
    if (isStr(c) && !seen.includes(c)) seen.push(c);
  }
  return seen.length > 0 ? seen.join(' + ') : '—';
}

/**
 * The proof of one result, kept only when every mark is a real span of its text: integer `[start, end]`, 0 <= start < end <= text length, sorted and not
 * overlapping. Anything else is `null`: the page then shows the plain quote (bareloop's "no proof" path), never marks cut at wrong offsets.
 * @param {any} p @returns {{text: string, marks: number[][]}|null}
 */
function readProof(p) {
  if (!p || !isStr(p.text) || !Array.isArray(p.marks)) return null;
  let at = 0;
  for (const m of p.marks) {
    if (!Array.isArray(m) || m.length !== 2 || !isInt(m[0]) || !isInt(m[1]) || m[0] < at || m[1] <= m[0] || m[1] > p.text.length) return null;
    at = m[1];
  }
  return { text: p.text, marks: p.marks.map((m) => [m[0], m[1]]) };
}

/**
 * The ONE reader of the M10 cited-check record (the `cited` section of `<run>/line-checks.json`, src/line-checks.js; `writeCitedLine`, src/cited-record.js, writes it). Expected shape (typed, nothing parsed out of prose):
 *   { lines: [ { n: int, source: string (the role of a signed source), passed: boolean,
 *                facts: [ { name: string, kind: 'phrase'|'value', sentence: string, confirmed?: true } ],
 *                rows: [ { n: int, quote: string, cells: string[] (one per fact), proof?: { text: string, marks: [[start, end], ...] } } ] | null,
 *                notChecked?: string[] } ] }
 * `{present:false}` = no file. `{present:true, ok:false, red}` = a record that does not match (named, never half-read). Else `{present:true, ok:true, lines}`.
 * @param {string} runDir
 * @returns {{present: false}|{present: true, ok: false, red: string}|{present: true, ok: true, lines: any[]}}
 */
export function readCitedChecks(runDir) {
  const r = readLineSection(runDir, 'cited');
  if (!r.ok) return r.missing ? { present: false } : { present: true, ok: false, red: r.red };
  /** @param {string} why @returns {{present: true, ok: false, red: string}} */
  const red = (why) => ({ present: true, ok: false, red: `${LINE_CHECKS_FILE} (cited): ${why}` });
  const lines = [];
  for (const l of r.lines) {
    if (!l || !isInt(l.n) || !isStr(l.source)) return red(CITED_LINE_NEEDS_FIELDS);
    if (typeof l.passed !== 'boolean') return red(citedPassedNotBoolText(l.n));
    if (!Array.isArray(l.facts)) return red(citedFactsNotListText(l.n));
    const facts = [];
    for (const f of l.facts) {
      if (!f || !isStr(f.name) || !isStr(f.sentence)) return red(citedFactNeedsNameText(l.n));
      if (!FACT_KINDS.has(f.kind)) return red(citedFactKindBadText(l.n, f.name));
      facts.push({ name: f.name, kind: f.kind, sentence: f.sentence, ...(f.confirmed === true ? { confirmed: true } : {}) });
    }
    let rows = null;
    if (l.rows !== null && l.rows !== undefined) {
      if (!Array.isArray(l.rows)) return red(citedRowsNotListText(l.n));
      rows = [];
      for (const w of l.rows) {
        if (!w || !isInt(w.n) || !isStr(w.quote)) return red(citedRowNeedsFieldsText(l.n));
        if (!Array.isArray(w.cells) || w.cells.length !== facts.length || !w.cells.every(isStr)) return red(citedCellsText(l.n, w.n, facts.length));
        const proof = readProof(w.proof);
        rows.push({
          n: w.n, quote: w.quote, ...(proof ? { proof } : {}), cells: [...w.cells],
        });
      }
    }
    const nc = Array.isArray(l.notChecked) ? l.notChecked.filter((x) => isStr(x) && x.trim() !== '') : [];
    lines.push({
      n: l.n, source: l.source, passed: l.passed, facts, rows, notChecked: nc,
    });
  }
  return { present: true, ok: true, lines };
}

/**
 * The names of the facts of one job line whose limit came from an `agree` answer, read from the setup record's human rows (bareloop's confirmedFactNames,
 * server.js@2959217): a look question on THIS line, answered agree / yes, whose reading (read back from the question's one spelling) is a signed `~` rule of
 * the line word for word. A fact is confirmed when that reading starts with its name. No record, an own-words answer, another line or a reading that is not
 * in the signed rule confirms nothing; nothing is guessed.
 * @param {any[]} setupRows @param {number} lineN @param {string} signedRule the line's signed guardrail @param {string[]} factNames
 * @returns {Set<string>}
 */
export function confirmedFactNames(setupRows, lineN, signedRule, factNames) {
  const names = new Set();
  const written = lineRules({ rule: signedRule });
  for (const h of Array.isArray(setupRows) ? setupRows : []) {
    // M10 am29: a row that records its typed choice is read by it (a box answer "agree" is a rule, never a confirmation); the words only when the row has none
    if (h?.kind !== 'human' || h.source !== 'look' || h.line !== lineN || !(typeof h.choice === 'string' ? h.choice === 'agree' : isAgree(h.answer))) continue; // eslint-disable-line no-continue
    const reading = readingOfQuestion(h.question);
    if (reading === null || !written.includes(reading)) continue; // eslint-disable-line no-continue
    for (const name of factNames) if (reading.startsWith(`${name} `)) names.add(name);
  }
  return names;
}

/** the signed `page:` sources, role -> address (http(s) only: the parser already refuses any other) @param {any} arbiter @returns {Map<string, string>} */
function pageUrlsByRole(arbiter) {
  const out = new Map();
  for (const s of Array.isArray(arbiter?.sources) ? arbiter.sources : []) if (s && s.kind === 'page' && isStr(s.path)) out.set(s.role, s.path);
  return out;
}

/**
 * One saved file, read for the tab or a download, through the one safe gateway (`readFileInside`: not a symlink, real path inside the signed folder's
 * real path, checked at USE time). It must also still hash to the recorded sha256. A missing, refused or changed file is a state, never content:
 * stale bytes are never returned. (Text read, so a file that is not UTF-8 reads as "changed", never as ok.)
 * @param {{name: string, dir: string|null, sha256: string|null}} rec
 * @returns {{state: 'ok', buf: Buffer}|{state: 'gone'|'changed', buf: null}}
 */
export function readDelivered(rec) {
  if (rec.dir === null) return { state: 'gone', buf: null };
  const r = readFileInside(rec.dir, rec.name, 'run');
  if (!r.ok) return { state: 'gone', buf: null };
  const buf = Buffer.from(r.text, 'utf8');
  if (rec.sha256 === null || sha256Hex(buf) !== rec.sha256) return { state: 'changed', buf: null };
  return { state: 'ok', buf };
}

/**
 * The files this run's signed sends wrote: for each signed send whose send step ended green in the audit, the file `<job>-YYYY-MM-DD[-n].md` (`sentName`, M15 am3; older runs: `<flow>-<runId>-<emits>.md`)
 * in the signed folder with the sha256 the send recorded for it (M15), or, for a send older than M15, `.json` with the sha256 the human's accept recorded for the ask that
 * send reads (`readAcceptedHashesByEmits`, the same record the send itself checked). No accepted hash = recorded as null, which reads as "changed", never as ok.
 * @returns {{path: string, dir: string|null, name: string, note: string|null, sha256: string|null}[]}
 */
export function deliveredOf({
  arbiter, declaration, runDir, root, flow, runId, auditRows,
}) {
  const steps = Array.isArray(declaration?.steps) ? declaration.steps : [];
  const askLines = new Set((arbiter?.asks ?? []).map((a) => a.line));
  const askEmits = new Set(steps.filter((s) => askLines.has(s.fromLine)).map((s) => s.emits));
  const hashes = readAcceptedHashesByEmits(runDir);
  const out = [];
  for (const send of arbiter?.sends ?? []) {
    const step = steps.find((s) => s.fromLine === send.line);
    const sentRow = step ? auditRows.findLast((r) => r.step === step.emits && r.verdict === 'green') : undefined;
    if (!step || !sentRow) continue; // eslint-disable-line no-continue
    // M15 item 4: a send since M15 wrote `<emits>.md` and recorded that file's own sha256 on its green audit row; an older send wrote the JSON, bound to the accept's hash
    const plain = isStr(sentRow.sentSha256) && sentRow.sentSha256 !== '';
    // M15 am3: a send since am3 recorded the name it wrote (`sentName`, `<job>-YYYY-MM-DD[-n].md`); an older .md send is `<flow>-<runId>-<emits>.md`, an older still the .json. Old files are not renamed.
    const name = plain && isStr(sentRow.sentName) && sentRow.sentName !== '' ? sentRow.sentName : `${flow}-${runId}-${step.emits}.${plain ? 'md' : 'json'}`;
    const dest = checkSendDestination(`${send.target.kind}:${send.target.path}`, { root, runDir });
    const [askId] = (step.reads ?? []).filter((id) => askEmits.has(id));
    out.push({
      path: join(dest.ok ? dest.dir : send.target.path, name), dir: dest.ok ? dest.dir : null, name,
      note: plain && isStr(sentRow.sentTaken) && sentRow.sentTaken !== '' ? REPORT_RENAMED(sentRow.sentTaken) : null,
      sha256: plain ? sentRow.sentSha256 : (hashes.ok && askId !== undefined ? (hashes.byEmits.get(askId) ?? null) : null),
    });
  }
  return out;
}

/**
 * M10 am9 item 2: the checks one job line's step(s) ran, from the run's own check record (`diary.jsonl` rows of kind checks, written by code at every try), each step's NEWEST
 * try, in the Audit try line's words (`text`, `result`). Never the AI's words. A line no step ran (an ask, a send) has none.
 * @param {any[]} stepsOfLine the declaration's steps for the line @param {any[]} diary `readChecks(runDir)`
 * @returns {{ok: boolean, text: string, result: string|null}[]}
 */
function checksOfLine(stepsOfLine, diary) {
  const out = [];
  for (const st of stepsOfLine) {
    const newest = newestChecksOf(diary, st.emits);
    for (const c of newest ? newest.checks : []) if (c && isStr(c.text) && typeof c.ok === 'boolean') { const w = checkWordsOf(c); const row = doneRowOf(c); out.push(row !== null ? { ok: c.ok, text: row, result: null } : { ok: c.ok, text: tagged(w.text, c.by), result: isStr(w.result) ? w.result : null }); } // hamr 2026-11-14: a check the plan's list built carries the tag of its row
  }
  return out;
}

/** the check's own gap for a RED run: its first line and how many more @param {string|null} text @returns {{line: string, more: number, moreText: string|null}|null} */
function gapOf(text) {
  const rows = isStr(text) ? text.split('\n').map((x) => x.trim()).filter((x) => x !== '') : [];
  if (rows.length === 0) return null;
  const more = rows.length - 1;
  return { line: rows[0], more, moreText: more > 0 ? `(+${more} more)` : null };
}

/**
 * borrowed-from: bareloop src/panel/server.js@v0.61.0 (`shapeRedsFromRecords`, the gap-line half), adjusted to fwdloop's books: a run records the close's plain gap lines on its audit and log.json attempt rows (never bareguard's per-row record),
 * and a red run's judged answer is the model output of that attempt in log.json. A shape line's answer for the Result tab: the delivered artifact (the step closed green: no item is red) or, for a red run, the step's last red attempt
 * with the item reds read back from its plain gap lines through `shapeItemOfPlain`. Third outcome: nothing readable is `null` (the page says "no saved result to show").
 * `failed` (`failedLastTry`): the step's last try failed its checks, so only that try's saved answer is the answer.
 * @param {{runDir: string, step: any, line: number, logJson: any, failed?: {saved: any}|null}} a @returns {{results: any[], reds: string[]}|null}
 */
export function shapeAnswerOf({ runDir, step, line, logJson, failed = null }) {
  const a = failed ? { ok: false, value: null } : readArtifactResult(runDir, step.emits);
  if (a.ok && a.value && typeof a.value === 'object' && Array.isArray(a.value.results)) return { results: a.value.results, reds: [] };
  const last = failed ? failed.saved : (Array.isArray(logJson?.attempts) ? logJson.attempts : []).filter((t) => t && t.step === step.emits && t.verdict === 'red').at(-1);
  const out = last?.modelOutput;
  if (!out || typeof out !== 'object' || !Array.isArray(out.results)) return null;
  const reds = String(last.gap ?? '').split('\n').flatMap((l) => {
    const m = /^line (\d+): (item \d+.*)$/s.exec(l);
    const red = m && Number(m[1]) === line ? shapeItemOfPlain(m[2]) : null;
    return red ? [red] : [];
  });
  return { results: out.results, reds: [...new Set(reds)] };
}

/**
 * M28 am5 item 5: the step's newest checked try, when a check of it failed: `{saved}` = its log.json entry, null when none was saved. Null = it passed, or no checks are recorded.
 * @param {string} stepId @param {any[]} diary `readChecks(runDir)`, page jobs too @param {any[]} auditRows @param {any} logJson @returns {{saved: any}|null}
 */
function failedLastTry(stepId, diary, auditRows, logJson) {
  const newest = newestChecksOf(diary, stepId);
  if (newest === null || newest.checks.every((c) => c.ok)) return null;
  const i = auditRows.findLastIndex((r) => r.step === stepId && r.attempt === newest.try && aiWasCalled(r));
  return { saved: i < 0 ? null : attemptsOfRows(auditRows, logJson?.attempts)[i] };
}

/**
 * The Result tab's JSON for one run (`GET /api/runs/:flow/:runId/result`).
 * @param {{flow: string, runId: string, runDir: string, root: string, flowRead: any, arbiter: any, historyRow: any, auditRows: any[], logJson: any, notChecked: string[], readNotes?: string[], setupRows?: any[], door?: {askId: string, draftNo: number, changed?: string[], leftOut?: string[]}|null}} a
 */
export function buildResult({
  flow, runId, runDir, root, flowRead, arbiter, historyRow, auditRows, logJson, notChecked, readNotes = [], setupRows = [], door = null,
}) {
  // M26 am1 item 1: the Result tab shows the same lines the written file has, read back from the Audit rows; the key is absent when there are none
  const changed = inputChangedRowsOf(auditRows).map(changedInputNoteText); // M26 am3 item 1: with "NOTE: " in front; the Audit rows keep the sentence alone
  const leftOut = lastRowNotesOfRun(runDir); // M28 am3 item 2: the written file's own sentences; absent when there are none
  const declaration = flowRead.declaration;
  const taken = new Set([...(arbiter?.asks ?? []), ...(arbiter?.sends ?? [])].map((x) => x.line));
  const cited = readCitedChecks(runDir);
  const record = cited.present && cited.ok ? cited.lines : [];
  const urls = pageUrlsByRole(arbiter);
  const checks = readChecks(runDir);
  // am9: a page job's card is bareloop's (no checks list); every other job lists what each step checked
  const diary = urls.size === 0 ? checks : [];
  // M10b am2: the block of every job line that reads a sheet (guardrails, Checked with ✓ / ✗ and what was found, Not checked), from the signed job and the run's
  // the sheet section of line-checks.json; it is there with no rows found and when the result is written to a doc
  const sheetBlocks = sheetLineBlocks({ declaration, lines: flowRead.lines, csvRoles: csvRolesOf(arbiter), record: readSheetChecks(runDir) });
  const lines = flowRead.lines.filter((l) => !taken.has(l.n)).map((l) => {
    const c = record.find((x) => x.n === l.n) ?? null;
    const out = {
      notChecked: c ? c.notChecked : [], n: l.n, text: l.text, rules: isStr(l.guardrail) && l.guardrail !== '' ? [l.guardrail] : [],
      kind: c ? 'facts' : 'text', passed: c ? c.passed : false, file: null,
      checks: checksOfLine((declaration?.steps ?? []).filter((st) => st.fromLine === l.n), diary),
      sheet: sheetBlocks.find((b) => b.line === l.n) ?? null,
    };
    // M15 item 2: a line whose step wrote text (no facts) shows that text, from the step's own artifact (`{text}`); a sheet line keeps its block
    if (!c && out.sheet === null) {
      const written = (declaration?.steps ?? []).filter((st) => st.fromLine === l.n).map((st) => {
        const a = readArtifactResult(runDir, st.emits);
        if (!a.ok || !isStr(a.value?.text) || a.value.text === '') return null;
        // M28 am5 item 5: where the step's artifact holds an answer and the last checked try failed, that try's saved text is shown, or none
        const failed = failedLastTry(st.emits, checks, auditRows, logJson);
        if (!failed) return a.value.text;
        return failed.saved ? answerTextOf(failed.saved.modelOutput) || null : null;
      }).filter((x) => x !== null);
      if (written.length > 0) out.answer = written.join('\n\n');
    }
    // M19 S8 (the signed mock A2): a line whose close holds a list-of-items check (`close.itemShape`) shows its answer as a fold of items; the model is src/shaperesult.js's (bareloop v0.61.0), the marks and words the server's
    const shapeStep = (declaration?.steps ?? []).find((st) => st.fromLine === l.n && st.close && typeof st.close.itemShape === 'object' && st.close.itemShape !== null && Array.isArray(st.close.itemShape.fields));
    if (shapeStep) {
      out.kind = 'shape';
      const got = shapeAnswerOf({ runDir, step: shapeStep, line: l.n, logJson, failed: failedLastTry(shapeStep.emits, checks, auditRows, logJson) });
      out.shape = got === null ? null : shapeResultModel({ part: shapeStep.close.itemShape, results: got.results, reds: got.reds, rules: lineRulesOf(l) });
      if (!out.notChecked.includes(SHAPE_TRUTH_WORDS)) out.notChecked = [...out.notChecked, SHAPE_TRUTH_WORDS];
      return out;
    }
    if (c) {
      out.source = c.source;
      out.page = urls.get(c.source) ?? null;
      const agreed = confirmedFactNames(setupRows, l.n, isStr(l.guardrail) ? l.guardrail : '', c.facts.map((f) => f.name));
      out.facts = c.facts.map((f) => ({
        name: f.name, kind: f.kind, sentence: f.sentence, ...(f.confirmed || agreed.has(f.name) ? { note: RESULT_YOU_CONFIRMED } : {}),
      }));
      out.rows = c.rows;
    }
    return out;
  });
  const delivered = deliveredOf({
    arbiter, declaration, runDir, root, flow, runId, auditRows,
  }).map((d, i) => {
    const got = readDelivered(d);
    return {
      i, path: d.path, name: d.name, bytes: got.buf ? got.buf.length : null, state: got.state,
      words: got.state === 'gone' ? RESULT_FILE_GONE : (got.state === 'changed' ? RESULT_FILE_CHANGED : null),
      note: d.note,
    };
  });
  // a run that failed delivered nothing: say its own first gap, never rows. A stop, a cap halt, a rerun and an expired ask are not a failure (the same
  // set `computeGlyph` colours `[✗]` by exclusion); a pause has no end row at all.
  let gap = null;
  if (historyRow && isFailedEnding(historyRow.outcome)) {
    gap = gapOf(redWhyOf(logJson, auditRows));
    // M24 am5 item 1: the job line whose step failed, when a saved record names it and that line has a box; else null and the note stays under the boxes
    const step = redStepOf(logJson, auditRows);
    const forLine = (declaration?.steps ?? []).find((/** @type {any} */ st) => step !== null && st?.emits === step)?.fromLine;
    if (gap) gap = { ...gap, head: RESULT_WHY_HEAD, forLine: lines.some((l) => l.n === forLine) ? forLine : null };
  }
  const pages = [...new Set(urls.values())];
  return {
    flow, runId, lines, pages, pageNote: pages.length ? RESULT_PAGE_MAY_CHANGE : null, notCheckedLabel: ((l) => l.charAt(0).toUpperCase() + l.slice(1))(notCheckedLabelOf(declaration)), notChecked, readNotes, delivered, gap,
    door: door === null ? null : { head: RESULT_DOOR_HEAD, ask: RESULT_DOOR_ASK, askId: door.askId, draftNo: door.draftNo, ...(door.changed ? { changed: door.changed } : {}), ...(door.leftOut ? { leftOut: door.leftOut } : {}) },
    ...(changed.length > 0 ? { changed } : {}),
    ...(leftOut.length > 0 ? { leftOut } : {}),
  };
}

/** download content types by extension; anything else is plain bytes */
const DOWNLOAD_TYPES = { '.json': 'application/json', '.md': 'text/plain', '.txt': 'text/plain', '.csv': 'text/csv' };

/**
 * `GET /api/runs/:flow/:runId/download?i=<n>` — saved file `n` (an index into the run's own list), or why not. The path is the books', never the request's.
 * @param {{index: unknown, ctx: any}} a
 * @returns {{ok: true, name: string, type: string, buf: Buffer}|{ok: false, code: number, error: string}}
 */
export function downloadOf({ index, ctx }) {
  const list = deliveredOf(ctx);
  const i = typeof index === 'string' && /^\d{1,6}$/.test(index) ? Number(index) : -1;
  if (i < 0 || i >= list.length) return { ok: false, code: 404, error: RESULT_NO_SUCH_FILE };
  const got = readDelivered(list[i]);
  if (got.state !== 'ok') return { ok: false, code: 409, error: got.state === 'gone' ? RESULT_FILE_GONE : RESULT_FILE_CHANGED };
  const name = basename(list[i].path);
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  return { ok: true, name, type: Object.hasOwn(DOWNLOAD_TYPES, ext) ? DOWNLOAD_TYPES[ext] : 'application/octet-stream', buf: /** @type {Buffer} */ (got.buf) };
}
