// M22 piece I, amendment 3 Must fail: "a job type is offered, or any door accepts, a choice outside its list". The three doors a schedule choice enters by, for each job type
// (plain, MCP, Tickets MCP): the Run card's click 1 and 2 (door.prepare / door.set), the New job card's own check (checkCard) and sign with the job (door.cardSchedule). $0, no model, no network.
// The same table F317 bar B4 measures (docs/logs/FINDINGS.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { createTriggerDoor } from '../src/panel/authortrigger.js';
import { checkCard, cardFields } from '../src/panel/authorcard.js';
import { readFlow, writeRunJobCopy } from '../src/flow.js';
import { loadCatalogue } from '../src/catalogue.js';
import { readSchedule } from '../src/schedule.js';
import { ticketJob } from './m12-p2-world.mjs';
import { greenWorld, setTrigger } from './m9-trigger-world.mjs';
import { killChildrenAfter } from './m4e-world.mjs';

killChildrenAfter();
const CAT = loadCatalogue().primitives;
const LISTURL = 'https://github.com/flutter/flutter/issues';
const T = (d, h) => new Date(2026, 11, d, h).getTime();

/** what each job type offers (M22 am3 item 1), by the name of the choice the page sends */
const OFFERED = {
  plain: ['minutes', 'ticks', 'new-file', 'file-updated'],
  mcp: ['minutes', 'ticks'],
  tickets: ['minutes', 'ticks', 'new-ticket'],
};

function typeWorld(type) {
  const dir = mkdtempSync(path.join(tmpdir(), 'm22i-door-'));
  const root = path.join(dir, 'flows'); mkdirSync(root);
  const inbox = path.join(dir, 'inbox'); mkdirSync(inbox);
  const resume = path.join(dir, 'resume.md'); writeFileSync(resume, 'resume');
  ticketJob(root, 'k', { mcp: type !== 'plain', flowType: type === 'plain' ? 'tickets' : type });
  const flowDir = path.join(root, 'k');
  const read = readFlow({ root, name: 'k', catalogue: CAT });
  const runDir = path.join(flowDir, 'runs', 'r1'); mkdirSync(runDir, { recursive: true });
  writeRunJobCopy(flowDir, runDir, read.signature.flow);
  writeFileSync(path.join(runDir, 'run.json'), JSON.stringify({ inputs: [{ id: 'jd' }] }));
  writeFileSync(path.join(flowDir, 'history.jsonl'), `${JSON.stringify({ runId: 'r1', at: new Date(T(3, 9)).toISOString(), outcome: 'complete', spentUsd: 0.01, spendComplete: true, capUsd: 0.25, wallMs: 1000, signatureHash: read.signature.flow })}\n`);
  const door = createTriggerDoor({
    root, flowsDoor: { scheduleBusy: () => null, lastSourcesOf: () => ({ sources: { resume } }), editBlock: () => null },
    starter: { canStart: () => null, start: () => ({ status: 202, body: { runId: 'run-s1', startId: 's' } }) },
    loadEnv: () => ({ ok: true, env: {}, keyNames: [] }), monthlyClaim: () => null, modelRefusal: () => [], now: () => T(4, 9),
  });
  const specs = {
    minutes: { kind: 'every-minutes', minutes: 15 },
    ticks: { kind: 'ticks', days: ['mon', 'wed'], hour: 9, minute: 0 },
    'new-file': { kind: 'new-file', role: 'resume', folder: inbox },
    'file-updated': { kind: 'file-updated', role: 'resume', path: resume },
    'new-ticket': { kind: 'new-ticket', role: 'jd' },
    hourly: { kind: 'hourly', hour: 9, minute: 0 },
  };
  const card = (schedule) => ({
    flowName: 'sched', job: 'Read it\nWrite it', inputs: `resume: ${resume}${type === 'plain' ? '' : `\njd: ${LISTURL}`}`, destination: dir, capUsd: '0.25', askWait: '30m', provider: 'x', model: 'y',
    ...(type === 'plain' ? {} : { flowType: type, mcp: 'github' }), schedule,
  });
  const plan = { arbiter: read.arbiter, declaration: type === 'plain' ? {} : read.declaration };
  return { dir, flowDir, door, specs, card, plan };
}

for (const type of ['plain', 'mcp', 'tickets']) {
  test(`M22 am3 Must fail (${type} job): each door accepts every choice the type offers and refuses every other, and a refused click writes nothing`, () => {
    process.env.HOME = mkdtempSync(path.join(tmpdir(), 'm22i-home-'));
    writeFileSync(path.join(process.env.HOME, '.mcp.json'), JSON.stringify({ mcpServers: { github: { command: 'true' } } }));
    const w = typeWorld(type);
    for (const [name, spec] of Object.entries(w.specs)) {
      const want = OFFERED[type].includes(name);
      const label = `${type} / ${name}`;
      // door 1: the Run card, click 1 then (if refused) a forced click 2
      const p = w.door.prepare({ flow: 'k', trigger: spec });
      assert.equal(p.status === 200, want, `${label}: Run card click 1 (${p.status} ${JSON.stringify(p.body).slice(0, 120)})`);
      if (!want) {
        assert.equal(typeof p.body.refused, 'string', `${label}: a typed code`);
        assert.notEqual(p.body.refused, '');
        assert.notEqual(w.door.set({ flow: 'k', trigger: spec, hash: 'x' }).status, 200, `${label}: click 2 refused`);
        assert.equal(readSchedule(w.flowDir), null, `${label}: nothing written`);
      }
      // door 2: sign with the job
      assert.equal(w.door.cardSchedule(spec, w.plan).ok === true, want, `${label}: sign with the job`);
      // door 3: the New job card's own check
      const r = checkCard(cardFields(w.card(spec)), { root: w.dir, home: process.env.HOME, keys: [] });
      const refused = r.ok ? false : r.refusals.some((x) => x.field === 'schedule');
      assert.equal(!refused, want, `${label}: the New job card's check`);
    }
  });
}

// the Run card's real door over HTTP: what a ticks body and the two new kinds store (F317 B1)
test('Run card door: every-minutes and a ticks body store exactly the stored kind (no `ticks`, no extra field); a bad body is refused with the file untouched', async () => {
  const g = await greenWorld();
  const read = () => readSchedule(g.flowDir);
  const week = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  for (const [body, want] of [
    [{ kind: 'every-minutes', minutes: 15 }, { kind: 'every-minutes', minutes: 15 }], [{ kind: 'every-minutes', minutes: 60 }, { kind: 'every-minutes', minutes: 60 }],
    [{ kind: 'ticks', days: ['mon', 'wed', 'fri'], hour: 9, minute: 5 }, { kind: 'days', days: ['mon', 'wed', 'fri'], hour: 9, minute: 5 }],
    [{ kind: 'ticks', days: week, hour: 7, minute: 5 }, { kind: 'daily', hour: 7, minute: 5 }],
    [{ kind: 'ticks', days: ['fri'], hour: 7, minute: 5 }, { kind: 'weekly', day: 'fri', hour: 7, minute: 5 }],
  ]) {
    const r = await setTrigger(g.w, body);
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(read().trigger, want);
    assert.deepEqual(Object.keys(read().trigger), Object.keys(want));
  }
  const before = JSON.stringify(read());
  for (const body of [
    { kind: 'every-minutes', minutes: 20 }, { kind: 'hourly', hour: 9, minute: 0 }, { kind: 'every-minutes', minutes: 15, hour: 9 },
    { kind: 'days', days: ['mon', 'tue', 'wed', 'thu', 'fri'], hour: 9, minute: 0 }, { kind: 'ticks', days: [], hour: 9, minute: 0 }, { kind: 'ticks', days: ['mon', 'wed'], hour: 25, minute: 0 },
  ]) {
    const r = await setTrigger(g.w, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(r.json().refused, 'bad-trigger', JSON.stringify(body));
    assert.equal(JSON.stringify(read()), before, 'a refused body changes nothing');
  }
});

test('Run card door: an old kind set with the old body and with the ticks body binds the same hash (a schedule signed before this keeps its hash)', async () => {
  const g = await greenWorld();
  const week = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  for (const [old, ticks] of [
    [{ kind: 'daily', hour: 7, minute: 5 }, { kind: 'ticks', days: week, hour: 7, minute: 5 }],
    [{ kind: 'weekdays', hour: 7, minute: 5 }, { kind: 'ticks', days: ['mon', 'tue', 'wed', 'thu', 'fri'], hour: 7, minute: 5 }],
    [{ kind: 'weekly', day: 'fri', hour: 7, minute: 5 }, { kind: 'ticks', days: ['fri'], hour: 7, minute: 5 }],
  ]) {
    assert.equal((await setTrigger(g.w, old)).status, 200);
    const a = readSchedule(g.flowDir);
    assert.equal((await setTrigger(g.w, ticks)).status, 200);
    const b = readSchedule(g.flowDir);
    assert.deepEqual(b.trigger, a.trigger);
    assert.equal(b.bound, a.bound, old.kind);
  }
});
