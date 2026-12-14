-- Preserve the existing PostgREST invoker wrapper and signature.
begin;

-- A direct insert is only for the creator or a public-room member.
-- The invite routine inserts private memberships as its definer.
drop policy if exists "Users can join rooms" on public.room_participants;
create policy "Users can join rooms" on public.room_participants for insert
to authenticated with check (
  user_id = auth.uid() and exists (
    select 1 from public.collaboration_rooms r where r.id = room_id and
      ((r.created_by = auth.uid() and role in ('owner', 'member'))
       or (r.is_private is false and role = 'member'))
  )
);
revoke update on public.room_participants from authenticated;
grant update(role) on public.room_participants to authenticated;

create policy "Members can open joined rooms" on public.collaboration_rooms
for select to authenticated using (app_private.is_room_participant_safe(id, auth.uid()));

-- Public direct joins and invite joins serialize on the same room row.
create or replace function app_private.check_room_capacity()
returns trigger language plpgsql security definer set search_path = pg_catalog as $$
declare capacity integer;
begin
  select max_participants into capacity from public.collaboration_rooms
    where id = new.room_id for update;
  if capacity is not null and
    (select count(*) from public.room_participants where room_id = new.room_id) >= capacity then
    raise exception 'Room is at maximum capacity' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function app_private.check_room_capacity() from public, anon, authenticated;
create trigger check_room_capacity before insert on public.room_participants
for each row execute function app_private.check_room_capacity();

create or replace function app_private.join_room_with_invite_code(invite_code_input text, joining_user_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  target uuid;
  invite public.room_invitations%rowtype;
  validation jsonb;
  actor uuid := auth.uid();
begin
  if actor is null or actor is distinct from joining_user_id then
    return jsonb_build_object('success', false, 'error', 'Sign in required');
  end if;
  select room_id into target from public.room_invitations
    where invite_code = invite_code_input and invite_code_input ~ '^[0-9]{8}$';
  if not found then
    return jsonb_build_object('success', false, 'error', 'Invalid invite code');
  end if;
  perform 1 from public.collaboration_rooms where id = target for update;
  select * into invite from public.room_invitations
    where room_id = target and invite_code = invite_code_input for update;
  if not found then
    return jsonb_build_object('success', false, 'error', 'Invalid invite code');
  end if;
  if exists (select 1 from public.room_participants where room_id = target and user_id = actor) then
    return jsonb_build_object('success', true, 'already_member', true, 'room_id', target);
  end if;
  if invite.expires_at <= clock_timestamp() then
    return jsonb_build_object('success', false, 'error', 'Invite code has expired');
  end if;
  if coalesce(invite.used_count, 0) >= invite.max_uses then
    return jsonb_build_object('success', false, 'error', 'Invite code has reached maximum uses');
  end if;
  validation := app_private.validate_and_use_invite_code(invite_code_input);
  if (validation->>'success')::boolean is not true then return validation; end if;
  insert into public.room_participants(room_id, user_id, role) values (target, actor, 'member');
  update public.room_invitations set used_count = coalesce(used_count, 0) + 1 where id = invite.id;
  return jsonb_build_object('success', true, 'already_member', false, 'room_id', target, 'room', validation->'room');
end;
$$;
revoke all on function app_private.join_room_with_invite_code(text,uuid) from public, anon;
grant execute on function app_private.join_room_with_invite_code(text,uuid) to authenticated;
commit;
