-- Only the authenticated Edge handler may manage these encrypted sessions.
create table public.github_workspace_sessions (
 user_id uuid primary key references auth.users(id) on delete cascade,
 encrypted text not null,
 expires_at timestamptz not null,
 pending_state uuid unique
);
alter table public.github_workspace_sessions enable row level security;
revoke all on public.github_workspace_sessions from public, anon, authenticated;
grant select,insert,update,delete on public.github_workspace_sessions to service_role;
