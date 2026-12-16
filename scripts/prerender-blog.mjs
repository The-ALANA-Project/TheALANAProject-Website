// Build step (runs after `vite build`): writes static HTML for /blog and every
// published post so crawlers and link previews see real content, plus
// sitemap.xml and rss.xml. It never fails the build: if the blog cannot be
// reached the site simply ships without the static pages.
//
// Env: SKIP_BLOG_PRERENDER=1 to skip; SUPABASE_PROJECT_ID / SUPABASE_ANON_KEY
// override the values read from utils/supabase/info.tsx.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const SITE = 'https://the-alana-project.xyz'
const SITE_NAME = 'The ALANA Project'
const DIST = path.resolve('dist')
const DEFAULT_IMAGE =
  'https://pink-quick-lizard-297.mypinata.cloud/ipfs/bafybeic2t2wzdzj7uing33sshx6ygvj76ci77gfbx3txetwgbmuh6civqy?v=2'
const BLOG_DESCRIPTION =
  'Articles on Web3, creator sovereignty, wallets, DeFi and community from The ALANA Project.'

const esc = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c')
const plain = (html) => String(html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
const absolute = (url) => (!url ? DEFAULT_IMAGE : url.startsWith('/') ? `${SITE}${url}` : url)
// Link previews: WhatsApp skips images over ~300 KB and most crawlers want explicit dimensions,
// so crawlers get a 1200 px wide JPEG (about 60 KB) from the gateway instead of the original upload.
function socialImage(url, width, height) {
  try {
    const u = new URL(url)
    if (!u.hostname.endsWith('mypinata.cloud')) return { src: url }
    u.searchParams.set('img-width', '1200')
    u.searchParams.set('img-quality', '82')
    u.searchParams.set('img-format', 'jpeg')
    return { src: u.toString(), type: 'image/jpeg', width: 1200, height: width && height ? Math.round((1200 * height) / width) : undefined }
  } catch { return { src: url } }
}
const safeBody = (html) =>
  String(html ?? '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '')

async function config() {
  const info = await readFile('utils/supabase/info.tsx', 'utf8')
  const projectId = process.env.SUPABASE_PROJECT_ID || info.match(/projectId\s*=\s*"([^"]+)"/)?.[1]
  const key = process.env.SUPABASE_ANON_KEY || info.match(/publicAnonKey\s*=\s*"([^"]+)"/)?.[1]
  if (!projectId || !key) throw new Error('Supabase project settings not found')
  return { base: `https://${projectId}.supabase.co/functions/v1/alana-website-guardian/public`, key }
}

async function get(cfg, route) {
  const res = await fetch(`${cfg.base}/${route}`, {
    headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` },
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`${route} responded ${res.status}`)
  return (await res.json()).data
}

// Head tags carry data-rh so react-helmet replaces them cleanly after hydration.
function headTags({ title, description, canonical, image, type, extra = '', imageInfo = {} }) {
  const t = esc(title)
  const d = esc(description)
  const i = esc(image)
  return [
    `<title data-rh="true">${t}</title>`,
    `<meta data-rh="true" name="description" content="${d}" />`,
    `<link data-rh="true" rel="canonical" href="${esc(canonical)}" />`,
    `<meta data-rh="true" property="og:site_name" content="${SITE_NAME}" />`,
    `<meta data-rh="true" property="og:type" content="${type}" />`,
    `<meta data-rh="true" property="og:title" content="${t}" />`,
    `<meta data-rh="true" property="og:description" content="${d}" />`,
    `<meta data-rh="true" property="og:image" content="${i}" />`,
    `<meta data-rh="true" property="og:image:secure_url" content="${i}" />`,
    imageInfo.type ? `<meta data-rh="true" property="og:image:type" content="${imageInfo.type}" />` : '',
    imageInfo.width ? `<meta data-rh="true" property="og:image:width" content="${imageInfo.width}" />` : '',
    imageInfo.height ? `<meta data-rh="true" property="og:image:height" content="${imageInfo.height}" />` : '',
    `<meta data-rh="true" property="og:image:alt" content="${t}" />`,
    `<meta data-rh="true" property="og:url" content="${esc(canonical)}" />`,
    `<meta data-rh="true" name="twitter:card" content="summary_large_image" />`,
    `<meta data-rh="true" name="twitter:site" content="@alana_xyz" />`,
    `<meta data-rh="true" name="twitter:title" content="${t}" />`,
    `<meta data-rh="true" name="twitter:description" content="${d}" />`,
    `<meta data-rh="true" name="twitter:image" content="${i}" />`,
    `<meta data-rh="true" name="twitter:image:alt" content="${t}" />`,
    `<link data-rh="true" rel="alternate" type="application/rss+xml" title="${SITE_NAME}" href="${SITE}/rss.xml" />`,
    extra,
  ].join('\n    ')
}

// The site wrapper injects default description / Open Graph / Twitter tags into the
// template. Drop them so each prerendered page carries only its own.
const DEFAULT_META =
  /^[ \t]*<(?:meta\s+(?:name="(?:description|twitter:[^"]*)"|property="og:[^"]*")|link\s+rel="canonical")[^>]*>\s*$/gm

function page(template, head, body) {
  return template
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(DEFAULT_META, '')
    .replace('</head>', `    ${head}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`)
}

async function write(file, content) {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, content)
}

const dateOnly = (iso) => (iso ? new Date(iso).toISOString().slice(0, 10) : undefined)

async function main() {
  if (process.env.SKIP_BLOG_PRERENDER === '1') return console.log('[prerender] skipped')
  const template = await readFile(path.join(DIST, 'index.html'), 'utf8')
  const cfg = await config()
  const list = await get(cfg, 'posts')
  if (!Array.isArray(list) || list.length === 0) return console.log('[prerender] no published posts, nothing to do')

  // Full bodies, a few at a time.
  const posts = []
  for (let i = 0; i < list.length; i += 4) {
    const batch = await Promise.all(
      list.slice(i, i + 4).map(async (p) => {
        try { return await get(cfg, `posts/${encodeURIComponent(p.slug)}`) } catch (e) {
          console.warn(`[prerender] ${p.slug}: ${e.message}`); return null
        }
      }),
    )
    posts.push(...batch.filter(Boolean))
  }

  // Article pages
  for (const p of posts) {
    const url = `${SITE}/blog/${p.slug}`
    const title = `${p.seo_title || p.title} | ${SITE_NAME}`
    const description = clip(p.seo_description || p.excerpt || plain(p.body_html) || p.subtitle || BLOG_DESCRIPTION, 160)
    const imageInfo = socialImage(absolute(p.seo_image_url || p.hero_image_url), p.hero_image_width, p.hero_image_height)
    const image = imageInfo.src
    const article = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: p.title,
      description,
      image: [image],
      datePublished: p.published_at,
      dateModified: p.updated_at || p.published_at,
      author: { '@type': 'Person', name: p.author_name || 'ALANA' },
      publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE },
      mainEntityOfPage: url,
    }
    const crumbs = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${SITE}/blog` },
        { '@type': 'ListItem', position: 3, name: p.title, item: url },
      ],
    }
    const extra = [
      p.published_at ? `<meta data-rh="true" property="article:published_time" content="${new Date(p.published_at).toISOString()}" />` : '',
      p.author_name ? `<meta data-rh="true" property="article:author" content="${esc(p.author_name)}" />` : '',
      `<script data-rh="true" type="application/ld+json">${jsonLd(article)}</script>`,
      `<script data-rh="true" type="application/ld+json">${jsonLd(crumbs)}</script>`,
    ].join('\n    ')
    const body =
      `<main><article><h1>${esc(p.title)}</h1>` +
      (p.subtitle ? `<p>${esc(p.subtitle)}</p>` : '') +
      (p.hero_image_url ? `<img src="${esc(p.hero_image_url)}" alt="" />` : '') +
      `<div>${safeBody(p.body_html)}</div></article></main>`
    await write(path.join(DIST, 'blog', p.slug, 'index.html'),
      page(template, headTags({ title, description, canonical: url, image, imageInfo, type: 'article', extra }), body))
  }

  // Blog index
  const indexBody =
    `<main><h1>Blog</h1><ul>${posts.map((p) =>
      `<li><a href="/blog/${esc(p.slug)}">${esc(p.title)}</a>${p.excerpt ? ` <p>${esc(clip(p.excerpt, 200))}</p>` : ''}</li>`).join('')}</ul></main>`
  const indexLd = {
    '@context': 'https://schema.org', '@type': 'Blog', name: `${SITE_NAME} Blog`, url: `${SITE}/blog`,
    blogPost: posts.slice(0, 20).map((p) => ({ '@type': 'BlogPosting', headline: p.title, url: `${SITE}/blog/${p.slug}` })),
  }
  await write(path.join(DIST, 'blog', 'index.html'), page(template,
    headTags({
      title: `Blog | ${SITE_NAME}`, description: BLOG_DESCRIPTION, canonical: `${SITE}/blog`, image: DEFAULT_IMAGE, type: 'website',
      extra: `<script data-rh="true" type="application/ld+json">${jsonLd(indexLd)}</script>`,
    }), indexBody))

  // Sitemap: static pages from public/sitemap.xml plus every post.
  let staticBlocks = []
  try {
    const xml = await readFile('public/sitemap.xml', 'utf8')
    staticBlocks = (xml.match(/<url>[\s\S]*?<\/url>/g) ?? []).filter((b) => !/<loc>[^<]*\/blog\/[^<]+<\/loc>/.test(b))
  } catch { /* none */ }
  const postBlocks = posts.map((p) =>
    `  <url>\n    <loc>${SITE}/blog/${esc(p.slug)}</loc>\n` +
    (p.updated_at || p.published_at ? `    <lastmod>${dateOnly(p.updated_at || p.published_at)}</lastmod>\n` : '') +
    `    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>`)
  await write(path.join(DIST, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...staticBlocks, ...postBlocks].join('\n')}\n</urlset>\n`)

  // RSS
  const items = posts.slice(0, 50).map((p) => `    <item>
      <title>${esc(p.title)}</title>
      <link>${SITE}/blog/${esc(p.slug)}</link>
      <guid isPermaLink="true">${SITE}/blog/${esc(p.slug)}</guid>
      ${p.published_at ? `<pubDate>${new Date(p.published_at).toUTCString()}</pubDate>` : ''}
      <description>${esc(clip(p.seo_description || p.excerpt || plain(p.body_html), 400))}</description>
      ${p.author_name ? `<author>${esc(p.author_name)}</author>` : ''}
    </item>`).join('\n')
  await write(path.join(DIST, 'rss.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n    <title>${SITE_NAME}</title>\n    <link>${SITE}/blog</link>\n    <description>${esc(BLOG_DESCRIPTION)}</description>\n${items}\n  </channel>\n</rss>\n`)

  console.log(`[prerender] ${posts.length} posts, blog index, sitemap.xml and rss.xml written`)
}

main().catch((error) => console.warn(`[prerender] skipped: ${error.message}`))
