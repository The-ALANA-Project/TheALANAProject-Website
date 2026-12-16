import { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import { Search, RefreshCw } from 'lucide-react';
import { Footer } from '../components/Footer';
import { BlogBeamReveal } from '../components/BlogBeamReveal';
import { Seo } from '../components/Seo';
import { BlogSubscribePanel } from '../components/BlogSubscribePanel';
import { SubscribeModal, SUBSCRIBE_SEEN_KEY } from '../components/SubscribeModal';
import { optimizedImageUrl, optimizedImageSrcSet } from '../utils/image';
import {
  fetchAllBlogPosts,
  getCachedBlogPosts,
  getAuthorInitials,
  formatPubDate,
  type BlogPost,
} from '../services/blogService';
import { applyCurations, curationsFromPosts, type BlogCuration } from '../services/blogCurationService';

// ── Author Avatar ──────────────────────────────────────────────────────────
function AuthorAvatar({
  name,
  avatarUrl,
  size = 'sm',
}: {
  name: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim = size === 'lg' ? 'w-10 h-10' : size === 'md' ? 'w-9 h-9' : 'w-7 h-7';
  const text = size === 'lg' ? 'text-sm' : size === 'md' ? 'text-xs' : 'text-[10px]';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${dim} rounded-full object-cover shrink-0`}
        loading="lazy"
        decoding="async"
      />
    );
  }
  return (
    <div
      className={`${dim} ${text} rounded-full bg-accent text-accent-foreground flex items-center justify-center font-mono font-semibold shrink-0`}
    >
      {getAuthorInitials(name)}
    </div>
  );
}

const READ_NOW =
  'inline-flex h-10 items-center justify-center rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] border border-accent bg-accent px-5 font-sans text-sm font-medium text-accent-foreground shadow-lg';

// ── Article card ───────────────────────────────────────────────────────────
function BlogCard({ post }: { post: BlogPost }) {
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-[8px] border border-foreground transition-shadow duration-300 hover:ring-2 hover:ring-accent hover:shadow-lg hover:shadow-accent/60">
      {post.imageUrl ? (
        <div className="w-full shrink-0 overflow-hidden border-b border-foreground bg-foreground/5">
          <img
            src={optimizedImageUrl(post.imageUrl, 640)}
            srcSet={optimizedImageSrcSet(post.imageUrl, [400, 640, 960])}
            sizes="(min-width: 1024px) 340px, (min-width: 640px) 50vw, 100vw"
            alt=""
            width={post.imageWidth ?? undefined}
            height={post.imageHeight ?? undefined}
            className="block h-auto w-full"
            loading="lazy"
            decoding="async"
          />
        </div>
      ) : (
        <div className="aspect-[16/10] w-full border-b border-foreground bg-foreground/5" />
      )}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          {post.categories[0] && <span className="truncate">{post.categories[0]}</span>}
          {post.categories[0] && <span aria-hidden>·</span>}
          <span className="shrink-0">{post.readingTimeMin} min read</span>
        </div>
        <h4 className="line-clamp-2 leading-snug">
          {/* The whole card is the link, so it works with keyboard, middle click and search engines. */}
          <Link to={`/blog/${post.slug}`} className="after:absolute after:inset-0 focus:outline-none">{post.title}</Link>
        </h4>
        {post.excerpt && (
          <p className="line-clamp-3 font-sans text-sm leading-relaxed text-muted-foreground">{post.excerpt}</p>
        )}
        <span className={`${READ_NOW} mt-auto self-start`} aria-hidden="true">Read Now</span>
        <div className="flex items-center gap-2.5 border-t border-foreground/15 pt-3.5">
          <AuthorAvatar name={post.author} avatarUrl={post.authorAvatarUrl} />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{post.author}</span>
          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{formatPubDate(post.pubDate)}</span>
        </div>
      </div>
    </article>
  );
}

// ── Hero text (below the image) ────────────────────────────────────────────
function HeroText({ post }: { post: BlogPost }) {
  return (
    <div className="group relative grid gap-6 md:grid-cols-[1.15fr_1fr] md:gap-12">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground">
          <span className="rounded-[4px] border border-accent bg-accent px-2 py-0.5 uppercase tracking-widest text-accent-foreground">Featured</span>
          {post.categories[0] && <span className="uppercase tracking-widest">{post.categories[0]}</span>}
          <span>{formatPubDate(post.pubDate)}</span>
          <span aria-hidden>·</span>
          <span>{post.readingTimeMin} min read</span>
        </div>
        <h2 className="font-sans text-3xl font-medium leading-tight md:text-4xl">
          <Link to={`/blog/${post.slug}`} className="after:absolute after:inset-0 focus:outline-none">{post.title}</Link>
        </h2>
        {post.subtitle && <p className="font-sans text-lg text-muted-foreground">{post.subtitle}</p>}
      </div>

      <div className="flex flex-col justify-between gap-6">
        {post.excerpt && <p className="line-clamp-4 font-sans text-base leading-relaxed">{post.excerpt}</p>}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AuthorAvatar name={post.author} avatarUrl={post.authorAvatarUrl} size="md" />
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Written by</p>
              <p className="font-mono text-xs font-medium">{post.author}</p>
            </div>
          </div>
          <Link to={`/blog/${post.slug}`} className={`${READ_NOW} relative z-10 shrink-0 hover:bg-foreground hover:text-accent`}>Read Now</Link>
        </div>
      </div>
    </div>
  );
}

// ── Search + topics ────────────────────────────────────────────────────────
function FilterBar({
  searchQuery, onSearch, onRefresh, onSubscribe,
}: {
  searchQuery: string; onSearch: (q: string) => void; onRefresh: () => void; onSubscribe: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex w-full flex-col gap-3 sm:flex-row">
      <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[4px] border border-foreground px-4">
        <Search size={13} className="shrink-0 text-muted-foreground" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search articles, authors and tags…"
          className="min-w-0 flex-1 bg-transparent py-3 font-mono text-xs placeholder:text-muted-foreground focus:outline-none"
        />
        <button type="button" onClick={onRefresh} title="Refresh articles" aria-label="Refresh articles"
          className="shrink-0 text-muted-foreground transition-colors hover:text-foreground">
          <RefreshCw size={13} />
        </button>
      </div>
        <button
          type="button"
          onClick={onSubscribe}
          className="h-[46px] shrink-0 rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] border border-accent bg-accent px-6 font-sans text-sm font-medium text-accent-foreground shadow-lg transition-colors hover:bg-foreground hover:text-accent"
        >
          Subscribe
        </button>
      </div>
    </div>
  );
}

// ── Placeholders while the first load is in flight ─────────────────────────
function BlogSkeleton() {
  return (
    <div role="status" aria-label="Loading articles" className="animate-pulse space-y-10 px-8 pb-20 pt-10 md:px-16 max-w-6xl mx-auto">
      <div className="aspect-[16/7] w-full rounded-[4px] bg-foreground/10" />
      <div className="space-y-3"><div className="h-8 w-2/3 rounded-[4px] bg-foreground/10" /><div className="h-4 w-1/3 rounded-[4px] bg-foreground/10" /></div>
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map(i => <div key={i} className="h-72 rounded-[8px] bg-foreground/10" />)}
      </div>
    </div>
  );
}

// Layers: the featured image first, then the grid a few cards at a time as the reader scrolls.
const BATCH = 6;
// An intentional pause so the sign-up popup does not interrupt a first read.
const SUBSCRIBE_DELAY_MS = 60_000;

// ── Page ──────────────────────────────────────────────────────────────────
export function BlogPage() {
  const cached = useMemo(() => getCachedBlogPosts(), []);
  const [posts, setPosts] = useState<BlogPost[]>(cached ?? []);
  const [curations, setCurations] = useState<BlogCuration[]>(() => (cached ? curationsFromPosts(cached) : []));
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [subscribeOpen, setSubscribeOpen] = useState(false);
  const [visible, setVisible] = useState(BATCH);
  const sentinel = useRef<HTMLDivElement>(null);

  // First-time visitors get the sign-up popup shortly after the page appears.
  useEffect(() => {
    let seen = true;
    try { seen = localStorage.getItem(SUBSCRIBE_SEEN_KEY) !== null; } catch { /* storage unavailable: do not nag */ }
    if (seen) return;
    const t = setTimeout(() => setSubscribeOpen(true), SUBSCRIBE_DELAY_MS);
    return () => clearTimeout(t);
  }, []);

  function closeSubscribe() {
    setSubscribeOpen(false);
    try { if (!localStorage.getItem(SUBSCRIBE_SEEN_KEY)) localStorage.setItem(SUBSCRIBE_SEEN_KEY, 'dismissed'); } catch { /* ignore */ }
  }

  // Shows whatever we already have right away and refreshes in the background.
  async function load() {
    setError(null);
    try {
      const data = await fetchAllBlogPosts();
      setPosts(data);
      setCurations(curationsFromPosts(data));
    } catch (e) {
      if (!cached) setError(e instanceof Error ? e.message : 'Failed to load articles');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const { sorted: sortedPosts, heroGuid } = useMemo(
    () => applyCurations(posts, curations),
    [posts, curations],
  );

  const featured = heroGuid ? sortedPosts.find(p => p.guid === heroGuid) ?? null : null;
  const rest = useMemo(() => sortedPosts.filter(p => p.guid !== heroGuid), [sortedPosts, heroGuid]);

  const filteredRest = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rest.filter((post) =>
      (!q ||
        post.title.toLowerCase().includes(q) ||
        post.excerpt.toLowerCase().includes(q) ||
        post.author.toLowerCase().includes(q) ||
        post.categories.some(t => t.toLowerCase().includes(q))),
    );
  }, [rest, searchQuery]);

  // New search: start from the first batch again.
  useEffect(() => { setVisible(BATCH); }, [searchQuery]);

  // Reveal the next batch shortly before the reader reaches the end of the list.
  const hasMore = visible < filteredRest.length;
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some(e => e.isIntersecting)) setVisible(v => v + BATCH);
    }, { rootMargin: '400px 0px' });
    io.observe(node);
    return () => io.disconnect();
  }, [hasMore, visible]);

  const showHeroImage = !!featured && !!featured.imageUrl;
  return (
    <>
      <Seo
        title="Blog"
        description="Articles, insights, and updates from The ALANA Project community."
        path="/blog"
      />

      {loading && <BlogSkeleton />}

      {!loading && error && (
        <div className="min-h-[calc(100vh-160px)] w-full px-8 pb-20 pt-20 md:px-16 max-w-6xl mx-auto">
          <div className="border border-foreground/30 rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] p-10 text-center">
            <p className="font-mono text-sm text-muted-foreground mb-4">{error}</p>
            <button
              onClick={() => void load()}
              className="font-mono text-xs px-4 py-2 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-foreground hover:text-background transition-colors"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {!loading && !error && (
        <BlogBeamReveal>
          {showHeroImage && (
            <div className="px-8 md:px-16 max-w-6xl mx-auto pt-10">
              <Link to={`/blog/${featured!.slug}`} tabIndex={-1} aria-hidden className="block overflow-hidden rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] border border-foreground">
                <img
                  src={optimizedImageUrl(featured!.imageUrl, 1200)}
                  srcSet={optimizedImageSrcSet(featured!.imageUrl, [640, 960, 1200, 1600])}
                  sizes="(min-width: 1152px) 1024px, 100vw"
                  alt=""
                  width={featured!.imageWidth ?? undefined}
                  height={featured!.imageHeight ?? undefined}
                  className="block h-auto w-full object-cover"
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                />
              </Link>
            </div>
          )}

          <div className={`min-h-[calc(100vh-160px)] w-full px-8 md:px-16 max-w-6xl mx-auto pb-20 ${showHeroImage ? 'pt-10' : 'pt-20'}`}>
            {posts.length > 0 ? (
              <div className="space-y-12">
                {featured && <HeroText post={featured} />}

                {rest.length > 0 && <div className="h-px bg-foreground" style={{ width: '100vw', marginLeft: 'calc(50% - 50vw)' }} />}

                {rest.length > 0 && (
                  <section className="space-y-8" aria-label="All articles">
                    <div className="flex items-baseline justify-between gap-4">
                      <h3 className="font-sans text-xl font-medium">Latest articles</h3>
                      <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                        {filteredRest.length} {filteredRest.length === 1 ? 'article' : 'articles'}
                      </span>
                    </div>

                    <FilterBar
                      searchQuery={searchQuery}
                      onSearch={setSearchQuery}
                      onRefresh={() => void load()}
                      onSubscribe={() => setSubscribeOpen(true)}
                    />

                    {filteredRest.length > 0 ? (
                      <>
                        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                          {filteredRest.slice(0, visible).map((post) => <BlogCard key={post.guid} post={post} />)}
                        </div>
                        {hasMore && <div ref={sentinel} className="h-px" aria-hidden="true" />}
                      </>
                    ) : (
                      <p className="font-mono text-sm text-muted-foreground py-10">No articles match your search.</p>
                    )}
                  </section>
                )}
              </div>
            ) : (
              <p className="font-mono text-sm text-muted-foreground text-center py-20">No articles found.</p>
            )}
          </div>
          <BlogSubscribePanel />
        </BlogBeamReveal>
      )}

      <SubscribeModal open={subscribeOpen} onClose={closeSubscribe} />
      <Footer />
    </>
  );
}
