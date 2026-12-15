// One-time (re-runnable) export of every Paragraph post into content/paragraph-backup/,
// so the own-blog migration has a durable, local source of truth that does
// not depend on Paragraph staying online. Read-only against Paragraph's
// public API — no auth, no writes to Paragraph.
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const API_BASE = 'https://public.api.paragraph.com/api/v1'
const PUBLICATION_SLUG = 'the-alana-project'
const OUT_DIR = path.join(process.cwd(), 'content', 'paragraph-backup')

async function getPublicationId() {
  const res = await fetch(`${API_BASE}/publications/slug/${PUBLICATION_SLUG}`)
  if (!res.ok) throw new Error(`Failed to load publication (${res.status})`)
  const pub = await res.json()
  return pub.id
}

async function listSlugs(publicationId) {
  const slugs = []
  let cursor
  while (true) {
    const params = new URLSearchParams({ limit: '50' })
    if (cursor) params.set('cursor', cursor)
    const res = await fetch(`${API_BASE}/publications/${publicationId}/posts?${params}`)
    if (!res.ok) throw new Error(`Failed to list posts (${res.status})`)
    const data = await res.json()
    slugs.push(...data.items.map((item) => item.slug))
    if (!data.pagination?.hasMore) break
    cursor = data.pagination.cursor
  }
  return slugs
}

async function getFullPost(slug) {
  const res = await fetch(
    `${API_BASE}/publications/slug/${PUBLICATION_SLUG}/posts/slug/${slug}?includeContent=true`,
  )
  if (!res.ok) throw new Error(`Failed to load post "${slug}" (${res.status})`)
  return res.json()
}

// Collects every image URL referenced anywhere in a post: the hero image,
// inline `image` nodes, and embed thumbnail images tucked inside `embedly`
// nodes' stringified `data` payload.
function collectImageUrls(doc, heroUrl) {
  const urls = new Set()
  if (heroUrl) urls.add(heroUrl)

  function walk(node) {
    if (!node || typeof node !== 'object') return
    if (node.type === 'image' && node.attrs?.src) {
      urls.add(node.attrs.src)
    }
    if (node.type === 'embedly' && node.attrs?.data) {
      try {
        const embedData = JSON.parse(node.attrs.data)
        if (embedData.thumbnail_url) urls.add(embedData.thumbnail_url)
        if (embedData.img?.src) urls.add(embedData.img.src)
      } catch {
        // malformed embed payload — skip its thumbnail, keep going
      }
    }
    if (Array.isArray(node.content)) node.content.forEach(walk)
  }
  walk(doc)
  return [...urls]
}

async function downloadImage(url, destDir) {
  const fileName = path.basename(new URL(url).pathname)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${res.status}`)
  const bytes = Buffer.from(await res.arrayBuffer())
  await writeFile(path.join(destDir, fileName), bytes)
  return { file: fileName, bytes: bytes.length }
}

async function backupPost(slug) {
  const full = await getFullPost(slug)
  const doc = JSON.parse(full.json)
  const postDir = path.join(OUT_DIR, slug)
  const imagesDir = path.join(postDir, 'images')
  await mkdir(imagesDir, { recursive: true })

  const imageUrls = collectImageUrls(doc, full.imageUrl)
  const images = []
  const failures = []
  for (const url of imageUrls) {
    try {
      const { file, bytes } = await downloadImage(url, imagesDir)
      images.push({ url, file, bytes })
    } catch (err) {
      failures.push({ url, error: err.message })
    }
  }

  const meta = {
    id: full.id,
    title: full.title,
    subtitle: full.subtitle ?? null,
    slug: full.slug,
    publishedAt: String(full.publishedAt),
    updatedAt: String(full.updatedAt),
    imageUrl: full.imageUrl ?? null,
    categories: full.categories ?? [],
    images,
    authors: full.authors ?? [],
    coverImgUrl: full.coverImgUrl ?? null,
    raw: undefined,
  }

  const { json: _json, staticHtml: _html, markdown: _md, ...rawMeta } = full
  await writeFile(path.join(postDir, 'raw-meta.json'), JSON.stringify(rawMeta, null, 2))
  await writeFile(path.join(postDir, 'meta.json'), JSON.stringify(meta, null, 2))
  await writeFile(path.join(postDir, 'content.tiptap.json'), JSON.stringify(doc, null, 2))
  await writeFile(path.join(postDir, 'content.html'), full.staticHtml)
  await writeFile(path.join(postDir, 'content.md'), full.markdown)

  return { meta, failures }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  const publicationId = await getPublicationId()
  const slugs = await listSlugs(publicationId)
  console.log(`Found ${slugs.length} posts.`)

  const index = []
  const allFailures = []
  for (const [i, slug] of slugs.entries()) {
    process.stdout.write(`[${i + 1}/${slugs.length}] ${slug} ... `)
    const { meta, failures } = await backupPost(slug)
    index.push({
      id: meta.id,
      slug: meta.slug,
      title: meta.title,
      publishedAt: meta.publishedAt,
      updatedAt: meta.updatedAt,
    })
    allFailures.push(...failures.map((f) => ({ slug, ...f })))
    console.log(`${meta.images.length} images${failures.length ? `, ${failures.length} failed` : ''}`)
  }

  index.sort((a, b) => Number(b.publishedAt) - Number(a.publishedAt))
  await writeFile(path.join(OUT_DIR, 'index.json'), JSON.stringify(index, null, 2))

  console.log(`\nBacked up ${index.length} posts to ${OUT_DIR}`)
  if (allFailures.length) {
    console.log(`\n${allFailures.length} image(s) failed to download:`)
    for (const f of allFailures) console.log(`  ${f.slug}: ${f.url} (${f.error})`)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
