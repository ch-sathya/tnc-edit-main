import assert from 'node:assert/strict';
import { base64, bytes } from '../supabase/functions/github-workspace/api.ts';
const origin = 'https://frontend.invalid';
const uid = crypto.randomUUID();
const env = {
  SUPABASE_URL: 'https://database.invalid',
  SUPABASE_SERVICE_ROLE_KEY: 'fixture-service',
  GITHUB_WORKSPACE_ORIGIN: origin,
  GITHUB_WORKSPACE_KEY: base64(crypto.getRandomValues(new Uint8Array(32))),
  GITHUB_WORKSPACE_CLIENT_ID: 'fixture',
  GITHUB_WORKSPACE_CLIENT_SECRET: 'fixture-secret',
};
for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
let handler: (req: Request) => Promise<Response>;
let session: Record<string, string> | null = null;
let challenge = '';
let exchanges = 0;
const originalServe = Deno.serve,
  originalFetch = globalThis.fetch;
try {
  Object.assign(Deno, {
    serve: (fn: typeof handler) => {
      handler = fn;
    },
  });
  globalThis.fetch = async (input, options) => {
    const req = new Request(input, options);
    const url = new URL(req.url);
    if (url.pathname === '/auth/v1/user') {
      assert.equal(req.headers.get('authorization'), 'Bearer fixture');
      return Response.json({
        id: uid,
        role: 'authenticated',
        user_metadata: {},
        app_metadata: {},
      });
    }
    if (url.pathname === '/rest/v1/github_workspace_sessions') {
      assert.equal(req.headers.get('authorization'), 'Bearer fixture-service');
      if (req.method === 'POST') {
        session = await req.json();
        assert.equal(session?.user_id, uid);
        assert.ok(!session?.encrypted.includes('private-test-token'));
        return new Response(null, { status: 201 });
      }
      assert.equal(url.searchParams.get('user_id'), 'eq.' + uid);
      const state = url.searchParams.get('pending_state');
      const valid =
        session &&
        (state === 'is.null'
          ? session.pending_state === null
          : !state || state === 'eq.' + session.pending_state);
      const selected = valid ? session : null;
      if (req.method === 'DELETE' && valid) session = null;
      return Response.json(
        req.headers.get('accept')?.includes('vnd.pgrst.object')
          ? selected
          : selected
            ? [selected]
            : [],
      );
    }
    if (url.href === 'https://github.com/login/oauth/access_token') {
      const body = await req.json();
      assert.equal(body.redirect_uri, origin + '/github');
      assert.equal(
        base64(
          new Uint8Array(
            await crypto.subtle.digest(
              'SHA-256',
              bytes.encode(body.code_verifier),
            ),
          ),
        )
          .replaceAll('+', '-')
          .replaceAll('/', '_')
          .replace(/=+$/, ''),
        challenge,
      );
      exchanges++;
      return Response.json({
        access_token: 'private-test-token',
        expires_in: 3600,
      });
    }
    if (url.pathname === '/user/installations') {
      assert.equal(
        req.headers.get('authorization'),
        'Bearer private-test-token',
      );
      return Response.json({ installations: [] });
    }
    if (url.pathname === '/applications/fixture/token') {
      assert.equal(req.method, 'DELETE');
      assert.equal((await req.json()).access_token, 'private-test-token');
      return new Response(null, { status: 204 });
    }
    throw new Error('Unexpected request');
  };
  await import('../supabase/functions/github-workspace/index.ts');
  const call = (body: object, source = origin, jwt = 'Bearer fixture') =>
    handler(
      new Request('https://function.invalid/', {
        method: 'POST',
        headers: {
          Origin: source,
          Authorization: jwt,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }),
    );
  assert.equal(
    (await call({ action: 'start' }, 'https://other.invalid')).status,
    403,
  );
  assert.equal((await call({ action: 'start' }, origin, '')).status, 401);
  const start = await call({ action: 'start' });
  assert.equal(start.status, 200);
  const params = new URL((await start.json()).url).searchParams;
  challenge = params.get('code_challenge')!;
  const exchange = {
    action: 'exchange',
    code: 'one',
    state: params.get('state'),
  };
  assert.equal(
    (await call({ ...exchange, state: crypto.randomUUID() })).status,
    401,
  );
  const result = await call(exchange);
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), { connected: true });
  assert.equal((await call(exchange)).status, 401);
  assert.equal(exchanges, 1);
  assert.equal((await call({ action: 'list' })).status, 200);
  assert.equal((await call({ action: 'disconnect' })).status, 200);
  assert.equal((await call({ action: 'list' })).status, 401);
  console.log(
    'Origin, auth, PKCE, one-time state, encrypted session and disconnect passed',
  );
} finally {
  globalThis.fetch = originalFetch;
  Object.assign(Deno, { serve: originalServe });
}
