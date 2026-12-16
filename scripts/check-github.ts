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
      return json({
        installations: [
          { id: 1 },
          { id: 2, suspended_at: 'yesterday' },
          { id: 3 },
        ],
      });
    if (path === '/user/installations/3/repositories')
      return json({
        repositories: [{ id: 44, full_name: 'demo/shared', private: true }],
      });
    if (
      path === '/user/installations/1/repositories' &&
      url.searchParams.get('page') === '2'
    )
      return json({
        repositories: [{ id: 45, full_name: 'demo/extra', private: true }],
        total_count: 101,
      });
    if (path === '/branches')
      return json([{ name: 'main', commit: { sha: head } }]);
    if (path === '/issues')
      return json([
        { number: 3, title: 'Example' },
        { number: 4, title: 'Review', pull_request: {} },
      ]);
    if (path === '/actions/runs')
      return json({
        workflow_runs: [{ id: 99, display_title: 'CI', conclusion: 'success' }],
      });
    if (path === '/user/installations/1/repositories')
      return json({
        total_count: 101,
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
  assert.equal((await run('list')).nextCursor, '1:0:2');
  const more = await run('list', { cursor: '1:0:2' });
  assert.equal(more.repos?.[0].id, 45);
  assert.equal(more.nextCursor, '1:2:1');
  assert.equal((await run('list', { cursor: '1:2:1' })).repos?.[0].id, 44);
  assert.equal(
    (await run('issues')).items?.[1].url,
    'https://github.com/demo/sample/pull/4',
  );
  assert.equal((await run('runs')).items?.[0].status, 'success');
  assert.equal((await run('branches', { page: '2' })).branches?.[0].head, head);
  await assert.rejects(run('list', { cursor: 'bad' }), denied(400));
  await assert.rejects(run('runs', { page: '-1' }), denied(400));
  await assert.rejects(run('read', { cursor: '1:2:1' }), denied(403));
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
