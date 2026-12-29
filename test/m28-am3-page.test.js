// M28 am3 items 2-4 (docs/wiki/the-module-ladder.md "M28 am3"), in a real browser at 1280, 390 and 320: the left-out sentence is plain text, after the "file changed" note, on screen wherever an Accept button is,
// and nothing spills sideways. Real panel on port 0, $0 test providers. $0, no key.
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import { launchChrome } from '../scripts/panel-fixtures/cdp.mjs';
import { killChildrenAfter } from './m4e-world.mjs';
import { LEFT_OUT, scheduledLeftOut } from './m28-world.mjs';

killChildrenAfter();
const CLOSERS = [];
after(() => Promise.all(CLOSERS.map((c) => c())));
const SKIP = process.env.FWDLOOP_NO_BROWSER === '1';
const WIDTHS = [1280, 390, 320];

/** the two notes on screen, by the box they sit in, and each visible Accept button with its block's left-out sentence */
const LOOK = `(function(){
  var p = document.createElement("span"); p.style.color = "var(--red)"; document.body.appendChild(p); var red = getComputedStyle(p).color; p.remove();
  var shown = function(e){ return e.getClientRects().length > 0; };
  var notes = Array.from(document.querySelectorAll("[data-testid=left-out],[data-testid=changed-input]")).filter(shown).map(function(e){ var c = getComputedStyle(e), r = e.getBoundingClientRect();
    return { id: e.getAttribute("data-testid"), text: e.textContent, red: c.color === red, bold: Number(c.fontWeight) >= 600, spill: r.right > window.innerWidth + 1 || r.left < -1 || e.scrollWidth > e.clientWidth + 1,
      where: e.closest("[data-testid=answer-doors]") ? "ask" : e.closest("#result-door-card") ? "card" : e.closest("[data-testid=result-head]") ? "head" : "other" }; });
  var buttons = Array.from(document.querySelectorAll("[data-testid=btn-accept],[data-testid=result-accept]")).filter(shown).map(function(b){
    var box = b.closest("[data-testid=answer-doors]") || b.closest("#result-door-card"); var l = box && box.querySelector("[data-testid=left-out]");
    if(!l) return false;
    b.scrollIntoView({block:"center"}); var r = l.getBoundingClientRect(), br = b.getBoundingClientRect();
    return r.bottom <= br.top && r.top >= 0 && br.bottom <= window.innerHeight; });
  return { notes: notes, buttons: buttons, pageSpill: document.documentElement.scrollWidth - window.innerWidth };
})()`;

/** the notes of one box, in order: a left-out note is plain, a changed note red and bold @param {any} got @param {string} where @param {(string|RegExp)[]} want @param {string} label */
function notesAt(got, where, want, label) {
  const l = got.notes.filter((n) => n.where === where);
  assert.equal(l.length, want.length, `${label} ${where}: ${JSON.stringify(got.notes)}`);
  l.forEach((n, i) => {
    const w = want[i];
    const changed = w instanceof RegExp;
    assert.equal(n.id, changed ? 'changed-input' : 'left-out', `${label} ${where}: order`);
    if (changed) assert.match(n.text, w); else assert.equal(n.text, w, label);
    assert.deepEqual([n.red, n.bold, n.spill], [changed, changed, false], `${label} ${where}: ${n.id} red, bold, spill`);
  });
  assert.ok(got.pageSpill <= 0, `${label}: page spill ${got.pageSpill}`);
}

test('browser: the sentence is on the Ask, Your call and the Result tab\'s head at 1280, 390 and 320, under the changed note; after Accept it stays on the Result tab', { skip: SKIP && 'no browser' }, async (t) => {
  const probe = await launchChrome();
  if (!probe) { t.skip('no chromium installed'); return; }
  await probe.close();
  const s = await scheduledLeftOut();

  /** the page at `width`, on the scheduled run; `waiting` = its Ask is open @param {number} width @param {boolean} waiting @param {(look: (tab: string, ready: string) => Promise<any>) => Promise<void>} fn */
  const at = async (width, waiting, fn) => {
    const chrome = await launchChrome();
    CLOSERS.push(async () => chrome.close());
    await chrome.open(`http://127.0.0.1:${s.w.h.port}/`, width);
    assert.ok(await chrome.waitFor('!document.getElementById("run-content").hidden', 20000), 'the page opened a run');
    // the page opens another run first: press the scheduled run's own row, unfolding the job when it is not listed
    const q = (id) => `document.querySelector('[data-testid="${id}"]')`;
    assert.ok(await chrome.waitFor(`${q('rl-fold-job2')} !== null`, 10000));
    let row = null;
    for (const id of [`rl-need-job2-${s.third}`, `rl-run-job2-${s.third}`]) if (await chrome.ev(`${q(id)} !== null`)) row ??= id;
    if (row === null) { row = `rl-run-job2-${s.third}`; await chrome.ev(`${q('rl-fold-job2')}.click()`); }
    assert.ok(await chrome.waitFor(`${q(row)} !== null`, 5000), 'the scheduled run is listed');
    await chrome.ev(`${q(row)}.click()`);
    // for a run that waits, the page then moves itself to the Inbox and to another right-hand tab: let that happen before a tab is pressed
    if (waiting) assert.ok(await chrome.waitFor('document.getElementById("tab-inbox").getAttribute("aria-selected") === "true"', 20000), 'the page moved to the Ask');
    await fn(async (tab, ready) => {
      await chrome.ev(`document.getElementById("tab-${tab}").click()`);
      assert.ok(await chrome.waitFor(ready, 20000), `${width} ${tab} drew`);
      return chrome.ev(LOOK);
    });
    await chrome.close();
  };
  // each waits for the scheduled run's own content, never another run's left on screen
  const ASK = `document.querySelector('#ask-list textarea[data-askid="${s.askId}"]') !== null`;
  const headOfRun = `(document.querySelector("[data-testid=result-head]") || {textContent: ""}).textContent.indexOf(${JSON.stringify(`(${s.third})`)}) >= 0`;
  const CARD = `${headOfRun} && document.querySelector("#result-door-card [data-testid=result-accept]") !== null`;
  const HEAD = `${headOfRun} && document.querySelector("[data-testid=result-head] [data-testid=left-out]") !== null`;

  const check = async (width, want, label) => at(width, true, async (look) => {
    const ask = await look('ask', ASK);
    notesAt(ask, 'ask', want, label);
    assert.deepEqual(ask.buttons, [true], `${label}: the Ask's Accept has the sentence on screen above it`);
    const result = await look('result', CARD);
    notesAt(result, 'card', want, label);
    notesAt(result, 'head', [LEFT_OUT], label); // the head card's changed note comes from the Audit rows, so none while the run waits
    assert.deepEqual(result.buttons, [true], `${label}: Your call's Accept has the sentence on screen above it`);
  });
  for (const width of WIDTHS) await check(width, [LEFT_OUT], `${width} waiting`);

  const same = readFileSync(s.w.sheet);
  writeFileSync(s.w.sheet, 'Id,Item,Amount\n1,pens,11\n2,paper,22\n3,ink,101\n');
  for (const width of WIDTHS) await check(width, [/^NOTE: The file resume\.csv changed/, LEFT_OUT], `${width} both`);
  writeFileSync(s.w.sheet, same);

  await s.accept();
  for (const width of WIDTHS) {
    await at(width, false, async (look) => {
      const result = await look('result', HEAD);
      notesAt(result, 'head', [LEFT_OUT], `${width} after`);
      notesAt(result, 'card', [], `${width} after`);
      assert.deepEqual(result.buttons, []);
    });
  }
});
