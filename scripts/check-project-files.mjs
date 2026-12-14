// Disposable, in-memory PostgreSQL. No Supabase credentials or network calls.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const migration = new URL('../supabase/migrations/20261213150000_project_files.sql', import.meta.url);
const alice = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
const bob = 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
const project = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';

try {
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create function auth.uid() returns uuid language sql stable
      as $$ select current_setting('test.uid')::uuid $$;
    grant usage on schema auth to authenticated;
    create table public.projects(id uuid primary key, user_id uuid);
    grant select on public.projects to authenticated;
    insert into public.projects values ('${project}', '${alice}'), ('${other}', '${bob}');
  `);
  await db.exec(readFileSync(migration, 'utf8'));
  await db.exec('set role anon');
  await assert.rejects(db.query('select * from project_files'), { code: '42501' });

  await db.exec(`set role authenticated; set test.uid = '${alice}'`);
  const insert = id => db.query(
    "insert into project_files (project_id,name,path,language) values ($1,'index.js','/index.js','javascript')",
    [id],
  );
  await insert(project);
  await assert.rejects(insert(project), { code: '23505' });
  await db.exec("update project_files set content = 'saved'");
  await assert.rejects(db.query('update project_files set project_id = $1', [other]), { code: '42501' });

  await db.exec(`set test.uid = '${bob}'`);
  assert.equal((await db.query('select * from project_files')).rows.length, 0);
  await assert.rejects(insert(project), { code: '42501' });
  await db.exec("update project_files set content = 'changed'; delete from project_files");
  await insert(other);
  await db.exec(`set test.uid = '${alice}'`);
  assert.deepEqual((await db.query('select content from project_files')).rows, [{ content: 'saved' }]);

  await db.exec('reset role');
  await db.query('delete from projects where id = $1', [project]);
  assert.deepEqual((await db.query('select project_id from project_files')).rows, [{ project_id: other }]);
  console.log('Project file migration, ownership, uniqueness and cascade checks passed.');

  // Two room editors read the same version. Exercise the real timestamp
  // trigger and preserve PostgreSQL precision by returning the value as text.
  const readMigration = name => readFileSync(new URL('../supabase/migrations/' + name, import.meta.url), 'utf8');
  const schema = readMigration('20251220071759_13435967-530b-412d-9563-e61704d89841.sql');
  const initial = readMigration('20250826022212_11f678c9-cb49-435b-a827-6e953f40bb85.sql');
  await db.exec('create table public.collaboration_rooms(id uuid primary key)');
  await db.exec(initial.match(/CREATE OR REPLACE FUNCTION public\.update_updated_at_column\(\)[\s\S]*?LANGUAGE plpgsql;/)[0]);
  await db.exec(schema.match(/CREATE TABLE public\.collaboration_files [\s\S]*?\);/)[0]);
  await db.exec(schema.match(/CREATE TRIGGER update_collaboration_files_updated_at[\s\S]*?;/)[0]);
  await db.query('insert into collaboration_rooms values ($1)', [project]);
  const inserted = await db.query(
    "insert into collaboration_files (room_id, name, path, content, created_by) values ($1, 'test', '/test', 'base', $2) returning id, updated_at::text",
    [project, alice],
  );
  const original = inserted.rows[0];
  const write = (text, version) => db.query(
    'update collaboration_files set content=$1 where id=$2 and room_id=$3 and updated_at=$4 returning updated_at::text',
    [text, original.id, project, version],
  );
  const saved = await write('first', original.updated_at);
  assert.equal(saved.rows.length, 1);
  assert.notEqual(saved.rows[0].updated_at, original.updated_at);
  assert.equal((await write('stale', original.updated_at)).rows.length, 0);
  assert.equal((await db.query('select content from collaboration_files')).rows[0].content, 'first');
  assert.equal((await write('merged', saved.rows[0].updated_at)).rows.length, 1);
  console.log('Room snapshot timestamp and stale write rejection passed.');
} finally {
  await db.close();
}
