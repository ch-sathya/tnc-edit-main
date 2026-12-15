-- Manual account backup only. No automatic uploads of activity or device history.
create table public.feed_backups(
 user_id uuid primary key references auth.users on delete cascade,
 revision uuid not null default gen_random_uuid(),
 saved_at timestamptz not null default now(),
 preferences jsonb not null check(
   octet_length(preferences::text)<=1048576 and jsonb_typeof(preferences)='object'
   and preferences ?& array['version','compact','personalized','keywords','muted','interests','sources']
   and preferences - array['version','compact','personalized','keywords','muted','interests','sources']='{}'::jsonb
   and preferences->'version'='1'::jsonb
   and jsonb_typeof(preferences->'compact')='boolean'
   and jsonb_typeof(preferences->'personalized')='boolean'
   and jsonb_typeof(preferences->'keywords')='array'
   and jsonb_typeof(preferences->'muted')='array'
   and jsonb_typeof(preferences->'sources')='array'
   and jsonb_typeof(preferences->'interests')='array'
 )
);
alter table public.feed_backups enable row level security;
revoke all on public.feed_backups from public,anon,authenticated;
grant select,delete,insert(user_id,preferences),update(preferences) on public.feed_backups to authenticated;
create policy own_backup on public.feed_backups for all to authenticated
 using (auth.uid()=user_id) with check (auth.uid()=user_id);
create function public.refresh_backup_revision() returns trigger language plpgsql set search_path='' as $$
begin
 new.revision:=gen_random_uuid();
 new.saved_at:=now();
 return new;
end $$;
create trigger backup_revision before update on public.feed_backups for each row execute function public.refresh_backup_revision();
