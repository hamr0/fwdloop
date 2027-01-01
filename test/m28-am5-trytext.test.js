// M28 am5 and am5a (signed): the saved text of a try (src/panel/trytext.js, the one owner): what it reads as, which row it belongs to, and what a try with nothing saved says.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { answerTextOf, saidOfRows } from '../src/panel/trytext.js';
import { renderReportBody } from '../src/report.js';

test('plain text is kept byte for byte, done and an empty blocker are left out', () => {
  const t = '# Head\n\n  two  spaces {braces} [and] "quotes"\n';
  assert.equal(answerTextOf({ text: t, done: true, blocker: '' }), t);
});

test('a filled blocker is a `blocker: value` line, and then every field is named', () => {
  assert.equal(answerTextOf({ text: 'half', done: false, blocker: 'no file' }), 'text: half\nblocker: no file');
});

test('an answer that is not plain text reads as `name: value` lines with the saved names, never JSON', () => {
  assert.equal(answerTextOf({ results: [{ values: { price: 12, stops: ['a', 'b'], note: null } }], done: true }), 'results.1.values.price: 12\nresults.1.values.stops: a, b\nresults.1.values.note:');
});

test('an empty object or list inside an answer keeps its name, at any depth, with nothing after', () => {
  assert.equal(answerTextOf({ claims: {}, results: [], deep: { a: [{ b: {} }, []], c: { d: {} } }, done: true }), 'claims:\nresults:\ndeep.a.1.b:\ndeep.a.2:\ndeep.c.d:');
});

test('the written result file still writes no line for an empty object inside an answer', () => {
  const body = renderReportBody([{ n: 1, kind: 'work', text: 'find', rules: [], artifact: { results: [{ values: { price: 12, extra: {} } }] }, checks: [] }], {});
  assert.match(body, /^- Price: 12$/m);
  assert.doesNotMatch(body, /Extra/);
});

const row = (o) => ({ step: 's', attempt: 1, class: 'green', verdict: 'red', gap: 'g', model: 'm', tokens: { inputTokens: 1 }, ...o });
const entry = (o) => ({ step: 's', attempt: 1, verdict: 'red', gap: 'g', modelOutput: { text: 'one', done: true }, ...o });

test('each try gets its own text: matched by step, attempt, verdict and gap, never another try\'s', () => {
  const rows = [row({ gap: 'first' }), row({ gap: 'second' }), row({ attempt: 2, verdict: 'green', gap: null })];
  const log = [entry({ gap: 'second', modelOutput: { text: 'B' } }), entry({ attempt: 2, verdict: 'green', gap: null, modelOutput: { text: 'C' } })];
  assert.deepEqual(saidOfRows(rows, log, false), [{ missing: true }, { text: 'B' }, { text: 'C' }], 'the log holds only the later of the two tries numbered 1');
  assert.deepEqual(saidOfRows(rows.slice(0, 2), [entry({ gap: 'first' })], false), [{ text: 'one' }, { missing: true }], 'and never the other one\'s when it holds only the earlier');
});

test('nothing saved: a run working now says so, an ended one says not recorded', () => {
  assert.deepEqual(saidOfRows([row()], [], true), [{ working: true }]);
  assert.deepEqual(saidOfRows([row()], [], false), [{ missing: true }]);
  assert.deepEqual(saidOfRows([row()], undefined, false), [{ missing: true }], 'no log.json at all');
});

test('a saved string is our own error sentence, never the AI\'s answer: not recorded, and no other row\'s text either', () => {
  const rows = [row({ gap: 'g' }), row({ gap: 'g' })];
  const log = [entry({ modelOutput: { text: 'first' } }), entry({ modelOutput: 'truncated: 16000 tokens, no tool call' })];
  assert.deepEqual(saidOfRows(rows, log, false), [{ text: 'first' }, { missing: true }]);
  assert.deepEqual(saidOfRows([row()], [entry({ modelOutput: null })], false), [{ missing: true }]);
});

test('no fold where the AI was never called, or on a row that is not a model try', () => {
  const never = { model: null, tokens: null };
  const rows = [
    row({ verdict: 'cap-halt', ...never }), // a cap halt before the call
    row({ gap: 'Row 3 of the sheet is empty', ...never }), // a sheet refused at $0
    row({ attempt: null, verdict: 'ask-reopened' }),
    row({ attempt: null, verdict: 'stop-asked', ...never }),
    row({ unjudgedCount: 0, class: 'hitl', verdict: 'paused' }), // the Ask's own row
  ];
  assert.deepEqual(saidOfRows(rows, [], false), rows.map(() => null));
  assert.deepEqual(saidOfRows(rows, [], true), rows.map(() => null));
});
