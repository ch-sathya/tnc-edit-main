-- Personal projects have their own IDs, independent of collaboration rooms.
begin;
create table public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null check (length(name) between 1 and 255),
  path text not null,
  language text not null,
  content text not null default '',
  updated_at timestamptz not null default now(),
  unique(project_id, path)
);
alter table public.project_files enable row level security;
revoke all on public.project_files from public, anon, authenticated;
grant select, insert, update, delete on public.project_files to authenticated;
create policy "Only project owners manage files" on public.project_files
  for all to authenticated
  using (exists (select 1 from public.projects p
    where p.id = project_files.project_id and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.projects p
    where p.id = project_files.project_id and p.user_id = (select auth.uid())));
commit;
