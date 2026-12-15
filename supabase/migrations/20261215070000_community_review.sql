-- Run only after reviewing existing owner/admin/moderator memberships.
-- Self-service joins may only confer ordinary membership in a public group.
create policy community_safe_join on public.group_memberships as restrictive
for insert to authenticated with check (
  user_id=auth.uid() and role='member' and exists (
    select 1 from public.community_groups g where g.id=group_id and g.is_private is false
  )
);
-- Keep the existing permissions for server-side creator and transfer triggers.
revoke update on public.group_memberships from authenticated, anon, public;
grant update(role) on public.group_memberships to authenticated;

create table public.community_reports (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.community_groups on delete cascade,
 post_id uuid not null references public.community_posts on delete cascade,
 comment_id uuid references public.post_comments on delete cascade,
 reporter uuid references auth.users(id) on delete set null,
 reason text not null check(reason in ('Spam','Harassment','Unsafe content','Off topic','Other')),
 detail text not null check(char_length(detail)<=500),
 submitted_at timestamptz not null default now(),
 decision text check(decision in ('dismiss','lock')),
 reviewer uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz
);
alter table public.community_reports enable row level security;
revoke all on public.community_reports from public, anon, authenticated;
create unique index community_one_open_report on public.community_reports
 (reporter,post_id,coalesce(comment_id,post_id)) where decision is null;
create index community_report_queue on public.community_reports(group_id,submitted_at desc);

create function public.report_discussion(p_post uuid,p_comment uuid,p_reason text,p_detail text)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); grp uuid;
begin
 select p.group_id into grp from public.community_posts p
 join public.community_groups g on g.id=p.group_id
 where p.id=p_post and actor is not null
 and (g.is_private is false or exists(select 1 from public.group_memberships m where m.group_id=g.id and m.user_id=actor))
 and (p_comment is null or exists(select 1 from public.post_comments c where c.id=p_comment and c.post_id=p.id));
 if grp is null then raise exception 'Discussion unavailable' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text, 14));
 if (select count(*) from public.community_reports where reporter=actor and submitted_at>now()-interval '1 hour')>=20
 then raise exception 'Report limit reached'; end if;
 insert into public.community_reports(group_id,post_id,comment_id,reporter,reason,detail)
 values(grp,p_post,p_comment,actor,p_reason,btrim(p_detail)) on conflict do nothing;
end $$;

create function public.discussion_reports(p_group uuid,p_closed boolean)
returns table(report_id uuid,discussion_id uuid,reply_id uuid,headline text,excerpt text,reason text,detail text,submitted_at timestamptz,decision text,reviewed_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.post_id,r.comment_id,p.title,left(coalesce(c.content,p.content,''),300),
 r.reason,r.detail,r.submitted_at,r.decision,r.reviewed_at
 from public.community_reports r
 join public.community_posts p on p.id=r.post_id and p.group_id=r.group_id
 left join public.post_comments c on c.id=r.comment_id and c.post_id=r.post_id
 where r.group_id=p_group and (r.decision is not null)=p_closed
 and exists(select 1 from public.group_memberships m where m.group_id=r.group_id
  and m.user_id=auth.uid() and m.role in ('owner','admin','moderator'))
 order by case when p_closed then r.reviewed_at end desc, r.submitted_at asc, r.id limit 100
$$;

create function public.resolve_discussion_report(p_report uuid,p_decision text)
returns void language plpgsql security definer set search_path='' as $$
declare item public.community_reports; actor uuid:=auth.uid();
begin
 if p_decision is null or p_decision not in ('lock','dismiss') then raise exception 'Invalid decision'; end if;
 select r.* into item from public.community_reports r
 join public.group_memberships m on m.group_id=r.group_id and m.user_id=actor
 where r.id=p_report and r.decision is null and m.role in ('owner','admin','moderator')
 for update of r,m;
 if not found then raise exception 'Report unavailable' using errcode='42501'; end if;
 if p_decision='lock' then
   update public.community_posts set is_locked=true where id=item.post_id and group_id=item.group_id;
   if not found then raise exception 'Post unavailable'; end if;
 end if;
 update public.community_reports set reviewer=actor, reviewed_at=now(), decision=p_decision where id=item.id;
end $$;

revoke execute on function public.report_discussion(uuid,uuid,text,text),public.discussion_reports(uuid,boolean),public.resolve_discussion_report(uuid,text) from public,anon;
grant execute on function public.report_discussion(uuid,uuid,text,text),public.discussion_reports(uuid,boolean),public.resolve_discussion_report(uuid,text) to authenticated;

-- Respect a locked thread even for direct comment inserts.
create policy community_locked_comments on public.post_comments as restrictive for insert to authenticated
 with check(exists(select 1 from public.community_posts p where p.id=post_id and not p.is_locked));
-- Prevent regular authors from changing moderation state or vote counters.
create function public.protect_discussion_state() returns trigger
language plpgsql set search_path='' as $$
begin
 if current_user in ('authenticated','anon') then
   if tg_op='INSERT' then
     new.is_locked:=false; new.is_pinned:=false;
     new.upvotes:=0; new.downvotes:=0; new.comment_count:=0;
   else
     if (new.group_id,new.user_id,new.upvotes,new.downvotes,new.comment_count)
        is distinct from (old.group_id,old.user_id,old.upvotes,old.downvotes,old.comment_count)
     then raise exception 'Protected fields' using errcode='42501'; end if;
     if (new.is_locked,new.is_pinned) is distinct from (old.is_locked,old.is_pinned)
       and not exists(select 1 from public.group_memberships m where m.group_id=old.group_id
         and m.user_id=auth.uid() and m.role in ('owner','admin','moderator'))
     then raise exception 'Moderator required' using errcode='42501'; end if;
   end if;
 end if;
 return new;
end $$;
create trigger protect_discussion_state before insert or update on public.community_posts
 for each row execute function public.protect_discussion_state();

create table public.community_join_requests (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.community_groups on delete cascade,
 applicant uuid not null references auth.users(id) on delete cascade,
 requested_at timestamptz not null default now(),
 unique(group_id,applicant)
);
alter table public.community_join_requests enable row level security;
revoke all on public.community_join_requests from public,anon,authenticated;
grant select,insert(group_id,applicant),delete on public.community_join_requests to authenticated;
create policy request_private_access on public.community_join_requests for insert to authenticated
 with check(applicant=auth.uid() and exists(select 1 from public.community_groups g
 where g.id=group_id and g.is_private is not false)
 and not exists(select 1 from public.group_memberships m
 where m.group_id=community_join_requests.group_id and m.user_id=auth.uid()));
create policy read_private_requests on public.community_join_requests for select to authenticated
 using(applicant=auth.uid() or exists(select 1 from public.group_memberships m
 where m.group_id=community_join_requests.group_id and m.user_id=auth.uid()
 and m.role in ('owner','admin','moderator')));
create policy cancel_private_request on public.community_join_requests for delete to authenticated
 using(applicant=auth.uid());

create function public.review_join_request(p_request uuid,p_approve boolean)
returns void language plpgsql security definer set search_path='' as $$
declare item public.community_join_requests;
begin
 select r.* into item from public.community_join_requests r
 join public.group_memberships m on m.group_id=r.group_id and m.user_id=auth.uid()
 where r.id=p_request and m.role in ('owner','admin','moderator')
 for update of r,m;
 if not found or p_approve is null then raise exception 'Request unavailable' using errcode='42501'; end if;
 if p_approve then
   insert into public.group_memberships(group_id,user_id,role)
   values(item.group_id,item.applicant,'member') on conflict(group_id,user_id) do nothing;
 end if;
 delete from public.community_join_requests where id=item.id;
end $$;
revoke execute on function public.review_join_request(uuid,boolean) from public,anon;
grant execute on function public.review_join_request(uuid,boolean) to authenticated;
