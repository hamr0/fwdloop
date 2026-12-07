// M24 item 2 D (docs/wiki/the-module-ladder.md "M24 scope"): the `#jf-job` placeholder gets one more grey line, bareloop v0.67.1's exact string
// (1d4ad25e), as its last line; no other new word, and its earlier lines stay as they were.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const TAG_LINE = '(~ rules say what to check, not what to avoid)';
const BEFORE = ['Read my resume', '~keep it under 600 words', 'Ask: check it with me', 'Write it out'];

test('the #jf-job placeholder ends with the tag\'s exact line and carries no other new line', () => {
  const html = readFileSync(new URL('../src/panel/index.html', import.meta.url), 'utf8');
  const boxes = html.split('<textarea').filter((t) => t.includes('id="jf-job"'));
  assert.equal(boxes.length, 1, 'one #jf-job textarea');
  const at = boxes[0].indexOf(' placeholder="');
  assert.ok(at >= 0, '#jf-job has a placeholder');
  const raw = boxes[0].slice(at + ' placeholder="'.length, boxes[0].indexOf('"', at + ' placeholder="'.length));
  const lines = raw.split('&#10;');
  assert.deepEqual(lines, [...BEFORE, TAG_LINE]);
  assert.equal(lines[lines.length - 1], TAG_LINE);
  assert.ok(/rows="6"/.test(boxes[0].slice(0, boxes[0].indexOf('>'))), 'rows=6 kept');
});
