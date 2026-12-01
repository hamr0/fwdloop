// M21 am12 item 6 leftovers (hamr "ok" 2026-12-01): two run-file-name sentences of src/runner.js move into
// src/refusalwords.js with the same words, byte for byte; runner.js passes the facts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { auditUsdNotNumberText, stepIndexNotStepText } from '../src/refusalwords.js';

test('same words, byte for byte', () => {
  assert.equal(auditUsdNotNumberText(null), 'audit.jsonl carries a row whose "usd" is not a finite number (got null) — refusing to sum past an unpriced round');
  assert.equal(auditUsdNotNumberText('x'), 'audit.jsonl carries a row whose "usd" is not a finite number (got "x") — refusing to sum past an unpriced round');
  assert.equal(stepIndexNotStepText('run-3'), 'run "run-3" state.json field "stepIndex" is not a step number');
});

test('src/runner.js no longer builds them', () => {
  const t = readFileSync(new URL('../src/runner.js', import.meta.url), 'utf8');
  assert.ok(!t.includes('audit.jsonl carries a row whose'));
  assert.ok(!t.includes('is not a step number'));
});
