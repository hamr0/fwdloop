// Tests for src/signature.js — M1 piece: the hash pinning `prose.txt` +
// `declaration.json` (docs/wiki/the-module-ladder.md, "M1 — scope, exit,
// negative — SIGNED", scope item 4, negative iii). Written red-first against
// a stub src/signature.js that returns `{ ok: false, reds: ['stub: not
// implemented'] }` from every function and `[]` from SIGNATURE_FIELDS — so
// the first run below fails on real assertions (result.ok !== true, or the
// covered-field-set mismatch), never on "Cannot find module".
//
// src/ and test/ must not import from poc/ at runtime (CLAUDE.md: "borrow,
// never import" — complete separation between poc/ and src/). The fixtures
// under test/fixtures/ are copies, not references, of the poc/m0 originals.

import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  signFlow, verifyFlow, canonicalBytes, computeFlowHash, SIGNATURE_FIELDS,
} from '../src/signature.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const fixture = (name) => readFileSync(path.join(HERE, 'fixtures', name), 'utf8');

const proseText = fixture('job2.signed.txt');
const declarationText = fixture('job2.declaration.json');

const SIGNED_BY = 'hamr';
const SIGNED_AT = '2026-09-21T12:00:00Z';

function baseSignature() {
  const result = signFlow({ proseText, declarationText, signedBy: SIGNED_BY, signedAt: SIGNED_AT });
  assert.equal(result.ok, true, result.ok ? '' : result.reds.join('\n'));
  return result.signature;
}

// ---------------------------------------------------------------------------
// canonicalBytes
// ---------------------------------------------------------------------------

describe('canonicalBytes', () => {
  test('prose.txt: CRLF normalised to LF, nothing else changed', () => {
    const lf = 'line one\nline two\n';
    const crlf = 'line one\r\nline two\r\n';
    const a = canonicalBytes('prose.txt', lf);
    const b = canonicalBytes('prose.txt', crlf);
    assert.equal(a.ok, true);
    assert.equal(b.ok, true);
    assert.deepEqual(a.bytes, b.bytes);
    assert.equal(a.bytes.toString('utf8'), lf);
  });

  test('prose.txt: never trims and never Unicode-normalises', () => {
    const withTrailingSpace = 'line one \n';
    const a = canonicalBytes('prose.txt', 'line one\n');
    const b = canonicalBytes('prose.txt', withTrailingSpace);
    assert.equal(a.ok, true);
    assert.equal(b.ok, true);
    assert.notDeepEqual(a.bytes, b.bytes);
  });

  test('declaration.json: key order and indentation do not change the bytes', () => {
    const a = canonicalBytes('declaration.json', '{"b":1,"a":2}');
    const b = canonicalBytes('declaration.json', '{\n  "a": 2,\n  "b": 1\n}');
    assert.equal(a.ok, true);
    assert.equal(b.ok, true);
    assert.deepEqual(a.bytes, b.bytes);
  });

  test('declaration.json: array order DOES change the bytes', () => {
    const a = canonicalBytes('declaration.json', '{"steps":[1,2]}');
    const b = canonicalBytes('declaration.json', '{"steps":[2,1]}');
    assert.equal(a.ok, true);
    assert.equal(b.ok, true);
    assert.notDeepEqual(a.bytes, b.bytes);
  });

  test('declaration.json: unparseable JSON is a red, never a throw', () => {
    assert.doesNotThrow(() => canonicalBytes('declaration.json', '{not json'));
    const result = canonicalBytes('declaration.json', '{not json');
    assert.equal(result.ok, false);
    assert.equal(result.red, 'The job\'s plan is not valid JSON.');
  });
});

// ---------------------------------------------------------------------------
// signFlow / verifyFlow round trip on the real fixtures
// ---------------------------------------------------------------------------

describe('round trip on real fixtures', () => {
  test('signFlow succeeds and shapes the signature', () => {
    const result = signFlow({ proseText, declarationText, signedBy: SIGNED_BY, signedAt: SIGNED_AT });
    assert.equal(result.ok, true, result.ok ? '' : result.reds.join('\n'));
    assert.equal(result.signature.version, 2);
    assert.equal(result.signature.algorithm, 'sha256');
    assert.match(result.signature.files['prose.txt'], /^[0-9a-f]{64}$/);
    assert.match(result.signature.files['declaration.json'], /^[0-9a-f]{64}$/);
    assert.match(result.signature.flow, /^[0-9a-f]{64}$/);
    assert.equal(result.signature.signedBy, SIGNED_BY);
    assert.equal(result.signature.signedAt, SIGNED_AT);
  });

  test('verifyFlow against its own fresh signature is green (PROOF: base case)', () => {
    const signature = baseSignature();
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.deepEqual(result, { ok: true });
  });

  test('signature and its contents are deep-frozen', () => {
    const signature = baseSignature();
    assert.throws(() => { signature.version = 99; }, TypeError);
    assert.throws(() => { signature.files['prose.txt'] = 'x'; }, TypeError);
  });

  test('signFlow reds on missing signedBy', () => {
    const result = signFlow({ proseText, declarationText, signedBy: '', signedAt: SIGNED_AT });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s signature has no signer.'));
  });

  test('signFlow reds on non-ISO-8601 signedAt', () => {
    const result = signFlow({ proseText, declarationText, signedBy: SIGNED_BY, signedAt: 'yesterday' });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s signature has no valid signing time (an ISO-8601 date and time).'));
  });

  test('signFlow reds (never throws) on unparseable declarationText', () => {
    assert.doesNotThrow(() => signFlow({ proseText, declarationText: '{bad', signedBy: SIGNED_BY, signedAt: SIGNED_AT }));
    const result = signFlow({ proseText, declarationText: '{bad', signedBy: SIGNED_BY, signedAt: SIGNED_AT });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s plan is not valid JSON.'));
  });

  test('signFlow is pure: same inputs produce the same signature, called twice', () => {
    const a = signFlow({ proseText, declarationText, signedBy: SIGNED_BY, signedAt: SIGNED_AT });
    const b = signFlow({ proseText, declarationText, signedBy: SIGNED_BY, signedAt: SIGNED_AT });
    assert.deepEqual(a, b);
  });
});

// ---------------------------------------------------------------------------
// Negative iii — ONE-BYTE EDIT tests
// ---------------------------------------------------------------------------

describe('one-byte edit (negative iii)', () => {
  test('one changed character in prose.txt reds naming prose.txt only', () => {
    const signature = baseSignature();
    const editedProse = `X${proseText.slice(1)}`;
    const result = verifyFlow({ proseText: editedProse, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job text does not match what was signed.'));
    assert.ok(!result.reds.some((r) => r === 'The job\'s plan does not match what was signed.'));
  });

  test('one changed value in declaration.json reds naming declaration.json only', () => {
    const signature = baseSignature();
    const parsed = JSON.parse(declarationText);
    parsed.skills = ['coreX'];
    const editedDeclaration = JSON.stringify(parsed);
    const result = verifyFlow({ proseText, declarationText: editedDeclaration, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s plan does not match what was signed.'));
    assert.ok(!result.reds.some((r) => r === 'The job text does not match what was signed.'));
  });

  test('CRLF prose verifies green against an LF-signed signature', () => {
    const signature = baseSignature();
    const crlfProse = proseText.replace(/\n/g, '\r\n');
    const result = verifyFlow({ proseText: crlfProse, declarationText, signature });
    assert.deepEqual(result, { ok: true });
  });

  test('re-indented / key-reordered declaration verifies green', () => {
    const signature = baseSignature();
    const parsed = JSON.parse(declarationText);
    const reordered = {};
    for (const key of Object.keys(parsed).sort().reverse()) reordered[key] = parsed[key];
    const reformatted = JSON.stringify(reordered, null, 4);
    const result = verifyFlow({ proseText, declarationText: reformatted, signature });
    assert.deepEqual(result, { ok: true });
  });

  test('a reordered steps ARRAY is red (order is meaning)', () => {
    const signature = baseSignature();
    const parsed = JSON.parse(declarationText);
    assert.ok(Array.isArray(parsed.steps) && parsed.steps.length > 1, 'fixture must have a multi-element steps array');
    parsed.steps = [...parsed.steps].reverse();
    const result = verifyFlow({ proseText, declarationText: JSON.stringify(parsed), signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s plan does not match what was signed.'));
  });

  test('a trailing space added to a prose line is red (we do not trim)', () => {
    const signature = baseSignature();
    const lines = proseText.split('\n');
    lines[0] = `${lines[0]} `;
    const result = verifyFlow({ proseText: lines.join('\n'), declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job text does not match what was signed.'));
  });
});

// ---------------------------------------------------------------------------
// THE HOLE (found in piece 5, ruled by hamr): signedBy/signedAt are checked
// for shape but are in no hash, so hand-editing them in signature.json after
// signing must be caught. RED-FIRST against the current code (flow is only
// hashHex(files['prose.txt'] + files['declaration.json'])), which does not
// pin signedBy/signedAt at all.
// ---------------------------------------------------------------------------

describe('the hole: signedBy/signedAt are pinned into `flow` (WHO/WHEN, not just WHAT)', () => {
  test('editing signedBy on disk after signing reds, naming signature.json', () => {
    const signature = { ...baseSignature(), signedBy: 'someone-else' };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s signature was changed after signing (it does not match its signer, its time and the checksums of the files).'), result.reds.join('\n'));
  });

  test('editing signedAt (to another valid ISO date) after signing reds, naming signature.json', () => {
    const signature = { ...baseSignature(), signedAt: '2099-01-01T00:00:00Z' };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s signature was changed after signing (it does not match its signer, its time and the checksums of the files).'), result.reds.join('\n'));
  });

  test('two different (signedBy, signedAt) pairs never collide to the same flow bytes (JSON-array encoding, not a bare-join)', () => {
    // Classic delimiter-join ambiguity: with a bare "a" + sep + "b" join, the
    // pair ("a", "b|c") and ("a|b", "c") produce the identical joined string
    // "a|b|c" for any single-character separator that can appear in a name.
    // computeFlowHash must be the one function both signFlow and verifyFlow
    // call, and it must not be reachable this way. Exercise it directly
    // (bypassing signFlow's own ISO-8601 shape check on signedAt) so the
    // encoding property is proved independent of that separate validation.
    const proseHash = '1'.repeat(64);
    const declHash = '2'.repeat(64);
    const a = computeFlowHash(proseHash, declHash, 'a', 'b|c');
    const b = computeFlowHash(proseHash, declHash, 'a|b', 'c');
    assert.notEqual(a, b);
    // And the encoding is still deterministic / pure for identical inputs.
    assert.equal(a, computeFlowHash(proseHash, declHash, 'a', 'b|c'));
  });
});

// ---------------------------------------------------------------------------
// Structural reds: non-object signature, unknown version/algorithm,
// missing/extra files entries, malformed hex
// ---------------------------------------------------------------------------

describe('structural reds', () => {
  for (const bad of [null, undefined, 'a string', 42, [], true]) {
    test(`verifyFlow reds on a non-object signature (${JSON.stringify(bad)})`, () => {
      const result = verifyFlow({ proseText, declarationText, signature: bad });
      assert.equal(result.ok, false);
      assert.ok(result.reds.length > 0);
    });
  }

  test('unknown version is a red naming "version"', () => {
    const signature = { ...baseSignature(), version: 3 };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r.startsWith('The job\'s signature has an unknown version')));
  });

  test('a version-1 signature is refused, not silently accepted under the old rule', () => {
    // Never shipped on main (git log main -- src/signature.js is empty), but
    // refuse it by name anyway rather than accept it quietly.
    const signature = { ...baseSignature(), version: 1 };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r.startsWith('The job\'s signature has an unknown version')));
  });

  test('unknown algorithm is a red naming "algorithm"', () => {
    const signature = { ...baseSignature(), algorithm: 'md5' };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r.startsWith('The job\'s signature has an unknown checksum kind')));
  });

  test('a missing files entry is a red naming it', () => {
    const base = baseSignature();
    const files = { 'declaration.json': base.files['declaration.json'] };
    const signature = { ...base, files };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s signature does not list the job text.'));
  });

  test('an extra files entry is a red naming the unexpected entry', () => {
    const base = baseSignature();
    const files = { ...base.files, 'extra.txt': '0'.repeat(64) };
    const signature = { ...base, files };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s signature lists unexpected files: extra.txt.'));
  });

  test('malformed hex in a files entry is a red naming it', () => {
    const base = baseSignature();
    const files = { ...base.files, 'prose.txt': 'not-hex' };
    const signature = { ...base, files };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s signature holds a damaged checksum for the job text.'));
  });

  test('a flow hash that does not match the two file hashes reds (hand-edited signature)', () => {
    const base = baseSignature();
    const signature = { ...base, flow: '1'.repeat(64) };
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false);
    assert.ok(result.reds.some((r) => r === 'The job\'s signature was changed after signing (it does not match its signer, its time and the checksums of the files).'));
  });

  test('all reds are collected in one call, never a throw on any bad shape', () => {
    assert.doesNotThrow(() => verifyFlow({ proseText, declarationText, signature: { version: 'x', algorithm: 1, files: null, flow: 1, signedBy: 1, signedAt: 1 } }));
  });
});

// ---------------------------------------------------------------------------
// MUTATION SUITE for signature.json — every field, named red
// ---------------------------------------------------------------------------

const REMOVE = Symbol('remove');

function mutate(field, value) {
  const sig = structuredClone(baseSignature());
  if (field === 'files.prose.txt') {
    if (value === REMOVE) delete sig.files['prose.txt'];
    else sig.files['prose.txt'] = value;
  } else if (field === 'files.declaration.json') {
    if (value === REMOVE) delete sig.files['declaration.json'];
    else sig.files['declaration.json'] = value;
  } else if (value === REMOVE) {
    delete sig[field];
  } else {
    sig[field] = value;
  }
  return sig;
}

/** The red a mutation must give, exactly (M21 am7 item 8 and am8 item 3): the sentence is whole, not a fragment that a file name or a field name would also satisfy.
 *  `kind` is the part of the name before " (" or its first word: removed, retyped or value swapped. A wrong hash that is valid hex gives am7's own sentence. */
function expectedFor(field, name) {
  const how = name.startsWith('removed') ? 'removed' : name.startsWith('retyped') ? 'retyped' : 'swapped';
  if (field === 'version') return { startsWith: 'The job\'s signature has an unknown version (expected 2, got ' };
  if (field === 'algorithm') return { startsWith: 'The job\'s signature has an unknown checksum kind (expected "sha256", got ' };
  if (field === 'files.prose.txt' || field === 'files.declaration.json') {
    const role = field === 'files.prose.txt' ? 'job text' : 'plan';
    if (how === 'removed') return { exactly: `The job's signature does not list the ${role}.` };
    if (how === 'retyped') return { exactly: `The job's signature holds a damaged checksum for the ${role}.` };
    return { exactly: field === 'files.prose.txt' ? 'The job text does not match what was signed.' : 'The job\'s plan does not match what was signed.' };
  }
  if (field === 'flow') {
    return how === 'swapped'
      ? { exactly: 'The job\'s signature was changed after signing (it does not match its signer, its time and the checksums of the files).' }
      : { exactly: 'The job\'s signature holds a damaged overall checksum.' };
  }
  if (field === 'signedBy') return { exactly: 'The job\'s signature has no signer.' };
  return { exactly: 'The job\'s signature has no valid signing time (an ISO-8601 date and time).' };
}

const covered = new Set();

function mutationCase(field, name, value) {
  covered.add(field);
  test(`mutation: ${field} — ${name}`, () => {
    const signature = mutate(field, value);
    const result = verifyFlow({ proseText, declarationText, signature });
    assert.equal(result.ok, false, `expected a red for ${field}/${name}, got green`);
    const want = expectedFor(field, name);
    assert.ok(
      result.reds.some((r) => (want.exactly !== undefined ? r === want.exactly : r.startsWith(want.startsWith))),
      `expected the red "${want.exactly ?? want.startsWith}", got:\n${result.reds.join('\n')}`,
    );
  });
}

describe('mutation suite', () => {
  mutationCase('version', 'removed', REMOVE);
  mutationCase('version', 'retyped number->string', '2');
  mutationCase('version', 'value swapped (old v1)', 1);

  mutationCase('algorithm', 'removed', REMOVE);
  mutationCase('algorithm', 'retyped string->number', 256);
  mutationCase('algorithm', 'value swapped', 'md5');

  mutationCase('files.prose.txt', 'removed', REMOVE);
  mutationCase('files.prose.txt', 'retyped string->number', 12345);
  mutationCase('files.prose.txt', 'value swapped (valid hex, wrong hash)', '0'.repeat(64));

  mutationCase('files.declaration.json', 'removed', REMOVE);
  mutationCase('files.declaration.json', 'retyped string->number', 12345);
  mutationCase('files.declaration.json', 'value swapped (valid hex, wrong hash)', '1'.repeat(64));

  mutationCase('flow', 'removed', REMOVE);
  mutationCase('flow', 'retyped string->number', 999);
  mutationCase('flow', 'value swapped (valid hex, wrong hash)', 'a'.repeat(64));

  mutationCase('signedBy', 'removed', REMOVE);
  mutationCase('signedBy', 'retyped string->number', 42);
  mutationCase('signedBy', 'value swapped (empty string)', '');

  mutationCase('signedAt', 'removed', REMOVE);
  mutationCase('signedAt', 'retyped string->number', 42);
  mutationCase('signedAt', 'value swapped (not ISO-8601)', 'not-a-date');

  test('PROOF — the unmutated base signature verifies green', () => {
    const signature = baseSignature();
    assert.deepEqual(verifyFlow({ proseText, declarationText, signature }), { ok: true });
  });

  test('the suite mutates every field the signature carries (SIGNATURE_FIELDS)', () => {
    assert.deepEqual([...covered].sort(), [...SIGNATURE_FIELDS].sort());
  });
});
