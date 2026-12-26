// M28 items 1-3 (docs/wiki/the-module-ladder.md "M28 scope"): the row left out of the run's own copy, on the run's own freeze, the draft's one read, the written result and the changed-file look. $0, no key.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { freezeInputs } from '../src/runner.js';
import {
  lastRowOf, lastRowAsk, lastRowSheets, lastRowNotes, lastRowAnswers, lastRowArgv, lastRowFromFlags, lastRowRefusal, lastRowText,
} from '../src/lastrow.js';
import { readInputFacts } from '../src/input-facts.js';
import { writeRunStart } from '../src/runfile.js';
import { changedInputLines } from '../src/changedinput.js';
import { reportFileText } from '../src/report.js';
import { redactSecrets } from '../src/redact.js';

const FEB = 'Id,Item,Status,Amount\n1,pens,paid,10\n2,paper,open,22\n3,ink,paid,50\nTotal,,,82\n';
const sha = (s) => createHash('sha256').update(s).digest('hex');
/** @param {import('node:test').TestContext} t */
function dir(t) {
  const d = mkdtempSync(path.join(tmpdir(), 'fwdloop-m28-row-'));
  t.after(() => rmSync(d, { recursive: true, force: true }));
  return d;
}
/** @param {string} d @param {string} name @param {string|Buffer} text */
const file = (d, name, text) => { const p = path.join(d, name); writeFileSync(p, text); return p; };
const YES = { feb: { answer: 'yes' } };

test('asked: two or more data rows and a last row with something in it; not asked: one data row, an empty last row, a web page, a ticket address, a text file', (t) => {
  const d = dir(t);
  const rows = [
    { role: 'feb', path: file(d, 'feb.csv', FEB) },
    { role: 'one', path: file(d, 'one.csv', 'A,B\n1,2\n') },
    { role: 'blank', path: file(d, 'blank.csv', 'A,B\n1,2\n3,4\n,\n') },
    { role: 'short', path: file(d, 'short.csv', 'A,B,C\n1,2,3\n4,5,6\n,,\n') },
    { role: 'note', path: file(d, 'note.md', 'a\nb\nc\n') },
    { role: 'web', path: 'https://example.com/a.csv' },
    { role: 'gone', path: path.join(d, 'nope.csv') },
  ];
  assert.deepEqual(lastRowSheets(rows).map((s) => [s.role, s.text]), [['feb', 'Total, , , 82']]);
});

test('the row text is masked and clipped to 200 characters', () => {
  const secret = 'sk-ant-api03-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  assert.notEqual(redactSecrets(secret), secret, 'the masker takes this key');
  const found = lastRowOf(Buffer.from(`A,B\n1,2\n${secret},${'x'.repeat(400)}\n`));
  assert.ok(!found.text.includes(secret));
  assert.equal(found.text.length, 201);
  assert.ok(found.text.endsWith('…'));
});

test('yes: the run\'s own copy loses the last row, the person\'s file is not written, and the record says which row; no: only the answer; no answer: nothing', async (t) => {
  const d = dir(t);
  const src = file(d, 'feb.csv', FEB);
  const run = async (lastRow, name) => {
    const r = await freezeInputs(path.join(d, name), [{ id: 'feb', path: src }], { tableRoles: ['feb'], lastRow });
    assert.equal(r.ok, true, r.red);
    return r.manifest[0];
  };
  const yes = await run(YES, 'r-yes');
  assert.equal(readFileSync(yes.frozen, 'utf8'), FEB.replace('Total,,,82\n', ''));
  assert.deepEqual(yes.lastRow, {
    answer: 'yes', row: 5, from: 2, to: 4, text: 'Total, , , 82', sha256: sha(FEB), bytes: Buffer.byteLength(FEB),
  });
  assert.equal(yes.sha256, sha(readFileSync(yes.frozen)), 'the entry describes the copy');
  const no = await run({ feb: { answer: 'no' } }, 'r-no');
  assert.deepEqual(no.lastRow, { answer: 'no' });
  assert.equal(readFileSync(no.frozen, 'utf8'), FEB);
  const none = await run({}, 'r-none');
  assert.equal(none.lastRow, undefined);
  assert.equal(readFileSync(none.frozen, 'utf8'), FEB);
  assert.equal(readFileSync(src, 'utf8'), FEB);
});

test('an answer for a file that changed since the question, or for another sheet, leaves no row out', async (t) => {
  const d = dir(t);
  const src = file(d, 'feb.csv', FEB);
  const stale = await freezeInputs(path.join(d, 'r1'), [{ id: 'feb', path: src }], { lastRow: { feb: { answer: 'yes', sha: sha('other') } } });
  const other = await freezeInputs(path.join(d, 'r2'), [{ id: 'feb', path: src }], { lastRow: { mar: { answer: 'yes' } } });
  for (const r of [stale, other]) {
    assert.equal(r.manifest[0].lastRow, undefined);
    assert.equal(readFileSync(r.manifest[0].frozen, 'utf8'), FEB);
  }
  const same = await freezeInputs(path.join(d, 'r3'), [{ id: 'feb', path: src }], { lastRow: { feb: { answer: 'yes', sha: sha(FEB) } } });
  assert.equal(same.manifest[0].lastRow.answer, 'yes');
});

test('blank lines right above a left-out last row go out with it, and a `,,,` row still stops', async (t) => {
  const d = dir(t);
  const gap = await freezeInputs(path.join(d, 'r1'), [{ id: 'feb', path: file(d, 'gap.csv', FEB.replace('Total', '\nTotal')) }], { tableRoles: ['feb'], lastRow: YES });
  assert.equal(gap.ok, true, gap.red);
  const commas = await freezeInputs(path.join(d, 'r2'), [{ id: 'feb', path: file(d, 'commas.csv', FEB.replace('Total', ',,,\nTotal')) }], { tableRoles: ['feb'], lastRow: YES });
  assert.equal(commas.ok, false);
  assert.match(commas.red, /row 5 is empty/);
});

test('kept rows read as before: a cp1252 file with `;`, CRLF and a quoted line break', () => {
  const src = Buffer.from('A;B\r\n1;"caf\xe9\r\nnoir"\r\n2;x\r\nTotal;9\r\n', 'latin1');
  const found = lastRowOf(src);
  assert.equal(found.kept.toString('utf8'), 'A;B\r\n1;"café\r\nnoir"\r\n2;x\r\n');
  assert.deepEqual([found.row, found.from, found.to], [5, 2, 4]);
});

test('the draft reads a sheet once: a later look uses that text even when the file was edited in between', (t) => {
  const d = dir(t);
  const src = file(d, 'feb.csv', FEB);
  const first = readInputFacts([{ kind: 'file', role: 'feb', path: src }], { sheetText: lastRowText(YES) });
  assert.equal(first.sheets.feb, FEB.replace('Total,,,82\n', ''));
  writeFileSync(src, 'Id\n9\n8\n');
  assert.equal(readInputFacts([{ kind: 'file', role: 'feb', path: src }], { read: first.sheets }).sheets.feb, first.sheets.feb);
});

test('the question: the first sheet with no answer is asked, one after the other; a given answer counts only for the file it was asked about; the kept one serves until the file changes', (t) => {
  const d = dir(t);
  const rows = [{ role: 'feb', path: file(d, 'feb.csv', FEB) }, { role: 'mar', path: file(d, 'mar.csv', 'A\n1\n2\n') }];
  const q1 = lastRowAsk(rows, undefined);
  assert.equal(q1.ask.sheet, 'feb');
  const a = { feb: { answer: 'yes', sha: q1.ask.sha } };
  const q2 = lastRowAsk(rows, a);
  assert.equal(q2.ask.sheet, 'mar');
  const both = { ...a, mar: { answer: 'no', sha: q2.ask.sha } };
  assert.deepEqual(lastRowAsk(rows, both).answers, both);
  assert.deepEqual(lastRowAsk(rows, undefined, both).answers, both, 'kept answers serve');
  for (const bad of [{ feb: { answer: 'yes' } }, { feb: { answer: 'maybe', sha: q1.ask.sha } }, { feb: 'yes' }, 'yes', null]) assert.equal(lastRowAsk(rows, bad).ask.sheet, 'feb', JSON.stringify(bad));
  writeFileSync(rows[0].path, FEB.replace('82', '83'));
  assert.equal(lastRowAsk(rows, a, both).ask.sheet, 'feb', 'the file changed: asked again');
});

test('the earlier run\'s answers, and the flags a child is handed, come back as they went', () => {
  assert.deepEqual(lastRowAnswers([{ id: 'feb', lastRow: { answer: 'yes' } }, { id: 'mar', lastRow: { answer: 'no' } }, { id: 'old' }]), { feb: { answer: 'yes' }, mar: { answer: 'no' } });
  const answers = { feb: { answer: 'yes', sha: 'aa' }, mar: { answer: 'no' } };
  const argv = lastRowArgv(answers);
  const values = {};
  for (let i = 0; i < argv.length; i += 2) (values[argv[i].slice(2)] ??= []).push(argv[i + 1]);
  assert.deepEqual(lastRowFromFlags(values), answers);
});

test('a flag naming a sheet that cannot be asked is refused by name', (t) => {
  const d = dir(t);
  const rows = [{ role: 'feb', path: file(d, 'feb.csv', FEB) }, { role: 'one', path: file(d, 'one.csv', 'A\n1\n') }];
  assert.equal(lastRowRefusal('run', rows, { feb: { answer: 'yes' } }), null);
  assert.equal(lastRowRefusal('run', rows, { one: { answer: 'yes' } }), 'The input "one" has no last row to leave out. It must be a .csv file with 2 or more data rows, and its last row must not be empty. Nothing spent.');
  assert.equal(lastRowRefusal('draft', rows, { nosuch: { answer: 'no' } }), 'draft: --count-last-row nosuch. Nothing spent.');
});

test('the written result names the row left out under its head, and an untouched file is not called changed', async (t) => {
  const d = dir(t);
  const src = file(d, 'feb.csv', FEB);
  const runDir = path.join(d, 'run');
  const r = await freezeInputs(runDir, [{ id: 'feb', path: src }], { lastRow: YES });
  writeRunStart(runDir, { model: null, thinking: false, inputs: r.manifest });
  assert.deepEqual(changedInputLines(runDir), [], 'the file is as it was');
  const notes = lastRowNotes(r.manifest);
  assert.deepEqual(notes, ['Sheet "feb": rows 2 to 4 were read. Row 5 was left out: Total, , , 82']);
  assert.equal(reportFileText('job', 1, new Date('2026-01-10T12:00:00Z'), 'BODY', [], notes), `# job — run-1\nPassed · 10 Jan 2026\n\n${notes[0]}\n\nBODY\n`);
  writeFileSync(src, FEB.replace('82', '83'));
  assert.equal(changedInputLines(runDir).length, 1, 'a changed row left out is still a changed file');
});
