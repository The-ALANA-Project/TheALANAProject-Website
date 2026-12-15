-- Stored excerpt and reading time, kept current by a trigger so list pages
-- never need the full article body.
begin;

alter table public.posts add column if not exists excerpt text;
alter table public.posts add column if not exists reading_time_min int not null default 1;

create or replace function public.posts_compute_excerpt()
returns trigger language plpgsql as $$
declare
  plain text;
begin
  plain := regexp_replace(coalesce(new.body_html, ''), '<[^>]+>', ' ', 'g');
  plain := replace(replace(replace(replace(plain, '&nbsp;', ' '), '&amp;', '&'), '&lt;', '<'), '&gt;', '>');
  plain := btrim(regexp_replace(plain, '\s+', ' ', 'g'));
  new.excerpt := case when length(plain) > 320 then left(plain, 320) || '…' else plain end;
  new.reading_time_min := greatest(1, ceil(array_length(string_to_array(plain, ' '), 1) / 200.0)::int);
  return new;
end $$;

drop trigger if exists posts_compute_excerpt on public.posts;
create trigger posts_compute_excerpt
  before insert or update of body_html on public.posts
  for each row execute function public.posts_compute_excerpt();

-- Backfill existing rows (fires the trigger).
update public.posts set body_html = body_html;

commit;
