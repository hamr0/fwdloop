// M20 am9a: a step heading never reads "failed" when its last row did not fail. When the owner (auditSignWord) gives the last row no sign, the heading wears no sign
// and the owner's word for that row (`redo by you: <gap>`, `reopened by you`), grey; every other heading stays. $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { deriveAuditGroups, deriveStepGroupState, SIGN_WORDS } from '../src/panel/data.js';

const PAGE = readFileSync(new URL('../src/panel/index.html', import.meta.url), 'utf8');
const cut = (name) => { const i = PAGE.indexOf(`\n  function ${name}(`) + 1; assert.ok(i > 0, name); return PAGE.slice(i, PAGE.indexOf('\n  }\n', i) + 5); };
const stepSign = PAGE.split('\n').find((l) => l.trim().startsWith('var STEP_SIGN ='));
const page = new Function(`var signWords=${JSON.stringify(SIGN_WORDS)};${stepSign}\n${cut('stateWord')}\n${cut('auditStateClass')}\nreturn { stateWord, auditStateClass };`)();

const row = (verdict, extra = {}) => ({ step: 'ask', verdict, class: 'hitl', gap: '', wallMs: 1000, usd: 0, spendComplete: true, ...extra });
const heading = (rows) => { const g = deriveAuditGroups(rows)[0]; return { word: page.stateWord(g.state, g.stateText), cls: page.auditStateClass(g.state) }; };

test('walk-am9 case: an Ask step whose last row is a human redo heads the owner\'s words, no sign, grey, never [✗] failed', () => {
  const h = heading([row('paused', { attempt: 1 }), row('red', { attempt: 1, gap: 'shorter please', unjudgedCount: 0 })]);
  assert.equal(h.word, 'redo by you: shorter please');
  assert.equal(h.cls, 'grey');
});

test('an ask-reopened last row heads "reopened by you", no sign, grey', () => {
  const h = heading([row('paused'), row('green'), row('ask-reopened')]);
  assert.equal(h.word, 'reopened by you');
  assert.equal(h.cls, 'grey');
});

test('every other heading stays: passed, waiting, stopped, capped, failed on a real red, not done', () => {
  assert.equal(heading([row('green', { class: 'green' })]).word, '[✓] passed');
  assert.equal(heading([row('hitl')]).word, '[✓] passed', 'human checks pass');
  assert.equal(heading([row('paused')]).word, '[·] waiting');
  assert.equal(heading([row('stopped')]).word, '[■] stopped');
  assert.equal(heading([row('cap-halt', { class: 'green' })]).word, '[■] capped');
  assert.deepEqual(heading([row('red', { class: 'green', gap: 'x' })]), { word: '[✗] failed', cls: 'red' });
  assert.equal(heading([row('not-done', { class: 'green' })]).word, '[✗] failed');
  assert.equal(deriveStepGroupState([row('red', { class: 'green' })]), 'stopped');
});

test('the heading takes its words from the server (groupStateText), none in the page', () => {
  assert.doesNotMatch(cut('stateWord'), /redo by you|reopened by you/);
});
