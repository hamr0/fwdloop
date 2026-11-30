// F280 (M20 am9) $0 read-only harness: does an Audit group heading's sign and word agree with the owner's reading of the group's last row?
// Reads every real run under ~/.config/fwdloop/flows through getRunAudit (groups: state, rows) as .claude/scratch/m20-am9/snapshot.mjs does.
// Output: .claude/scratch/m20-am9a/f280-out.json. Edits no src/ or test/ file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getRunAudit, stepSignWord } from '../../src/panel/data.js';
import { auditSignWord, isStopNote } from '../../src/books.js';
import { loadCatalogue } from '../../src/catalogue.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.F280_ROOT ?? `${os.homedir()}/.config/fwdloop/flows`;
const outFile = path.resolve(here, '../../.claude/scratch/m20-am9a/f280-out.json');

// M21 am9a: the sign, word and colour of a step state are the server's (`stepSignWord`, src/panel/data.js); the page keeps no table, so the harness asks the same owner
const stateWord = (state) => { const x = stepSignWord(state); return x.sign ? `${x.sign} ${x.word}` : x.word; };
const auditStateClass = (state) => stepSignWord(state).tone;
// the group's last row, as src/panel/data.js deriveStepGroupState picks it (lines 750-753)
function lastOf(rows){
  const own = rows.filter((r) => !isStopNote(r.verdict));
  return own.length > 0 ? own[own.length - 1] : rows[rows.length - 1];
}
const headSign = (state) => { const g = stepSignWord(state).sign; return g ? g.slice(1, -1) : null; };
const headWord = (state) => stepSignWord(state).word;

const cat = loadCatalogue();
if (!cat.ok) throw new Error('catalogue failed to load');
const catalogue = cat.primitives;
const groups = [];
const stateSeen = {};
let runs = 0, withAudit = 0, nGroups = 0;
for (const flow of fs.readdirSync(root)) {
  const runsDir = `${root}/${flow}/runs`;
  if (!fs.existsSync(runsDir)) continue;
  for (const runId of fs.readdirSync(runsDir)) {
    runs++;
    let a;
    try { a = getRunAudit({ root, flow, runId, catalogue }); } catch (e) { groups.push({ run: `${flow}/${runId}`, error: String(e.message ?? e) }); continue; }
    if (!a) continue;
    withAudit++;
    for (const g of a.groups) {
      if (g.draft || !Array.isArray(g.rows) || g.rows.length === 0) continue;
      nGroups++;
      const last = lastOf(g.rows);
      const own = auditSignWord(last.verdict, last.class, last.gap);
      const hs = headSign(g.state), hw = headWord(g.state);
      const key = `${g.state}|${last.verdict}${last.class ? '+' + last.class : ''}`;
      const sk = stateSeen[g.state] ??= { word: stateWord(g.state), sign: hs, colour: auditStateClass(g.state), count: 0 };
      sk.count++;
      const signDis = (hs ?? null) !== (own.sign ?? null);
      const wordDis = !signDis && hw !== own.word;
      groups.push({ run: `${flow}/${runId}`, step: g.step, state: g.state, heading: stateWord(g.state), lastVerdict: last.verdict, lastClass: last.class ?? null, lastGap: last.gap ?? null, owner: `${own.sign ?? 'no sign'} ${own.word}`, key, signDis, wordDis });
    }
  }
}
const ok = groups.filter((x) => !x.error);
const tally = (pred) => { const t = {}; for (const x of ok) if (pred(x)) t[x.key] = (t[x.key] ?? 0) + 1; return t; };
const out = {
  scanned: { runs, withAudit, groups: nGroups, errors: groups.length - ok.length },
  statesSeen: stateSeen,
  stateCodeValues: ['done', 'waiting', 'user-stopped', 'stopped', "endingWord('cap-halt') = capped"],
  signDisagreeByKey: tally((x) => x.signDis),
  wordDisagreeByKey: tally((x) => x.wordDis),
  agreeByKey: tally((x) => !x.signDis && !x.wordDis),
  examples: Object.fromEntries(Object.keys(tally((x) => x.signDis || x.wordDis)).map((k) => [k, ok.filter((x) => x.key === k && (x.signDis || x.wordDis)).slice(0, 3).map((x) => `${x.run} ${x.step}: heading "${x.heading}" vs owner "${x.owner}"`)])),
  mustContain: ok.filter((x) => x.run === 'walk-am9/run-3' && x.step === 'summary_check').map((x) => ({ ...x })),
  errors: groups.filter((x) => x.error),
};
fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, examples: undefined }, null, 1));
