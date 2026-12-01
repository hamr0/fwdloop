// M21 am3 (F289): a non-UTF-8 text input reads with its own letters. Through each real reader P0 listed, a Windows-1252 CSV and .txt (byte 0xE9) read "Café", never
// U+FFFD; a UTF-8 copy reads exactly as `toString('utf8')`. The hash stays on the bytes (test/m21-frozen-bytes.test.js).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync, statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdtempSync } from '../scripts/tmp-track.mjs';
import { readArtifactsMapChecked } from '../src/runner.js';
import { readRunInputs } from '../src/runfile.js';
import { readRunSource } from '../src/cited-source.js';
import { readRunSheets } from '../src/sheetrun.js';
import { readInputFacts } from '../src/input-facts.js';
import { resolvePrimitives } from '../src/primitives.js';
import { loadCatalogue } from '../src/catalogue.js';
import { freezeAndRecord } from './freeze-fixture.mjs';

const CATALOGUE = loadCatalogue().primitives;
const CSV_TEXT = 'item,amount\nCafé beans,12.50\n';
const TXT_TEXT = 'Café opens at nine.\n';
const CSV_1252 = Buffer.concat([Buffer.from('item,amount\nCaf'), Buffer.from([0xe9]), Buffer.from(' beans,12.50\n')]);
const TXT_1252 = Buffer.concat([Buffer.from('Caf'), Buffer.from([0xe9]), Buffer.from(' opens at nine.\n')]);
const CSV_UTF8 = Buffer.from(CSV_TEXT, 'utf8');
const TXT_UTF8 = Buffer.from(TXT_TEXT, 'utf8');

async function world(name, bytes, { sheet = false } = {}) {
  const work = mkdtempSync(path.join(tmpdir(), 'fwd-m21-am3-'));
  const src = path.join(work, name);
  writeFileSync(src, bytes);
  const run = path.join(work, 'run');
  mkdirSync(run);
  const r = await freezeAndRecord(run, [{ id: 'doc', path: src }], sheet ? { tableRoles: ['doc'] } : undefined);
  assert.equal(r.ok, true, JSON.stringify(r));
  const entry = readRunInputs(run).entries.find((e) => e.id === 'doc');
  return { work, run, src, entry };
}

const cases = [
  ['Windows-1252 CSV', 'expenses.csv', CSV_1252, CSV_TEXT],
  ['UTF-8 CSV', 'expenses.csv', CSV_UTF8, CSV_UTF8.toString('utf8')],
  ['Windows-1252 .txt', 'notes.txt', TXT_1252, TXT_TEXT],
  ['UTF-8 .txt', 'notes.txt', TXT_UTF8, TXT_UTF8.toString('utf8')],
];

for (const [label, name, bytes, want] of cases) {
  const isCsv = name.endsWith('.csv');
  test(`${label}: the draft's file facts read the text as ${want.includes('Café') ? '"Café"' : 'is'}`, async () => {
    const w = await world(name, bytes);
    try {
      const f = readInputFacts([{ kind: 'file', role: 'doc', path: w.src }]);
      assert.equal(f.ok, true, JSON.stringify(f.reds));
      const got = isCsv ? f.sheets.doc : f.docs.doc;
      assert.equal(got, want);
      assert.equal(got.includes('�'), false);
    } finally { rmSync(w.work, { recursive: true, force: true }); }
  });

  test(`${label}: the run's step read (readArtifactsMapChecked) reads "Café"`, async () => {
    const w = await world(name, bytes);
    try {
      const r = readArtifactsMapChecked(w.run, ['doc']);
      assert.equal(r.ok, true, JSON.stringify(r));
      const got = isCsv ? r.map.doc.rows[0].cells.A : r.map.doc.text;
      assert.equal(got, isCsv ? 'Café beans' : want);
      assert.equal(JSON.stringify(r.map.doc).includes('�'), false);
    } finally { rmSync(w.work, { recursive: true, force: true }); }
  });

  test(`${label}: the addressCells / read-by-role primitive path`, async () => {
    const w = await world(name, bytes);
    try {
      if (!isCsv) return; // a .txt role is served by the shell read tool: test/m21-am3-shell-decode.test.js (F293)
      const { tools } = resolvePrimitives(CATALOGUE, ['addressCells'], { runDir: w.run, inputs: [{ id: 'doc', frozen: path.join(w.run, 'inputs', path.basename(w.entry.frozen)) }] });
      const r = await tools.addressCells.execute({ role: 'doc' });
      assert.equal(r.rows[0].cells.A, 'Café beans');
    } finally { rmSync(w.work, { recursive: true, force: true }); }
  });

  if (isCsv) {
    test(`${label}: the sheet check's read (readRunSheets) holds "Café"`, async () => {
      const w = await world(name, bytes, { sheet: true });
      try {
        const r = readRunSheets(w.run, [{ table: 'doc' }]);
        assert.equal(r.ok, true, JSON.stringify(r));
        assert.equal(JSON.stringify(r.tables.doc).includes('Café beans'), true);
        assert.equal(JSON.stringify(r.tables.doc).includes('�'), false);
      } finally { rmSync(w.work, { recursive: true, force: true }); }
    });
  } else {
    test(`${label}: the cited text read (readRunSource) reads "Café"`, async () => {
      const w = await world(name, bytes);
      try {
        const r = readRunSource(w.run, 'doc');
        assert.equal(r.ok, true, JSON.stringify(r));
        assert.equal(r.text, want);
        assert.equal(r.text.includes('�'), false);
      } finally { rmSync(w.work, { recursive: true, force: true }); }
    });
  }
}

// guard: a src or bin file decodes an INPUT file's bytes only through `decodeInputBytes` (src/inside.js). Every other `.toString('utf8')` / 'utf8' read below is on a file
// that is not an input (config, JSON and run records, our own writes), and says why.
const ALLOW = {
  'src/inside.js': 'the decoder itself, and readFileInside: the one gateway for our own record files (JSON, jsonl, prose)',
  'src/docx.js': 'a .docx has its own reader (out of scope)',
  'src/signature.js': 'encodes our own canonical text to bytes',
  'src/try-checks.js': 'sizes our own artifact text',
  'src/panel/server.js': 'HTTP bodies and our own page',
  'src/panel/result.js': 'encodes a saved result text for download',
  'src/panel/resume.js': 'our own child log',
  'src/authoring.js': 'the prose file of a job (our signed text, not an input) and our own records',
  'src/flow.js': 'signed flow files',
  'src/config.js': 'config.json', 'src/keysfile.js': 'the keys file', 'src/catalogue.js': 'our own catalogue.json', 'src/version.js': 'package.json',
  'src/liveness.js': '/proc', 'src/monthly.js': 'runs.jsonl', 'src/jsonl-append.js': 'our own jsonl', 'src/learnstore.js': 'our own learnings.json',
  'src/mcp-sources.js': 'MCP config JSON', 'src/pagefetch.js': 'barebrowse package.json',
  'src/panel/author.js': 'a hex id (toString(36))', 'src/panel/authorstart.js': 'a hex id (toString(36))',
};
test('guard: a src/bin file turns an input file\'s bytes into text only through decodeInputBytes', () => {
  const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
  const hits = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.js$|^fwdloop$/.test(n)) {
        const rel = p.slice(root.length + 1);
        if (rel in ALLOW) continue;
        readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (/toString\('utf-?8'|readFileSync\([^)]*'utf-?8'/.test(l) && !l.trim().startsWith('//')) hits.push(`${rel}:${i + 1}`); });
      }
    }
  };
  walk(path.join(root, 'src')); walk(path.join(root, 'bin'));
  assert.deepEqual(hits, []);
});
