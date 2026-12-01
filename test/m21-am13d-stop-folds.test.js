// M21 am13d (signed 2026-12-01): a Stop splits the step into its own folds in the Grouped Audit, like bareloop v0.65.0. One fold per leg, the divider
// `── stopped: you pressed Stop · resumed <time> ──` at the TOP level between the two folds, each fold with its own header, tries and Rounds rows.
// The fixture is hamr's live run walk-m21-real-2 run-2 (test/fixtures/m21-am13d/root), its Ask step `over_500_review`: paused, stop-asked, stopped, paused, green.
// Must fail when: the Grouped view of run-2 is not two `check it with me` folds with the divider between them at the top level, the first `[■] stopped` with `try 1 ·`,
// the second `[✓] passed` with `try 1 ✓` (red on HEAD: one fold, stop row inside); a run with no Stop gains a fold or a divider; the divider is inside a fold; a Flat row
// changes by a word; the page source holds the literal `you pressed Stop`.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readAudit, readPidRows } from '../src/books.js';
import { shortStamp } from '../src/summary-words.js';
import { createPanelServer } from '../src/panel/server.js';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const STEP = 'over_500_review';
const HANDLES = [];
const CLOSERS = [];
after(() => Promise.all([...HANDLES.map((h) => h.close()), ...CLOSERS.map((c) => c())]));

/** A copy of the saved walk run under a fresh root, and the panel on it. */
async function door() {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-am13d-'));
  const root = path.join(base, 'root');
  cpSync(path.join(HERE, 'fixtures', 'm21-am13d', 'root'), root, { recursive: true });
  mkdirSync(path.join(base, 'cfg'), { recursive: true });
  const h = remember(await createPanelServer({ port: 0, root, settings: { home: path.join(base, 'cfg'), env: {} } }));
  HANDLES.push(h);
  const runDir = path.join(root, 'walk-m21-real-2', 'runs', 'run-2');
  return { h, runDir, audit: await (await fetch(`http://127.0.0.1:${h.port}/api/runs/walk-m21-real-2/run-2/audit`)).json() };
}

test('am13d: the Ask step of walk-m21-real-2 run-2 is two folds, split at the stopped row, each with its own state, cost, tries and marks', async () => {
  const { audit, runDir } = await door();
  const folds = audit.groups.filter((g) => g.step === STEP);
  assert.equal(folds.length, 2, 'one fold per leg');
  const [a, b] = folds;
  assert.deepEqual(a.rows.map((r) => r.verdict), ['paused', 'stop-asked', 'stopped'], 'rows up to and including the stopped row');
  assert.deepEqual(b.rows.map((r) => r.verdict), ['paused', 'green'], 'rows after it');
  assert.deepEqual([a.sign, a.word, a.state, a.cost, a.tryCount, a.tryMarks, a.stopReason], ['[■]', 'stopped', 'user-stopped', '$0.0000', 1, ['·'], 'you pressed Stop']);
  assert.deepEqual([b.sign, b.word, b.state, b.cost, b.tryCount, b.tryMarks], ['[✓]', 'passed', 'done', '$0.0000', 1, ['✓']]);
  assert.equal(b.stopReason ?? null, null, 'only the stopped fold carries the reason');
  assert.equal(a.dividerBefore ?? null, null);
  const resumedAt = readPidRows(runDir).find((r) => r.leg === 'continue').startedAt;
  assert.equal(b.dividerBefore, `stopped: you pressed Stop · resumed ${shortStamp(resumedAt)}`, 'the divider comes before the second fold, with the pid row\'s time');
  assert.equal(a.fold.tries.length, 1, 'each fold has only its own tries');
  assert.equal(b.fold.tries.length, 1);
  assert.equal(a.stops, undefined, 'the stop row inside a fold is gone');
  // the other steps never Stopped: one fold each, no divider
  const others = audit.groups.filter((g) => g.step !== STEP);
  assert.deepEqual(others.map((g) => g.step), ['expenses_sheet', 'over_500_list', 'expenses_report']);
  assert.equal(others.some((g) => g.dividerBefore || g.stopReason || g.stops), false);
  // the Flat rows are the stored rows, unchanged
  assert.equal(audit.rows.length, readAudit(runDir).length);
  assert.deepEqual(audit.rows.filter((r) => r.verdict === 'stopped').map((r) => r.gap), readAudit(runDir).filter((r) => r.verdict === 'stopped').map((r) => r.gap));
  assert.equal(JSON.stringify(audit.rows).includes('you pressed Stop'), false);
});

test('am13d: the page source holds no `you pressed Stop` (the server owns the words)', () => {
  assert.equal(readFileSync(path.join(HERE, '..', 'src', 'panel', 'index.html'), 'utf8').includes('you pressed Stop'), false);
});

const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
for (const width of [1280, 390, 320]) {
  test(`am13d at ${width}: the real Grouped Audit draws two folds with the divider between them at the top level; nothing spills sideways`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const { h, runDir } = await door();
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelectorAll("[data-testid=audit-group-over_500_review]").length === 2', 20000), 'two folds for the step');
    const head = (i) => chrome.ev(`document.querySelectorAll("[data-testid=audit-group-over_500_review]")[${i}].querySelector("h4").textContent`);
    assert.match(await head(0), /^\[■\] stopped\s*·\s*check it with me\s*·\s*\$0\.0000\s*·\s*try 1 ·\s*·\s*you pressed Stop/s);
    assert.match(await head(1), /^\[✓\] passed\s*·\s*check it with me\s*·\s*\$0\.0000\s*·\s*try 1 ✓/s);
    const resumedAt = readPidRows(runDir).find((r) => r.leg === 'continue').startedAt;
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=audit-stop-divider]").length'), 1);
    assert.equal(await chrome.ev('document.querySelector("[data-testid=audit-stop-divider]").textContent'), `── stopped: you pressed Stop · resumed ${shortStamp(resumedAt)} ──`);
    // top level: the divider is no part of a fold, and sits between the two folds, siblings in one container
    assert.equal(await chrome.ev('document.querySelector("[data-testid=audit-stop-divider]").closest(".audit-group") === null'), true, 'the divider is not inside a fold');
    const order = await chrome.ev('(function(){var f=document.querySelectorAll("[data-testid=audit-group-over_500_review]"),d=document.querySelector("[data-testid=audit-stop-divider]");return f[0].parentNode===d.parentNode&&f[1].parentNode===d.parentNode&&!!(f[0].compareDocumentPosition(d)&4)&&!!(d.compareDocumentPosition(f[1])&4)&&f[0].nextElementSibling===d&&d.nextElementSibling===f[1];})()');
    assert.equal(order, true, 'fold, divider, fold');
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=audit-stop-row]").length'), 0, 'no stop row inside a fold');
    // each fold holds only its own try line
    assert.equal(await chrome.ev('Array.prototype.map.call(document.querySelectorAll("[data-testid=audit-group-over_500_review]"),function(f){return f.querySelectorAll("[data-testid=audit-try-line]").length;}).join()'), '1,1');
    const spill = await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    assert.ok(spill <= 0, `sideways scroll ${spill}`);
    const boxes = await chrome.ev('Array.from(document.querySelectorAll("[data-testid=audit-stop-divider],[data-testid=audit-group-over_500_review] h4")).map(function(e){return e.scrollWidth-e.clientWidth;})');
    assert.ok(boxes.every((x) => x <= 0), `a box spills: ${boxes}`);
  });
}
