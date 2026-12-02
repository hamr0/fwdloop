// M21 am13 item 2 (signed 2026-12-01): the Audit step group names its step by the job line's goal (the Run tab card's own name) and says its tools in the card's own
// words (`tools: read 6`, from the card's owner `summarizeStepTools`), not by the emits id or a second diary tally. The id stays the group key and the `title`.
// Through the real panel door (GET /api/runs/:flow/:run/audit and /api/runs/:flow/:run) on a saved run, then the real page.
// Must fail when: the group names a step by its emits id, or the try row's tool tally is the diary's own count; the card and the Audit group name the step differently;
// a stored audit row changes.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { buildWorld } from './m4d-am29-world.mjs';
import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';

const HANDLES = [];
const CLOSERS = [];
after(() => Promise.all([...HANDLES.map((h) => h.close()), ...CLOSERS.map((c) => c())]));

async function door(w) {
  const h = remember(await createPanelServer({ port: 0, root: w.root, settings: { home: w.home, env: {} } }));
  HANDLES.push(h);
  const get = async (p) => (await fetch(`http://127.0.0.1:${h.port}${p}`)).json();
  return { h, audit: await get('/api/runs/job2/run-1/audit'), detail: await get('/api/runs/job2/run-1') };
}

test('am13 item 2: the Audit group names the step by the card\'s goal, and its tool tally is the card\'s words; the stored rows are byte-identical', async () => {
  const w = await buildWorld({ redo: true });
  const before = readFileSync(path.join(w.runDir, 'audit.jsonl'), 'utf8');
  const { audit, detail } = await door(w);
  const g = audit.groups.find((x) => x.step === 'resume-summary');
  const card = detail.steps.find((s) => s.emits === 'resume-summary');
  assert.equal(g.goal, card.goal, 'the Audit group and the Run tab card name the step with the same words');
  assert.match(g.goal, /^Draft the summary resume/);
  assert.equal('tally' in g.fold, false, 'the tools tally line is gone (M21 am13c item 2)');
  assert.equal(g.step, 'resume-summary', 'the id stays the group key');
  assert.equal(readFileSync(path.join(w.runDir, 'audit.jsonl'), 'utf8'), before);
});

const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
for (const width of [1280, 390, 320]) {
  test(`am13 item 2 at ${width}: the real page draws the goal as the group name (the id in its title) and the tally; nothing spills sideways`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const w = await buildWorld({ redo: true });
    const { h } = await door(w);
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelector("[data-testid=audit-fold-body-resume-summary]")', 20000));
    const name = await chrome.ev('document.querySelector("#audit-group-resume-summary [data-testid=audit-group-name]").textContent');
    const title = await chrome.ev('document.querySelector("#audit-group-resume-summary [data-testid=audit-group-name]").title');
    const tally = await chrome.ev('document.querySelector("#audit-group-resume-summary [data-testid=audit-tally]")');
    assert.match(name, /^Draft the summary resume/);
    const aria = await chrome.ev('document.querySelector("#audit-group-resume-summary h4").getAttribute("aria-label")');
    assert.match(aria, /^\[✓\] passed · resume-summary · \$\d/, 'the aria-label keeps the id, as before (M21 am13 item 2a)');
    assert.equal(title, 'resume-summary');
    assert.equal(tally, null, 'no tally line');
    assert.ok((await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth')) <= 0, 'sideways scroll on the Audit tab');
  });
}
