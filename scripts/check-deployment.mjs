import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const target = new URL(process.argv[2]);
const local = ['localhost', '127.0.0.1'].includes(target.hostname);
assert.equal(target.href, target.origin + '/', 'Pass an origin without credentials, query or path');
assert.ok(local || target.protocol === 'https:', 'Hosted releases require HTTPS');
const live = process.argv[3] === '--live';
const index = live ? await (await get('/', /^text\/html/i)).text() : await readFile('dist/index.html', 'utf8');
const entry = index.match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
const style = index.match(/href="(\/assets\/index-[\w-]+\.css)"/)?.[1];
assert.ok(entry && style, 'Missing entry bundle or stylesheet');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

async function get(path, mime) {
  const response = await fetch(new URL(path, target), {
    redirect: 'manual', signal: AbortSignal.timeout(15000), cache: 'no-store',
  });
  assert.equal(response.status, 200, path + ' must be accessible without a login wall or redirect');
  assert.match(response.headers.get('content-type') ?? '', mime, path + ' returned the wrong content type');
  return response;
}

for (const path of ['/', '/auth', '/pricing', '/news', '/projects', '/collaborate/join']) {
  const response = await get(path, /^text\/html/i);
  const html = await response.text();
  assert.ok(html.includes('id="root"') && html.includes(entry) && html.includes(style)
    && html.includes('<title>The Night Club'), path + ' is not the expected application build');
  assert.doesNotMatch(html, /created by lovable|lovable-badge|access to this portal/i);
  if (!local) {
    assert.ok(html.includes('content="' + target.origin + '/social.png"'), 'Rebuild with VITE_SITE_URL matching the target');
    assert.match(response.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  }
}
for (const [path, mime] of [[entry, /javascript/i], [style, /^text\/css/i], ['/social.png', /^image\/png/i]]) {
  const response = await get(path, mime);
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.ok(bytes.length, path + ' is empty');
  if (live) continue;
  assert.equal(digest(bytes), digest(await readFile('dist' + path)),
    path + ' differs from the release artifact');
}
console.log('Verified six entry routes, JS, CSS and social preview at ' + target.origin);
