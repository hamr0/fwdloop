// F279 (M20 am9) $0 read-only harness: can ONE table (src/books.js ENDINGS plus the columns it lacks) hold every row's sign and word?
// Reads every real run under ~/.config/fwdloop/flows through fwd's own readers (getRunAudit, getRunDetail), copies today's page logic, builds
// a prototype table (in this file only), prints counts per verdict and every diff. Output: .claude/scratch/m20-am9/f279-out.json
// Reuses the approach of .claude/scratch/loop064-look/audit-shape.mjs. Edits no src/ or test/ file.
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getRunAudit, getRunDetail } from '../../src/panel/data.js';
import { ENDINGS, readHistory, endRow, readHaltRecord } from '../../src/books.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.F279_ROOT ?? `${os.homedir()}/.config/fwdloop/flows`;
const outFile = path.resolve(here, '../../.claude/scratch/m20-am9/f279-out.json');

// ---- TODAY, copied verbatim from src/panel/index.html verdictWord (lines 1991-2006) and verdictGlyph (2011-2016) ----
function verdictWord(verdict, closeClass, gap){
  if(closeClass === "hitl" && verdict === "red") return "redo by you" + (gap ? ": " + gap : "");
  if(verdict === "paused") return "paused for you";
  if(verdict === "refused") return "refused — no reason given";
  if(verdict === "ask-timeout" || verdict === "ask-expired") return "expired waiting for you";
  if(verdict === "ask-reopened") return "reopened by you";
  if(verdict === "lock-removed") return "old lock removed by you";
  if(verdict === "stop-asked") return "stop asked by you";
  if(verdict === "stopped") return "stopped by you";
  if(verdict === "stop-not-honoured") return "stop not honoured";
  if(verdict === "green") return "passed";
  if(verdict === "hitl") return "human check";
  if(verdict === "not-done") return "not done";
  if(typeof verdict !== "string") return "unknown";
  return "failed";
}
function verdictPassed(verdict){ return verdict === "green" || verdict === "hitl"; }
function verdictGlyph(verdict, closeClass){
  if(closeClass === "hitl" && verdict === "red") return null;
  if(verdict === "paused" || verdict === "refused" || verdict === "ask-timeout" || verdict === "ask-expired" || verdict === "ask-reopened" || verdict === "lock-removed") return null;
  if(verdict === "stop-asked" || verdict === "stopped" || verdict === "stop-not-honoured") return null;
  return verdictPassed(verdict) ? "✓" : "✗";
}
// ---- TODAY's try mark: copied from src/panel/data.js markForVerdict (685-690), with isGoodEnding/isOpenEnding read off ENDINGS ----
const good = (v) => ENDINGS[v]?.good === true;
const open = (v) => ENDINGS[v]?.open === true;
function todayMark(verdict, closeClass){
  if (closeClass === 'hitl' && verdict === 'red') return '✗';
  if (good(verdict)) return '✓';
  if (open(verdict)) return '·';
  return '✗';
}

// ---- PROTOTYPE: ONE table. Starts from ENDINGS (spread, never edited) and adds the three columns it lacks: sign, auditWord, mark. ----
// sign: the Audit row's sign (null = none). auditWord: the Audit row's word (a function when it takes an input). mark: the try mark.
const AUDIT_WORD = {
  paused: 'paused for you', refused: 'refused — no reason given', 'ask-timeout': 'expired waiting for you', 'ask-expired': 'expired waiting for you',
  'ask-reopened': 'reopened by you', 'lock-removed': 'old lock removed by you', 'stop-asked': 'stop asked by you', stopped: 'stopped by you',
  'stop-not-honoured': 'stop not honoured', green: 'passed', hitl: 'human check', 'not-done': 'not done',
};
const NO_SIGN = ['paused', 'refused', 'ask-timeout', 'ask-expired', 'ask-reopened', 'lock-removed', 'stop-asked', 'stopped', 'stop-not-honoured'];
const TABLE = {};
for (const [v, e] of Object.entries(ENDINGS)) {
  const sign = v === 'cap-halt' ? '■' : NO_SIGN.includes(v) ? null : (e.good ? '✓' : '✗');
  const mark = v === 'cap-halt' ? '■' : e.good ? '✓' : e.open ? '·' : '✗';
  const auditWord = v === 'cap-halt' ? 'capped — money cap' : (AUDIT_WORD[v] ?? 'failed');
  TABLE[v] = { ...e, sign, auditWord, mark };
}
// the table's answer for an Audit row; inputs: closeClass (hitl+red = the human's redo) and gap (appended to that word)
function tableAudit(verdict, closeClass, gap){
  if (typeof verdict !== 'string') return { sign: '✗', word: 'unknown' };
  if (closeClass === 'hitl' && verdict === 'red') return { sign: null, word: 'redo by you' + (gap ? ': ' + gap : '') };
  const t = TABLE[verdict];
  if (!t) return { sign: '✗', word: 'failed' }; // a verdict the table does not hold falls to failed (today's fallthrough)
  return { sign: t.sign, word: t.auditWord };
}
function tableMark(verdict, closeClass){
  if (closeClass === 'hitl' && verdict === 'red') return '✗';
  return TABLE[verdict]?.mark ?? '✗';
}

// run row. Today: computeGlyph (src/panel/data.js 391-430) then signParts (data.js 262-274). Table inputs: outcome, resumable, jobEdited, stoppedAtAsk, skipReason.
const JOB_EDITED_LINE = 'stopped — the job was edited; start a new run';
function tableRun(outcome, { resumable, jobEdited, stoppedAtAsk, skipReason }){
  if (outcome === 'complete') return { sign: '[✓]', word: 'passed', line: null };
  if (outcome === 'skipped') return { sign: '[–]', word: 'skipped', line: skipReason ? skipReason : null };
  if (jobEdited && TABLE[outcome]?.resumable) return { sign: '[■]', word: TABLE[outcome].word, line: JOB_EDITED_LINE.replace(/^stopped — /, '') };
  if (outcome === 'stopped') return { sign: '[■]', word: stoppedAtAsk ? null : 'stopped', line: stoppedAtAsk ?? 'after the step that was running; Resume to go on' };
  if (outcome === 'cap-halt') return resumable
    ? { sign: '[■]', word: 'capped', line: 'money cap; raise it and Resume' }   // am9 item 2
    : { sign: '[■]', word: 'capped', line: null };
  if (outcome === 'rerun') return { sign: '[✗]', word: null, line: 'stopped by you (rerun), a fresh run was started' };
  if (outcome === 'ask-expired') return { sign: '[!]', word: 'expired', line: 'ask expired — nobody answered in time' };
  return { sign: '[✗]', word: 'failed', line: `failed (${outcome ?? 'unknown outcome'})` };
}

// ---- read every real run ----
const count = (m, k) => { m[k] = (m[k] ?? 0) + 1; };
const auditCounts = {}, outcomeCounts = {}, auditDiffs = [], markDiffs = [], runDiffs = [], notInTable = {}, inputDeps = {};
let runs = 0, withAudit = 0, rows = 0, errs = 0;
for (const flow of fs.readdirSync(root)) {
  const runsDir = `${root}/${flow}/runs`;
  if (!fs.existsSync(runsDir)) continue;
  for (const runId of fs.readdirSync(runsDir)) {
    runs++;
    try {
      const flowDir = `${root}/${flow}`, runDir = `${runsDir}/${runId}`;
      const a = getRunAudit({ root, flow, runId, catalogue: undefined });
      if (a) {
        withAudit++;
        for (const r of a.rows) {
          rows++;
          const key = `${r.verdict}${r.class ? ' [' + r.class + ']' : ''}`;
          const tw = verdictWord(r.verdict, r.class, r.gap), tg = verdictGlyph(r.verdict, r.class);
          const kk = `${key} => ${tg ?? 'none'} "${r.verdict === 'red' && r.class === 'hitl' ? 'redo by you: <gap>' : tw}"`;
          count(auditCounts, kk);
          if (typeof r.verdict === 'string' && !Object.hasOwn(ENDINGS, r.verdict)) count(notInTable, r.verdict);
          if (r.class === 'hitl' && r.verdict === 'red') count(inputDeps, 'red+hitl: word takes closeClass and gap');
          const t = tableAudit(r.verdict, r.class, r.gap);
          if (t.sign !== tg || t.word !== tw) auditDiffs.push({ flow, runId, step: r.step, attempt: r.attempt, verdict: r.verdict, class: r.class, today: { sign: tg, word: tw }, table: t });
          const tm = todayMark(r.verdict, r.class), pm = tableMark(r.verdict, r.class);
          if (tm !== pm) markDiffs.push({ flow, runId, step: r.step, attempt: r.attempt, verdict: r.verdict, today: tm, table: pm });
        }
      }
      // run row: today's = what getRunDetail hands the page (glyph, word, line); table from the end row
      const hist = endRow(readHistory(flowDir), runDir, runId);
      const d = getRunDetail({ root, flow, runId, catalogue: undefined });
      if (hist && d) {
        const halt = readHaltRecord(runDir);
        const resumable = halt.ok && hist.outcome === halt.halt.outcome;
        const jobEdited = d.line === JOB_EDITED_LINE.replace(/^stopped — /, '') || d.label === JOB_EDITED_LINE;
        const stoppedAtAsk = hist.outcome === 'stopped' && d.word === null && typeof d.line === 'string' ? d.line : null; // read off today's line: an input, not derived
        const skipReason = typeof hist.skipReason === 'string' && hist.skipReason !== '' ? hist.skipReason : null;
        const t = tableRun(hist.outcome, { resumable, jobEdited, stoppedAtAsk, skipReason });
        const today = { sign: d.glyph, word: d.word, line: d.line };
        const rk = `${hist.outcome}${resumable ? ' (resumable)' : ''}${jobEdited ? ' (job edited)' : ''}${stoppedAtAsk ? ' (stopped at ask)' : ''} => ${d.glyph} ${JSON.stringify(d.word)} ${JSON.stringify(skipReason ? 'skipped — …' : d.line)}`;
        count(outcomeCounts, rk);
        if (jobEdited) count(inputDeps, 'run row: jobEdited (changes the line of a stopped/cap-halt row)');
        if (stoppedAtAsk) count(inputDeps, 'run row: stoppedAtAsk (a stopped row reads the ask text, no bold word)');
        if (hist.outcome === 'cap-halt') count(inputDeps, 'run row: resumable (cap-halt word line differs)');
        if (skipReason) count(inputDeps, 'run row: skipReason (skipped line)');
        if (t.sign !== today.sign || t.word !== today.word || (t.line ?? null) !== (today.line ?? null)) runDiffs.push({ flow, runId, outcome: hist.outcome, resumable, today, table: t });
      }
    } catch (e) { errs++; }
  }
}
// synthetic sweep (not real data): every ENDINGS key, plus verdicts fwd writes that ENDINGS lacks, against both closeClasses
const synthDiffs = [];
for (const v of [...Object.keys(ENDINGS), 'done', 'crash', 'unparseable', 'bogus', undefined]) for (const c of ['hitl', 'green', undefined]) {
  const t = tableAudit(v, c, 'g'), tw = verdictWord(v, c, 'g'), tg = verdictGlyph(v, c);
  if (t.sign !== tg || t.word !== tw || tableMark(v, c) !== todayMark(v, c)) synthDiffs.push({ verdict: v ?? 'undefined', class: c ?? 'none', today: { sign: tg, word: tw, mark: todayMark(v, c) }, table: { ...t, mark: tableMark(v, c) } });
}
const isCap = (x) => x.verdict === 'cap-halt' || x.outcome === 'cap-halt';
const result = {
  scanned: { runs, withAudit, auditRows: rows, errs },
  auditVerdicts: auditCounts, runOutcomes: outcomeCounts, verdictsNotInENDINGS: notInTable, inputDeps,
  ENDINGSkeysNeverSeen: Object.keys(ENDINGS).filter((k) => !Object.keys(auditCounts).some((x) => x.startsWith(k + ' ')) && !Object.keys(outcomeCounts).some((x) => x.startsWith(k + ' '))),
  auditDiffs: { total: auditDiffs.length, capHalt: auditDiffs.filter(isCap).length, other: auditDiffs.filter((x) => !isCap(x)), sampleCap: auditDiffs.filter(isCap).slice(0, 2) },
  markDiffs: { total: markDiffs.length, capHalt: markDiffs.filter(isCap).length, other: markDiffs.filter((x) => !isCap(x)) },
  synthDiffs,
  runDiffs: { total: runDiffs.length, capHalt: runDiffs.filter(isCap).length, other: runDiffs.filter((x) => !isCap(x)), capRuns: runDiffs.filter(isCap) },
};
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(result, null, 1));
console.log(JSON.stringify({ scanned: result.scanned, auditVerdicts: auditCounts, runOutcomes: outcomeCounts, notInENDINGS: notInTable, inputDeps, ENDINGSkeysNeverSeen: result.ENDINGSkeysNeverSeen,
  auditDiffs: [result.auditDiffs.total, result.auditDiffs.capHalt, result.auditDiffs.other.length], markDiffs: [result.markDiffs.total, result.markDiffs.capHalt, result.markDiffs.other.length],
  runDiffs: [result.runDiffs.total, result.runDiffs.capHalt, result.runDiffs.other.length] }, null, 1));
console.log('SYNTH DIFFS', JSON.stringify(synthDiffs));
console.log('OTHER DIFFS', JSON.stringify([...result.auditDiffs.other, ...result.markDiffs.other, ...result.runDiffs.other], null, 1));
