// Exercise the actual request handlers with synthetic identities, no network
// permission, and a stub for the Supabase HTTP API and the model provider.
import assert from 'node:assert/strict';

type Handler = (req: Request) => Promise<Response>;
let current: Handler;
const originalServe = Deno.serve;
const originalFetch = globalThis.fetch;
const user = crypto.randomUUID();
const keys = {
  SUPABASE_URL: 'https://database.invalid',
  SUPABASE_ANON_KEY: 'test-public',
  SUPABASE_SERVICE_ROLE_KEY: 'test-server',
  LOVABLE_API_KEY: 'test-provider',
};
for (const [key, value] of Object.entries(keys)) Deno.env.set(key, value);

let start = 'ready';
let providerStatus = 200;
let calls = 0;
let commits = 0;
let lease: string;
const request = (body: object, auth = true) => new Request('https://test.invalid/', {
  method: 'POST', body: JSON.stringify(body),
  headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer test-user' } : {}) },
});

try {
  Object.assign(Deno, { serve: (handler: Handler) => { current = handler; } });
  async function load(module: Promise<unknown>) {
    await module;
    return current;
  }
  globalThis.fetch = async (input, options) => {
    const req = new Request(input, options);
    const url = new URL(req.url);
    const auth = req.headers.get('authorization');
    if (url.pathname === '/auth/v1/user') {
      assert.equal(auth, 'Bearer test-user');
      return Response.json({ id: user, role: 'authenticated', user_metadata: {}, app_metadata: {} });
    }
    if (url.pathname === '/rest/v1/rpc/delete_user_account_data') {
      assert.equal(auth, 'Bearer test-user');
      assert.equal((await req.json()).target_user_id, user);
      return Response.json({ success: false, error: 'internal details' });
    }
    if (url.hostname === 'ai.gateway.lovable.dev') {
      assert.equal(auth, 'Bearer test-provider');
      calls++;
      return Response.json({ choices: [{ message: { content: 'answer' } }] }, { status: providerStatus });
    }
    assert.equal(auth, 'Bearer test-server');
    const body = await req.json();
    assert.equal(body.account_id, user);
    if (url.pathname.endsWith('/begin_ai_request')) {
      lease = body.request_id;
      return Response.json(start);
    }
    assert.ok(url.pathname.endsWith('/finish_ai_request'));
    assert.equal(body.request_id, lease);
    assert.equal(body.reply, 'answer');
    commits++;
    return Response.json(0);
  };
  const ai = await load(import('../supabase/functions/ai-chat/index.ts'));
  const remove = await load(import('../supabase/functions/delete-account/index.ts'));
  const execute = await load(import('../supabase/functions/execute-code/index.ts'));
  for (const handler of [ai, remove, execute]) {
    assert.equal((await handler(new Request('https://test.invalid/'))).status, 405);
    assert.equal((await handler(request({}, false))).status, 401);
  }
  const deletion = await remove(request({ target_user_id: 'ignored' }));
  assert.equal(deletion.status, 500);
  assert.ok(!(await deletion.text()).includes('internal details'));
  assert.equal((await ai(request({ messages: [] }))).status, 400);
  const chat = () => ai(request({ messages: [{ role: 'user', content: 'hello' }] }));
  start = 'busy';
  assert.equal((await chat()).status, 429);
  start = 'empty';
  assert.equal((await chat()).status, 402);
  assert.equal(calls, 0);
  start = 'ready';
  providerStatus = 502;
  assert.equal((await chat()).status, 502);
  assert.equal(commits, 0);
  providerStatus = 200;
  const success = await chat();
  assert.equal(success.status, 200);
  assert.equal((await success.json()).credits_remaining, 0);
  assert.equal(commits, 1);
  console.log('Edge method, identity, error, quota, provider failure and success checks passed.');
} finally {
  Deno.serve = originalServe;
  globalThis.fetch = originalFetch;
}
