// M22 piece C, named port: src/shapelook.js `namesUnit` is written with no RegExp (src/ bans `new RegExp`, M1 signed scope item 6). It must match exactly what the tag's version matches.
// The scratch copy below is the tag's logic (bareloop v0.66.0 src/shapelook.js namesUnit, written here from the pinned text in test/fixtures/m19-shapelook-tag.json); tests may use `new RegExp`, src/ may not. No read of ../bareloop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shapeLookPrompt, QUANTITY_TEXT } from '../src/shapelook.js';

const escapeRe = (/** @type {string} */ s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lineRules = (/** @type {any} */ l) => l.rules ?? (l.rule ? [l.rule] : []);
/** the tag's namesUnit, with the dynamic RegExp, for one rule and the inputs text */
const tagNamesUnit = (/** @type {string} */ rule, /** @type {string} */ inputs) =>
  (rule.match(/\p{L}+/gu) ?? []).some((w) => new RegExp(`\\d\\s*${escapeRe(w)}(?![\\p{L}\\d])`, 'iu').test(inputs) || new RegExp(`\\d\\s*${escapeRe(w)}(?![\\p{L}\\d])`, 'iu').test(rule));
/** the ported one, seen through the prompt gate */
const portNamesUnit = (/** @type {string} */ rule, /** @type {string} */ inputs) =>
  shapeLookPrompt({ jobLines: [{ n: 1, text: 'List the items', rules: [rule] }], lineNums: [1], texts: { p: inputs }, left: [{ line: 1, rules: [1] }] }).includes(QUANTITY_TEXT);

const table = [
  ['each laptop has at least 16 GB', 'Laptop A: 16 GB RAM\n', true],
  ['each price is in US dollars', 'Basic: 12 US dollars a month\n', true],
  ['usage is in kWh/100 km', 'Car: 14 kWh/100 km\n', true],
  ['each laptop has at least 16 GB', 'Laptop A: 16 gb RAM\n', true],
  ['each laptop has memory in GB', 'Laptop A: 16 GBs of RAM\n', false],
  ['each laptop has memory in GB', 'Laptop A: 16 GBx\n', false],
  ['each laptop has memory in GB', 'Laptop A: 16GB\n', true],
  ['each laptop has memory in GB', 'Laptop A: 16 \t\n GB\n', true],
  ['each laptop has at least 16 GB', 'Laptop A: 16 GB\n', true],
  ['weight in Kilogramm', 'Paket: 5 kilogramm\n', true],
  ['weight in Kilogramm', 'Paket: 5 Kilogramme\n', false],
  ['the length is in km', 'Weg: 3 km²\n', true],
  ['die Menge in Stück', 'Posten: 10 Stück\n', true],
  ['die Menge in Stück', 'Posten: 10 STÜCK\n', true],
  ['die Menge in Stück', 'Posten: 10 Stücke\n', false],
  ['the price is in euros', 'Cost: 12 €\n', false],
  ['each laptop has memory in GB', 'Laptop A: GB 16\n', false],
  ['each laptop has memory in GB', 'Laptop A: a GB drive\n', false],
  ['each laptop has memory in GB', 'Laptop A: 16 GBs, Laptop B: 8 GB\n', true],
  ['each laptop has memory in GB', 'Laptop A: 16 GBx, 8 GB\n', true],
  ['each laptop has memory in GB', 'Laptop A: 16 x GB\n', false],
  ['each laptop has memory in GB', 'Laptop A: 16 GB1\n', false],
  ['each laptop has memory in GB', 'Laptop A: 16 GB_\n', true],
  ['each item (a.b) costs $5', 'x: 5 a\n', true],
  ['a*b+c', 'x: 5 b\n', true],
  ['weight in Σίγμα', 'x: 5 ΣΊΓΜΑ\n', true],
  ['lengths ending in ς', 'x: 5 abc\n', false],
  ['١٢ GB', 'x: ١٢ GB\n', false],
  ['no digit here', 'plain words here\n', false],
  ['the 16 GB rule itself', 'nothing\n', true],
  ['', '16 GB\n', false],
  ['the price is 5 dollars', '', true],
  ['each price is in KELVIN', 'T: 3 KELVIN\n', true],
];

test('namesUnit: the ported function with no RegExp gives the tag\'s verdict on every case of the table', () => {
  for (const [rule, inputs] of table) {
    const want = tagNamesUnit(String(rule), String(inputs));
    assert.equal(portNamesUnit(String(rule), String(inputs)), want, `rule ${JSON.stringify(rule)} inputs ${JSON.stringify(inputs)} (the tag says ${want})`);
  }
});

test('namesUnit: the table\'s own expectations hold for the tag\'s version (the table can fail)', () => {
  for (const [rule, inputs, expect] of table) {
    if (typeof expect !== 'boolean') continue;
    // the unicode / edge cases the table marks are the tag's own verdicts: a wrong expectation here is a wrong table, not a wrong port
    assert.equal(tagNamesUnit(String(rule), String(inputs)), expect, `table row ${JSON.stringify(rule)} / ${JSON.stringify(inputs)}`);
  }
});

test('namesUnit: a rule whose line is missing or has no rule text is no unit', () => {
  const o = { jobLines: [{ n: 1, text: 'x', rules: ['16 GB'] }], lineNums: [1], texts: { p: '16 GB' } };
  assert.equal(shapeLookPrompt({ ...o, left: [{ line: 9, rules: [1] }] }).includes(QUANTITY_TEXT), false);
  assert.equal(shapeLookPrompt({ ...o, left: [{ line: 1, rules: [5] }] }).includes(QUANTITY_TEXT), false);
});

test('src/shapelook.js builds no RegExp (M1 item 6)', () => {
  assert.equal(/new RegExp\(/.test(readFileSync(new URL('../src/shapelook.js', import.meta.url), 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')), false);
});
