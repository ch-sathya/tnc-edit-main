-- Run only as the migration owner with pg_cron enabled.
select cron.schedule(
 'tnc-expire-github-sessions','17 * * * *',
 $job$
 delete from public.github_workspace_sessions where expires_at<=now();
 delete from public.github_workspace_limits where window_start<now()-interval '1 day';
 $job$
);
