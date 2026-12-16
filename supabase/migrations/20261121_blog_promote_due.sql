-- Scheduled posts become "published" when their time passes, and the Netlify
-- rebuild fires once. Replaces the function from 20261110_blog_scheduled_rebuild.sql
-- (the cron job keeps calling it every 5 minutes). Safe to run more than once.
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
  with promoted as (
    update public.posts
       set status = 'published', scheduled_for = null
     where status = 'scheduled'
       and deleted_at is null
       and scheduled_for <= now()
    returning id
  )
  select count(*) into due from promoted;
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

commit;
