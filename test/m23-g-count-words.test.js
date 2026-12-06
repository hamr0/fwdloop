// M23 amendment 2 (signed 2026-12-06): a result count row that code read from the line (`$count`) is named in the card's words under Not checked, in the Audit's Checks fold and on the Job tab:
// `line N: result count at least 1 item`; the reason is unchanged. The tag (bareloop v0.67.0) names it `count "$count"`; this differs from the tag for this item only. One owner: countWords (src/refusalwords.js),
// read by the block's count row and by notCheckedName (src/checkrows.js). $0, no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import * as words from '../src/refusalwords.js';
import * as CB from '../src/checkblock.js';
import { notCheckedItem } from '../src/checkrows.js';
import { draft } from '../src/drafter.js';
import { RATES, MODEL } from './drafter-fixture.mjs';
import { callOf, router } from './m16-drafter-fixture.mjs';

// read at call time, so a missing owner is one red test, not a failed import
const countWords = (/** @type {any[]} */ ...a) => /** @type {any} */ (words).countWords(...a);

test('countWords says the count in plain words: at least, between, exactly, at most', () => {
  assert.equal(countWords({ min: 1 }), 'at least 1 item');
  assert.equal(countWords({ min: 1, max: 3 }), 'between 1 and 3 items');
  assert.equal(countWords({ min: 3, max: 3 }), 'exactly 3 items');
  assert.equal(countWords({ min: 3 }), 'at least 3 items');
  assert.equal(countWords({ max: 5 }), 'at most 5 items');
});

test('a Not checked result count row is named in the card words, with the same words for every kind of count; the item has no key in it', () => {
  const row = (/** @type {any} */ over) => ({ line: 2, key: 'L2.$count', kind: 'count', by: 'default', state: 'not-checked', reason: 'a result count needs a fact to count; this line has none', ...over });
  for (const [c, say] of [[{ min: 1 }, 'at least 1 item'], [{ min: 1, max: 3 }, 'between 1 and 3 items'], [{ min: 3, max: 3 }, 'exactly 3 items']]) {
    const w = [`result count ${countWords(c)}`];
    assert.equal(notCheckedItem(row({}), undefined, w), `line 2: result count ${say}`);
  }
});

test('a draft of "Write 3 sections, each under 600 words" shows the count in the card words and `count "$count"` nowhere (notChecked, checkRows, the draft log, the declaration)', async (t) => {
  const home = mkdtempSync(path.join(tmpdir(), 'fwdloop-m23g-'));
  mkdirSync(path.join(home, 'out'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const prose = `1. Write 3 sections, each under 600 words\n   guardrail: under 600 words\n2. ask 1h: check it\n3. write it out\n\nArbiter guardrails (belong to no line; human-signed, tighten-only):\nguardrail: cap $0.5 per run\nguardrail: send at line 3 to file:${path.join(home, 'out')}\n`;
  const p = router({ suggest_checks: callOf('suggest_checks', { checks: [{ line: 1, guardrail: 1, rule: 'maxWords', value: 599 }] }), suggest_extra_checks: callOf('suggest_extra_checks', { extra: [] }) });
  const r = /** @type {any} */ (await draft({ proseText: prose, provider: p, rates: RATES, modelId: MODEL, checkList: true }));
  const all = JSON.stringify(r);
  assert.doesNotMatch(all, /count \\"\$count\\"/);
  assert.match(all, /result count at least 1 item/);
});
