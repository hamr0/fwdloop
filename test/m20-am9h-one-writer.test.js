// M20 amendment 9h (docs/wiki/the-module-ladder.md), F238: the check block alone writes the Not checked list that is shown and saved; the page look's own lines go only to the drafter.
// Two saved drafts of hamr's real panel (test/fixtures/m20-am9h/: the frozen flights page, the page map, the job), drafted through draft() with a stub provider, $0.
// Each test names the break that turns it red: put the look's lines back into the merged list (src/drafter.js `lookNotChecked`) and (a) and (c) red.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { draft } from '../src/drafter.js';
import { notCheckedView } from '../src/checked.js';
import { RATES, MODEL } from './drafter-fixture.mjs';
import { callOf, textOf, router } from './m16-drafter-fixture.mjs';

const rd = (/** @type {string} */ f) => readFileSync(new URL(`./fixtures/m20-am9h/${f}`, import.meta.url), 'utf8');
const NONE = callOf('submit_edits', { edits: [] });
const LEDGER_NONE = callOf('suggest_extra_checks', { extra: [] });
const step = (/** @type {number} */ n, /** @type {string[]} */ reads, /** @type {string} */ emits, /** @type {any} */ extra = {}) => ({ primitives: [], reads, emits, fromLine: n, close: { class: 'hitl' }, ...extra });
// d-00mwzjk4zr-2cce (walk-m20-flights-eur2, a euro page, "under $150"): line 1 read, 2 the list, 3 and 5 asks, 4 read, 6 the write
const EUR = { dir: 'eur-fco', steps: [step(1, [], 's1', { primitives: ['read'] }), step(2, [], 's2', { close: { class: 'green' } }), step(3, ['s2'], 'a3'), step(4, ['a3'], 's4', { primitives: ['read'] }), step(5, ['s4'], 'a5'), step(6, ['a5'], 'sent', { primitives: ['write'] })] };
// d-00mwrqiyzk-12f5 (a dollar page, a "note" fact the page does not show): line 1 read, 2 the list, 3 ask, 4 the write
const BOS = { dir: 'bos-ord', steps: [step(1, [], 's1', { primitives: ['read'] }), step(2, [], 's2', { close: { class: 'green' } }), step(3, ['s2'], 'a3'), step(4, ['a3'], 'sent', { primitives: ['write'] })] };

/** the draft of a saved job, the page map answered from its fixture; `asked` adds a count rule the person has not answered: the draft stops at its question (no plan, no check block built into one) */
async function go(/** @type {import('node:test').TestContext} */ t, /** @type {typeof EUR} */ job, asked = false) {
  const home = mkdtempSync(path.join(tmpdir(), 'fwdloop-am9h-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(path.join(home, 'out'));
  const proseText = rd(`${job.dir}/prose.txt`).replace('file:/home/user/fwdloop-out', `file:${path.join(home, 'out')}`).replace('under $150; nonstop', asked ? 'under $150; nonstop; exactly 3 bullets' : 'under $150; nonstop');
  const decl = { steps: job.steps, guardrailClasses: { 2: 'green' }, unjudgeable: {}, refused: [] };
  const provider = router({ map: textOf(rd(`${job.dir}/mapping.json`)), suggest_extra_checks: LEDGER_NONE, submit_edits: NONE, emit_declaration: callOf('emit_declaration', decl) });
  const r = await draft({ proseText, provider, rates: RATES, modelId: MODEL, checkList: true, offerQuestions: asked, draftDir: path.join(home, 'pages'), fetchPage: async (/** @type {string} */ u) => ({ ok: true, text: rd(`${job.dir}/flights.txt`), url: u }) });
  assert.equal(r.ok, !asked, JSON.stringify(r.reds));
  return r;
}
const FCO = 'line 2: "destination airport codes" — "FCO" is on the page but in none of its results, so it is not checked.';
// M22 piece 3 (bareloop v0.66.0 c1e0306f, 5edc39ee; hamr's map-loop ruling 2026-12-03): loop drops "EUR" earlier, with its reads-no-amount sentence (it is still a read note, src/pagedropwords.js WORD_REASONS).
const EUR_NOTE = 'line 2: "price labels before amount" — The page never shows an amount next to "EUR", so it was not used to write the price.';

test('(a) F238: the euro draft says the FCO drop once, with its reason; the word note reads under How the page was read; "under $150" is Not checked once', async (t) => {
  const r = await go(t, EUR);
  const named = r.notChecked.filter((x) => x.includes('destination airport codes'));
  assert.deepEqual(named, [FCO], `one row, in the look's words: ${JSON.stringify(r.notChecked)}`);
  assert.ok(!r.notChecked.some((x) => /fact "destination airport codes"/.test(x)), 'no bare fact row');
  assert.equal(r.notCheckedBy[FCO], 'agent', 'the row is the `!` fact row of the block: [agent]');
  const view = notCheckedView(r.notChecked, r.declaration);
  assert.deepEqual(view.items.filter((x) => x.includes('destination airport codes')), [FCO]);
  assert.deepEqual(view.readNotes, [EUR_NOTE], 'the word note is written once, by the block, and is a read note, not an item');
  assert.equal(view.items.filter((x) => x.startsWith('line 2: "under $150"')).length, 1);
  assert.equal(r.notChecked.filter((x) => x.startsWith('line 2: "under $150"')).length, 1);
  // the card's own Not checked row keeps its reason (src/checkrows.js `cardOfPlan`): one row, the look's sentence as its reason
  const rows = r.checkCard.notChecked.filter((x) => x.key === 'L2.fact.destination airport codes');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].reason, '"FCO" is on the page but in none of its results, so it is not checked.');
  assert.equal(rows[0].by, 'agent');
});

test('(b) a refused draft (it stops at its question, no plan) shows the look\'s lines as today', async (t) => {
  const r = await go(t, EUR, true);
  assert.equal(r.stop, 'look-asks');
  assert.ok(r.notChecked.includes(FCO), JSON.stringify(r.notChecked));
  // with no block the look names the word note by the person's rule text, as today
  assert.ok(r.notChecked.includes(EUR_NOTE.replace('"price labels before amount"', '"under $150"')), JSON.stringify(r.notChecked));
  assert.equal(r.notChecked.filter((x) => x.includes('destination airport codes')).length, 1);
});

test('(c) d-00mwrqiyzk-12f5: the "note" drop is said once with its reason; the "fare amount" word note is a read note', async (t) => {
  const r = await go(t, BOS);
  const line = 'line 2: "note" — "Flight details" is on the page but in none of its results, so it is not checked.';
  assert.deepEqual(r.notChecked.filter((x) => x.startsWith('line 2: "note"') || x.includes('fact "note"')), [line], JSON.stringify(r.notChecked));
  const view = notCheckedView(r.notChecked, r.declaration);
  assert.ok(view.items.includes(line));
  assert.equal(view.readNotes.length, 1);
  assert.ok(view.readNotes[0].startsWith('line 2: "fare amount" — "US dollars" was listed twice'));
});
