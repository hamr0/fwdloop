// M22 piece A (F308): bareguard 0.41 closes the Gate by default. Every step's Gate must carry an allow-list of the step's verbs, and only an MCP step may open the network.
// REAL: resolvePrimitives, bareguard's Gate, the read/grep/write tools. $0, temp dirs only. The Gate is reached by wrapping Gate.prototype.check to keep each built instance.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Gate } from 'bareguard';

import { resolvePrimitives, stepMcp } from '../src/primitives.js';
import { loadCatalogue } from '../src/catalogue.js';

const cat = loadCatalogue();
const gates = [];
const origCheck = Gate.prototype.check;
Gate.prototype.check = async function check(a) { if (!gates.includes(this)) gates.push(this); return origCheck.call(this, a); };

function fixture() {
  const runDir = mkdtempSync(path.join(tmpdir(), 'fwdloop-m22a-'));
  mkdirSync(path.join(runDir, 'inputs'), { recursive: true });
  const frozen = path.join(runDir, 'inputs', 'notes.md');
  writeFileSync(frozen, 'hello alpha\nbeta\n');
  return { runDir, inputs: [{ id: 'notes', frozen }] };
}
const decl = { mcp: { server: 'github', tools: ['issue_read'] }, steps: [{ mcpTools: ['issue_read'] }] };

test('a non-MCP step: its granted read, grep and write are allowed; an ungranted edit and bash, and any url, are refused', async () => {
  const { runDir, inputs } = fixture();
  const { tools, reds } = resolvePrimitives(cat.primitives, ['read', 'grep', 'write'], { runDir, inputs });
  assert.deepEqual(reds, []);
  assert.match(await tools.read.execute({ role: 'notes' }), /hello alpha/);
  await tools.grep.execute({ pattern: 'alpha', role: 'notes' });
  await tools.write.execute({ path: 'out/x.md', content: 'hi' });
  const gate = gates[gates.length - 1];
  const verdict = async (a) => { const d = await gate.check(a); return `${d.outcome} ${d.rule}`; };
  assert.equal(await verdict({ type: 'edit', tool: 'edit', path: path.join(runDir, 'out', 'x.md') }), 'deny tools.allowlist.exclusive');
  assert.equal(await verdict({ type: 'bash', tool: 'bash', cmd: 'ls' }), 'deny tools.allowlist.exclusive');
  assert.equal((await gate.check({ type: 'tool', tool: 'read', url: 'https://example.com/x' })).outcome, 'deny');
});

test('an MCP step: the signed tool is allowed on any domain; an unsigned tool and an ungranted write are refused', async () => {
  const { runDir, inputs } = fixture();
  const { tools } = resolvePrimitives(cat.primitives, ['read'], { runDir, inputs, mcp: stepMcp(decl) });
  assert.equal(await tools.github_issue_read.gatedCall({ issue_number: 7 }, async () => 'ran'), 'ran');
  const gate = gates[gates.length - 1];
  for (const url of ['https://api.github.com/x', 'https://other.example.org/p']) {
    assert.equal((await gate.check({ type: 'tool', tool: 'github_issue_read', url })).outcome, 'allow', url);
  }
  assert.equal((await gate.check({ type: 'tool', tool: 'github_list_issues', args: {} })).rule, 'tools.allowlist.exclusive');
  assert.equal((await gate.check({ type: 'write', tool: 'write', path: path.join(runDir, 'out', 'y.md') })).outcome, 'deny');
});
