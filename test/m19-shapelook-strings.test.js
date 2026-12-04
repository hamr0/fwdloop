// M19 S2: the shape look's prompt strings are the tag's, byte for byte (M19 section 3.1, "Must fail when: the shape prompt ... differs from the tag").
// test/fixtures/m19-shapelook-tag.json holds the tag's text of src/shapelook.js (v0.61.0, fc56e1f3) from the SHAPE_CALL_LABEL doc line through parseShapeAnswer, and the look's failure words; no bareloop checkout is read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHAPE_LOOK_NO_MONEY, lookCallFailedText } from '../src/refusalwords.js';
import { lookAtShape, SHAPE_SYSTEM, shapeLookPrompt, shapeMenuLines, QUANTITY_TEXT } from '../src/shapelook.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/m19-shapelook-tag.json', import.meta.url), 'utf8'));
const mine = readFileSync(new URL('../src/shapelook.js', import.meta.url), 'utf8');

test('SHAPE_SYSTEM, shapeMenuLines, shapeLookPrompt and the constants are the tag\'s text, byte for byte', () => {
  assert.ok(fx.core.includes('export const SHAPE_SYSTEM') && fx.core.includes('export function shapeLookPrompt') && fx.core.includes('export function parseShapeAnswer'));
  assert.ok(mine.includes(fx.core), 'src/shapelook.js holds the tag\'s text from SHAPE_CALL_LABEL through parseShapeAnswer unchanged');
  assert.equal(SHAPE_SYSTEM, 'You map a person\'s job to the SHAPE of an answer: a list of items, each item with named fields. You never grade and never invent bounds: a bound is only what the person wrote. Reply with JSON only.');
  assert.ok(shapeMenuLines().length > 0 && shapeLookPrompt({ jobLines: [{ n: 1, text: 'x', rules: ['a'] }], lineNums: [1], texts: { t: 'y' } }).includes('THE JOB (each ~ rule applies to the line above it):'));
});

test('the look\'s failure words are the tag\'s: the cap, the failed call, the unreadable answer twice (the swap of "about the page")', async () => {
  // M21 am4 item 2: the cap reason is no longer the tag's words ("ceiling" is a developer word); the tag fixture keeps the tag's text.
  // M21 am12 9b: the sentences now live in src/refusalwords.js (the owner); the same words are asserted through the owner
  assert.equal(SHAPE_LOOK_NO_MONEY, "the AI's look at the shape of the answer was not made: the money for this draft was used up", 'the cap reason');
  assert.equal(lookCallFailedText('shape', 'boom'), fx.failedReason + 'boom', 'the failed-call reason');
  const job = [{ n: 1, text: 'x', rules: ['a'] }];
  const bad = await lookAtShape({ texts: { t: 'y' }, jobLines: job, lineNums: [1], callModel: async () => ({ text: 'no' }) });
  assert.deepEqual([bad.ok, bad.reason, bad.attempts], [false, fx.unreadable, 2]);
  const capped = await lookAtShape({ texts: { t: 'y' }, jobLines: job, lineNums: [1], ceilingUsd: 0.5, callModel: async () => ({ error: 'the draft budget is spent', budget: true }) });
  assert.equal(capped.reason, "the AI's look at the shape of the answer was not made: the money for this draft was used up");
  const failed = await lookAtShape({ texts: { t: 'y' }, jobLines: job, lineNums: [1], callModel: async () => ({ error: 'boom' }) });
  assert.equal(failed.reason, 'the call about the shape of the answer failed: boom');
});

// M22 piece C (hamr's ruling 2026-12-03 for the pin: re-baseline to each copied tag hunk): the quantity sentence is gated by `namesUnit`, so the pin holds the sentence itself and both sides of the gate.
test('the quantity sentence is the tag\'s text (held in the pin) and is told only when a rule left names a unit the inputs write after a number', () => {
  const lit = fx.core.slice(fx.core.indexOf('export const QUANTITY_TEXT = '), fx.core.indexOf('\n\n/** does a rule left for shape name a unit'));
  assert.ok(lit.includes('copied exactly as the input writes it, spaces and all}. Never change a written unit into a sign or another spelling'));
  assert.ok(mine.includes(lit), 'src/shapelook.js holds the pinned QUANTITY_TEXT');
  const o = { jobLines: [{ n: 1, text: 'List the prices', rules: ['each price is in US dollars'] }], lineNums: [1], texts: { p: 'Basic: 12 US dollars a month\n' }, left: [{ line: 1, rules: [1] }] };
  assert.ok(shapeLookPrompt(o).includes(QUANTITY_TEXT), 'unit rule left: the sentence is told');
  assert.equal(shapeLookPrompt({ ...o, left: [] }).includes(QUANTITY_TEXT), false, 'no rule left: no sentence');
  assert.equal(shapeLookPrompt({ ...o, texts: { p: 'Basic: twelve\n' } }).includes(QUANTITY_TEXT), false, 'the inputs write no unit after a number: no sentence');
});
