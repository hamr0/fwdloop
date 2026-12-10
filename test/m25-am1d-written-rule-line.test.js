// M25 am1d (docs/wiki/the-module-ladder.md, "M25 am1d"): the written result lists, under "Checked by code", each passed file check that holds a `~` rule: `- <the rule's words>: checked on all <N> rows ✓`.
// The fixture is the saved run of hamr's walk m25-walk-good run-2 (a `[you]` row-math check l1r1 and the `[default]` count l1d1, 4 data rows).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, cpSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { wholeJobText, reportContextOf } from '../src/whole-job.js';
import { readArtifactResult } from '../src/runner.js';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'm25-am1d', 'run');
const RULE = 'on each row, Total is Amount times Qty';
const jobLines = (/** @type {string} */ rule) => [{ n: 1, text: 'Read the sheet and check all 4 rows', guardrail: rule }, { n: 2, text: 'Write it out' }];

/** the written body of a copy of the saved run; `edit(declaration, lineChecks)` may change the copy's plan and record first @param {(d: any, lc: any) => void} [edit] @param {string} [rule] the line's `~` rules joined with "; " */
function written(edit, rule = RULE) {
  const runDir = mkdtempSync(join(tmpdir(), 'm25-am1d-'));
  cpSync(FIX, runDir, { recursive: true });
  const decl = JSON.parse(readFileSync(join(runDir, 'job', 'declaration.json'), 'utf8'));
  const lc = JSON.parse(readFileSync(join(runDir, 'line-checks.json'), 'utf8'));
  if (edit) { edit(decl, lc); writeFileSync(join(runDir, 'line-checks.json'), JSON.stringify(lc)); }
  const steps = decl.steps;
  const context = reportContextOf({ runDir, steps, jobLines: jobLines(rule), checkList: decl.checkList });
  const r = wholeJobText({ steps, askLines: new Map(), lastAskIndex: 1, readResult: (id) => readArtifactResult(runDir, id), context });
  assert.ok(r.ok, r.ok ? '' : r.red);
  return r.value.text;
}

test('(a) the saved m25-walk-good run: the rule line is written and the Count line stays', () => {
  assert.equal(written(), [
    '## 1. Read the sheet and check all 4 rows',
    `Rule: ${RULE}`,
    '',
    '### Checked by code',
    '- Count of Amount: 4',
    `- ${RULE}: checked on all 4 rows ✓`,
  ].join('\n'));
});

test('(b) an [agent] file check is not listed (its real shape covers nothing; the row tag alone also keeps it out)', () => {
  const asAgent = (/** @type {boolean} */ keepCovers) => (/** @type {any} */ d, /** @type {any} */ lc) => {
    for (const c of [...d.steps[0].close.sheet, ...lc.sheet.lines[0].checks]) if (c.id === 'l1r1') { if (!keepCovers) c.covers = []; c.row = 'agent'; c.id = 'l1a1'; }
    for (const r of lc.sheet.lines[0].results) if (r.id === 'l1r1') r.id = 'l1a1';
  };
  for (const keep of [false, true]) {
    const body = written(asAgent(keep));
    assert.ok(!body.includes('checked on all'), body);
    assert.ok(body.includes('- Count of Amount: 4'));
  }
});

test('(c) a file check that did not pass is not listed as checked', () => {
  const body = written((_d, lc) => { for (const r of lc.sheet.lines[0].results) if (r.id === 'l1r1') r.ok = false; });
  assert.ok(!body.includes('✓'), body);
});

test('(d) a file check that covers two rules is one line, the rules\' own words in covers order joined by "; "', () => {
  const body = written((d, lc) => {
    for (const c of [...d.steps[0].close.sheet, ...lc.sheet.lines[0].checks]) if (c.id === 'l1r1') c.covers = [1, 2];
  }, `${RULE}; no blank Total`);
  const lines = body.split('\n').filter((l) => l.includes('checked on all'));
  assert.deepEqual(lines, [`- ${RULE}; no blank Total: checked on all 4 rows \u2713`]);
});
