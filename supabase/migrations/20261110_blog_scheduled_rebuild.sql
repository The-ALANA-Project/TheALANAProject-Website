-- Rebuild the static blog pages when a scheduled post goes live.
--
-- Before running this:
--   1. In Supabase Dashboard > Database > Extensions, enable pg_cron and pg_net.
--   2. Store the Netlify build hook URL in the Vault (SQL editor):
--        select vault.create_secret('https://api.netlify.com/build_hooks/XXXX', 'netlify_build_hook_url');
--
-- Every 5 minutes the job looks for posts whose scheduled time passed in the last
-- 10 minutes and, if there are any, posts to the build hook once.
begin;

create or replace function public.blog_fire_due_rebuilds()
returns void
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  hook text;
  due int;
begin
  select count(*) into due
  from public.posts
  where status = 'scheduled'
    and deleted_at is null
    and scheduled_for <= now()
    and scheduled_for > now() - interval '10 minutes';
  if due = 0 then return; end if;

  select decrypted_secret into hook
  from vault.decrypted_secrets
  where name = 'netlify_build_hook_url'
  limit 1;
  if hook is null then return; end if;

  perform net.http_post(
    url := hook,
    body := '{"trigger_title":"Blog: scheduled post went live"}'::jsonb
  );
end;
$$;

revoke all on function public.blog_fire_due_rebuilds() from public, anon, authenticated;

select cron.unschedule('blog-scheduled-rebuild')
where exists (select 1 from cron.job where jobname = 'blog-scheduled-rebuild');
select cron.schedule('blog-scheduled-rebuild', '*/5 * * * *', 'select public.blog_fire_due_rebuilds()');

commit;
