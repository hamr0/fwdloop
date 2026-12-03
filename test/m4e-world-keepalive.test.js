// A panel that a headless chromium polls (the page polls every 2 s over one keep-alive connection) must close in teardown even when the
// close lands mid-request. node's `server.close()` ends only idle connections, so a closing panel waited on a browser that a LATER
// after-hook kills: the file hung for good (m4d-am28, m17-am9a-jobbox under suite load). A handle the helper remembers closes its
// connections first. The stub below is shaped like createPanelServer's handle: { port, server, close }.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { reapChildren } from './m4e-world.mjs';
import { remember } from '../scripts/panel-fixtures/panel-auth.mjs';

// the same shape as the real page: one keep-alive agent, a request in flight almost always, a short answer delay
async function panelWithPoller() {
  const server = http.createServer((req, res) => { setTimeout(() => res.end('x'), 5 + Math.random() * 20); });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const port = server.address().port;
  const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
  let stop = false;
  (async () => {
    while (!stop) {
      await new Promise((r) => {
        const q = http.get({ port, host: '127.0.0.1', agent }, (rs) => { rs.resume(); rs.on('end', r); rs.on('error', r); });
        q.on('error', r);
      });
      await new Promise((r) => { setTimeout(r, 10); });
    }
  })();
  const handle = remember({ port, server, close: () => new Promise((res) => { server.close(() => res(undefined)); }) });
  return { handle, stopPoller: () => { stop = true; agent.destroy(); server.closeAllConnections(); } };
}

// One round hangs about 6 times in 10 on the old helper (measured: 25 of 40); 8 rounds leave under 0.1 % that the old helper passes.
test('reapChildren finishes for a panel with a polling keep-alive client, every time', async () => {
  for (let round = 0; round < 8; round += 1) {
    const { handle, stopPoller } = await panelWithPoller();
    await new Promise((r) => { setTimeout(r, 50 + Math.random() * 30); });
    const finished = await Promise.race([reapChildren([], [handle]).then(() => true), new Promise((r) => { setTimeout(() => r(false), 1500); })]);
    stopPoller();
    assert.equal(finished, true, `round ${round}: closing the panel never finished (a keep-alive connection held it open)`);
  }
});
