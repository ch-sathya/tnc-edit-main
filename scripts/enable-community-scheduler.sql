-- Run as the migration owner only after verifying pg_cron and the queue migration.
select cron.schedule(
  'tnc-publish-community-posts',
  '* * * * *',
  'select public.publish_due_posts()'
);
-- To pause the job, run select cron.unschedule('tnc-publish-community-posts');
