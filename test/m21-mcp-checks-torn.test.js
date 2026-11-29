// M21 item 11: mcp-checks.jsonl appends through src/jsonl-append.js like every other book: a torn last line (a crash mid-append) does not swallow the next press.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendMcpCheck, newestMcpChecks, mcpChecksFile } from '../src/mcp-checks.js';

test('a torn last line in mcp-checks.jsonl: the next append reads back', () => {
  const home = mkdtempSync(join(tmpdir(), 'm21-mcpc-'));
  try {
    const first = { server: 's', path: '/p', at: '2026-01-01T00:00:00Z', ok: true, tools: [] };
    writeFileSync(mcpChecksFile(home), `${JSON.stringify(first)}\n{"server":"s","path":"/p","at":"2026-01`);
    const second = { server: 's', path: '/p', at: '2026-02-02T00:00:00Z', ok: false, error: 'x' };
    appendMcpCheck(home, second);
    assert.deepEqual(newestMcpChecks(home).get('/p\ts'), second);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
