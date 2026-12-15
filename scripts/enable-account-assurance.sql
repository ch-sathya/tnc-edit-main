-- Optional PostgREST guard. Run only on a staged instance after checking the
-- MFA enrollment and recovery flows and deploying the matching Edge handlers.
begin;
do $$
begin
  if exists (
    select 1 from pg_db_role_setting s cross join lateral unnest(s.setconfig) c
    where s.setrole in (0,'authenticator'::regrole)
      and c like 'pgrst.db_pre_request=%'
      and c <> 'pgrst.db_pre_request=public.check_account_assurance'
  ) then
    raise exception 'An existing pre-request hook must be composed with the MFA check';
  end if;
  if to_regprocedure('public.check_account_assurance()') is null then
    raise exception 'Install the account assurance migration first';
  end if;
end $$;
alter role authenticator set pgrst.db_pre_request='public.check_account_assurance';
notify pgrst,'reload config';
commit;
