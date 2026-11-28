// M20 am9f: the stops list reads each flow's history once per call, reads a run's job only for an ending that can be resumed, and answers an ended run whose files did not
// change from the last call without reading any file of it. $0: a fixture root, `fs.readFileSync` counted.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs, { mkdirSync, writeFileSync, rmSync, appendFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';

const reads = [];
const realRead = fs.readFileSync;
fs.readFileSync = function counted(p, ...rest) { reads.push(String(p)); return realRead.call(this, p, ...rest); };
syncBuiltinESMExports();
const { listStops } = await import('../src/panel/data.js');
const done = () => { fs.readFileSync = realRead; syncBuiltinESMExports(); };

function world(t, runs = 4) {
  const root = mkdtempSync(path.join(tmpdir(), 'fwdloop-m20am9f-'));
  const flowDir = path.join(root, 'flow-a');
  mkdirSync(path.join(flowDir, 'runs'), { recursive: true });
  const rows = [];
  for (let i = 1; i <= runs; i++) {
    const runDir = path.join(flowDir, 'runs', `run-${i}`);
    mkdirSync(runDir);
    writeFileSync(path.join(runDir, 'audit.jsonl'), '');
    rows.push(JSON.stringify({ runId: `run-${i}`, at: '2026-11-27T10:00:00.000Z', outcome: 'complete', spentUsd: 0, spendComplete: true }));
  }
  writeFileSync(path.join(flowDir, 'history.jsonl'), `${rows.join('\n')}\n`);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, flowDir };
}
const inRoot = (root) => reads.filter((p) => p.startsWith(root));
const countOf = (root, name) => inRoot(root).filter((p) => p.endsWith(name)).length;

test('a flow\'s history is read once per call, however many runs it holds', (t) => {
  const w = world(t, 4);
  reads.length = 0;
  listStops({ root: w.root, catalogue: undefined });
  assert.equal(countOf(w.root, 'history.jsonl'), 1);
});

test('a call with nothing changed reads no file of an ended run; a change to its files or its flow\'s history reads again', (t) => {
  const w = world(t, 3);
  const first = listStops({ root: w.root, catalogue: undefined });
  reads.length = 0;
  const second = listStops({ root: w.root, catalogue: undefined });
  assert.deepEqual(second, first, 'the same answer');
  assert.deepEqual(inRoot(w.root), [], 'no run file was read');
  appendFileSync(path.join(w.flowDir, 'runs', 'run-2', 'audit.jsonl'), '');
  writeFileSync(path.join(w.flowDir, 'runs', 'run-2', 'audit.jsonl'), '{"step":"a","attempt":1,"verdict":"green"}\n');
  reads.length = 0;
  listStops({ root: w.root, catalogue: undefined });
  assert.ok(inRoot(w.root).some((p) => p.includes('run-2')), 'a changed file makes its run be read again');
  reads.length = 0;
  appendFileSync(path.join(w.flowDir, 'history.jsonl'), `${JSON.stringify({ runId: 'run-9', at: '2026-11-27T11:00:00.000Z', outcome: 'complete', spentUsd: 0, spendComplete: true })}\n`);
  listStops({ root: w.root, catalogue: undefined });
  assert.ok(countOf(w.root, 'history.jsonl') >= 1 && inRoot(w.root).some((p) => p.includes('run-1')), 'a changed history reads the flow\'s runs again');
});

test('a run that is not ended is read every call (a live process and the clock are not files)', (t) => {
  const w = world(t, 2);
  mkdirSync(path.join(w.flowDir, 'runs', 'run-5'));
  writeFileSync(path.join(w.flowDir, 'runs', 'run-5', 'audit.jsonl'), '');
  listStops({ root: w.root, catalogue: undefined });
  reads.length = 0;
  listStops({ root: w.root, catalogue: undefined });
  assert.ok(inRoot(w.root).some((p) => p.includes('run-5')), 'the open run is read again');
  assert.ok(!inRoot(w.root).some((p) => p.includes('run-1') || p.includes('run-2')), 'the ended runs are not');
});

test('the page polls nothing while its tab is hidden and polls once when it shows again', () => {
  const page = fs.readFileSync(new URL('../src/panel/index.html', import.meta.url), 'utf8');
  const tick = page.slice(page.indexOf('function pageTick()'), page.indexOf('var catchUp = wasHidden;'));
  assert.match(tick, /if\(document\.hidden\)\{ wasHidden = true; schedulePoll\(LIVE_POLL_MS\); return; \}/, 'a hidden tab reads nothing');
  assert.match(page, /visibilitychange", function\(\)\{\s*if\(!document\.hidden\)\{ wasHidden = true; schedulePoll\(0\); \}/, 'back on the tab: one catch-up poll now');
});

test('done', () => { done(); });
