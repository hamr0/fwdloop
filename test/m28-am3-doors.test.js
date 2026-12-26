// M28 am3 items 2-5 (docs/wiki/the-module-ladder.md "M28 am3"): a left-out last row is shown before you accept, over real HTTP and by `fwdloop show`: on the Ask that waits (the stop before the write too), on the
// "Your call" card and at the top of the Result tab. A real panel on port 0, $0 test providers, no key.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFileSync } from 'node:fs';
import { killChildrenAfter } from './m4e-world.mjs';
import {
  cli, LEFT_OUT, scheduledLeftOut, stopWorld,
} from './m28-world.mjs';

killChildrenAfter();
const times = (hay, needle) => hay.split(needle).length - 1;

test('a scheduled run that left out a real row says so on the waiting Ask, Your call, the Result tab and `show`; off the Ask once answered; a No run says nothing', async () => {
  const s = await scheduledLeftOut();
  const { w, askId } = s;
  const waiting = await s.api();
  assert.deepEqual(waiting.asks.asks.filter((a) => a.waiting).map((a) => a.leftOut), [[LEFT_OUT]]);
  assert.deepEqual(waiting.result.leftOut, [LEFT_OUT]);
  assert.deepEqual(waiting.result.door.leftOut, [LEFT_OUT]);
  const show = () => { const r = cli(w.env, w.root, 'show', askId); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  assert.equal(times(show(), `${LEFT_OUT}\n`), 1, show());

  writeFileSync(w.sheet, 'Id,Item,Amount\n1,pens,11\n2,paper,22\n3,ink,101\n'); // the file changes too: the changed note comes first
  const both = show();
  assert.ok(both.indexOf('NOTE: The file resume.csv changed') >= 0 && both.indexOf('NOTE: The file') < both.indexOf(LEFT_OUT), both);

  const no = await s.api(s.first);
  assert.ok(no.asks.asks.every((a) => !('leftOut' in a)), 'answered No: no key on the Ask');
  assert.ok(!('leftOut' in no.result) && !('leftOut' in (no.result.door ?? {})), 'answered No: no key on the Result tab');

  const file = await s.accept(async () => {
    const mid = await s.api();
    assert.ok(mid.asks.asks.every((a) => !('leftOut' in a)), 'answered, not resumed: off the Ask');
    assert.deepEqual(mid.result.leftOut, [LEFT_OUT]);
  });
  assert.equal(times(file, `\n\n${LEFT_OUT}\n\n`), 1, 'the written file keeps its own sentence');
  const after = await s.api();
  assert.ok(after.asks.asks.every((a) => !('leftOut' in a)));
  assert.equal(after.result.door, null);
  assert.deepEqual(after.result.leftOut, [LEFT_OUT]);
});

const sheet = (rows) => `Id,Item,Amount\n${rows}\n`;
const TWO = { 'jan.csv': sheet('1,pens,10\n2,paper,22\nTotal,,32'), 'feb.csv': sheet('1,ink,5\n2,pads,6\nTotal,,11') };
const SENTENCES = [
  'Sheet "jan": rows 2 to 3 were read. Row 4 was left out: Total, , 32',
  'Sheet "feb": rows 2 to 3 were read. Row 4 was left out: Total, , 11',
];

test('the stop before the write: two sheets give two sentences; answered No, and no sheet, give no key', async (t) => {
  const open = async (files, answers) => { const w = await stopWorld(files, answers); t.after(() => w.h.close()); return w; };
  const w = await open(TWO, { jan: { answer: 'yes' }, feb: { answer: 'yes' } });
  assert.deepEqual((await w.get('asks')).asks.at(-1).leftOut, SENTENCES);
  assert.deepEqual((await w.get('result')).leftOut, SENTENCES);
  assert.ok(cli(w.env, w.root, 'show', w.askId).stdout.includes(`${SENTENCES.join('\n')}\n`));

  for (const [label, files, answers] of [['No', TWO, { jan: { answer: 'no' }, feb: { answer: 'no' } }], ['no sheet', { 'note.md': 'hello\n' }, undefined]]) {
    const n = await open(files, answers);
    assert.ok((await n.get('asks')).asks.every((a) => !('leftOut' in a)), label);
    assert.ok(!('leftOut' in await n.get('result')), label);
    assert.doesNotMatch(cli(n.env, n.root, 'show', n.askId).stdout, /left out/, label);
  }
});
