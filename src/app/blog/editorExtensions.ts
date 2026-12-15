// Shared TipTap schema for the ALANA blog: used by the editor, the import
// script and the public renderer. Ported from the stellaachenbach-website
// editor, which was built against Paragraph's own HTML, so imported ALANA
// posts round-trip without loss. ALANA additions: PostEmbed (Paragraph's
// internal "paragraphEmbed" cards, rendered as links to our own articles)
// and X402Embed (an empty paywall placeholder that renders nothing).
import { mergeAttributes, Node } from '@tiptap/core'
import TiptapHeading from '@tiptap/extension-heading'
import TiptapImage from '@tiptap/extension-image'
import TiptapParagraph from '@tiptap/extension-paragraph'
import Placeholder from '@tiptap/extension-placeholder'
import { Table } from '@tiptap/extension-table'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'
import TableRow from '@tiptap/extension-table-row'
import { TaskItem as BaseTaskItem, TaskList as BaseTaskList } from '@tiptap/extension-list'
import StarterKit from '@tiptap/starter-kit'

// A real YouTube video ID: 11 URL-safe characters — same check BlogPost.jsx
// runs before ever touching an iframe src with it.
const YOUTUBE_ID_RE = /^[\w-]{11}$/

// Ground truth for every emoji name actually used across the 30 posts,
// extracted directly from Paragraph's rendered HTML (16 of 20 were plain
// unicode spans; the remaining 4 — four/five/point_right/sparkling_heart —
// Paragraph rendered as an <img> sprite instead, but the unicode glyph is
// the same character and is simpler to keep working everywhere.
const EMOJI_MAP: Record<string, string> = {
  joy: '😂',
  pink_heart: '🩷',
  sparkling_heart: '💖',
  grinning_face_with_sweat: '😅',
  slightly_smiling_face: '🙂',
  point_right: '👉',
  wink: '😉',
  copyright: '©',
  sweat_smile: '😅',
  cupid: '💘',
  one: '1⃣',
  two: '2⃣',
  three: '3⃣',
  four: '4⃣',
  five: '5⃣',
  rofl: '🤣',
  stuck_out_tongue_winking_eye: '😜',
  calendar_spiral: '🗓',
  bell: '🔔',
  check_mark_button: '✅',
}

// Stock Image, plus the extra attributes every image in the real data
// actually carries: `blurdataurl` (a base64 blur placeholder — not used by
// the editor UI, just preserved so re-saving doesn't drop it), and
// `nextwidth`/`nextheight` (Paragraph's own crop/size metadata — doesn't
// drive any rendering here either, same deal). class: 'image-node embed'
// is present on every image in the source HTML, not CSS-load-bearing, kept
// for parity.
const Image = TiptapImage.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      blurdataurl: { default: null },
      nextwidth: { default: null },
      nextheight: { default: null },
    }
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['img', mergeAttributes(HTMLAttributes, { class: 'image-node embed' })]
  },
})

// Wraps an image (optionally captioned) as one unit — renders a plain
// <figure>, with the `img-float-right` class (the one real CSS hook
// .prose-blog actually has for this, see index.css) only when floated, and
// an inline max-width style when `width` (a percentage string, e.g. "50%")
// is set — matches Paragraph's own output exactly (the HTML `width`
// attribute it also sets alongside is non-functional, not reproduced here).
const Figure = Node.create({
  name: 'figure',
  group: 'block',
  content: 'image figcaption?',
  draggable: true,
  addAttributes() {
    return {
      float: { default: 'none' },
      width: { default: null },
    }
  },
  parseHTML() {
    return [{ tag: 'figure' }]
  },
  renderHTML({ node }: any) {
    const attrs: Record<string, string> = {}
    if (node.attrs.float === 'right') attrs.class = 'img-float-right'
    if (node.attrs.width) attrs.style = `max-width: ${node.attrs.width};`
    return ['figure', attrs, 0]
  },
})

const Figcaption = Node.create({
  name: 'figcaption',
  content: 'inline*',
  parseHTML() {
    return [{ tag: 'figcaption' }]
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['figcaption', mergeAttributes(HTMLAttributes), 0]
  },
})

// Multiple images side by side in one row, e.g. for a 3-way outfit/look
// comparison — bare `image` children rather than `figure`s, since these are
// meant to be read together as one row, not individually captioned.
const Gallery = Node.create({
  name: 'gallery',
  group: 'block',
  content: 'image+',
  draggable: true,
  parseHTML() {
    return [{ tag: 'div[data-type="gallery"]' }]
  },
  renderHTML() {
    return ['div', { 'data-type': 'gallery', class: 'gallery' }, 0]
  },
})

// An image that's also a link (e.g. a game screenshot linking out to a
// playable demo) — <a href>, same target/rel as a regular text link,
// wrapping a single image.
const ImageLink = Node.create({
  name: 'imageLink',
  group: 'block',
  content: 'image',
  addAttributes() {
    return { href: { default: null } }
  },
  parseHTML() {
    return [{ tag: 'a[data-image-link]' }]
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['a', mergeAttributes(HTMLAttributes, { target: '_blank', rel: 'noopener noreferrer nofollow ugc' }), 0]
  },
})

// Link-preview embed (LinkedIn, Odysee, Google Docs, ...). Ships as an
// empty, attribute-only div on purpose — BlogPost.jsx rebuilds the actual
// card from the `data` JSON at hydration time (see its
// `[data-type="embedly"]` handler), the same way Paragraph's own output
// did. The editor shows a lightweight preview via a node view below so
// it's not just a blank box while editing.
const Embedly = Node.create({
  name: 'embedly',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      src: { default: null },
      data: { default: null },
      format: { default: null },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-type="embedly"]' }]
  },
  renderHTML({ HTMLAttributes }: any) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'embedly' })]
  },
  addNodeView() {
    return ({ node }: any) => {
      const dom = document.createElement('div')
      dom.className = 'link-embed-card'
      dom.contentEditable = 'false'
      let meta: { thumbnail_url?: string; provider_name?: string; title?: string } = {}
      try {
        meta = JSON.parse(node.attrs.data || '{}')
      } catch {
        // malformed metadata — still show the bare src below
      }
      const thumb = meta.thumbnail_url ? `<img src="${meta.thumbnail_url}" alt="" class="link-embed-thumb" />` : ''
      dom.innerHTML = `${thumb}<div class="link-embed-body">
        <p class="link-embed-provider">${meta.provider_name ?? ''}</p>
        <p class="link-embed-title">${meta.title ?? node.attrs.src ?? ''}</p>
      </div>`
      return { dom }
    }
  },
})

// The stock @tiptap/extension-youtube node's schema is keyed on a full
// `src` URL — our data (and BlogPost.jsx's hydration, which reads the
// lowercase `videoid` attribute directly) is keyed on a bare `videoId`,
// so that extension would silently fail to load every embedded video in
// the 30 imported posts. This matches the real shape instead.
const YoutubeEmbed = Node.create({
  name: 'youtube',
  group: 'block',
  atom: true,
  addAttributes() {
    return {
      videoId: { default: null },
      alt: { default: null },
      title: { default: null },
      blurDataURL: { default: null },
      float: { default: 'none' },
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-type="youtube"]' }]
  },
  renderHTML({ node }: any) {
    return ['div', { 'data-type': 'youtube', videoid: node.attrs.videoId ?? '' }]
  },
  addNodeView() {
    return ({ node }: any) => {
      const dom = document.createElement('div')
      dom.contentEditable = 'false'
      dom.style.aspectRatio = '16 / 9'
      dom.style.borderRadius = '0.25rem'
      dom.style.overflow = 'hidden'
      if (node.attrs.videoId && YOUTUBE_ID_RE.test(node.attrs.videoId)) {
        const iframe = document.createElement('iframe')
        iframe.src = `https://www.youtube-nocookie.com/embed/${node.attrs.videoId}`
        iframe.style.width = '100%'
        iframe.style.height = '100%'
        iframe.style.border = '0'
        iframe.title = 'YouTube video'
        dom.appendChild(iframe)
      }
      return { dom }
    }
  },
})

const Emoji = Node.create({
  name: 'emoji',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes() {
    return { name: { default: null } }
  },
  parseHTML() {
    return [{ tag: 'span[data-type="emoji"]' }]
  },
  renderHTML({ node, HTMLAttributes }: any) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'emoji', 'data-type': 'emoji' }), EMOJI_MAP[node.attrs.name] ?? '']
  },
})

// Paragraph's collapsible callout — not a real <details>/<summary>, a plain
// div BlogPost.jsx wires up with its own click-to-collapse toggle. Matches
// that exact markup (data-type + class) since .prose-blog's CSS and
// BlogPost.jsx's hydration are both already keyed on it.
const Details = Node.create({
  name: 'details',
  group: 'block',
  content: 'detailsSummary detailsContent',
  addAttributes() {
    return { open: { default: false } }
  },
  parseHTML() {
    return [{ tag: 'div[data-type="details"]' }]
  },
  renderHTML() {
    return ['div', { 'data-type': 'details', class: 'details' }, 0]
  },
})

const DetailsSummary = Node.create({
  name: 'detailsSummary',
  content: 'inline*',
  parseHTML() {
    return [{ tag: 'p[data-type="detailsSummary"]' }]
  },
  // ProseMirror requires the content hole (0) to be the only child of its
  // immediate parent, so it can't sit directly next to the ▼ span the way
  // the flat saved HTML does (`<p><span>▼</span>text</p>`) — wrapping it in
  // its own span satisfies that while rendering visually identically (see
  // the `:first-child` scoping on `.detailsSummary span` in index.css,
  // which keeps the pink/rotating icon styling off this wrapper).
  renderHTML() {
    return [
      'p',
      { 'data-type': 'detailsSummary', class: 'detailsSummary' },
      ['span', { style: 'margin-right: 8px' }, '▼'],
      ['span', 0],
    ]
  },
})

const DetailsContent = Node.create({
  name: 'detailsContent',
  content: 'block+',
  parseHTML() {
    return [{ tag: 'div[data-type="detailsContent"]' }]
  },
  renderHTML() {
    return ['div', { 'data-type': 'detailsContent', class: 'detailsContent' }, 0]
  },
})

// Every paragraph/heading in the real data carries `textAlign: "left"` —
// always "left", never center/right, and it never affects the rendered
// HTML either (Paragraph's own output has no text-align style/attr at all
// for it). Preserved purely so loading-then-resaving an untouched post
// doesn't drop the attribute; not rendered to HTML since it's a no-op.
const Paragraph = TiptapParagraph.extend({
  addAttributes() {
    return { ...this.parent?.(), textAlign: { default: 'left', renderHTML: () => ({}) } }
  },
})

const Heading = TiptapHeading.extend({
  addAttributes() {
    return { ...this.parent?.(), textAlign: { default: 'left', renderHTML: () => ({}) } }
  },
})

// Same class names the original Paragraph export used (task-list /
// task-list-item), which is what .prose-blog's CSS is actually written
// against. Set via `.configure({ HTMLAttributes }: any)` below rather than an
// overridden renderHTML — both extensions' stock renderHTML AND their
// addNodeView (the live, clickable checkbox shown while editing) read
// `this.options.HTMLAttributes` directly, so this one config fixes the
// class in both the saved HTML and the live editor view; a renderHTML
// override alone only would have fixed the former, which is why the
// checkbox items were unstyled (no flex layout) while actually editing.


// Paragraph's embedded link to another ALANA article. Rendered as a plain
// link card pointing at our own /blog/:slug, so it works without JavaScript.
const PostEmbed = Node.create({
  name: 'paragraphEmbed',
  group: 'block',
  atom: true,
  addAttributes() {
    return { src: { default: null }, data: { default: null } }
  },
  parseHTML() {
    return [{ tag: 'a[data-type="post-embed"]' }, { tag: 'div[data-type="paragraphEmbed"]' }]
  },
  renderHTML({ node }: any) {
    let post: { slug?: string; title?: string; cover_img?: { img?: { src?: string } } } = {}
    try {
      post = JSON.parse(node.attrs.data || '{}').post ?? {}
    } catch {
      // malformed embed payload: fall back to the original source link
    }
    const href = post.slug ? `/blog/${post.slug}` : node.attrs.src || '#'
    const cover = post.cover_img?.img?.src
    return [
      'a',
      { href, 'data-type': 'post-embed', class: 'post-embed' },
      ...(cover ? [['img', { src: cover, alt: '', loading: 'lazy' }]] : []),
      ['span', { class: 'post-embed-title' }, post.title ?? 'Read the article'],
    ]
  },
})

// Paywall placeholder from Paragraph with no content. Kept in the schema so
// old documents parse; it renders nothing.
const X402Embed = Node.create({
  name: 'x402Embed',
  group: 'block',
  atom: true,
  addAttributes() {
    return { src: { default: null }, content: { default: null }, unlocked: { default: false } }
  },
  parseHTML() {
    return [{ tag: 'div[data-type="x402Embed"]' }]
  },
  renderHTML() {
    return ['div', { 'data-type': 'x402Embed', hidden: 'true' }]
  },
})

export const blogEditorExtensions = [
  StarterKit.configure({
    // Replaced below with versions that also carry `textAlign`.
    paragraph: false,
    heading: false,
  }),
  Paragraph,
  Heading.configure({
    // Only the levels .prose-blog actually styles (index.css) — the 30
    // real posts only ever use h2/h3, h4 is offered as a third tier for
    // new posts going forward.
    levels: [2, 3, 4],
  }),
  Image,
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  BaseTaskList.configure({ HTMLAttributes: { class: 'task-list' } }),
  BaseTaskItem.configure({ nested: true, HTMLAttributes: { class: 'task-list-item' } }),
  YoutubeEmbed,
  Figure,
  Figcaption,
  Gallery,
  ImageLink,
  Embedly,
  Emoji,
  PostEmbed,
  X402Embed,
  Details,
  DetailsSummary,
  DetailsContent,
  Placeholder.configure({ placeholder: 'Start writing...' }),
]
