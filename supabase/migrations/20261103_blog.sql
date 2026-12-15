-- First-party blog for The ALANA Project (phase 1).
-- All access goes through the alana-website-guardian Edge Function (service role).
-- No anon or authenticated policies, matching the Guardian security model.

begin;

-- Session roles: 'guardian' (full panel) or 'author' (Specialist/Apprentice drafts only).
alter table public.guardian_sessions
  add column if not exists role text not null default 'guardian';
alter table public.guardian_sessions
  drop constraint if exists guardian_sessions_role_check;
alter table public.guardian_sessions
  add constraint guardian_sessions_role_check check (role in ('guardian', 'author'));

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  subtitle text,
  body_json jsonb,
  body_html text not null default '',
  hero_image_url text,
  hero_image_width int,
  hero_image_height int,
  tags text[] not null default '{}',
  author_name text not null default 'ALANA',
  author_avatar_url text,
  status text not null default 'draft'
    check (status in ('draft', 'in_review', 'scheduled', 'published')),
  published_at timestamptz,
  scheduled_for timestamptz,
  seo_title text,
  seo_description text,
  seo_image_url text,
  is_hero boolean not null default false,
  visible boolean not null default true,
  display_order int,
  paragraph_id text unique,
  created_by text not null,
  updated_by text,
  arweave_tx_id text,
  arweave_version int not null default 0,
  content_hash text,
  arweave_archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists posts_public_idx
  on public.posts (status, published_at desc) where deleted_at is null;
create index if not exists posts_created_by_idx on public.posts (created_by);

-- Only one hero post at a time.
create unique index if not exists posts_single_hero_idx
  on public.posts (is_hero) where is_hero and deleted_at is null;

create or replace function public.posts_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists posts_touch_updated_at on public.posts;
create trigger posts_touch_updated_at
  before update on public.posts
  for each row execute function public.posts_touch_updated_at();

create table if not exists public.blog_media (
  id uuid primary key default gen_random_uuid(),
  cid text not null unique,
  url text not null,
  mime_type text not null,
  bytes bigint not null,
  width int,
  height int,
  uploaded_by text not null,
  post_id uuid references public.posts(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.posts enable row level security;
alter table public.blog_media enable row level security;

revoke all on table public.posts, public.blog_media from anon, authenticated;
grant all on table public.posts, public.blog_media to service_role;

commit;
