// M20 am9 snapshot ($0, read-only): per real run, what the page will show for every Audit row (and Draft row), try mark and the run row.
// Usage: node snapshot.mjs before|after > out.json.  before = the page's own verdictWord/verdictGlyph (copied verbatim from index.html before the build);
// after = the fields the server hands (row.sign, row.word). Reads through getRunAudit / getRunDetail only.
import fs from 'node:fs';
import os from 'node:os';
import { getRunAudit, getRunDetail, SIGN_WORDS } from '../../../src/panel/data.js';
import { loadCatalogue } from '../../../src/catalogue.js';

const mode = process.argv[2];
// the page's own heading functions, cut out of src/panel/index.html as it is now (before the build: today's; after: the built page's)
const PAGE = fs.readFileSync(new URL('../../../src/panel/index.html', import.meta.url), 'utf8');
const cut = (name) => { const i = PAGE.indexOf(`  function ${name}(`); return PAGE.slice(i, PAGE.indexOf('\n  }\n', i) + 5); };
const stepSign = PAGE.split('\n').find((l) => l.startsWith('  var STEP_SIGN'));
const { stateWord, auditStateClass } = new Function('signWords', `${stepSign}\n${cut('stateWord')}\n${cut('auditStateClass')}\nreturn { stateWord, auditStateClass };`)(SIGN_WORDS);
const headingOf = (state, text) => { const w = stateWord(state, text); const m = /^(\[[^\]]*\]) (.*)$/.exec(w); return { sign: m ? m[1] : 'none', word: m ? m[2] : w, cls: auditStateClass(state) }; };
const root = process.env.SNAP_ROOT ?? `${os.homedir()}/.config/fwdloop/flows`;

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
const rowOf = (r) => mode === 'before'
  ? { v: r.verdict, c: r.class ?? null, a: r.attempt ?? null, s: r.step ?? null, sign: verdictGlyph(r.verdict, r.class) ?? 'none', word: verdictWord(r.verdict, r.class, r.gap) }
  : { v: r.verdict, c: r.class ?? null, a: r.attempt ?? null, s: r.step ?? null, sign: r.sign ?? 'none', word: r.word };

const cat = loadCatalogue();
if (!cat.ok) throw new Error('catalogue failed to load');
const catalogue = cat.primitives;
const out = {};
for (const flow of fs.readdirSync(root)) {
  const runsDir = `${root}/${flow}/runs`;
  if (!fs.existsSync(runsDir)) continue;
  for (const runId of fs.readdirSync(runsDir)) {
    const key = `${flow}/${runId}`;
    try {
      const a = getRunAudit({ root, flow, runId, catalogue });
      const d = getRunDetail({ root, flow, runId, catalogue });
      out[key] = {
        audit: a ? a.rows.map(rowOf) : null,
        draft: a && a.draft && Array.isArray(a.draft.rows) ? a.draft.rows.map(rowOf) : null,
        marks: d && Array.isArray(d.steps) ? d.steps.map((s) => [s.emits, s.tryMarks]) : null,
        headings: a ? a.groups.filter((g) => !g.run).map((g) => [g.step, headingOf(g.state, g.stateText)]) : null,
        groupStates: d && Array.isArray(d.steps) ? d.steps.map((s) => [s.emits, s.groupState]) : null,
        groupMarks: a ? a.groups.map((g) => [g.step, g.tryMarks]) : null,
        run: d ? { glyph: d.glyph, word: d.word, line: d.line, label: d.label } : null,
      };
    } catch (e) { out[key] = { error: String(e.message ?? e) }; }
  }
}
console.log(JSON.stringify(out, null, 1));
