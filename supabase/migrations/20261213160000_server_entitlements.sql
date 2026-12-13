begin;
-- Free sign-up uses the existing privileged signup trigger. Clients read their
-- own plan and balance. Only trusted services can change them.
revoke insert, update, delete on public.user_subscriptions, public.user_credits,
  public.ai_chat_history from public, anon, authenticated;
grant select, insert, update, delete on public.user_subscriptions, public.user_credits,
  public.ai_chat_history to service_role;

-- One short lease per account. A failed or interrupted provider call spends
-- nothing and expires automatically. Retain the start time to throttle retries.
alter table public.user_credits
  add column ai_request uuid,
  add column ai_started_at timestamptz;

create function public.begin_ai_request(account_id uuid, request_id uuid)
returns text language plpgsql security invoker set search_path = '' as $$
declare balance public.user_credits%rowtype;
begin
  if request_id is null then raise exception 'Missing request ID'; end if;
  select * into balance from public.user_credits where user_id = account_id for update;
  if not found or balance.credits_remaining < 1 then return 'empty'; end if;
  if balance.ai_started_at > now() - interval '5 seconds'
    or (balance.ai_request is not null and balance.ai_started_at > now() - interval '60 seconds')
    then return 'busy'; end if;
  update public.user_credits set ai_request = request_id, ai_started_at = now()
    where user_id = account_id;
  return 'ready';
end $$;

create function public.finish_ai_request(account_id uuid, request_id uuid, chat_id uuid,
  prompt text, reply text, model_name text, token_count integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare remaining integer;
begin
  update public.user_credits set credits_remaining = credits_remaining - 1,
    credits_used = credits_used + 1, ai_request = null, updated_at = now()
    where user_id = account_id and ai_request = request_id and credits_remaining > 0
      and ai_started_at > now() - interval '60 seconds'
    returning credits_remaining into remaining;
  if not found then raise exception 'Inactive request'; end if;
  insert into public.ai_chat_history(user_id, session_id, role, content, model, tokens_used)
    values (account_id, chat_id, 'user', prompt, model_name, 0),
           (account_id, chat_id, 'assistant', reply, model_name, token_count);
  return remaining;
end $$;

revoke execute on function public.begin_ai_request(uuid, uuid),
  public.finish_ai_request(uuid, uuid, uuid, text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.begin_ai_request(uuid, uuid),
  public.finish_ai_request(uuid, uuid, uuid, text, text, text, integer) to service_role;
commit;
