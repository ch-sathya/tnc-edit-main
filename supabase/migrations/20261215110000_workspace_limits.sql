-- Fixed window per member. Only the verified workspace handler may consume.
create table public.github_workspace_limits(
 user_id uuid primary key references auth.users on delete cascade,
 window_start timestamptz not null,
 used integer not null check(used>0)
);
alter table public.github_workspace_limits enable row level security;
revoke all on public.github_workspace_limits from public,anon,authenticated;
grant select,insert,update,delete on public.github_workspace_limits to service_role;

create function public.consume_workspace_request(p_user uuid,p_limit integer)
returns boolean language plpgsql set search_path='' as $$
declare minute timestamptz:=date_trunc('minute',clock_timestamp());
begin
 if p_limit is null or p_limit not between 1 and 1000 then return false; end if;
 insert into public.github_workspace_limits as q(user_id,window_start,used) values(p_user,minute,1)
 on conflict(user_id) do update set
 used=case when q.window_start<minute then 1 else q.used+1 end,
 window_start=greatest(q.window_start,minute)
 where q.window_start<minute or q.used<p_limit;
 return found;
end $$;
revoke all on function public.consume_workspace_request(uuid,integer) from public,anon,authenticated;
grant execute on function public.consume_workspace_request(uuid,integer) to service_role;
