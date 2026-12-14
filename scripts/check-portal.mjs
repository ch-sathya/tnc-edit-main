import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { promisify } from 'node:util';

test('a portal access page cannot pass as a release even with HTTP 200', async () => {
  const server = createServer((_req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end('You don’t have access to this portal');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = 'http://127.0.0.1:' + server.address().port;
    await assert.rejects(promisify(execFile)(process.execPath, ['scripts/check-deployment.mjs', url]),
      /not the expected application build/);
  } finally {
    server.close();
  }
});
