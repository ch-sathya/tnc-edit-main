-- Ballots are private. The public results function exposes counts and only the caller's choice.
alter table public.community_posts add column poll_choices text[], add column poll_days integer,
 add column poll_ends timestamptz;

create function public.validate_poll() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
   if (new.poll_choices,new.poll_days,new.poll_ends) is distinct from (old.poll_choices,old.poll_days,old.poll_ends)
      or (old.poll_choices is not null and (new.title,new.id) is distinct from (old.title,old.id))
   then raise exception 'Poll is immutable' using errcode='42501'; end if;
   return new;
 end if;
 new.poll_ends:=null;
 if new.poll_choices is null and new.poll_days is null then return new; end if;
 if new.poll_choices is null or new.poll_days is null or new.poll_days not in (1,3,7)
    or array_ndims(new.poll_choices)<>1 or array_lower(new.poll_choices,1)<>1
    or cardinality(new.poll_choices) not between 2 and 6
    or exists(select from unnest(new.poll_choices) c where c is null or length(c)>80 or c !~ '[^[:space:]]')
    or (select count(distinct lower(regexp_replace(btrim(c),'[[:space:]]+',' ','g'))) from unnest(new.poll_choices) c)<>cardinality(new.poll_choices)
 then raise exception 'Invalid poll' using errcode='22023'; end if;
 new.poll_ends:=now()+make_interval(days=>new.poll_days);
 return new;
end $$;
create trigger validate_poll before insert or update on public.community_posts
 for each row execute function public.validate_poll();

create table public.poll_ballots(
 post_id uuid references public.community_posts on delete cascade,
 voter uuid references auth.users on delete cascade,
 choice integer not null check(choice between 1 and 6),
 primary key(post_id,voter)
);
alter table public.poll_ballots enable row level security;
revoke all on public.poll_ballots from public,anon,authenticated;

create function public.poll_results(p_post uuid)
returns table(option_number integer,votes bigint,mine boolean,closed boolean)
language sql stable security definer set search_path='' as $$
 select n,count(b.voter),coalesce(bool_or(b.voter=auth.uid()),false),p.is_locked or now()>=p.poll_ends
 from public.community_posts p join public.community_groups g on g.id=p.group_id
 cross join lateral generate_subscripts(p.poll_choices,1) n
 left join public.poll_ballots b on b.post_id=p.id and b.choice=n
 where p.id=p_post and (g.is_private is false or exists(select from public.group_memberships m
 where m.group_id=p.group_id and m.user_id=auth.uid()))
 group by n,p.id order by n
$$;
create function public.vote_poll(p_post uuid,p_choice integer) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.community_posts p join public.group_memberships m on m.group_id=p.group_id
 where p.id=p_post and m.user_id=auth.uid() and not p.is_locked
 and p.poll_ends>clock_timestamp() and p_choice between 1 and cardinality(p.poll_choices)
 for share of p,m;
 if not found then raise exception 'Voting unavailable' using errcode='42501'; end if;
 insert into public.poll_ballots values(p_post,auth.uid(),p_choice)
 on conflict(post_id,voter) do update set choice=excluded.choice;
end $$;
revoke all on function public.vote_poll(uuid,integer),public.poll_results(uuid) from public,anon,authenticated;
grant execute on function public.poll_results(uuid) to anon,authenticated;
grant execute on function public.vote_poll(uuid,integer) to authenticated;

-- A separate queue keeps unpublished text out of every existing feed and realtime stream.
create table public.scheduled_posts(
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
 foreign key(group_id,user_id) references public.group_memberships(group_id,user_id) on delete cascade,
 title text not null check(length(title)<=300 and title ~ '[^[:space:]]'),
 content text check(length(content)<=40000),
 flair_id uuid references public.post_flairs on delete set null,
 publish_at timestamptz not null
);
create index scheduled_due on public.scheduled_posts(publish_at);
alter table public.scheduled_posts enable row level security;
revoke all on public.scheduled_posts from public,anon,authenticated;
grant select,delete,insert(group_id,title,content,flair_id,publish_at) on public.scheduled_posts to authenticated;
create policy own_schedule on public.scheduled_posts for select using(user_id=auth.uid());
create policy cancel_schedule on public.scheduled_posts for delete using(user_id=auth.uid());
create policy add_schedule on public.scheduled_posts for insert with check(
 user_id=auth.uid() and isfinite(publish_at) and publish_at>now() and publish_at<=now()+interval '90 days'
 and exists(select from public.group_memberships m where m.user_id=auth.uid() and m.group_id=scheduled_posts.group_id)
 and (flair_id is null or exists(select from public.post_flairs f where f.id=scheduled_posts.flair_id and f.group_id=scheduled_posts.group_id))
);

-- Invoked only by the database scheduler as its owner. A failed transaction retains the queue.
create function public.publish_due_posts() returns integer language plpgsql set search_path='' as $$
declare published integer;
begin
 with due as (
   select s.id from public.scheduled_posts s join public.group_memberships m
   on m.group_id=s.group_id and m.user_id=s.user_id where s.publish_at<=now()
   order by s.publish_at limit 100 for update of s skip locked for share of m skip locked
 ), ready as (
   delete from public.scheduled_posts s using due where s.id=due.id returning s.*
 )
 insert into public.community_posts(group_id,user_id,title,content,flair_id)
 select r.group_id,r.user_id,r.title,r.content,f.id from ready r
 left join public.post_flairs f on f.id=r.flair_id and f.group_id=r.group_id;
 get diagnostics published=row_count;
 return published;
end $$;
revoke all on function public.publish_due_posts() from public,anon,authenticated;
