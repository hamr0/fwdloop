// The written result of a copy of the saved run m25-walk-good run-2 (test/fixtures/m25-am1d/run), shared by the m25-am1d and m25-am1h tests.
import assert from 'node:assert/strict';
import { readFileSync, cpSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { wholeJobText, reportContextOf } from '../src/whole-job.js';
import { readArtifactResult } from '../src/runner.js';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'm25-am1d', 'run');
export const RULE = 'on each row, Total is Amount times Qty';
const jobLines = (/** @type {string} */ rule) => [{ n: 1, text: 'Read the sheet and check all 4 rows', guardrail: rule }, { n: 2, text: 'Write it out' }];

/** the written body of a copy of the saved run; `edit(declaration, lineChecks)` may change the copy's plan and record first; `boxes` replaces the AI's saved answer @param {(d: any, lc: any) => void} [edit] @param {string} [rule] the line's `~` rules joined with "; " @param {Record<string, unknown>|null} [boxes] */
export function written(edit, rule = RULE, boxes = null) {
  const runDir = mkdtempSync(join(tmpdir(), 'm25-written-'));
  cpSync(FIX, runDir, { recursive: true });
  const decl = JSON.parse(readFileSync(join(runDir, 'job', 'declaration.json'), 'utf8'));
  const lc = JSON.parse(readFileSync(join(runDir, 'line-checks.json'), 'utf8'));
  if (edit) { edit(decl, lc); writeFileSync(join(runDir, 'line-checks.json'), JSON.stringify(lc)); }
  if (boxes) writeFileSync(join(runDir, 'artifacts', 'row_checks.json'), JSON.stringify(boxes));
  const steps = decl.steps;
  const context = reportContextOf({ runDir, steps, jobLines: jobLines(rule), checkList: decl.checkList });
  const r = wholeJobText({ steps, askLines: new Map(), lastAskIndex: 1, readResult: (id) => readArtifactResult(runDir, id), context });
  assert.ok(r.ok, r.ok ? '' : r.red);
  return r.value.text;
}
