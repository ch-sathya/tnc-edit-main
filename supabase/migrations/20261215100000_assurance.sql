-- Require a fresh second factor for enrolled accounts on authenticated REST requests.
-- This function must be registered as the PostgREST pre-request hook separately.
create function public.check_account_assurance() returns void
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is not null and (auth.jwt()->>'aal') is distinct from 'aal2'
 and exists(select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified') then
   raise exception 'Verification required' using errcode='42501';
 end if;
end $$;
revoke all on function public.check_account_assurance() from public;
grant execute on function public.check_account_assurance() to anon,authenticated,service_role;
