// M20 am9e: an MCP refusal at the drafter's $0 gate has no box (it shows under the Draft button, as bareloop v0.64.0); a Tickets list-address refusal stays under Inputs. $0, no provider call.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cardFields, cardToProse } from '../src/panel/authorcard.js';
import { draft } from '../src/drafter.js';
import { RATES, MODEL, validArgs, fakeProvider, toolReply } from './drafter-fixture.mjs';

const JOB = ['Read what comes in', 'Write a short note', '~ at most 50 words', 'Write it out'].join('\n');
function prose(t) {
  const home = mkdtempSync(path.join(tmpdir(), 'fwdloop-m20am9e-'));
  const out = path.join(home, 'out');
  mkdirSync(out);
  const notes = path.join(home, 'notes.md');
  writeFileSync(notes, '# Notes\n- a\n');
  t.after(() => rmSync(home, { recursive: true, force: true }));
  return cardToProse(cardFields({ flowName: 'mail', job: JOB, inputs: `notes: ${notes}`, destination: out, capUsd: '5', askWait: '1h', provider: 'x', model: 'y' }));
}

test('an MCP flow with no checked MCP is refused at $0 with no box', async (t) => {
  const p = fakeProvider([toolReply(validArgs())]);
  const r = await draft({ proseText: prose(t), provider: p, rates: RATES, modelId: MODEL, flowType: 'mcp', mcp: null, mcpServers: ['github'] });
  assert.equal(r.stop, 'pre-flight');
  assert.match(r.reds.join(' '), /press check tools in Settings > MCP first/);
  assert.equal(r.box ?? null, null, 'no box: the words sit under the Draft button');
  assert.equal(p.calls.length, 0);
});

test('a Tickets flow with no list address stays under Inputs', async (t) => {
  const p = fakeProvider([toolReply(validArgs())]);
  const r = await draft({ proseText: prose(t), provider: p, rates: RATES, modelId: MODEL, flowType: 'tickets', mcp: null, mcpServers: ['github'] });
  assert.equal(r.stop, 'pre-flight');
  assert.match(r.reds.join(' '), /Tickets needs the ticket list address/);
  assert.equal(r.box, 'inputs');
});
