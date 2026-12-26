// M27 item 1: the draft's empty-row stop is an ordinary $0 refusal before the first AI call, so it shows under the Inputs box (M19 amendment 14b item 1) and leaves no draft folder.
// A real panel and a real `fwdloop draft` child (no injected provider, fake key, no provider call, $0). Browser part: real headless chromium.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { inputsText } from './m4e-box-fixture.mjs';
import { JOB, killChildrenAfter, rq, until, world } from './m4e-world.mjs';

killChildrenAfter();
const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const WORDS = 'Two tables detected in the sheet "feb": row 3 is empty. A sheet holds one table. Delete the empty row, or put the second table on its own sheet.';

async function refused() {
  const w = await world();
  delete w.env.FWDLOOP_TEST_DRAFT_PROVIDER; // a real child: the CLI runs its own checks
  const sheet = path.join(w.inDir, 'feb.csv');
  writeFileSync(sheet, 'Item,Amount\na,1\n\nb,2\n');
  const inputs = inputsText([['resume', path.join(w.inDir, 'resume.md')], ['jd', path.join(w.inDir, 'jd.md')], ['feb', sheet]]);
  // M28 item 1: a sheet is first asked about its last row; "No, count it" goes on to the empty-row stop
  const q = (await w.post('/api/author/draft', w.card({ job: JOB, inputs }))).json();
  assert.deepEqual([q.refused, q.sheet], ['last-row', 'feb']);
  const id = (await w.post('/api/author/draft', w.card({ job: JOB, inputs, lastRow: { [q.sheet]: { answer: 'no', sha: q.sha } } }))).json().draftId;
  const s = await until(async () => { const j = (await rq(w.h.port, { url: `/api/author/${id}` })).json(); return j?.phase === 'stopped' ? j : null; }, 60000);
  return { w, id, s };
}

test('server: the refusal is under Inputs, its words are the item 2 sentence, and no draft folder or spend is left', async () => {
  const { w, id, s } = await refused();
  assert.deepEqual(s.refusal, { box: 'inputs', words: WORDS });
  assert.ok(readFileSync(path.join(w.dir(id), 'child.log'), 'utf8').includes(WORDS));
  assert.equal(existsSync(path.join(w.dir(id), 'draft')), false);
  // the panel's draft hold is opened and settled for every draft child; this one holds and spends $0
  const rows = readFileSync(path.join(w.home, 'runs.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  assert.deepEqual(rows.filter((r) => r.kind === 'hold').map((r) => r.holdUsd), [0]);
  assert.equal(rows.some((r) => r.usd > 0 || r.spentUsd > 0), false);
});

for (const width of [1280, 390, 320]) {
  test(`browser at ${width}: the sentence shows in red under the Inputs box, no spill`, { skip: SKIP && 'no browser' }, async (t) => {
    const { w } = await refused();
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    await chrome.open(`http://127.0.0.1:${w.h.port}/`, width);
    assert.ok(await chrome.waitFor('document.getElementById("jf-err-inputs").textContent !== ""'), 'a refusal shows');
    const m = await chrome.ev(`(function(){ var e = document.getElementById("jf-err-inputs");
      return { field: e.textContent, sw: e.scrollWidth, cw: e.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth, pointer: document.getElementById("chat-draft-refusal").textContent }; })()`);
    assert.equal(m.field, WORDS);
    assert.equal(m.pointer, 'Not drafted: fix the red line above.');
    assert.ok(m.sw <= m.cw && m.page <= 0, `no spill ${JSON.stringify(m)}`);
  });
}
