// M6a — $0 tests for src/drafter.js against a fake provider. No key, no network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import http from 'node:http';
import { draft, MAX_STRUCTURE_RETRIES, MAX_REVISIONS } from '../src/drafter.js';
import { buildDeclarationSchema } from '../src/drafter.js';
import { ceilingCostUsd, makeProvider } from '../src/provider.js';
import { withTickedDoor } from './fixtures/m4d-ticked.mjs';
import { wiredMenu } from '../src/primitives.js';
import {
  RATES, MODEL, job2Fixture, validArgs, fakeProvider, toolReply, textReply, truncatedReply, malformedReply,
} from './drafter-fixture.mjs';

// M4d am13: the draft's limit is the cap signed in the prose, so a test sets it there (`capUsd`), not through an option.
const withCap = (prose, cap) => prose.replace('guardrail: cap $0.25 per run', `guardrail: cap $${cap} per run`);
// M16 (a): the job's inputs are documents, so the list's ledger-suggest and row-edit turns are two more metered rounds before the declaration rounds these tests count
const BLOCK = 2;
const BLOCK_KINDS = ['ledger-suggest', 'row-edit'];
const run = (provider, { capUsd, ...extra } = {}) => {
  const fx = job2Fixture();
  return draft({ proseText: capUsd === undefined ? fx.prose : withCap(fx.prose, capUsd), provider, rates: RATES, modelId: MODEL, ...extra });
};

test('(a) a valid forced tool call is accepted as-is, one metered round, no converter', async () => {
  const p = fakeProvider([toolReply(validArgs())]);
  const r = await run(p);
  assert.equal(r.ok, true, JSON.stringify(r.reds));
  assert.equal(r.rounds, 1 + BLOCK);
  assert.equal(p.calls.length, 1, 'HaltError after capture: no second paid wrap-up round');
  assert.deepEqual(p.calls[0].options.toolChoice, { name: 'emit_declaration' });
  assert.ok(r.costUsd > 0, 'cost is priced, never 0');
  assert.equal(r.declaration.steps[0].primitives[0], 'read');
  assert.deepEqual(Object.keys(r.declaration.inputFacts), ['resume', 'jd']);
  assert.deepEqual(r.declaration.inputFacts.jd, ['About the role', 'Responsibilities']);
});

test('(b1) the schema offers WIRED verbs only — "forget" is not on the enum or the menu', () => {
  const menu = wiredMenu(['core']);
  const enumVerbs = buildDeclarationSchema(menu).properties.steps.items.properties.primitives.items.enum;
  assert.deepEqual([...enumVerbs].sort(), ['addressCells', 'compress', 'edit', 'get', 'grep', 'impact', 'peek', 'read', 'readDocx', 'recall', 'recent', 'related', 'stash', 'write']);
  assert.ok(!enumVerbs.includes('forget') && !enumVerbs.includes('remember'));
});

test('(b2) if the model grants an unwired verb anyway, the validator reds it by name (and it is fed back)', async () => {
  const bad = validArgs();
  bad.steps[2].primitives = ['forget'];
  const p = fakeProvider([toolReply(bad), toolReply(validArgs())]);
  const r = await run(p);
  assert.equal(r.ok, true);
  assert.equal(r.revisions, 1);
  const revisionPrompt = p.calls[1].messages.at(-1).content;
  assert.match(revisionPrompt, /primitives "forget" is in the catalogue but not wired/);
});

test('(b3) an unwired verb that never gets fixed ends red after MAX_REVISIONS, declaration not ok', async () => {
  const bad = validArgs();
  bad.steps[2].primitives = ['forget'];
  const p = fakeProvider([toolReply(bad)]);
  const r = await run(p);
  assert.equal(r.ok, false);
  assert.equal(r.stop, 'validator');
  assert.equal(r.revisions, MAX_REVISIONS);
  assert.equal(r.rounds, BLOCK + 1 + MAX_REVISIONS);
  assert.ok(r.reds.some((x) => x.includes('"forget"')));
});

test('(c) malformed JSON -> a structure retry, both rounds metered', async () => {
  const p = fakeProvider([malformedReply(), toolReply(validArgs())]);
  const r = await run(p);
  assert.equal(r.ok, true);
  assert.equal(r.structureRetries, 1);
  assert.equal(r.rounds, BLOCK + 2);
  assert.match(p.calls[1].messages.at(-1).content, /not valid JSON \(bad json at 9\)/);
  assert.equal(r.log[BLOCK].outcome.startsWith('structure:'), true);
});

test('(c2) truncation is named truncation, not "no tool call"; structure retries are capped', async () => {
  const p = fakeProvider([truncatedReply()]);
  const r = await run(p, { capUsd: 5 });
  assert.equal(r.ok, false);
  assert.equal(r.stop, 'structure');
  assert.equal(r.structureRetries, MAX_STRUCTURE_RETRIES);
  assert.equal(r.rounds, BLOCK + MAX_REVISIONS + 1 + MAX_STRUCTURE_RETRIES, 'M4d am3 A3: two cut-offs are two failed tries, try 3 then has its structure retries');
  assert.match(r.reds[0], /^The model's answer was cut off at the output limit/);
});

test('(c3) text instead of the tool is a structure failure, then recovers', async () => {
  const p = fakeProvider([textReply(), toolReply(validArgs())]);
  const r = await run(p);
  assert.equal(r.ok, true);
  assert.equal(r.structureRetries, 1);
});

test('(d) a validator red -> a revision whose prompt carries the reds; a fixed draft then passes', async () => {
  const bad = validArgs();
  bad.steps[3].fromLine = 5; // ask step moved off the signed ask line
  const p = fakeProvider([toolReply(bad), toolReply(validArgs())]);
  const r = await run(p);
  assert.equal(r.ok, true);
  assert.equal(r.revisions, 1);
  assert.equal(r.rounds, BLOCK + 2);
  const prompt = p.calls[1].messages.at(-1).content;
  assert.match(prompt, /REFUSED by the validator/);
  assert.match(prompt, /ask at line 4 has no step bound to it/);
});

test('(e1) the per-draft budget stops the next round, priced and returned', async () => {
  const bad = validArgs();
  bad.steps[2].primitives = ['forget'];
  const p = fakeProvider([toolReply(bad)]);
  const r = await run(p, { capUsd: ceilingCostUsd(RATES) + 0.0002 + BLOCK * 0.00054 }); // round 1 fits; one done ($0.0005) + another ceiling round would cross
  assert.equal(r.ok, false);
  assert.equal(r.stop, 'budget');
  assert.equal(r.rounds, 1 + BLOCK);
  assert.equal(p.calls.length, 1);
  assert.ok(r.costUsd > 0);
});

test('(e2) an unpriced round makes the draft cost null, never 0', async () => {
  const p = fakeProvider([{ ...toolReply(validArgs()), usage: undefined }]);
  const fx = job2Fixture();
  const r = await draft({ proseText: fx.prose, provider: p, rates: RATES, modelId: MODEL });
  assert.equal(r.ok, true);
  assert.equal(r.costUsd, null);
});

test('$0 gates: bad prose and an unreadable source refuse before any provider call', async () => {
  const p = fakeProvider([toolReply(validArgs())]);
  const bad = await draft({ proseText: 'no numbered lines here', provider: p, rates: RATES, modelId: MODEL });
  assert.equal(bad.ok, false);
  assert.equal(bad.stop, 'pre-flight');
  const fx = job2Fixture();
  const gone = await draft({ proseText: fx.prose.replace(fx.jd, '/nonexistent/jd.md'), provider: p, rates: RATES, modelId: MODEL });
  assert.equal(gone.ok, false);
  assert.match(gone.reds[0], /The input "jd" cannot be read/);
  assert.equal(p.calls.length, 0);
  assert.equal(bad.costUsd, 0);
});

// M4d am7 (replaces F49's wire field): draft()'s own live-provider path puts NO thinking field on the wire - bareagent does that switching.
// Seam: draft({ makeProviderFn }) wraps the real makeProvider and repoints its baseUrl at a local server.
test('draft() live path runs against a ticked Settings line and the wire carries only bareagent own off switch (local server, no network)', async () => {
  let body;
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      body = JSON.parse(raw);
      // M16 (a): the list's own turns (ledger-suggest, row-edit) are answered empty by the name of the forced tool; the declaration turn is the last request
      const asked = body.tools?.[0]?.function?.name ?? 'emit_declaration';
      const answer = { emit_declaration: validArgs(), suggest_extra_checks: { extra: [] }, submit_edits: { edits: [] } }[asked];
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        choices: [{ finish_reason: 'tool_calls', message: { content: '', tool_calls: [
          { id: 't1', type: 'function', function: { name: asked, arguments: JSON.stringify(answer) } }] } }],
        model: 'deepseek-flash',
        usage: { prompt_tokens: 1000, completion_tokens: 200, prompt_tokens_details: { cached_tokens: 0 } },
      }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const saved = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'sk-fake-test-key';
  // M4d am5: the model, its prices and "how to turn thinking off" come from the ticked Settings line, not from code
  const restoreDoor = withTickedDoor();
  try {
    const fx = job2Fixture();
    const r = await draft({
      proseText: fx.prose,
      slot: 'DEEPSEEK_API_KEY',
      model: 'deepseek-flash',
      makeProviderFn: (slot, opts) => {
        const built = makeProvider(slot, opts);
        built.provider.baseUrl = `http://127.0.0.1:${server.address().port}`;
        return built;
      },
    });
    assert.equal(r.ok, true, JSON.stringify(r.reds));
    // the drafter sends thinkingMode 'off' (the default); bareagent turns it into its own wire field. Our code writes no raw `thinking`.
    assert.deepEqual(body.thinking, { type: 'disabled' });
  } finally {
    restoreDoor();
    if (saved !== undefined) process.env.DEEPSEEK_API_KEY = saved; else delete process.env.DEEPSEEK_API_KEY;
    await new Promise((resolve) => server.close(resolve));
  }
});

test('the schema lets a step carry `picks` (source role -> heading names); a valid picks passes, an invented one reds', async () => {
  const props = buildDeclarationSchema(wiredMenu(['core'])).properties.steps.items.properties;
  assert.equal(props.picks.type, 'object');
  assert.deepEqual(props.picks.additionalProperties, { type: 'array', items: { type: 'string' } });
  const args = validArgs();
  args.steps[0].picks = { jd: ['Responsibilities'] };
  const ok = await run(fakeProvider([toolReply(args)]));
  assert.equal(ok.ok, true, JSON.stringify(ok.reds));
  args.steps[0].picks = { jd: ['Invented heading'] };
  const bad = await run(fakeProvider([toolReply(args)]));
  assert.equal(bad.ok, false);
  assert.ok(bad.reds.some((x) => x.includes('invented name')), bad.reds.join('\n'));
});

test('(e3) an unpriced round counts at its ceiling toward the budget, never as 0', async () => {
  const bad = validArgs();
  bad.steps[2].primitives = ['forget'];
  const p = fakeProvider([{ ...toolReply(bad), usage: undefined }]);
  const r = await run(p, { capUsd: ceilingCostUsd(RATES) * 1.5 }); // one ceiling round fits, two cross; at 0 the loop would go on
  assert.equal(r.stop, 'budget');
  assert.equal(p.calls.length, 1);
  assert.equal(r.costUsd, null);
});

test('(e4) a budget below one round\'s ceiling is refused at $0, before any provider call, naming the minimum', async () => {
  const p = fakeProvider([toolReply(validArgs())]);
  const r = await run(p, { capUsd: 0.005 });
  assert.equal(r.ok, false);
  assert.equal(r.stop, 'pre-flight');
  assert.equal(r.costUsd, 0);
  assert.equal(p.calls.length, 0);
  assert.match(r.reds[0], new RegExp(`^Cap \\$0\\.005 is below one drafting round's worst case for ${MODEL}, \\$${ceilingCostUsd(RATES).toFixed(4)}\\. Raise Cap`));
});

test('(f1) a structure retry after a validator revision keeps the validator reds and is logged as structure-retry', async () => {
  const bad = validArgs();
  bad.steps[2].primitives = ['forget'];
  const p = fakeProvider([toolReply(bad), textReply(), toolReply(validArgs())]);
  const r = await run(p);
  assert.equal(r.ok, true, JSON.stringify(r.reds));
  assert.deepEqual(r.log.map((e) => e.kind), [...BLOCK_KINDS, 'first', 'revision', 'structure-retry', 'ledger']); // M23 G: line 3 says "3 sections", so its count row is Not checked and the draft log ends with that ledger row
  const retryUser = p.calls[2].messages.find((m) => m.role === 'user').content;
  assert.match(retryUser, /not a usable tool call/);
  assert.match(retryUser, /"forget"/, 'the validator red is still in the retry prompt');
});

test('(f2) a structure retry with no prior validator reds carries none, and a revision after a structure retry is logged revision', async () => {
  const bad = validArgs();
  bad.steps[2].primitives = ['forget'];
  const p = fakeProvider([textReply(), toolReply(bad), toolReply(validArgs())]);
  const r = await run(p);
  assert.deepEqual(r.log.map((e) => e.kind), [...BLOCK_KINDS, 'first', 'structure-retry', 'revision', 'ledger']); // M23 G: the count row's ledger entry ends the log
  const retryUser = p.calls[1].messages.find((m) => m.role === 'user').content;
  assert.ok(!/refused by the validator/.test(retryUser));
});

test('(log) each try keeps the raw answer: parsed args per try, raw arguments when unparseable', async () => {
  const bad = validArgs();
  bad.steps[2].primitives = ['forget'];
  const p = fakeProvider([malformedReply(), toolReply(bad), toolReply(validArgs())]);
  const r = await run(p);
  assert.equal(r.ok, true);
  assert.equal(r.log[BLOCK].rawArguments, '{"steps":[}');
  assert.equal(r.log[BLOCK].args, undefined);
  assert.deepEqual(r.log[BLOCK + 1].args.steps[2].primitives, ['forget'], 'the model\'s own declaration, not the code-overwritten one');
  assert.deepEqual(r.log[BLOCK + 2].args, validArgs());
});
