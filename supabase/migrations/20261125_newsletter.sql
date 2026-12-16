-- Newsletter: subscribers, issues and a per-recipient send log.
-- RLS on, no anon or authenticated access: everything goes through the Edge Function.
begin;

create table if not exists public.blog_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  name text,
  wallet_address text,
  status text not null default 'pending'
    check (status in ('pending', 'active', 'unsubscribed', 'bounced', 'complained')),
  source text not null default 'website',          -- website, manual, paragraph-import
  consent_at timestamptz,
  confirmed_at timestamptz,
  unsubscribed_at timestamptz,
  confirm_token text unique,
  unsubscribe_token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists blog_subscribers_status_idx on public.blog_subscribers (status);

create table if not exists public.newsletter_issues (
  id uuid primary key default gen_random_uuid(),
  subject text not null default '',
  preheader text,
  header_image_url text,
  title text not null default '',
  subtitle text,
  author_name text,
  published_label text,                              -- date line shown under the title
  body_html text not null default '',
  body_json jsonb,
  post_id uuid references public.posts(id) on delete set null,
  cta_url text,                                      -- "Read on the website" link
  status text not null default 'draft' check (status in ('draft', 'sending', 'sent')),
  recipients_count int not null default 0,
  sent_count int not null default 0,
  failed_count int not null default 0,
  sent_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.newsletter_send_log (
  id bigint generated always as identity primary key,
  issue_id uuid not null references public.newsletter_issues(id) on delete cascade,
  subscriber_id uuid not null references public.blog_subscribers(id) on delete cascade,
  status text not null check (status in ('sent', 'failed')),
  resend_id text,
  error text,
  created_at timestamptz not null default now(),
  unique (issue_id, subscriber_id)
);

alter table public.blog_subscribers enable row level security;
alter table public.newsletter_issues enable row level security;
alter table public.newsletter_send_log enable row level security;
revoke all on table public.blog_subscribers, public.newsletter_issues, public.newsletter_send_log from anon, authenticated;

commit;
