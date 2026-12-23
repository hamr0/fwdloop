// M4d amendment 40 (docs/wiki/the-module-ladder.md): the thinking line is about the newest draft. The panel's real HTTP door and real `fwdloop draft` children; the test draft
// provider sets each draft's bareagent `thinkingStatus` (read from `w.env` at each start). $0, no network. Each test names the item / Must fail when line it holds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFwdloopAlive } from '../src/liveness.js';
import { killChildrenAfter, until, untilDraft, world } from './m4e-world.mjs';
import { BOX_JOB } from './m4e-box-fixture.mjs';
import { RULES_PRELUDE } from './plan-check-rules.mjs';

killChildrenAfter();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXED = 'thinking on (the model thought anyway)'; // the words of a first draft on a model that did not do what was asked (M4d am11, unchanged)
const OFF = 'thinking off';
const QJOB = BOX_JOB.replace('Read my resume,', 'Read my resume QMARK,');
const SUGGEST = JSON.stringify({ checks: [{ line: 3, guardrail: 1, rule: 'listItems', value: 3 }] });
const LEDGER = JSON.stringify({ extra: [{ line: 3, kind: 'phrase', phrase: 'Rust engineer', source: 'resume' }] });

const state = async (w, id) => (await w.get(`/api/author/${id}`)).json();
const childGone = (w, id) => until(() => {
  try { const p = JSON.parse(readFileSync(path.join(w.dir(id), 'pid.json'), 'utf8')); return isFwdloopAlive(p.pid, p.procStart) !== true; } catch { return true; }
});
const settle = async (w, id, phases = ['green', 'red', 'stopped']) => {
  const j = await untilDraft(w.dir, id, async () => { const v = await state(w, id); return phases.includes(v?.phase) ? v : null; });
  await childGone(w, id);
  return j;
};
const think = (w, status) => { w.env.FWDLOOP_TEST_DRAFT_THINKING_STATUS = status; };
const start = async (w, over = {}) => (await w.post('/api/author/draft', w.card(over))).json().draftId;
const revise = async (w, id, over) => { const r = await w.post(`/api/author/${id}/revise`, w.card(over)); assert.equal(r.status, 202, r.text); };

const PAGE = readFileSync(path.join(HERE, '..', 'src', 'panel', 'index.html'), 'utf8');
const fn = (name) => { const a = PAGE.indexOf(`    function ${name}(`); assert.ok(a !== -1, name); return PAGE.slice(a, PAGE.indexOf('\n    }\n', a) + 7); };
const stepsFor = new Function(`${RULES_PRELUDE}\n${fn('plainPlanCheck')}\n${fn('failedDetails')}\n${fn('stepsFor')}\nreturn stepsFor;`)();

/** the Chat list as the page draws it, one string per line; a thinking line is `THINK <words> <status>` (the page finds it by data-step="thinking", which the red bold rule uses) */
const chat = (j) => stepsFor(j, { model: 'm', starting: false, signClicked: false }).map((r) => (r.id === 'thinking' ? `THINK ${r.label} ${r.status}` : r.label));
const thinks = (list) => list.filter((l) => l.startsWith('THINK ') || l.startsWith('thinking '));
/** exactly one thinking line, these words, right above the line that starts `above` */
function oneLine(j, words, status, above) {
  const list = chat(j);
  assert.deepEqual(thinks(list), [`THINK ${words} ${status}`], list.join('\n'));
  const at = list.indexOf(`THINK ${words} ${status}`);
  assert.ok(list[at + 1].startsWith(above), `right above "${above}":\n${list.join('\n')}`);
}

test('items 1 and 4, Done when: a first draft that could not do as asked, then a Revise that could: one line, "thinking off", right above "revise 1"; the earlier draft\'s other lines stay', async () => {
  const w = await world();
  think(w, 'ignored');
  const id = await start(w);
  const first = await settle(w, id);
  assert.equal(first.phase, 'green', JSON.stringify(first));
  const single = chat(first);
  assert.equal(single[0], `THINK ${FIXED} failed`, 'a single draft: its own line, on top, as before');
  assert.ok(single[1].startsWith('inputs '), single.join('\n'));

  think(w, 'applied');
  await revise(w, id);
  const j = await settle(w, id);
  assert.equal(j.phase, 'green', JSON.stringify(j));
  oneLine(j, OFF, 'done', 'revise 1 · ');
  const drawn = chat(j);
  assert.deepEqual(drawn.slice(0, 3), single.slice(1, 4), 'inputs, drafted, plan checks of the first draft stay, word for word');

  // item 1 again: the newest of two revises; a red one still says its own line above it
  think(w, 'ignored');
  const card = w.card();
  await revise(w, id, { job: `${card.job}\nREDMARK` });
  const red = await settle(w, id);
  assert.equal(red.phase, 'red', JSON.stringify(red));
  oneLine(red, FIXED, 'failed', 'revise 2 · ');
});

test('item 2: while the new draft runs and the model has not answered, no thinking line shows; a draft that stops with no answer shows none either', async () => {
  const w = await world();
  think(w, 'ignored');
  const id = await start(w);
  await settle(w, id);
  const card = w.card();
  await revise(w, id, { job: `${card.job}\nHANGMARK` });
  const running = await until(async () => { const v = await state(w, id); return v?.phase === 'revising' && v.revises.at(-1).lines ? v : null; });
  assert.deepEqual(thinks(chat(running)), [], chat(running).join('\n'));
  assert.ok(chat(running).some((l) => l.startsWith('inputs ')), 'the earlier draft\'s other lines stay');
  const pid = JSON.parse(readFileSync(path.join(w.dir(id), 'pid.json'), 'utf8'));
  process.kill(-pid.pid, 'SIGKILL');
  await childGone(w, id);
  const stopped = await state(w, id);
  assert.equal(stopped.phase, 'stopped', JSON.stringify(stopped));
  assert.deepEqual(thinks(chat(stopped)), [], 'the earlier draft\'s line is not put back');
});

test('item 1: a redraft with your answers: one line, the redraft\'s, right above "drafted again with your answers"; also while a revise\'s own question is open', async () => {
  const w = await world();
  think(w, 'ignored');
  const id = await start(w, { job: QJOB });
  await settle(w, id, ['questions-open']);
  oneLine(await state(w, id), FIXED, 'failed', 'inputs '); // a single draft with a question: as before
  think(w, 'applied');
  assert.equal((await w.post(`/api/author/${id}/answer`, { k: 1, answer: 'ANSMARK one', choice: 'rule' })).status, 200);
  assert.equal((await w.post(`/api/author/${id}/answer`, { k: 2, answer: 'two', choice: 'rule' })).status, 202);
  const j = await settle(w, id);
  assert.equal(j.phase, 'green', JSON.stringify(j));
  oneLine(j, OFF, 'done', 'drafted again with your answers · ');

  const w2 = await world();
  think(w2, 'ignored');
  const id2 = await start(w2);
  await settle(w2, id2);
  think(w2, 'applied');
  await revise(w2, id2, { job: QJOB });
  const open = await settle(w2, id2, ['questions-open']);
  assert.equal(open.plan, 'draft-1');
  oneLine(open, OFF, 'done', 'revise 1 · ');
});

test('item 3: a Drop or an Add back asks no AI, so the line stays where it was: on a single draft, and above the revise', async () => {
  const w = await world({ extraEnv: { FWDLOOP_TEST_DRAFT_SUGGEST: SUGGEST, FWDLOOP_TEST_DRAFT_LEDGER: LEDGER } });
  writeFileSync(path.join(w.inDir, 'resume.md'), '# Resume\n\nJo Doe, a Rust engineer for ten years.\n');
  const job = BOX_JOB.replace('200ish each,', '200ish each,\n~ exactly 3 bullets');
  const rowEdit = async (id, op, key) => { const r = await w.post(`/api/author/${id}/row-edit`, { op, key }); assert.equal(r.status, 200, r.text); return settle(w, id); };
  think(w, 'ignored');
  const id = await start(w, { job });
  await settle(w, id, ['questions-open']);
  assert.equal((await w.post(`/api/author/${id}/answer`, { k: 1, choice: 'agree' })).status, 202);
  const g = await settle(w, id);
  assert.equal(g.phase, 'green', JSON.stringify(g));
  const added = await rowEdit(id, 'add', g.list.suggested[0].key);
  oneLine(added, FIXED, 'failed', 'drafted again with your answers · '); // the newest DRAFT is the redraft with the answers

  think(w, 'applied');
  await revise(w, id, { job: added.card.job });
  const r = await settle(w, id, ['green', 'red', 'stopped', 'questions-open']);
  assert.equal(r.phase, 'green', JSON.stringify(r));
  oneLine(r, OFF, 'done', 'revise 1 · ');
  const dropped = await rowEdit(id, 'drop', r.list.rows.find((x) => x.drop === true).key);
  oneLine(dropped, OFF, 'done', 'revise 1 · ');
  assert.ok(chat(dropped).some((l) => l.startsWith('a check dropped')), chat(dropped).join('\n'));

  // a single draft, then a Drop/Add back only: the list above the new row line is the single draft's, unchanged
  const w3 = await world({ extraEnv: { FWDLOOP_TEST_DRAFT_SUGGEST: SUGGEST, FWDLOOP_TEST_DRAFT_LEDGER: LEDGER } });
  writeFileSync(path.join(w3.inDir, 'resume.md'), '# Resume\n\nJo Doe, a Rust engineer for ten years.\n');
  think(w3, 'ignored');
  const id3 = await start(w3);
  const one = await settle(w3, id3);
  assert.equal(one.phase, 'green', JSON.stringify(one));
  const sug = one.list?.suggested?.[0];
  assert.ok(sug, JSON.stringify(one.list));
  const r3 = await w3.post(`/api/author/${id3}/row-edit`, { op: 'add', key: sug.key });
  assert.equal(r3.status, 200, r3.text);
  oneLine(await settle(w3, id3), FIXED, 'failed', 'inputs ');
});
