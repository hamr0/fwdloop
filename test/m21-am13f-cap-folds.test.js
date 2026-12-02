// M21 am13f item 1 (signed 2026-12-02): a cap halt splits the step into its own folds like a Stop (am13d), in the Grouped Audit. The capped fold ends with `money cap reached (<spent>)`
// (the run's spend at that halt, from the money owner, `at least` when not complete); the divider `stopped: money cap reached (<spent>) · resumed <time>` sits at the top level between the folds.
// The fixture is hamr's live run aging-live-1 run-1 (test/fixtures/m21-am13f/root): bucket_assignment tries 1, 2, 3 (cap-halt), then after Continue tries 1..4. $0.
// Must fail when: the Grouped view is not two `bucket_assignment` folds (try 3, then try 4) with the divider between them at the top level (red on HEAD: one fold); a run with no cap-halt, or an
// un-continued cap-halt, gains a fold or a divider; an Ask step splits at its pause; the am13d Stop tests change; a Flat row changes by a word; the page holds the literal `money cap reached`.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const STEP = 'bucket_assignment';
const REASON = 'money cap reached (at least $0.0125)';
const HANDLES = [];
const CLOSERS = [];
after(() => Promise.all([...HANDLES.map((h) => h.close()), ...CLOSERS.map((c) => c())]));

/** A copy of the saved run under a fresh root (`edit(runDir)` may change the copy), and the panel on it. */
async function door(edit = () => {}) {
  const base = mkdtempSync(path.join(tmpdir(), 'fwdloop-am13f-'));
  const root = path.join(base, 'root');
  cpSync(path.join(HERE, 'fixtures', 'm21-am13f', 'root'), root, { recursive: true });
  mkdirSync(path.join(base, 'cfg'), { recursive: true });
  const runDir = path.join(root, 'aging-live-1', 'runs', 'run-1');
  edit(runDir);
  const h = remember(await createPanelServer({ port: 0, root, settings: { home: path.join(base, 'cfg'), env: {} } }));
  HANDLES.push(h);
  return { h, runDir, audit: await (await fetch(`http://127.0.0.1:${h.port}/api/runs/aging-live-1/run-1/audit`)).json() };
}
/** drop the rows of the audit file for which `keep` is false */
const filterAudit = (keep) => (runDir) => {
  const f = path.join(runDir, 'audit.jsonl');
  writeFileSync(f, `${readFileSync(f, 'utf8').split('\n').filter(Boolean).filter((l) => keep(JSON.parse(l))).join('\n')}\n`);
};

test('am13f: bucket_assignment of aging-live-1 run-1 is two folds split after the cap-halt row, each counting only its own tries', async () => {
  const { audit, runDir } = await door();
  const folds = audit.groups.filter((g) => g.step === STEP);
  assert.equal(folds.length, 2, 'one fold per leg');
  const [a, b] = folds;
  assert.deepEqual(a.rows.map((r) => [r.attempt, r.verdict]), [[1, 'red'], [2, 'red'], [3, 'cap-halt']]);
  assert.deepEqual(b.rows.map((r) => [r.attempt, r.verdict]), [[1, 'red'], [2, 'red'], [3, 'red'], [4, 'red']]);
  assert.equal(a.tryCount, 3);
  assert.equal(b.tryCount, 4);
  assert.equal(a.stopReason, REASON);
  assert.equal(b.stopReason ?? null, null, 'only the capped fold carries the reason');
  assert.equal(a.dividerBefore ?? null, null);
  const resumedAt = readPidRows(runDir).find((r) => r.leg === 'continue').startedAt;
  assert.equal(b.dividerBefore, `stopped: ${REASON} · resumed ${shortStamp(resumedAt)}`);
  assert.equal(a.rows.length + b.rows.length, readAudit(runDir).filter((r) => r.step === STEP).length, 'every row is in exactly one fold');
  // the other steps: one fold each, no divider
  assert.deepEqual(audit.groups.filter((g) => g.step !== STEP).map((g) => g.step), ['aging_text']);
  assert.equal(audit.groups.some((g) => g.step !== STEP && (g.dividerBefore || g.stopReason)), false);
  // the Flat rows are the stored rows, unchanged
  assert.equal(audit.rows.length, readAudit(runDir).length);
  assert.deepEqual(audit.rows.filter((r) => r.verdict === 'cap-halt').map((r) => r.gap), readAudit(runDir).filter((r) => r.verdict === 'cap-halt').map((r) => r.gap));
  assert.equal(JSON.stringify(audit.rows).includes('money cap reached'), false);
});

test('am13f: an un-continued cap-halt (the capped step\'s last row, the walk-am9 run-3 shape) shows as today: one fold, no reason, no divider', async () => {
  const { audit } = await door(filterAudit((r) => !(r.step === STEP && r.verdict !== 'red' && r.attempt === 4) && !(r.step === STEP && r.at > '2026-10-11T15')));
  const folds = audit.groups.filter((g) => g.step === STEP);
  assert.equal(folds.length, 1);
  assert.deepEqual(folds[0].rows.map((r) => r.verdict), ['red', 'red', 'cap-halt']);
  assert.equal(folds[0].stopReason ?? null, null);
  assert.equal(audit.groups.some((g) => g.dividerBefore), false);
});

test('am13f: a run with no cap-halt gains no fold and no divider', async () => {
  const { audit } = await door(filterAudit((r) => r.verdict !== 'cap-halt'));
  assert.equal(audit.groups.filter((g) => g.step === STEP).length, 1);
  assert.equal(audit.groups.some((g) => g.dividerBefore || g.stopReason), false);
});

test('am13f: the page source holds no `money cap reached` (the server owns the words)', () => {
  assert.equal(readFileSync(path.join(HERE, '..', 'src', 'panel', 'index.html'), 'utf8').includes('money cap reached'), false);
});

const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
for (const width of [1280, 390, 320]) {
  test(`am13f at ${width}: the real Grouped Audit draws the capped fold, the top-level divider and the fold after it; nothing spills sideways`, { skip: SKIP && 'no browser' }, async (t) => {
    const chrome = await launchChrome();
    if (!chrome) { t.skip('no chromium installed'); return; }
    CLOSERS.push(async () => chrome.close());
    const { h, runDir } = await door();
    await chrome.open(`http://127.0.0.1:${h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000));
    await chrome.ev('document.getElementById("tab-audit").click()');
    assert.ok(await chrome.waitFor('document.querySelectorAll("[data-testid=audit-group-bucket_assignment]").length === 2', 20000), 'two folds for the step');
    const head = (i) => chrome.ev(`document.querySelectorAll("[data-testid=audit-group-bucket_assignment]")[${i}].querySelector("h4").textContent`);
    assert.match(await head(0), /try 3 .*money cap reached \(at least \$0\.0125\)/s);
    assert.match(await head(1), /try 4 /s);
    assert.doesNotMatch(await head(1), /money cap reached/);
    const resumedAt = readPidRows(runDir).find((r) => r.leg === 'continue').startedAt;
    assert.equal(await chrome.ev('document.querySelectorAll("[data-testid=audit-stop-divider]").length'), 1);
    assert.equal(await chrome.ev('document.querySelector("[data-testid=audit-stop-divider]").textContent'), `── stopped: ${REASON} · resumed ${shortStamp(resumedAt)} ──`);
    assert.equal(await chrome.ev('document.querySelector("[data-testid=audit-stop-divider]").closest(".audit-group") === null'), true, 'the divider is not inside a fold');
    assert.equal(await chrome.ev('(function(){var f=document.querySelectorAll("[data-testid=audit-group-bucket_assignment]"),d=document.querySelector("[data-testid=audit-stop-divider]");return f[0].nextElementSibling===d&&d.nextElementSibling===f[1];})()'), true, 'fold, divider, fold');
    const spill = await chrome.ev('document.documentElement.scrollWidth - document.documentElement.clientWidth');
    assert.ok(spill <= 0, `sideways scroll ${spill}`);
    const boxes = await chrome.ev('Array.from(document.querySelectorAll("[data-testid=audit-stop-divider],[data-testid=audit-group-bucket_assignment] h4")).map(function(e){return e.scrollWidth-e.clientWidth;})');
    assert.ok(boxes.every((x) => x <= 0), `a box spills: ${boxes}`);
  });
}
