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
 create role anon; create role authenticated; create role service_role;
 create schema auth;
 create table auth.users(id uuid primary key);
 insert into auth.users values ('${owner}'),('${member}'),('${outsider}');
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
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
  await db.exec("reset role; set test.uid=''; set role anon");
  await deny(report);
  console.log(
    'Community reporting, membership, access, resolution, replay and locked comments passed',
  );
  await db.exec('reset role');
  await db.exec(migration('20261215080000_community_publishing.sql'));
  await actor(member);
  const poll = crypto.randomUUID();
  const insertPoll = (
    choices,
  ) => `insert into community_posts(id,group_id,user_id,title,poll_choices,poll_days)
   values ('${poll}','${group}','${member}','Best tool?',array[${choices}],3)`;
  await assert.rejects(db.query(insertPoll("'Git',' git '")), {
    code: '22023',
  });
  await db.query(insertPoll("'Git','Other'"));
  const vote = (n) => `select vote_poll('${poll}',${n})`;
  const results = async () =>
    (await db.query(`select * from poll_results('${poll}')`)).rows;
  await deny(vote(3));
  await db.query(vote(1));
  await db.query(vote(2));
  assert.deepEqual(
    (await results()).map((r) => [Number(r.votes), r.mine]),
    [
      [0, false],
      [1, true],
    ],
  );
  await deny('select * from poll_ballots');
  await deny(`update community_posts set title='Changed' where id='${poll}'`);
  const schedule = `insert into scheduled_posts(group_id,title,publish_at) values ('${group}','Queued',now()+interval '1 hour')`;
  await db.query(schedule);
  await deny('select publish_due_posts()');
  await db.exec(
    `reset role; delete from group_memberships where user_id='${outsider}' and group_id='${group}'`,
  );
  await actor(outsider);
  await deny(vote(1));
  await deny(schedule);
  assert.equal((await results()).length, 0);
  await actor(owner);
  assert.equal(
    (await db.query('delete from scheduled_posts returning id')).rows.length,
    0,
  );
  assert.equal((await results())[1].mine, false);
  await db.query(
    `update community_posts set is_locked=true where id='${poll}'`,
  );
  await deny(vote(1));
  await db.exec("reset role; set test.uid=''; set role anon");
  assert.equal((await results()).length, 0);
  await deny(vote(2));
  await db.exec('reset role');
  const publish = async () =>
    (await db.query('select publish_due_posts() as count')).rows[0].count;
  assert.equal(await publish(), 0);
  await db.exec(
    "update scheduled_posts set publish_at=now()-interval '1 minute'",
  );
  assert.equal(await publish(), 1);
  assert.equal(await publish(), 0);
  await actor(member);
  await db.query(schedule);
  assert.equal(
    (await db.query('delete from scheduled_posts returning id')).rows.length,
    1,
  );
  await db.query(schedule);
  await db.exec(
    `reset role; delete from group_memberships where user_id='${member}' and group_id='${group}'`,
  );
  assert.equal(
    (await db.query('select * from scheduled_posts')).rows.length,
    0,
  );
  console.log(
    'Poll privacy, vote changes, locks, scheduling, cancellation and revocation passed',
  );
  await db.exec('reset role');
  await db.exec(migration('20261215090000_feed_backups.sql'));
  await actor(member);
  const prefs = JSON.stringify({
    version: 1,
    compact: true,
    personalized: true,
    keywords: [],
    muted: [],
    sources: [],
    interests: [],
  });
  const addCopy = (id) =>
    `insert into feed_backups(user_id,preferences) values('${id}','${prefs}') returning revision`;
  await deny(addCopy(owner));
  const rev = (await db.query(addCopy(member))).rows[0].revision;
  const change = `update feed_backups set preferences='${prefs}' where revision='${rev}' returning revision`;
  await actor(owner);
  assert.equal((await db.query('select * from feed_backups')).rows.length, 0);
  assert.equal((await db.query(change)).rows.length, 0);
  assert.equal(
    (await db.query('delete from feed_backups returning revision')).rows.length,
    0,
  );
  await actor(member);
  assert.notEqual((await db.query(change)).rows[0].revision, rev);
  assert.equal((await db.query(change)).rows.length, 0);
  await assert.rejects(
    db.query(
      `update feed_backups set preferences=preferences||'{"history":[]}'::jsonb`,
    ),
    { code: '23514' },
  );
  await db.exec('reset role; set role anon');
  await deny('select * from feed_backups');
  console.log(
    'Preference backup isolation, history exclusion and stale revisions passed',
  );
  await db.exec(`reset role;
    create table auth.mfa_factors(user_id uuid, status text);
    create function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_build_object('aal',current_setting('test.aal',true))
    $$;
    insert into auth.mfa_factors values ('${member}','verified'),('${owner}','unverified');
  `);
  await db.exec(migration('20261215100000_assurance.sql'));
  const checkAal = 'select check_account_assurance()';
  await actor(owner);
  await db.query(checkAal);
  await actor(member);
  await deny(checkAal);
  await db.exec("set test.aal='aal1'");
  await deny(checkAal);
  await db.exec("set test.aal='aal2'");
  await db.query(checkAal);
  console.log(
    'Assurance gate for pending, missing, first and second factor sessions passed',
  );
} finally {
  await db.close();
}
