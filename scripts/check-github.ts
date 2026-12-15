import assert from 'node:assert/strict';
import {
  workspace,
  Failure,
} from '../supabase/functions/github-workspace/api.ts';
const head = 'a'.repeat(40);
const branch = 'tnc/update';
const base = { repo: '12', head, branch, path: 'src/code.ts' };
const writes: string[] = [];
const mock = globalThis.fetch;
let ref = branch;
let authorized = true;
let rejectPush = false;
try {
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    assert.equal(url.origin, 'https://api.github.com');
    assert.equal(req.headers.get('Authorization'), 'Bearer test');
    const path = url.pathname.replace('/repos/demo/sample', '');
    const json = Response.json;
    if (path === '/user/installations')
      return json({ installations: [{ id: 1 }] });
    if (path === '/user/installations/1/repositories')
      return json({
        repositories: authorized
          ? [
              {
                id: 12,
                full_name: 'demo/sample',
                default_branch: 'main',
                private: true,
              },
            ]
          : [],
      });
    if (path === '/git/ref/heads/' + ref)
      return json({ ref: 'refs/heads/' + ref, object: { sha: head } });
    if (path === '/contents/src/code.ts')
      return json({
        type: 'file',
        size: 5,
        encoding: 'base64',
        content: btoa('hello'),
      });
    if (path === '/git/trees/' + head)
      return json({
        tree: [
          { mode: '100755', path: 'src/code.ts', size: 5 },
          { mode: '120000', path: 'link', size: 5 },
        ],
      });
    if (path === '/git/commits/' + head) return json({ tree: { sha: 'base' } });
    writes.push(path);
    const payload = await req.json();
    if (path === '/git/refs') {
      assert.equal(payload.ref, 'refs/heads/tnc/feature');
      return json({});
    }
    if (path === '/git/trees') {
      assert.equal(payload.tree[0].mode, '100755');
      assert.equal(payload.base_tree, 'base');
      return json({ sha: 'tree' });
    }
    if (path === '/git/commits') {
      assert.deepEqual(payload.parents, [head]);
      return json({ sha: 'new' });
    }
    if (path === '/git/refs/heads/' + branch) {
      assert.equal(req.method, 'PATCH');
      assert.equal(payload.force, false);
      return json({}, { status: rejectPush ? 422 : 200 });
    }
    if (path === '/pulls') {
      assert.equal(payload.base, 'main');
      return json({ html_url: 'https://github.com/demo/sample/pull/1' });
    }
    throw Error('Unexpected request ' + path);
  };
  const run = (action: string, extra: Record<string, string> = {}) =>
    workspace('test', { action, ...base, ...extra });
  const denied = (status: number) => (e: unknown) =>
    e instanceof Failure && e.status === status;
  await assert.rejects(run('read', { repo: '77' }), denied(403));
  await assert.rejects(run('read', { path: '../other' }), denied(400));
  await assert.rejects(run('commit', { head: 'b'.repeat(40) }), denied(409));
  ref = 'main';
  await assert.rejects(
    run('commit', { branch: 'main', text: 'no', message: 'no' }),
    denied(400),
  );
  assert.equal(writes.length, 0);
  ref = branch;
  assert.deepEqual((await run('tree')).files, ['src/code.ts']);
  assert.equal((await run('read')).text, 'hello');
  assert.equal((await run('branch', { name: 'feature' })).name, 'tnc/feature');
  const edit = { text: 'changed', message: 'test' };
  assert.equal((await run('commit', edit)).head, 'new');
  assert.equal(
    (await run('pull', { title: 'Review' })).url,
    'https://github.com/demo/sample/pull/1',
  );
  rejectPush = true;
  await assert.rejects(run('commit', edit), denied(422));
  authorized = false;
  await assert.rejects(run('read'), denied(403));
  console.log(
    'GitHub repository boundaries, branch, text, non-force commits and PR checks passed',
  );
} finally {
  globalThis.fetch = mock;
}
