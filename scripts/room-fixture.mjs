import { readFileSync } from 'node:fs';
const migration = file => readFileSync(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8');
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const [owner, alice, bob, privateRoom, openRoom] = [1,2,3,4,5].map(id);

export function roomFixture() {
  const original = migration('20250826022212_11f678c9-cb49-435b-a827-6e953f40bb85.sql');
  const invitations = migration('20251221151438_005d61e0-3b4f-46f9-8e6a-f202e4018590.sql');
  const validate = migration('20260103165246_4842f63d-97d2-4601-b9b0-b066fd377825.sql');
  const helper = migration('20250910135253_8cf6c6ac-84f3-4cb2-acc2-6e264e12bab1.sql');
  const wrappers = migration('20260806013253_4c130e6d-0cca-48db-bb3c-309b717149ad.sql');
  const schema = `
    create role anon; create role authenticated; create role service_role;
    create schema app_private; create schema auth;
    grant usage on schema app_private, auth to authenticated;
    create function auth.uid() returns uuid language sql stable
      as $$ select current_setting('test.uid')::uuid $$;
    create table auth.users(id uuid primary key);
    insert into auth.users values ('${owner}'),('${alice}'),('${bob}');
    ${original.match(/CREATE TABLE public.collaboration_rooms [\s\S]*?\);/)[0]}
    ${original.match(/CREATE TABLE public.room_participants [\s\S]*?\);/)[0]}
    ${invitations.match(/CREATE TABLE public.room_invitations [\s\S]*?\);/)[0]}
    ${helper.split('-- Drop')[0].replace('public.is_room_participant_safe','app_private.is_room_participant_safe')}
    ${validate.slice(validate.indexOf('CREATE OR REPLACE FUNCTION public.validate'),validate.indexOf('-- 3.')).replace('public.validate','app_private.validate')}
    alter table public.collaboration_rooms enable row level security;
    alter table public.room_participants enable row level security;
    create policy public_rooms on public.collaboration_rooms for select using (not is_private or created_by=auth.uid());
    grant select on public.collaboration_rooms to authenticated;
    grant select, insert, update on public.room_participants to authenticated;
    insert into public.collaboration_rooms(id, name, created_by, max_participants, is_private)
      values ('${privateRoom}', 'Private', '${owner}', 1, true), ('${openRoom}', 'Public', '${owner}', 1, false);
    insert into public.room_invitations(room_id,created_by,invite_code,expires_at,max_uses) values
      ('${privateRoom}','${owner}','00000001',now()-interval '1 minute',1),
      ('${privateRoom}','${owner}','00000002',null,0),
      ('${privateRoom}','${owner}','00000003',now()+interval '1 hour',1),
      ('${privateRoom}','${owner}','00000004',null,2);
  `;
  const wrapper = wrappers.match(/CREATE FUNCTION public.join_room_with_invite_code[\s\S]*?service_role;/)[0];
  return [schema, migration('20261214090000_room_join.sql'), wrapper];
}
