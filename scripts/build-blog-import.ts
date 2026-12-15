// Turns content/paragraph-backup/ into import records under public/blog-import/.
// Run: npx tsx scripts/build-blog-import.ts
// Clean body HTML is generated from each post's saved editor JSON with the same
// schema the editor uses, so imported posts and new posts render identically.
// Images are NOT re-hosted here: the Guardian-only importer in the admin panel
// copies them to Pinata (the Pinata key never leaves the Edge Function).
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { getSchema } from '@tiptap/core'
import { generateHTML } from '@tiptap/html/server'
import { blogEditorExtensions } from '../src/app/blog/editorExtensions'

const ROOT = process.cwd()
const BACKUP = path.join(ROOT, 'content', 'paragraph-backup')
const OUT = path.join(ROOT, 'public', 'blog-import')
const SUPABASE = JSON.parse(
  JSON.stringify(
    Object.fromEntries(
      [...(await readFile(path.join(ROOT, 'utils/supabase/info.tsx'), 'utf8')).matchAll(/(\w+)\s*=\s*"([^"]+)"/g)].map((m) => [m[1], m[2]]),
    ),
  ),
) as { projectId: string; publicAnonKey: string }

type Node = { type: string; attrs?: Record<string, unknown>; content?: Node[] }

function stripNodes(node: Node, drop: Set<string>): Node {
  if (!node.content) return node
  return { ...node, content: node.content.filter((c) => !drop.has(c.type)).map((c) => stripNodes(c, drop)) }
}

function collectImages(node: Node, urls: Set<string>) {
  if (node.type === 'image' && typeof node.attrs?.src === 'string') urls.add(node.attrs.src)
  for (const key of ['data'] as const) {
    const raw = node.attrs?.[key]
    if ((node.type === 'embedly' || node.type === 'paragraphEmbed') && typeof raw === 'string') {
      try {
        const data = JSON.parse(raw)
        for (const u of [data.thumbnail_url, data.img?.src, data.post?.cover_img?.img?.src]) if (u) urls.add(u)
      } catch {
        // malformed embed payload
      }
    }
  }
  node.content?.forEach((c) => collectImages(c, urls))
}

function countTypes(node: Node, into: Map<string, number>) {
  into.set(node.type, (into.get(node.type) ?? 0) + 1)
  node.content?.forEach((c) => countTypes(c, into))
}

async function curations(): Promise<Map<string, { visible: boolean; display_order: number | null; is_hero: boolean }>> {
  const res = await fetch(`https://${SUPABASE.projectId}.supabase.co/functions/v1/alana-website-guardian/public/curations`, {
    headers: { apikey: SUPABASE.publicAnonKey, Authorization: `Bearer ${SUPABASE.publicAnonKey}` },
  })
  if (!res.ok) throw new Error(`curations ${res.status}`)
  const rows = (await res.json()).data as { guid: string; visible: boolean; display_order: number | null; is_hero: boolean }[]
  return new Map(rows.map((r) => [r.guid, r]))
}

const schema = getSchema(blogEditorExtensions)
const authors: Record<string, { avatarUrl?: string }> = JSON.parse(await readFile(path.join(BACKUP, 'authors.json'), 'utf8'))
const postAuthors: Record<string, string[]> = JSON.parse(await readFile(path.join(BACKUP, 'post-authors.json'), 'utf8'))
const curated = await curations()

await rm(OUT, { recursive: true, force: true })
await mkdir(OUT, { recursive: true })

const slugs = (await readdir(BACKUP, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name)
const index: unknown[] = []
const problems: string[] = []

for (const slug of slugs) {
  const dir = path.join(BACKUP, slug)
  const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'))
  const raw = JSON.parse(await readFile(path.join(dir, 'content.tiptap.json'), 'utf8')) as Node
  const doc = stripNodes(raw, new Set(['x402Embed']))

  // Fidelity: every node must survive the schema (a dropped node means lost content).
  const before = new Map<string, number>()
  const after = new Map<string, number>()
  countTypes(doc, before)
  countTypes(schema.nodeFromJSON(doc).toJSON() as Node, after)
  for (const [type, n] of before) if (after.get(type) !== n) problems.push(`${slug}: ${type} ${n} -> ${after.get(type) ?? 0}`)

  const html = generateHTML(doc as never, blogEditorExtensions)
  const images = new Set<string>()
  collectImages(doc, images)
  if (meta.imageUrl) images.add(meta.imageUrl)

  const names = postAuthors[slug] ?? []
  const avatar = names.map((n) => authors[n]?.avatarUrl).find(Boolean) ?? null
  if (avatar) images.add(avatar)
  const cur = curated.get(meta.id)

  const record = {
    paragraph_id: meta.id as string,
    slug: meta.slug as string,
    title: meta.title as string,
    subtitle: (meta.subtitle as string | null) ?? null,
    tags: (meta.categories as string[]) ?? [],
    author_name: names.length ? names.join(', ') : 'ALANA',
    author_avatar_url: avatar,
    hero_image_url: (meta.imageUrl as string | null) ?? null,
    published_at: new Date(Number(meta.publishedAt)).toISOString(),
    visible: cur ? cur.visible : true,
    is_hero: cur?.is_hero ?? false,
    display_order: cur?.display_order ?? null,
    body_json: doc,
    body_html: html,
    image_urls: [...images],
  }
  await writeFile(path.join(OUT, `${record.paragraph_id}.json`), JSON.stringify(record))
  index.push({ id: record.paragraph_id, slug: record.slug, title: record.title, images: record.image_urls.length })
}

await writeFile(path.join(OUT, 'index.json'), JSON.stringify(index))
console.log(`Built ${index.length} import records.`)
console.log(problems.length ? `Fidelity problems:\n${problems.join('\n')}` : 'No schema fidelity problems.')
