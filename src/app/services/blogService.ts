import { fetchPublicItem, fetchPublicResource } from './guardianApi';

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

export function getAuthorInitials(name: string): string {
  return name.split(' ').map((p) => p[0] ?? '').join('').toUpperCase().slice(0, 2);
}

// ── Public API ─────────────────────────────────────────────────────────────

let cache: BlogPost[] | null = null;
const STORE_KEY = 'alana-blog-posts-v1';

// Posts from earlier in this browser session, so the blog opens instantly while fresh data loads.
export function getCachedBlogPosts(): BlogPost[] | null {
  if (cache) return cache;
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (raw) { cache = JSON.parse(raw) as BlogPost[]; return cache; }
  } catch { /* storage unavailable */ }
  return null;
}

export function getCachedBlogPost(slug: string): BlogPost | null {
  return getCachedBlogPosts()?.find(p => p.slug === slug) ?? null;
}

// Used by both the public index and individual article pages.
export async function fetchBlogPosts(force = false): Promise<BlogPost[]> {
  if (cache && !force) return cache;
  const rows = await fetchPublicResource<FirstPartyRow>('posts');
  cache = withAuthorAvatars(rows.map(mapFirstPartyPost));
  try { sessionStorage.setItem(STORE_KEY, JSON.stringify(cache)); } catch { /* storage full or unavailable */ }
  return cache;
}

// A post saved without an avatar borrows the one other posts by the same author already use.
function withAuthorAvatars(posts: BlogPost[]): BlogPost[] {
  const byAuthor = new Map<string, string>();
  for (const p of posts) if (p.authorAvatarUrl) byAuthor.set(p.author.trim().toLowerCase(), p.authorAvatarUrl);
  return posts.map(p => (p.authorAvatarUrl ? p : { ...p, authorAvatarUrl: byAuthor.get(p.author.trim().toLowerCase()) ?? null }));
}

export async function fetchAllBlogPosts(): Promise<BlogPost[]> {
  return fetchBlogPosts(true);
}

// One article with its body.
export async function fetchBlogPost(slug: string): Promise<BlogPost> {
  const row = await fetchPublicItem<FirstPartyRow>(`posts/${encodeURIComponent(slug)}`);
  const post = mapFirstPartyPost(row);
  if (!post.authorAvatarUrl) {
    const known = (getCachedBlogPosts() ?? []).find(p => p.author === post.author && p.authorAvatarUrl);
    if (known) post.authorAvatarUrl = known.authorAvatarUrl;
  }
  return post;
}

export function formatPubDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return dateStr;
  }
}
