// M24 amendment 3 (docs/wiki/the-module-ladder.md, "one sheet look per draft; the redraft reuses it with your answers"): $0.
// The REAL CLI (`fwdloop draft`, then the panel's redraft argv: --no-questions --carry --picks --left --columns --agreed) with a scripted sheet look.
// The card -> prose, the answer -> rule and the answers -> new job are the repo's own functions (cardToProse, ruleOfAnswer, applyAnswers).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, appendFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { cardFields, cardToProse, applyAnswers } from '../src/panel/authorcard.js';
import { ruleOfAnswer } from '../src/pageask.js';
import { readQuestions } from '../src/draftfiles.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'fwdloop');
const PROVIDER = path.join(HERE, 'fixtures', 'm24-am3-counting-provider.mjs');
const DECLINE = "you didn't take the offered column";
const CSV = 'Date,Description,Amount,Notes\n2026-09-01,Hotel,420.00,two nights\n2026-09-02,Train,86.50,return\n2026-09-03,Dinner,61.20,team\n';
const SUGGEST = '{"checks":[{"line":1,"guardrail":1,"rule":"minWords","value":100}]}';
const NOTES_JOB = 'Read the notes and write a summary not shorter than 100 words\n~ not shorter than 100 words\nWrite it out';
const COST_JOB = 'Add up the cost of every item\n~ Cost over 500\nWrite it out';
const LOOK_NONE = '{"facts":[]}';
const LOOK_WORDS = '{"facts":[{"from":"line 1","word":"words","kind":"number"}]}';
const LOOK_COST = '{"facts":[{"from":"line 1 rule 1","word":"Cost","kind":"number"}]}';

const rj = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const nCalls = (f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).length : 0);
const sheet = (d) => rj(path.join(d, 'page-look.json'))?.sheets?.[0] ?? null;
const declinedOf = (d) => (sheet(d)?.dropped ?? []).filter((x) => x.reason === 'column-declined');
const ncOf = (d) => rj(path.join(d, 'not-checked.json'))?.notChecked ?? [];
const factsOf = (d) => (sheet(d)?.facts ?? []).map((f) => `line ${f.line} -> ${f.column}`);

/**
 * One draft + redraft pair, the panel's way. `answer`: 'agree' | 'drop it' | any other text = the person's own words.
 * `looks` = [first, second] scripted look answers. `between(work, d0)` may change the world between the two.
 */
function pair(t, { job, input = CSV, inputName = 'expenses.csv', answer = 'agree', looks, suggest, between }) {
  const work = mkdtempSync(path.join(tmpdir(), 'fwdloop-m24-am3-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  mkdirSync(path.join(work, 'out'));
  mkdirSync(path.join(work, 'cfg'), { mode: 0o700 });
  mkdirSync(path.join(work, 'home'));
  writeFileSync(path.join(work, 'cfg/config.json'), JSON.stringify({ monthlyLimitUsd: 5 }));
  const file = path.join(work, inputName);
  writeFileSync(file, input);
  const card = cardFields({ flowName: 'x', job, destination: path.join(work, 'out'), inputs: `${inputName.replace(/\..*$/, '')}: ${file}`, capUsd: 0.5, askWait: '1h' });
  const prose0 = path.join(work, 'prose0.txt');
  writeFileSync(prose0, cardToProse(card));
  const calls0 = path.join(work, 'calls0');
  const calls1 = path.join(work, 'calls1');
  const env = (calls, look) => ({
    PATH: process.env.PATH ?? '', NODE_ENV: 'test', HOME: path.join(work, 'home'), FWDLOOP_CONFIG_HOME: path.join(work, 'cfg'), FWDLOOP_TEST_DRAFT_PROVIDER: PROVIDER, M24_AM3_CALLS: calls,
    ...(suggest ? { FWDLOOP_TEST_DRAFT_SUGGEST: suggest } : {}), ...(look === undefined ? {} : { FWDLOOP_TEST_DRAFT_SHEET: look }),
  });
  const cli = (argv, e) => spawnSync(process.execPath, [BIN, 'draft', ...argv], { env: e, encoding: 'utf8', timeout: 90000 });
  const d0 = path.join(work, 'd0');
  const d1 = path.join(work, 'd1');
  cli([prose0, '--out', d0, '--root', path.join(work, 'flows'), '--name', 'x', '--action', 'check'], env(calls0, looks[0]));
  // no status check: the fake provider's plan may be red against the checker (as in the F339 harness), and a job with no ~ is refused at $0; the look calls, their record and the questions are what is measured
  const qs = readQuestions(d0).questions;
  if (between) between(work, d0);
  let prose1 = prose0;
  let flags = [];
  let job1 = card.job;
  if (qs.length > 0) {
    const choice = answer === 'agree' ? 'agree' : answer === 'drop it' ? 'drop' : 'rule';
    const all = qs.map((x) => ({
      line: x.line, question: x.question, answer, ...ruleOfAnswer(x, answer, choice), ruleNo: x.ruleNo, ruleText: x.ruleText, ask: x.ask, proposal: x.proposal,
    }));
    const grown = applyAnswers(card.job, all);
    job1 = grown.job;
    prose1 = path.join(work, 'prose1.txt');
    writeFileSync(prose1, cardToProse(cardFields({ ...card, job: grown.job })));
    flags = [
      ...(grown.picks.length ? ['--picks', JSON.stringify(grown.picks)] : []),
      ...(grown.left.length ? ['--left', grown.left.map((x) => `${x.line}.${x.rule}`).join(',')] : []),
      ...(grown.columns.length ? ['--columns', JSON.stringify(grown.columns)] : []),
      ...(grown.agreed?.length ? ['--agreed', JSON.stringify(grown.agreed)] : []),
    ];
  }
  cli([prose1, '--out', d1, '--root', path.join(work, 'flows'), '--name', 'x', '--no-questions', '--action', 'check', '--carry', path.join(d0, 'picks-record.json'), ...flags], env(calls1, looks[1]));
  return { work, d0, d1, qs, job1, firstLooks: nCalls(calls0), redraftLooks: nCalls(calls1) };
}

test('(1) F338: an offer only a second look would make is never declined, and there is no second look', (t) => {
  const r = pair(t, { job: NOTES_JOB, looks: [LOOK_NONE, LOOK_WORDS], suggest: SUGGEST });
  assert.equal(r.firstLooks, 1, 'the first draft looks once');
  assert.equal(r.redraftLooks, 0, 'the redraft makes no sheet look call');
  assert.equal(declinedOf(r.d1).length, 0, 'no column-declined');
  assert.equal(ncOf(r.d1).some((l) => l.includes(DECLINE)), false, 'no decline sentence in Not checked');
});

test('(2) Agree keeps the column: the fact ties the line to Amount, no column-declined, no second look', (t) => {
  const r = pair(t, { job: COST_JOB, answer: 'agree', looks: [LOOK_COST, LOOK_NONE] });
  assert.ok(r.qs.some((q) => q.ask === 'reading'), 'the first look offered a column');
  assert.equal(r.redraftLooks, 0);
  assert.ok(factsOf(r.d1).includes('line 1 -> Amount'), `the plan keeps Amount: ${JSON.stringify(factsOf(r.d1))}`);
  assert.equal(declinedOf(r.d1).length, 0);
  assert.equal(ncOf(r.d1).some((l) => l.includes(DECLINE)), false);
});

test('(3) Drop it: the offer is recorded as declined, the source of the Not checked sentence', (t) => {
  const r = pair(t, { job: COST_JOB, answer: 'drop it', looks: [LOOK_COST, LOOK_NONE], suggest: SUGGEST });
  assert.ok(r.qs.some((q) => q.ask === 'reading'));
  assert.equal(r.redraftLooks, 0);
  assert.equal(declinedOf(r.d1).length, 1, 'one column-declined');
  // the decline row is what the Not checked sentence is written from (the fake provider's plan is red, so no Not checked list is rendered here; the walk shows the sentence)
  assert.deepEqual(declinedOf(r.d1).map((x) => [x.line, x.rule, x.fact, x.other]), [[1, 1, 'Cost', '"Amount"']]);
});

test('(4) own words: the offer is void, no decline, no column question on the redraft, no second look', (t) => {
  const r = pair(t, { job: COST_JOB, answer: 'Amount over 750', looks: [LOOK_COST, LOOK_COST] });
  assert.ok(r.qs.some((q) => q.ask === 'reading'));
  assert.equal(r.redraftLooks, 0);
  assert.equal(declinedOf(r.d1).length, 0);
  assert.equal(ncOf(r.d1).some((l) => l.includes(DECLINE)), false);
  assert.equal(readQuestions(r.d1).questions.length, 0, 'the redraft asks nothing');
});

test('(5) the sheet changed between the draft and the redraft: the redraft looks again', (t) => {
  const r = pair(t, { job: NOTES_JOB, looks: [LOOK_NONE, LOOK_WORDS], suggest: SUGGEST, between: (work) => appendFileSync(path.join(work, 'expenses.csv'), '2026-09-04,Taxi,12.00,late\n') });
  assert.equal(r.redraftLooks, 1, 'a fresh look is made');
  assert.equal(declinedOf(r.d1).length, 1, 'as today, the fresh look is what is applied');
});

test('(6a) the first look record has no key: the redraft looks again', (t) => {
  const r = pair(t, {
    job: NOTES_JOB, looks: [LOOK_NONE, LOOK_WORDS], suggest: SUGGEST,
    between: (work, d0) => { const f = path.join(d0, 'page-look.json'); const j = rj(f); for (const s of j.sheets) delete s.key; writeFileSync(f, JSON.stringify(j)); },
  });
  assert.equal(r.redraftLooks, 1);
});

test('(6b) the first look record is missing: the redraft looks again', (t) => {
  const r = pair(t, { job: NOTES_JOB, looks: [LOOK_NONE, LOOK_WORDS], suggest: SUGGEST, between: (work, d0) => rmSync(path.join(d0, 'page-look.json')) });
  assert.equal(r.redraftLooks, 1);
});

test('(6c) the first look record is unreadable: the redraft looks again', (t) => {
  const r = pair(t, { job: NOTES_JOB, looks: [LOOK_NONE, LOOK_WORDS], suggest: SUGGEST, between: (work, d0) => writeFileSync(path.join(d0, 'page-look.json'), '{not json') });
  assert.equal(r.redraftLooks, 1);
});

test('(7) a job with no CSV ~ rule makes no look call, in the draft or the redraft', (t) => {
  const onNotes = pair(t, { job: NOTES_JOB, input: '# Notes\n\nSome notes.\n', inputName: 'notes.md', looks: [LOOK_COST, LOOK_COST], suggest: SUGGEST });
  assert.equal(onNotes.firstLooks + onNotes.redraftLooks, 0, 'no CSV');
  const noRule = pair(t, { job: 'Add up the cost of every item\nWrite it out', looks: [LOOK_COST, LOOK_COST] });
  assert.equal(noRule.firstLooks + noRule.redraftLooks, 0, 'no ~ rule');
  const askOnly = pair(t, { job: 'Add up the cost of every item\nAsk 30m: check it with me\n~ nothing goes out before I accept\nWrite it out', looks: [LOOK_COST, LOOK_COST] });
  assert.equal(askOnly.firstLooks + askOnly.redraftLooks, 0, 'the only ~ is on an Ask line');
});
