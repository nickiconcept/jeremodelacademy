import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import apiFetch from '../src/utils/apiFetch.js';

test('read deadline covers headers received but body stalled; retry can succeed', async () => {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (req.url === '/stalled') { res.flushHeaders(); res.write('{'); }
    else res.end('{"ok":true}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await assert.rejects(async () => {
      const response = await apiFetch(`${base}/stalled`, {}, 100);
      assert.equal(response.status, 200);
      await response.json();
    }, error => ['AbortError', 'TimeoutError'].includes(error.name));
    assert.deepEqual(await (await apiFetch(`${base}/ok`)).json(), { ok: true });
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

test('payment writes preserve caller options and are not retried', async () => {
  const original = globalThis.fetch;
  const options = { method: 'POST', body: '{}' };
  let calls = 0;
  globalThis.fetch = async (url, received) => { calls++; assert.equal(received, options); return 'saved'; };
  try {
    assert.equal(await apiFetch('/fees/pay', options), 'saved');
    assert.equal(calls, 1);
  } finally { globalThis.fetch = original; }
});
