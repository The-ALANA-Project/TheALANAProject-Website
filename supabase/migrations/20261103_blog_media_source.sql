-- Lets the Paragraph importer skip images it already copied to Pinata.
alter table public.blog_media add column if not exists source_url text;
create unique index if not exists blog_media_source_url_idx
  on public.blog_media (source_url) where source_url is not null;
