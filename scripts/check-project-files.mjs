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
} finally {
  await db.close();
}
