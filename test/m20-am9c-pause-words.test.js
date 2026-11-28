// M20 am9c: the red for a step with nothing to do at a line that is not an Ask (src/declaration.js "grant it read ..., or make the line an Ask") says the plan's slip, not "add an Ask".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainPlanCheck } from '../src/plain-checks.js';

test('the pause red reads the signed say and fix, word for word', () => {
  const raw = 'declaration: steps[1] (line 3) is a pause (no primitives, hitl) at an unsigned line: grant it "read" (or the verb it needs), or make the line an Ask';
  const p = plainPlanCheck(raw);
  assert.equal(p.say, 'A step in the plan has nothing to do at one of your lines.');
  assert.equal(p.fix, 'Draft again. If you want the run to stop for you at that line, start the line with Ask.');
});
