// M28 items 1-3 (docs/wiki/the-module-ladder.md "M28 scope"): every panel door that starts a draft or a run, over real HTTP against a real panel with $0 test providers: the question comes before any AI call,
// start or signature; the answer reaches the child, the run's record and the written result; a schedule and a rerun use an earlier run's answer. $0, no key.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  appendFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { killChildrenAfter, until, untilDraft } from './m4e-world.mjs';
import { setTrigger, DAILY } from './m9-trigger-world.mjs';
import { readFlow } from '../src/flow.js';
import { loadCatalogue } from '../src/catalogue.js';
import { isFwdloopAlive } from '../src/liveness.js';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { BOX_JOB } from './m4e-box-fixture.mjs';
import { p5World } from './m13-p5-world.mjs';
import {
  CUT, ROW_TEXT, SHEET, sheetWorld,
} from './m28-world.mjs';

killChildrenAfter();
const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'fwdloop');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const at = (day, hh = 0, mm = 0, ss = 0) => new Date(2026, 9, day, hh, mm, ss).getTime();
const runJson = (w, flow, id) => JSON.parse(readFileSync(path.join(w.root, flow, 'runs', id, 'run.json'), 'utf8')).inputs.find((e) => e.id === 'resume');
const drafts = (w) => { try { return readdirSync(path.join(w.root, '.drafts')); } catch { return []; } };

const childGone = (w, id) => until(() => { try { const p = JSON.parse(readFileSync(path.join(w.dir(id), 'pid.json'), 'utf8')); return isFwdloopAlive(p.pid, p.procStart) !== true; } catch { return true; } });
const SUGGEST = JSON.stringify({ checks: [{ line: 3, guardrail: 1, rule: 'listItems', value: 3 }] });
const LEDGER = JSON.stringify({ extra: [{ line: 3, kind: 'phrase', phrase: 'Rust engineer', source: 'resume' }] });

/** the run of a started panel start, once its own `run.json` is written */
async function ran(w, started, flow = 'job2') {
  assert.equal(started.status, 202, started.text);
  const { runId } = started.json();
  await until(() => existsSync(path.join(w.root, flow, 'runs', runId, 'ask.json')), 90000);
  return runId;
}
const green = async (w, id) => untilDraft(w.dir, id, async () => { const j = (await w.get(`/api/author/${id}`)).json(); return ['green', 'red', 'stopped'].includes(j?.phase) ? j : null; });
/** the question of a 409, and the answer to it */
const asked = (res) => { assert.equal(res.status, 409, res.text); const b = res.json(); assert.equal(b.refused, 'last-row'); return b; };
const answer = (q, a) => ({ [q.sheet]: { answer: a, sha: q.sha } });

test('Draft, Revise and Start over ask before any AI call; Sign & run uses the draft\'s answer and asks again when the file changed; the written result names the row', async () => {
  const w = await sheetWorld();
  const q = asked(await w.post('/api/author/draft', w.sheetCard()));
  assert.deepEqual([q.say, q.row, q.yes, q.no], ['About sheet "resume": Is the last row a total?', ROW_TEXT, 'Yes, leave it out', 'No, count it']);
  assert.deepEqual(drafts(w), [], 'no draft folder');
  assert.equal(w.sent(), '', 'no AI call');
  assert.equal((await w.post('/api/author/draft', w.sheetCard({ lastRow: { resume: { answer: 'yes', sha: sha('other') } } }))).status, 409, 'an answer for another file is not used');
  const made = await w.post('/api/author/draft', w.sheetCard({ lastRow: answer(q, 'yes') }));
  assert.equal(made.status, 202, made.text);
  const id = made.json().draftId;
  const g = await green(w, id);
  assert.equal(g.phase, 'green', JSON.stringify(g));
  assert.ok(w.sent().length > 0);
  assert.doesNotMatch(w.sent(), /Total,,32/, 'the left-out row reaches no AI request');
  assert.equal(readFileSync(w.sheet, 'utf8'), SHEET);

  await childGone(w, id); // the plan reads green a moment before the draft process exits; a Revise in that gap is refused as `draft-live`
  asked(await w.post(`/api/author/${id}/revise`, w.sheetCard()));
  asked(await w.post('/api/author/draft', w.sheetCard({ startedOverFrom: id })));

  assert.equal((await w.post(`/api/author/${id}/sign-prepare`, {})).status, 200, 'the draft\'s answer serves');
  writeFileSync(w.sheet, SHEET.replace('22', '23'));
  const again = asked(await w.post(`/api/author/${id}/sign-prepare`, {}));
  asked(await w.post(`/api/author/${id}/sign`, { hash: g.hash }));
  assert.equal(existsSync(path.join(w.dir(id), 'signed.json')), false, 'nothing signed');
  assert.equal((await w.post(`/api/author/${id}/sign-prepare`, { lastRow: answer(again, 'yes') })).status, 200, 'answered for the file as it is now');
  writeFileSync(w.sheet, SHEET);

  const started = await w.post(`/api/author/${id}/sign`, { hash: g.hash });
  const runId = await ran(w, started);
  const e = runJson(w, 'job2', runId);
  assert.equal(e.lastRow.answer, 'yes');
  assert.equal(readFileSync(e.frozen, 'utf8'), CUT);
  assert.equal(readFileSync(w.sheet, 'utf8'), SHEET);

  // accept, then the written result
  const askId = JSON.parse(readFileSync(path.join(w.root, 'job2', 'runs', runId, 'ask.json'), 'utf8')).askId;
  const cli = (...args) => spawnSync(process.execPath, [BIN, ...args], { env: w.env, encoding: 'utf8', timeout: 90000 });
  assert.equal(cli('answer', askId, 'accept', '--root', w.root).status, 0);
  const res = cli('resume', runId, '--flow', 'job2', '--root', w.root);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  const written = readdirSync(w.outDir).filter((n) => n.endsWith('.md'));
  assert.equal(written.length, 1);
  assert.match(readFileSync(path.join(w.outDir, written[0]), 'utf8'), /^# job2 — run-1\nPassed · [^\n]+\n\nSheet "resume": rows 2 to 3 were read\. Row 4 was left out: Total, , 32\n\n/);
});

test('Run and Reuse ask before anything starts; "No, count it" is recorded and the row counts; a schedule uses the last run\'s answer', async () => {
  const clock = { t: at(13, 8) };
  const w = await sheetWorld({ authorOpts: { now: () => clock.t }, scheduler: { intervalMs: 0 } });
  const q = asked(await w.post('/api/author/draft', w.sheetCard()));
  const id = (await w.post('/api/author/draft', w.sheetCard({ lastRow: answer(q, 'no') }))).json().draftId;
  const g = await green(w, id);
  assert.equal(g.phase, 'green', JSON.stringify(g));
  const first = await ran(w, await w.post(`/api/author/${id}/sign`, { hash: g.hash }));
  assert.deepEqual(runJson(w, 'job2', first).lastRow, { answer: 'no' });
  assert.equal(readFileSync(runJson(w, 'job2', first).frozen, 'utf8'), SHEET);

  const body = { flow: 'job2', runId: '', inputs: [{ role: 'resume', path: w.sheet }, { role: 'jd', path: path.join(w.inDir, 'jd.md') }], };
  const startsBefore = w.starts().length;
  const rq1 = asked(await w.post('/api/author/run', body));
  assert.equal(w.starts().length, startsBefore, 'nothing started');
  const second = await ran(w, await w.post('/api/author/run', { ...body, lastRow: answer(rq1, 'yes') }));
  assert.equal(runJson(w, 'job2', second).lastRow.answer, 'yes');

  // a schedule never asks: the last run's answer, on a later file with another total row
  const read = readFlow({ root: w.root, name: 'job2', catalogue: loadCatalogue().primitives });
  appendFileSync(path.join(w.root, 'job2', 'history.jsonl'), `${JSON.stringify({ runId: second, at: '2026-10-06T10:00:00.000Z', outcome: 'complete', spentUsd: 0, spendComplete: true, capUsd: 0.25, wallMs: 1, signatureHash: read.signature.flow })}\n`);
  writeFileSync(w.sheet, SHEET.replace('Total,,32', 'Total,,99'));
  const set = await setTrigger(w, DAILY);
  assert.equal(set.status, 200, set.text);
  const runs = () => readdirSync(path.join(w.root, 'job2', 'runs'));
  const before = runs();
  clock.t = at(14, 9, 0, 30); w.h.tick();
  const third = await until(() => runs().find((n) => !before.includes(n) && existsSync(path.join(w.root, 'job2', 'runs', n, 'ask.json'))), 90000);
  assert.equal(runJson(w, 'job2', third).lastRow.answer, 'yes');
  assert.equal(readFileSync(runJson(w, 'job2', third).frozen, 'utf8'), CUT);
});

test('the redraft after the person\'s answers uses the draft\'s answer, asks again when the file changed, and hands it to the drafter child', async () => {
  const w = await sheetWorld();
  const job = BOX_JOB.replace('200ish each,', '200ish each, QMARK,');
  const q = asked(await w.post('/api/author/draft', w.sheetCard({ job })));
  const id = (await w.post('/api/author/draft', w.sheetCard({ job, lastRow: answer(q, 'yes') }))).json().draftId;
  const state = async () => (await w.get(`/api/author/${id}`)).json();
  const open = await untilDraft(w.dir, id, async () => { const j = await state(); return j?.phase === 'questions-open' ? j : null; });
  await childGone(w, id);
  assert.equal((await w.post(`/api/author/${id}/answer`, { k: open.openK, answer: 'ANSMARK one', choice: 'rule' })).status, 200, 'not the last question: no sheet question yet');
  const next = await state();
  writeFileSync(w.sheet, SHEET.replace('22', '23'));
  const again = asked(await w.post(`/api/author/${id}/answer`, { k: next.openK, answer: 'ANSMARK two', choice: 'rule' }));
  writeFileSync(w.sheet, SHEET);
  const sentBefore = w.sent().length;
  const last = await w.post(`/api/author/${id}/answer`, { k: next.openK, answer: 'ANSMARK two', choice: 'rule' });
  assert.equal(last.status, 202, `the kept answer serves the unchanged file: ${last.text} ${again.sheet}`);
  const g = await untilDraft(w.dir, id, async () => { const j = await state(); return ['green', 'red', 'stopped'].includes(j?.phase) ? j : null; });
  assert.equal(g.phase, 'green', JSON.stringify(g));
  assert.ok(w.sent().length > sentBefore);
  assert.doesNotMatch(w.sent().slice(sentBefore), /Total,,32/);
});

test('after a Drop or an Add back the new card keeps the draft\'s answer: Sign & run asks nothing and uses it', async () => {
  const w = await sheetWorld({ extraEnv: { FWDLOOP_TEST_DRAFT_READS: 'jd', FWDLOOP_TEST_DRAFT_SUGGEST: SUGGEST, FWDLOOP_TEST_DRAFT_LEDGER: LEDGER } });
  writeFileSync(path.join(w.inDir, 'resume.md'), '# Resume\n\nJo Doe, a Rust engineer for ten years.\n');
  const sheet = path.join(w.inDir, 'jd.csv');
  writeFileSync(sheet, SHEET);
  const card = w.card({ job: BOX_JOB.replace('200ish each,', '200ish each,\n~ exactly 3 bullets'), inputs: `resume: ${path.join(w.inDir, 'resume.md')}\njd: ${sheet}` });
  const q = asked(await w.post('/api/author/draft', card));
  const id = (await w.post('/api/author/draft', { ...card, lastRow: answer(q, 'yes') })).json().draftId;
  const state = async () => (await w.get(`/api/author/${id}`)).json();
  await untilDraft(w.dir, id, async () => { const j = await state(); return j?.phase === 'questions-open' ? j : null; });
  await childGone(w, id);
  const agreed = await w.post(`/api/author/${id}/answer`, { k: 1, choice: 'agree' });
  assert.equal(agreed.status, 202, agreed.text);
  const g = await untilDraft(w.dir, id, async () => { const j = await state(); return ['green', 'red', 'stopped'].includes(j?.phase) ? j : null; });
  await childGone(w, id);
  assert.equal(g.phase, 'green', JSON.stringify(g));
  const add = await w.post(`/api/author/${id}/row-edit`, { op: 'add', key: g.list.suggested[0].key });
  assert.equal(add.status, 200, add.text);
  const edited = await untilDraft(w.dir, id, async () => { const j = await state(); return j?.phase === 'green' && j.plan !== g.plan ? j : null; });
  assert.equal((await w.post(`/api/author/${id}/sign-prepare`, {})).status, 200);
  const signed = await w.post(`/api/author/${id}/sign`, { hash: edited.hash });
  assert.equal(signed.status, 202, signed.text);
  const file = path.join(w.root, 'job2', 'runs', signed.json().runId, 'run.json');
  await until(() => existsSync(file), 90000);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).inputs.find((e) => e.id === 'jd').lastRow.answer, 'yes');
});

test('"Run it anyway" uses that ticket\'s last run\'s answer; a schedule\'s own start uses the newest run\'s', async (t) => {
  const work = mkdtempSync(path.join(tmpdir(), 'fwdloop-m28-anyway-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const sheet = path.join(work, 'resume.csv');
  writeFileSync(sheet, SHEET);
  const w = p5World({ over: { lastSourcesOf: () => ({ runId: 'r2', sources: { resume: sheet } }) } });
  t.after(() => rmSync(w.dir, { recursive: true, force: true }));
  w.sign();
  for (const [id, ticket, a] of [['r1', 4, 'yes'], ['r2', 5, 'no']]) {
    w.run(id, { ticket, rows: [['skipped', w.clock.t]] });
    writeFileSync(path.join(w.flowDir, 'runs', id, 'run.json'), JSON.stringify({ inputs: [{ id: 'jd', ticket: { number: ticket } }, { id: 'resume', source: sheet, lastRow: { answer: a } }] }));
  }
  assert.equal(w.door.startAnyway({ flow: 'tk', number: 4 }).ok, true);
  assert.deepEqual(w.reqs[0].lastRow, { resume: { answer: 'yes' } });
  assert.equal(w.door.startAnyway({ flow: 'tk', number: 9 }).ok, true);
  assert.deepEqual(w.reqs[1].lastRow, { resume: { answer: 'no' } }, 'a ticket with no run of its own takes the newest run\'s');
});
