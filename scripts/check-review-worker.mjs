import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import worker from '../dist-worker/server/index.js';

function request(path, init) {
  const response = worker.fetch(new Request('https://review.invalid' + path, init));
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  return response;
}

for (const entry of await readdir('dist', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || entry.name === '_headers') continue;
  const file = (entry.parentPath + '/' + entry.name).replaceAll('\\', '/');
  const path = file.slice('dist'.length);
  const response = request(path);
  assert.equal(response.status, 200);
  assert.ok(Buffer.from(await response.arrayBuffer()).equals(await readFile(file)), path);
  if (path.endsWith('.js')) assert.match(response.headers.get('content-type'), /javascript/);
  const tag = response.headers.get('etag');
  assert.ok(tag);
  assert.equal(request(path, { headers: { 'If-None-Match': tag } }).status, 304);
}
const html = await readFile('dist/index.html', 'utf8');
for (const path of ['/', '/auth', '/pricing', '/projects', '/collaborate/join?code=00000000', '/news/story']) {
  const response = request(path);
  assert.equal(await response.text(), html);
  assert.equal(response.headers.get('cache-control'), 'no-cache');
  assert.equal(request(path, { method: 'HEAD' }).body, null);
}
assert.equal(request('/assets/missing.js').status, 404);
assert.equal(request('/monaco/missing.js').status, 404);
assert.equal(request('/', { method: 'POST' }).status, 405);
console.log('Worker assets, deep links, cache validation and response headers passed');
