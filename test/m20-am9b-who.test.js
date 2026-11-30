// M20 am9b: "redo by you" only when the person answered. A hitl+red row reads "redo by you: <gap>" with no sign only when it carries `unjudgedCount` (the Ask's answer path wrote it);
// a model's red on an Ask step reads failed with its gap, and its heading and try mark follow. $0.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { auditSignWord } from '../src/books.js';
import { deriveAuditGroups, deriveStepGroupState, groupStateText, deriveStepTryMarks } from '../src/panel/data.js';

const base = { step: 'ask', attempt: 1, class: 'hitl', verdict: 'red', gap: 'longer', usd: 0, spendComplete: true, wallMs: 0 };
const human = { ...base, model: null, tokens: null, unjudgedCount: 0 };
const machine = { ...base, model: 'deepseek-flash', tokens: { inputTokens: 10, outputTokens: 5 }, gap: 'a FINISHED round returned text' };

test('a human redo reads "redo by you: <gap>", no sign; the same red from a model reads failed ✗', () => {
  assert.deepEqual(auditSignWord('red', 'hitl', 'longer', true), { sign: null, word: 'redo by you: longer', mark: '✗', tone: 'amber' });
  assert.deepEqual(auditSignWord('red', 'hitl', 'x', false), { sign: '✗', word: 'failed', mark: '✗', tone: 'red' });
});

test('the Audit row fields, the heading and the try mark follow the same fact', () => {
  const g = (r) => deriveAuditGroups([{ ...r, step: 'ask' }])[0];
  assert.equal(deriveStepGroupState([human]), 'noted');
  assert.equal(groupStateText([human]), 'redo by you: longer');
  assert.equal(deriveStepGroupState([machine]), 'stopped', 'a machine red heads [✗] failed again');
  assert.equal(groupStateText([machine]), null);
  assert.deepEqual(deriveStepTryMarks('hitl', [machine]), ['✗']);
  assert.equal(g(machine).state, 'stopped');
  assert.equal(g(human).state, 'noted');
});

test('the page hides a gap only for the person\'s redo (the server\'s action), never for a model\'s red', () => {
  const page = readFileSync(new URL('../src/panel/index.html', import.meta.url), 'utf8');
  assert.match(page, /var isRejectRow = [^;\n]*r\.action === "human"/);
});
