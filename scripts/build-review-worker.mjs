// Package the already-built Vite app for a single-module Worker. No external
// storage, backend credentials, or redirects to the previous host are needed.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, basename } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};

const assets = {};
for (const entry of (await readdir('dist', { recursive: true, withFileTypes: true }))) {
  if (!entry.isFile() || entry.name === '_headers') continue;
  const path = (entry.parentPath + '/' + entry.name).replaceAll('\\', '/');
  const key = path.slice('dist'.length);
  const mime = basename(path) === 'LICENSE' ? types['.txt'] : types[extname(path)];
  if (!mime || !/^\/(assets\/|monaco\/|index\.html$|robots\.txt$|favicon\.svg$|placeholder\.svg$|social\.png$)/.test(key)) {
    throw new Error('Unrecognized public file ' + path);
  }
  const bytes = await readFile(path);
  const tag = createHash('sha256').update(bytes).digest('hex');
  assets[key] = [mime, '"' + tag + '"', gzipSync(bytes, { level: 9 }).toString('base64')];
}
if (!assets['/index.html']) throw new Error('Build the frontend first');
const config = JSON.parse(await readFile('vercel.json', 'utf8'));
const headers = Object.fromEntries(config.headers.find(rule => rule.source === '/(.*)').headers
  .map(({ key, value }) => [key, value]));

function serve(request) {
  const headers = new Headers(securityHeaders);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    headers.set('Allow', 'GET, HEAD');
    return new Response(null, { status: 405, headers });
  }
  const path = new URL(request.url).pathname;
  const asset = files[path] ?? (/^\/(assets|monaco)(\/|$)/.test(path) ? null : files['/index.html']);
  if (!asset) return new Response(null, { status: 404, headers });
  const [mime, tag, encoded] = asset;
  headers.set('Content-Type', mime);
  headers.set('ETag', tag);
  headers.set('Cache-Control', asset === files['/index.html']
    ? 'no-cache' : /^\/(assets|monaco)\//.test(path)
      ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
  if (request.headers.get('If-None-Match') === tag) {
    return new Response(null, { status: 304, headers });
  }
  if (request.method === 'HEAD') return new Response(null, { headers });
  const compressed = Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
  const body = new Response(compressed).body.pipeThrough(new DecompressionStream('gzip'));
  return new Response(body, { headers });
}

const source = 'const securityHeaders = ' + JSON.stringify(headers) +
  ';\nconst files = ' + JSON.stringify(assets) + ';\nexport default { fetch: ' + serve.toString() + ' };\n';
await mkdir('dist-worker/server', { recursive: true });
await writeFile('dist-worker/server/index.js', source);
console.log('Packaged', Object.keys(assets).length, 'public files');
