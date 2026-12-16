import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const sql = name => readFileSync(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
const owner = crypto.randomUUID();
const other = crypto.randomUUID();
const first = crypto.randomUUID();
const second = crypto.randomUUID();
const begin = id => db.query('select begin_ai_request($1, $2) as status', [owner, id]).then(r => r.rows[0].status);
const finish = (id, reply) => db.query(
  "select finish_ai_request($1, $2, $3, 'test', $4, 'test', 10) as balance",
  [owner, id, crypto.randomUUID(), reply],
);
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${owner}'), ('${other}');
    create table public.user_subscriptions(user_id uuid primary key);
    create table public.profiles(user_id uuid primary key, is_public boolean);
    alter table public.profiles enable row level security;
    insert into profiles values ('${owner}', false), ('${other}', true);
    create function auth.uid() returns uuid language sql stable as
      $$ select current_setting('test.uid', true)::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant select on public.profiles to anon, authenticated;
  `);

  await db.exec(sql('20261215060000_github_workspace.sql'));
  await db.exec(sql('20261215110000_workspace_limits.sql'));
  const consume = id => db.query('select consume_workspace_request($1,2) as allowed',[id]).then(r=>r.rows[0].allowed);
  await db.exec('set role service_role');
  assert.equal(await consume(owner),true);
  assert.equal(await consume(owner),true);
  assert.equal(await consume(owner),false);
  assert.equal(await consume(other),true);
  await db.exec("update github_workspace_limits set window_start=now()-interval '2 minutes'");
  assert.equal(await consume(owner),true);
  console.log('GitHub workspace limit, member isolation and reset passed');
  await db.exec(`set role service_role;
    insert into github_workspace_sessions values ('${owner}', 'encrypted fixture', now(), null);`);
  for (const role of ['anon', 'authenticated']) {
    await db.exec('reset role; set role ' + role);
    await assert.rejects(consume(owner),{code:'42501'});
    await assert.rejects(db.query('select * from github_workspace_limits'),{code:'42501'});
    await assert.rejects(db.query('select * from github_workspace_sessions'), { code: '42501' });
    await assert.rejects(db.query('delete from github_workspace_sessions'), { code: '42501' });
  }
  await db.exec('reset role');
  await db.exec(sql('20260716141137_b411dbd4-db56-4753-b1c4-a9fd2508264b.sql'));
  const original = sql('20260301155259_99607419-04eb-498d-8d01-091007d2b268.sql');
  await db.exec(original.slice(original.indexOf('CREATE TABLE public.user_credits'), original.indexOf('ALTER TABLE public.plan_tiers')));
  await db.exec(`
    grant insert, update on user_credits, ai_chat_history, user_subscriptions to authenticated;
    insert into user_credits(user_id, credits_remaining) values ('${owner}', 1);
  `);
  await db.exec(sql('20261213160000_server_entitlements.sql'));
  await db.exec('set role anon');
  assert.deepEqual((await db.query('select user_id from profiles')).rows, [{ user_id: other }]);
  await assert.rejects(begin(first), { code: '42501' });
  await db.exec(`set role authenticated; set test.uid = '${owner}'`);
  assert.equal((await db.query('select * from profiles')).rows.length, 2);
  for (const operation of [
    begin, id => finish(id, 'test'),
    () => db.exec('update user_credits set credits_remaining = 2'),
    () => db.exec('insert into user_subscriptions default values'),
    () => db.exec('insert into ai_chat_history default values'),
  ]) await assert.rejects(operation(first), { code: '42501' });

  await db.exec('set role service_role');
  assert.equal(await begin(first), 'ready');
  assert.equal(await begin(second), 'busy');
  await assert.rejects(finish(second, 'wrong request'), /Inactive request/);
  await assert.rejects(finish(first, null), { code: '23502' });
  assert.equal((await db.query('select credits_remaining from user_credits')).rows[0].credits_remaining, 1);
  assert.equal((await db.query('select * from ai_chat_history')).rows.length, 0);
  await db.exec("update user_credits set ai_started_at = now() - interval '61 seconds'");
  assert.equal(await begin(second), 'ready');
  await assert.rejects(finish(first, 'late'), /Inactive request/);
  assert.equal((await finish(second, 'success')).rows[0].balance, 0);
  await assert.rejects(finish(second, 'duplicate'), /Inactive request/);
  assert.equal(await begin(first), 'empty');
  assert.equal((await db.query('select credits_used from user_credits')).rows[0].credits_used, 1);
  assert.equal((await db.query('select * from ai_chat_history')).rows.length, 2);
  console.log('Profile visibility, entitlement grants, overlapping requests, rollback, expiry and replay checks passed.');
} finally {
  await db.close();
}
