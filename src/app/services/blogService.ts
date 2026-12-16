import { fetchPublicItem, fetchPublicResource } from './guardianApi';

const PARAGRAPH_RSS = 'https://api.paragraph.com/blogs/rss/@the-alana-project';

// Fetches name→image_url map from community_members table, cached per session.
let memberAvatarCache: Map<string, string> | null = null;
export async function fetchMemberAvatarMap(): Promise<Map<string, string>> {
  if (memberAvatarCache) return memberAvatarCache;
  try {
    const rows = await fetchPublicResource<{ name: string; image_url: string | null }>(
      'member-avatars',
    );
    memberAvatarCache = new Map(
      rows.filter((r) => r.name && r.image_url).map((r) => [r.name.trim().toLowerCase(), r.image_url!]),
    );
    return memberAvatarCache;
  } catch { /* non-critical */ }
  memberAvatarCache = new Map();
  return memberAvatarCache;
}

export async function lookupMemberAvatar(authorName: string): Promise<string | null> {
  const map = await fetchMemberAvatarMap();
  return map.get(authorName.trim().toLowerCase()) ?? null;
}

export interface BlogPost {
  slug: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  imageUrl: string;
  author: string;
  authorAvatarUrl: string | null;
  pubDate: string;
  readingTimeMin: number;
  categories: string[];
  originalUrl: string;
  guid: string;
  // First-party blog only.
  imageWidth?: number | null;
  imageHeight?: number | null;
  isHero?: boolean;
  displayOrder?: number | null;
  subtitle?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoImage?: string | null;
  arweaveTxId?: string | null;
}

// ── Blog source switch ─────────────────────────────────────────────────────
// 'first-party' reads the new posts table and is the live source since the
// cutover. 'paragraph' is the legacy feed, kept as a rollback: set
// DEFAULT_BLOG_SOURCE back to 'paragraph', or open any page with
// ?blog=paragraph to check it in one browser session (?blog=first-party undoes it).
const DEFAULT_BLOG_SOURCE: 'paragraph' | 'first-party' = 'first-party';

export function getBlogSource(): 'paragraph' | 'first-party' {
  try {
    const override = new URLSearchParams(window.location.search).get('blog');
    if (override === 'first-party' || override === 'paragraph') {
      sessionStorage.setItem('alana-blog-source', override);
    }
    const stored = sessionStorage.getItem('alana-blog-source');
    if (stored === 'first-party' || stored === 'paragraph') return stored;
  } catch { /* storage unavailable */ }
  return DEFAULT_BLOG_SOURCE;
}

interface FirstPartyRow {
  id: string;
  paragraph_id: string | null;
  slug: string;
  title: string;
  subtitle: string | null;
  excerpt: string | null;
  reading_time_min: number | null;
  hero_image_url: string | null;
  hero_image_width: number | null;
  hero_image_height: number | null;
  tags: string[] | null;
  author_name: string | null;
  author_avatar_url: string | null;
  published_at: string | null;
  is_hero: boolean;
  display_order: number | null;
  arweave_tx_id: string | null;
  body_html?: string;
  seo_title?: string | null;
  seo_description?: string | null;
  seo_image_url?: string | null;
}

function mapFirstPartyPost(row: FirstPartyRow): BlogPost {
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt || row.subtitle || '',
    contentHtml: row.body_html ?? '',
    imageUrl: row.hero_image_url ?? '',
    author: row.author_name || 'ALANA',
    authorAvatarUrl: row.author_avatar_url,
    pubDate: row.published_at ?? '',
    readingTimeMin: row.reading_time_min ?? 1,
    categories: row.tags ?? [],
    originalUrl: `/blog/${row.slug}`,
    guid: row.paragraph_id ?? row.id,
    imageWidth: row.hero_image_width,
    imageHeight: row.hero_image_height,
    isHero: row.is_hero,
    displayOrder: row.display_order,
    subtitle: row.subtitle,
    seoTitle: row.seo_title ?? null,
    seoDescription: row.seo_description ?? null,
    seoImage: row.seo_image_url ?? null,
    arweaveTxId: row.arweave_tx_id,
  };
}

// Per-session avatar cache so we don't re-fetch on every navigation
const avatarCache = new Map<string, string | null>();

// Exact Paragraph handles for known contributors.
const AUTHOR_HANDLES: Record<string, string> = {
  'Stella Achenbach': 'stellaachenbach',
  'Shellpen Writes':  'shellpensshell',
  'Sogand':           'sgnobahar',
  'Greyscale':        'greyscale',
  'Lutra':            'lutra',
};

export async function resolveAuthorAvatar(name: string): Promise<string | null> {
  if (avatarCache.has(name)) return avatarCache.get(name)!;

  const knownHandle = AUTHOR_HANDLES[name];
  const slugVariants = knownHandle
    ? [knownHandle]
    : [...new Set([
        name.toLowerCase().replace(/[^a-z0-9]/g, ''),
        name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''),
      ])].filter(Boolean);

  for (const slug of slugVariants) {
    try {
      const res = await timedFetch(`https://paragraph.com/api/blogs/@${slug}`, undefined, 3000);
      if (res.ok) {
        const data = await res.json();
        const url: string | null = data?.user?.avatar_url ?? null;
        if (url) { avatarCache.set(name, url); return url; }
      }
    } catch { /* try next */ }
  }

  avatarCache.set(name, null);
  return null;
}

export function getAuthorInitials(name: string): string {
  return name.split(' ').map((p) => p[0] ?? '').join('').toUpperCase().slice(0, 2);
}

function parseAuthorName(raw: string): string {
  const m = raw.match(/\(([^)]+)\)$/);
  return m ? m[1].trim() : raw.trim();
}

function slugFromUrl(url: string): string {
  return url.split('/').filter(Boolean).pop() ?? url;
}

function calcReadingTime(html: string): number {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return Math.max(1, Math.ceil(text.split(' ').filter(Boolean).length / 200));
}

function toExcerpt(raw: string): string {
  const text = raw.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)/g) ?? [];
  const four = sentences.slice(0, 4).join('').trim();
  if (four.length >= 80) return four;
  return text.length > 320 ? text.slice(0, 320) + '…' : text;
}

function sanitizeHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '');
}

function getText(el: Element, tag: string): string {
  return el.getElementsByTagName(tag)[0]?.textContent ?? '';
}

// ── Shared RSS item parser ─────────────────────────────────────────────────

function parseRssItem(item: Element): Omit<BlogPost, 'authorAvatarUrl'> & { authorAvatarUrl: null } {
  const title       = getText(item, 'title');
  const link        = getText(item, 'link');
  const description = getText(item, 'description');
  const author      = getText(item, 'author');
  const pubDate     = getText(item, 'pubDate');
  const guid        = getText(item, 'guid');
  const enclosureUrl = item.querySelector('enclosure')?.getAttribute('url') ?? '';
  const categories  = Array.from(item.querySelectorAll('category'))
    .map((c) => c.textContent ?? '').filter(Boolean);

  const contentEl =
    item.getElementsByTagNameNS('http://purl.org/rss/1.0/modules/content/', 'encoded')[0] ||
    item.getElementsByTagName('content:encoded')[0];
  const contentHtml = sanitizeHtml(contentEl?.textContent ?? '');

  const excerpt = (() => {
    const fromContent = toExcerpt(contentHtml);
    if (fromContent.length >= 80) return fromContent;
    const fromDesc = toExcerpt(description);
    return fromDesc.length > fromContent.length ? fromDesc : fromContent;
  })();

  return {
    slug: slugFromUrl(link),
    title,
    excerpt,
    contentHtml,
    imageUrl: enclosureUrl,
    author: parseAuthorName(author),
    authorAvatarUrl: null,
    pubDate,
    readingTimeMin: calcReadingTime(contentHtml || description),
    categories,
    originalUrl: link,
    guid,
  };
}

async function attachAvatars(posts: BlogPost[]): Promise<BlogPost[]> {
  const uniqueAuthors = [...new Set(posts.map((p) => p.author))];
  const avatarEntries = await Promise.all(
    uniqueAuthors.map(async (name) => [name, await resolveAuthorAvatar(name)] as const),
  );
  const avatarMap = new Map(avatarEntries);
  return posts.map((p) => ({ ...p, authorAvatarUrl: p.authorAvatarUrl ?? avatarMap.get(p.author) ?? null }));
}

// ── Fetch strategies ───────────────────────────────────────────────────────

async function timedFetch(url: string, init?: RequestInit, timeoutMs = 7000): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
}

// Public RSS fallback used when the authenticated server-side feed is unavailable.
async function fetchRssXml(): Promise<string> {
  try {
    const res = await timedFetch(`${PARAGRAPH_RSS}?limit=100`, undefined, 7000);
    if (res.ok) return res.text();
  } catch { /* fall through */ }

  throw new Error('Blog feed unavailable. Please try again in a moment.');
}

// Collect RSS items from an XML string, deduplicating by guid.
function collectRssItems(xml: string, seenGuids: Set<string>): Element[] {
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const fresh: Element[] = [];
  for (const item of Array.from(doc.querySelectorAll('item'))) {
    const guid = getText(item, 'guid');
    if (!seenGuids.has(guid)) { seenGuids.add(guid); fresh.push(item); }
  }
  return fresh;
}

// Fetch all published article URLs from the Paragraph sitemap.
// Returns entries with the canonical URL and lastmod date.
async function fetchSitemapEntries(): Promise<Array<{ url: string; lastmod: string }>> {
  const SITEMAP = 'https://paragraph.com/@the-alana-project/sitemap.xml';
  try {
    const res = await timedFetch(SITEMAP, undefined, 10000);
    if (!res.ok) return [];
    const doc = new DOMParser().parseFromString(await res.text(), 'text/xml');

    return Array.from(doc.querySelectorAll('url')).flatMap((el) => {
      const url     = el.querySelector('loc')?.textContent?.trim() ?? '';
      const lastmod = el.querySelector('lastmod')?.textContent?.trim() ?? '';

      // Only include article URLs: must have a segment after @the-alana-project/
      // and that segment must not contain further slashes (no sub-paths).
      const afterHandle = url.split('@the-alana-project/')[1];
      if (!afterHandle || afterHandle.includes('/') || afterHandle === '') return [];

      return [{ url, lastmod }];
    });
  } catch {
    return [];
  }
}

// ── Public API ─────────────────────────────────────────────────────────────

let cache: BlogPost[] | null = null;
const contentCache = new Map<string, string>();

// Used by both the public index and individual article pages.
export async function fetchBlogPosts(force = false): Promise<BlogPost[]> {
  if (cache && !force) return cache;
  if (getBlogSource() === 'first-party') {
    const rows = await fetchPublicResource<FirstPartyRow>('posts');
    cache = rows.map(mapFirstPartyPost);
    return cache;
  }
  const fromApi = await fetchPostsFromParagraphApi();
  if (fromApi && fromApi.length > 0) {
    cache = fromApi;
    return fromApi;
  }

  const xml = await fetchRssXml();
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const parsed = Array.from(doc.querySelectorAll('item')).map(parseRssItem) as BlogPost[];
  const posts = await attachAvatars(parsed);
  cache = posts;
  return posts;
}

// Map a raw Paragraph API post object to BlogPost.
function mapParagraphPost(p: Record<string, unknown>): BlogPost | null {
  const title = String(p.title ?? '').trim();
  const slug  = String(p.slug ?? '').trim();
  if (!title || !slug) return null;

  const link    = String(p.url ?? p.canonicalUrl ?? `https://paragraph.com/@the-alana-project/${slug}`);
  const desc    = String(p.subtitle ?? p.excerpt ?? p.description ?? '');
  const html    = sanitizeHtml(String(p.content ?? p.contentHtml ?? p.body ?? p.html ?? ''));
  const image   = String(p.imageUrl ?? p.coverImage ?? p.cover_image ?? p.image ?? p.thumbnail ?? '');

  // publishedAt comes as a Unix millisecond timestamp string from the Paragraph API.
  const rawDate = (() => {
    const raw = String(p.publishedAt ?? p.published_at ?? p.createdAt ?? p.created_at ?? '');
    const ms = Number(raw);
    return (!isNaN(ms) && ms > 1e11) ? new Date(ms).toISOString() : raw;
  })();

  // Paragraph API returns `authors` as an array; each entry has name + avatarUrl inline.
  const authors = Array.isArray(p.authors) ? p.authors as Record<string, unknown>[] : [];
  const primaryAuthor = authors[0] ?? {};
  const authorName = String(primaryAuthor.name ?? p.authorName ?? p.author_name ?? '').trim();
  const avatarUrl = String(primaryAuthor.avatarUrl ?? primaryAuthor.avatar_url ?? '') || null;

  const cats = Array.isArray(p.tags) ? (p.tags as unknown[]).map(String).filter(Boolean) : [];

  return {
    slug,
    title,
    excerpt: toExcerpt(html || desc),
    contentHtml: html,
    imageUrl: image,
    author: authorName || 'ALANA',
    authorAvatarUrl: avatarUrl as string | null,
    pubDate: rawDate,
    readingTimeMin: calcReadingTime(html || desc),
    categories: cats,
    originalUrl: link,
    guid: String(p.id ?? link),
  };
}

// Fetch the complete Paragraph feed through the Edge Function so the API key
// never enters the browser bundle.
async function fetchPostsFromParagraphApi(): Promise<BlogPost[] | null> {
  try {
    const page = await fetchPublicResource<Record<string, unknown>>('blog-posts');
    const mapped = page.map(mapParagraphPost).filter((p): p is BlogPost => p !== null);
    if (mapped.length > 0) return attachAvatars(mapped);
  } catch (err) {
    console.error('[blogService] secure Paragraph feed unavailable:', err);
  }
  return null;
}

// Paragraph API → RSS fallback.
export async function fetchAllBlogPosts(): Promise<BlogPost[]> {
  return fetchBlogPosts(true);
}

// One article with its body. First-party reads a single row; the legacy
// source finds it in the feed and loads its content separately.
export async function fetchBlogPost(slug: string): Promise<BlogPost> {
  if (getBlogSource() === 'first-party') {
    const row = await fetchPublicItem<FirstPartyRow>(`posts/${encodeURIComponent(slug)}`);
    return mapFirstPartyPost(row);
  }
  const posts = await fetchBlogPosts();
  const found = posts.find((p) => p.slug === slug)
    ?? posts.find((p) => p.slug.toLowerCase() === slug.toLowerCase())
    ?? posts.find((p) => p.originalUrl.endsWith(`/${slug}`));
  if (!found) throw new Error('Article not found');
  return { ...found, contentHtml: found.contentHtml || await fetchBlogPostContent(found.slug) };
}

export async function fetchBlogPostContent(slug: string): Promise<string> {
  const cached = contentCache.get(slug);
  if (cached) return cached;

  const result = await fetchPublicItem<{ contentHtml: string }>(
    `blog-posts/${encodeURIComponent(slug)}`,
  );
  if (!result.contentHtml.trim()) throw new Error('Article content is unavailable');
  contentCache.set(slug, result.contentHtml);
  return result.contentHtml;
}

export function formatPubDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return dateStr;
  }
}
