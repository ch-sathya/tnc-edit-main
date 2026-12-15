import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const db = new PGlite();
const migration = (name) =>
  readFileSync(
    new URL('../supabase/migrations/' + name, import.meta.url),
    'utf8',
  );
const [owner, member, outsider, group, other, post, comment] = Array.from(
  { length: 7 },
  () => crypto.randomUUID(),
);
const actor = (id) =>
  db.exec(`reset role; set role authenticated; set test.uid='${id}'`);
const deny = (sql) => assert.rejects(db.query(sql), { code: '42501' });
const report = `select report_discussion('${post}',null,'Spam','fixture')`;
const list = (closed) =>
  db
    .query(`select * from discussion_reports('${group}',${closed})`)
    .then((r) => r.rows);
try {
  await db.exec(`
 create role anon; create role authenticated;
 create schema auth;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${owner}'),('${member}'),('${outsider}');
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
 grant usage on schema auth to authenticated,anon;
 create table community_groups(id uuid primary key,is_private boolean);
 create table group_memberships(group_id uuid,user_id uuid,role text default 'member',primary key(group_id,user_id));
 insert into community_groups values ('${group}',true),('${other}',false);
 insert into group_memberships values ('${group}','${owner}','owner'),('${group}','${member}','member');
 alter table group_memberships enable row level security;
 create policy read_members on group_memberships for select using(true);
 create policy self_join on group_memberships for insert with check(user_id=auth.uid());
 create function is_group_member(uuid,uuid) returns boolean language sql stable as $$
 select exists(select from group_memberships where group_id=$1 and user_id=$2)$$;
 create function has_group_role(uuid,uuid,text[]) returns boolean language sql stable as $$
 select exists(select from group_memberships where group_id=$1 and user_id=$2 and role=any($3))$$;
 `);
  await db.exec(
    migration('20260310132511_109826af-7400-4a52-ae8e-441f305ebbe7.sql'),
  );
  await db.exec(
    'grant select,insert,update,delete on all tables in schema public to authenticated',
  );
  await db.exec(migration('20261215070000_community_review.sql'));
  await actor(member);
  await db.query(
    `insert into community_posts(id,group_id,user_id,title) values ('${post}','${group}','${member}','Topic')`,
  );
  await db.query(
    `insert into post_comments(id,post_id,user_id,content) values ('${comment}','${post}','${member}','reply')`,
  );
  await deny('select * from community_reports');
  await deny(`update community_posts set is_locked=true where id='${post}'`);
  await db.query(report);
  await db.query(report);
  await db.query(
    `select report_discussion('${post}','${comment}','Off topic','')`,
  );
  assert.equal((await list(false)).length, 0);
  await actor(outsider);
  await deny(report);
  await deny(
    `insert into group_memberships values ('${group}','${outsider}','member')`,
  );
  await deny(
    `insert into group_memberships values ('${other}','${outsider}','moderator')`,
  );
  await db.query(
    `insert into group_memberships values ('${other}','${outsider}','member')`,
  );
  await actor(owner);
  await actor(outsider);
  const apply = `insert into community_join_requests(group_id,applicant) values ('${group}','${outsider}') returning id`;
  const first = (await db.query(apply)).rows[0].id;
  await assert.rejects(db.query(apply), { code: '23505' });
  await db.query(`delete from community_join_requests where id='${first}'`);
  const pending = (await db.query(apply)).rows[0].id;
  const accept = `select review_join_request('${pending}',true)`;
  await deny(accept);
  await actor(member);
  assert.equal(
    (await db.query('select * from community_join_requests')).rows.length,
    0,
  );
  await actor(owner);
  await db.query(accept);
  await deny(accept);
  assert.equal(
    (
      await db.query(
        `select role from group_memberships where user_id='${outsider}' and group_id='${group}'`,
      )
    ).rows[0].role,
    'member',
  );
  const open = await list(false);
  assert.equal(open.length, 2);
  assert.equal('reporter' in open[0], false);
  const lock = `select resolve_discussion_report('${open[0].report_id}','lock')`;
  await actor(member);
  await deny(lock);
  await actor(owner);
  await db.query(lock);
  await deny(lock);
  await db.query(
    `select resolve_discussion_report('${open[1].report_id}','dismiss')`,
  );
  assert.equal((await list(true)).length, 2);
  await actor(member);
  await deny(
    `insert into post_comments(post_id,user_id,content) values ('${post}','${member}','late reply')`,
  );
  await db.exec('reset role; set role anon');
  await deny(report);
  console.log(
    'Community reporting, membership, access, resolution, replay and locked comments passed',
  );
} finally {
  await db.close();
}
