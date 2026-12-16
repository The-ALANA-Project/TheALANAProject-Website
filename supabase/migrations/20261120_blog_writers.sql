-- Writers: one record per author handle, so bylines stay consistent. Posts link to
-- writers by id; the post's author_name and avatar are derived from them on save.
begin;

create table if not exists public.blog_writers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists blog_writers_name_idx on public.blog_writers (lower(name));

alter table public.posts add column if not exists writer_ids uuid[] not null default '{}';

alter table public.blog_writers enable row level security;
revoke all on table public.blog_writers from anon, authenticated;

commit;
