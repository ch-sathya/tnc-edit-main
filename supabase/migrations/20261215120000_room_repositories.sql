-- Only invitation metadata is stored. Room membership IDs change after leave/rejoin.
create table public.room_repository_invites(
 membership_id uuid references public.room_participants on delete cascade,
 repository_id bigint check(repository_id>0),
 invited_by uuid not null references auth.users on delete cascade,
 primary key(membership_id,repository_id)
);
alter table public.room_repository_invites enable row level security;
revoke all on public.room_repository_invites from public,anon,authenticated;

create function public.clear_room_repository_invites() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from public.room_repository_invites i using public.room_participants m
 where i.membership_id=m.id and m.room_id=old.id;
 return new;
end $$;
create trigger clear_repository_access after update of created_by,is_private on public.collaboration_rooms
 for each row when(old.created_by is distinct from new.created_by or old.is_private is distinct from new.is_private)
 execute function public.clear_room_repository_invites();

create function public.room_repository_scope(p_actor uuid,p_room uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare creator uuid; membership uuid;
begin
 select r.created_by,m.id into creator,membership from public.collaboration_rooms r
 join public.room_participants m on m.room_id=r.id and m.user_id=p_actor
 where r.id=p_room and r.is_private is true;
 if not found then raise exception 'Private membership required' using errcode='42501'; end if;
 if creator=p_actor then
   return jsonb_build_object('owner',true,'members',coalesce((
     select jsonb_agg(jsonb_build_object(
       'id',m.id,'name',coalesce(p.username,p.display_name,'Member'),
       'invited',coalesce((select jsonb_agg(i.repository_id) from public.room_repository_invites i
         where i.membership_id=m.id and i.invited_by=creator),'[]'::jsonb)))
     from public.room_participants m left join public.profiles p on p.user_id=m.user_id
     where m.room_id=p_room and m.user_id<>creator
   ),'[]'::jsonb));
 end if;
 return jsonb_build_object('owner',false,'allowed',coalesce((
   select jsonb_agg(repository_id) from public.room_repository_invites
   where membership_id=membership and invited_by=creator
 ),'[]'::jsonb));
end $$;

create function public.set_room_repository_invite(p_actor uuid,p_room uuid,p_membership uuid,p_repo bigint,p_grant boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.collaboration_rooms r join public.room_participants m on m.room_id=r.id
 join public.room_participants actor on actor.room_id=r.id and actor.user_id=p_actor
 where r.id=p_room and r.is_private is true and r.created_by=p_actor
 and m.id=p_membership and m.user_id<>p_actor for share of r,m,actor;
 if not found then raise exception 'Room owner and member required' using errcode='42501'; end if;
 if p_grant then
   insert into public.room_repository_invites values (p_membership,p_repo,p_actor) on conflict do nothing;
 else
   delete from public.room_repository_invites where membership_id=p_membership and repository_id=p_repo;
 end if;
end $$;
revoke all on function public.room_repository_scope(uuid,uuid), public.set_room_repository_invite(uuid,uuid,uuid,bigint,boolean) from public,anon,authenticated;
grant execute on function public.room_repository_scope(uuid,uuid), public.set_room_repository_invite(uuid,uuid,uuid,bigint,boolean) to service_role;
