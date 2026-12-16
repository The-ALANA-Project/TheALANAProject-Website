import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router';
import { Footer } from '../components/Footer';
import { Seo } from '../components/Seo';
import { BlogSubscribePanel } from '../components/BlogSubscribePanel';
import { BlogBeamReveal } from '../components/BlogBeamReveal';
import { ShareBar } from '../components/ShareBar';
import { hydrateArticle } from '../blog/hydrateArticle';
import { optimizedImageUrl, optimizedImageSrcSet } from '../utils/image';

const ARWEAVE_LOGO = 'https://pink-quick-lizard-297.mypinata.cloud/ipfs/bafkreicni23kdxmdh2hgpwvzmo76l3fanlitymwgalzwged43sg4lucfty';
import {
  fetchBlogPost,
  getCachedBlogPost,
  lookupMemberAvatar,
  getAuthorInitials,
  formatPubDate,
  type BlogPost,
} from '../services/blogService';

// ── Helpers ────────────────────────────────────────────────────────────────

function AuthorAvatar({
  name,
  avatarUrl,
  size = 'md',
}: {
  name: string;
  avatarUrl: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims = { sm: 'w-7 h-7 text-[10px]', md: 'w-10 h-10 text-xs', lg: 'w-12 h-12 text-sm' };
  const cls = dims[size];
  if (avatarUrl) {
    return <img src={avatarUrl} alt={name} className={`${cls} rounded-full object-cover shrink-0`} loading="lazy" decoding="async" />;
  }
  return (
    <div className={`${cls} rounded-full bg-accent text-accent-foreground flex items-center justify-center font-mono font-semibold shrink-0`}>
      {getAuthorInitials(name)}
    </div>
  );
}

// ── Article Page ───────────────────────────────────────────────────────────

export function BlogArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  // Start from the list entry when we have it: title and image appear immediately, the body follows.
  const [post, setPost] = useState<BlogPost | null>(() => (slug ? getCachedBlogPost(slug) : null));
  const [loading, setLoading] = useState(!post);
  const [error, setError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Rebuild embeds (video, link previews, collapsible blocks) after the HTML is in the DOM.
  useEffect(() => {
    if (bodyRef.current && post?.contentHtml) hydrateArticle(bodyRef.current);
  }, [post?.contentHtml]);

  useEffect(() => {
    if (!slug) return;
    const preview = getCachedBlogPost(slug);
    setPost(preview);
    setLoading(!preview);
    setError(null);
    fetchBlogPost(slug)
      .then(async (hydratedPost) => {
        setPost(hydratedPost);

        if (!hydratedPost.authorAvatarUrl) {
          const avatarUrl = await lookupMemberAvatar(hydratedPost.author);
          if (avatarUrl) setPost((prev) => prev ? { ...prev, authorAvatarUrl: avatarUrl } : prev);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load article'))
      .finally(() => setLoading(false));
  }, [slug]);

  return (
    <>
      {/* Seo updates as soon as post is loaded — loading state falls back to site defaults */}
      {post && (
        <Seo
          title={post.seoTitle || post.title}
          description={post.seoDescription || post.excerpt}
          image={post.seoImage || post.imageUrl || undefined}
          path={`/blog/${post.slug}`}
          type="article"
          author={post.author}
          publishedTime={post.pubDate}
          jsonLd={[
            {
              '@context': 'https://schema.org',
              '@type': 'Article',
              headline: post.title,
              description: post.seoDescription || post.excerpt,
              image: [post.seoImage || post.imageUrl].filter(Boolean),
              datePublished: post.pubDate,
              author: { '@type': 'Person', name: post.author },
              publisher: { '@type': 'Organization', name: 'The ALANA Project', url: 'https://the-alana-project.xyz' },
              mainEntityOfPage: `https://the-alana-project.xyz/blog/${post.slug}`,
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://the-alana-project.xyz' },
                { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://the-alana-project.xyz/blog' },
                { '@type': 'ListItem', position: 3, name: post.title, item: `https://the-alana-project.xyz/blog/${post.slug}` },
              ],
            },
          ]}
        />
      )}
      <div className="relative min-h-[calc(100vh-160px)] w-full px-8 md:px-16 max-w-6xl mx-auto py-12">
        {loading && (
          <div role="status" aria-label="Loading article" className="animate-pulse space-y-5">
            <div className="h-11 w-36 rounded-[4px] bg-foreground/10" />
            <div className="aspect-[16/7] w-full rounded-[4px] bg-foreground/10" />
            <div className="h-9 w-2/3 rounded-[4px] bg-foreground/10" />
            <div className="h-4 w-1/3 rounded-[4px] bg-foreground/10" />
          </div>
        )}

        {!loading && error && (
          <>
            <button
              onClick={() => navigate('/blog')}
              className="inline-flex items-center justify-center px-6 h-11 font-sans text-sm font-medium bg-accent text-[#262424] backdrop-blur-sm border border-accent shadow-lg rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] transition-all duration-300 hover:bg-[#262424] hover:text-accent hover:border-accent mb-10"
            >
              Back to Blog
            </button>
            <div className="text-center py-20">
              <p className="font-mono text-sm text-muted-foreground mb-4">{error}</p>
            </div>
          </>
        )}

        {!loading && post && (
          <BlogBeamReveal>
            <button
              onClick={() => navigate('/blog')}
              className="inline-flex items-center justify-center px-6 h-11 font-sans text-sm font-medium bg-accent text-[#262424] backdrop-blur-sm border border-accent shadow-lg rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] transition-all duration-300 hover:bg-[#262424] hover:text-accent hover:border-accent mb-10"
            >
              Back to Blog
            </button>

            {/* Hero image — full width, proportional */}
            {post.imageUrl && (
              <div className="overflow-hidden rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] mb-8 border border-foreground">
                <img
                  src={optimizedImageUrl(post.imageUrl, 1200)}
                  srcSet={optimizedImageSrcSet(post.imageUrl, [640, 960, 1200, 1600])}
                  sizes="(min-width: 1152px) 1024px, 100vw"
                  alt={post.title}
                  className="w-full h-auto block"
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  width={post.imageWidth ?? undefined}
                  height={post.imageHeight ?? undefined}
                />
              </div>
            )}

            {/* Categories */}
            {post.categories.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-4">
                {post.categories.slice(0, 5).map((cat) => (
                  <span key={cat} className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                    {cat}
                  </span>
                ))}
              </div>
            )}

            {/* Title */}
            <h1 className="blog-article-title font-sans font-bold leading-tight mb-6 text-left">
              {post.title}
            </h1>

            {/* Author / meta strip */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-4 mb-10 pb-8 border-b border-foreground">
              <AuthorAvatar name={post.author} avatarUrl={post.authorAvatarUrl} size="lg" />
              <div>
                <p className="font-sans font-medium text-sm">{post.author}</p>
                <p className="font-mono text-xs text-muted-foreground">
                  {formatPubDate(post.pubDate)} · {post.readingTimeMin} min read
                  {post.arweaveTxId && (
                    <>
                      {' · '}
                      <a
                        href={`https://arweave.net/${post.arweaveTxId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline hover:text-accent"
                        title="A permanent copy of this article is stored on Arweave"
                      >
                        <img src={optimizedImageUrl(ARWEAVE_LOGO, 28)} alt="" width={14} height={14} className="h-3.5 w-3.5" />
                        Archived on Arweave
                      </a>
                    </>
                  )}
                </p>
              </div>
              <div className="w-full md:ml-auto md:w-auto">
                <ShareBar slug={post.slug} title={post.title} compact />
              </div>
            </div>

            {/* Article body */}
            <style>{`
              .blog-article-title {
                font-size: 28px !important;
                line-height: 1.2 !important;
              }
              .article-body h2 {
                font-size: 24px !important;
                line-height: 1.3 !important;
              }
              .article-body h3 {
                font-size: 20px !important;
                line-height: 1.4 !important;
              }
              .article-body h4 {
                font-size: 18px !important;
                line-height: 1.4 !important;
              }
              @media (min-width: 768px) {
                .blog-article-title {
                  font-size: 36px !important;
                }
                .article-body h2 {
                  font-size: 26px !important;
                }
                .article-body h3 {
                  font-size: 22px !important;
                }
              }
              .article-body p:empty { display: none; }
              .article-body figure,
              .article-body figure *,
              .article-body [class*="bookmark"],
              .article-body [class*="embed"],
              .article-body [class*="card"],
              .article-body [class*="kg-"],
              .article-body > div,
              .article-body > iframe,
              .article-body > blockquote { margin-left: 0 !important; margin-right: auto !important; }
              .article-body * { text-align: left; }
              /* Standalone content images (not inside figure, not in p) */
              .article-body > img,
              .article-body div > img {
                display: block;
                max-width: 100%;
                border: 1px solid var(--foreground);
                border-radius: 8px;
                margin-top: 1.5rem;
                margin-bottom: 1.5rem;
              }
              /* Emoji/inline images inside paragraphs — render at text size, no decoration */
              .article-body p img {
                display: inline;
                height: 1em;
                width: auto;
                vertical-align: -0.125em;
                border: none !important;
                border-radius: 0 !important;
                margin: 0 !important;
              }
              .article-body .article-video {
                aspect-ratio: 16 / 9;
                width: 100%;
                margin: 1.5rem 0;
                overflow: hidden;
                border: 1px solid var(--foreground);
                border-radius: 8px;
              }
              .article-body .article-video iframe { width: 100%; height: 100%; border: 0; }
              .article-body .paragraph-preview-description {
                font-size: 0.875rem;
                color: var(--muted-foreground);
              }
              .article-body .post-embed {
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                overflow: hidden;
                border: 1px solid var(--foreground);
                border-radius: 8px;
                margin: 1.5rem 0;
                color: var(--foreground);
                text-decoration: none;
                transition: border-color 200ms ease;
              }
              .article-body .post-embed:hover { border-color: var(--accent); }
              .article-body .post-embed img { width: 100%; height: auto; aspect-ratio: 2 / 1; object-fit: cover; margin: 0; border: 0; border-radius: 0; }
              .article-body .post-embed-title { padding: 1rem 1.25rem; font-size: 1.125rem; font-weight: 600; line-height: 1.35; }
              .article-body .details { border: 1px solid var(--foreground); border-radius: 8px; margin: 1.5rem 0; }
              .article-body .detailsSummary { cursor: pointer; padding: 0.75rem 1rem; margin: 0; font-weight: 600; }
              .article-body .detailsSummary span:first-child { display: inline-block; transition: transform 200ms ease; }
              .article-body .details.is-open .detailsSummary span:first-child { transform: rotate(180deg); }
              .article-body .detailsContent { display: none; padding: 0 1rem 1rem; }
              .article-body .details.is-open .detailsContent { display: block; }
              .article-body table { width: 100%; border-collapse: collapse; margin: 1.5rem 0; display: block; overflow-x: auto; }
              .article-body th, .article-body td { border: 1px solid var(--foreground); padding: 0.5rem 0.75rem; text-align: left; vertical-align: top; }
              .article-body th { font-weight: 600; background: var(--muted); }
              .article-body ul.task-list { list-style: none; padding-left: 0; }
              .article-body li.task-list-item { display: flex; gap: 0.5rem; align-items: baseline; }
              .article-body .gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.75rem; margin: 1.5rem 0; }
              .article-body figure.img-float-right { float: right; margin-left: 1.5rem; max-width: 45%; }
              .article-body .paragraph-preview-card {
                display: grid;
                grid-template-columns: minmax(0, 1fr);
                width: 100%;
                overflow: hidden;
                border: 1px solid var(--foreground);
                border-radius: 8px;
                margin: 1.5rem 0;
                color: var(--foreground);
                text-decoration: none;
                background: var(--background);
                transition: border-color 200ms ease;
              }
              .article-body .paragraph-preview-card:hover {
                border-color: var(--accent);
              }
              .article-body .paragraph-preview-image {
                display: block;
                width: 100%;
                height: auto;
                aspect-ratio: 2 / 1;
                object-fit: cover;
                border: 0;
                border-radius: 0;
                margin: 0;
              }
              .article-body .paragraph-preview-content {
                display: flex;
                min-width: 0;
                flex-direction: column;
                justify-content: center;
                gap: 0.5rem;
                padding: 1.25rem;
              }
              .article-body .paragraph-preview-kicker,
              .article-body .paragraph-preview-action {
                font-family: var(--font-mono);
                font-size: 0.625rem;
                letter-spacing: 0.08em;
                text-transform: uppercase;
                color: var(--muted-foreground);
              }
              .article-body .paragraph-preview-title {
                font-size: 1.125rem;
                line-height: 1.35;
              }
              @media (min-width: 640px) {
                .article-body .paragraph-preview-card {
                  grid-template-columns: minmax(14rem, 40%) minmax(0, 1fr);
                }
                .article-body .paragraph-preview-image {
                  height: 100%;
                  aspect-ratio: auto;
                }
              }
            `}</style>
            <div
              className="article-body
                font-sans text-base leading-relaxed text-foreground
                [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-8 [&_h2]:mb-3
                [&_h3]:text-base [&_h3]:font-semibold [&_h3]:mt-6 [&_h3]:mb-2
                [&_h4]:text-base [&_h4]:font-semibold [&_h4]:mt-6 [&_h4]:mb-2
                [&_p]:mb-5 [&_p]:leading-relaxed
                [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-5 [&_ul>li]:mb-2
                [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-5 [&_ol>li]:mb-2
                [&_blockquote]:border-l-4 [&_blockquote]:border-accent [&_blockquote]:pl-5 [&_blockquote]:italic [&_blockquote]:text-muted-foreground [&_blockquote]:my-6
                [&_hr]:my-8 [&_hr]:border-foreground
                [&_a]:text-accent [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-foreground
                [&_strong]:font-semibold
                [&_em]:italic
                [&_code]:font-mono [&_code]:text-sm [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded-sm
                [&_pre]:bg-muted [&_pre]:p-4 [&_pre]:rounded-tl-[4px] [&_pre]:rounded-br-[24px] [&_pre]:overflow-x-auto [&_pre]:mb-5
                [&_figure_img]:max-w-full [&_figure_img]:rounded-[8px] [&_figure_img]:border [&_figure_img]:border-foreground
                [&_figure]:my-6 [&_figure]:ml-0 [&_figure]:mr-auto
                [&_[class*='kg-']]:ml-0
                [&_figcaption]:text-xs [&_figcaption]:text-muted-foreground [&_figcaption]:mt-2 [&_figcaption]:font-mono
              "
              ref={bodyRef}
              dangerouslySetInnerHTML={{ __html: post.contentHtml }}
            />
            {post.contentHtml && (
              <div className="mt-12 border-t border-foreground pt-8">
                <ShareBar slug={post.slug} title={post.title} label="Share this article" />
              </div>
            )}
            {!post.contentHtml && !error && (
              <div role="status" aria-label="Loading article text" className="animate-pulse space-y-3 max-w-2xl">
                {[100, 92, 97, 60, 100, 88, 94, 45].map((w, i) => <div key={i} className="h-4 rounded-[4px] bg-foreground/10" style={{ width: `${w}%` }} />)}
              </div>
            )}

          </BlogBeamReveal>
        )}
      </div>

      {!loading && post && (
        <BlogSubscribePanel />
      )}

      <Footer />
    </>
  );
}
