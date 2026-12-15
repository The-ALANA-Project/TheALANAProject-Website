# ALANA Blog Rebuild Plan

Goal: replace the Paragraph-fed blog with a first-party blog and Guardian Panel
modeled on `Calla-Ji/stellaachenbach-website`, restyled in the ALANA design
language, authorised by Nucleus Guardian wallet sessions, with all old
articles imported.

## 0. Decisions (confirmed)

| Topic | Decision |
|---|---|
| Hosting | Netlify builds from GitHub on every push. Add a Netlify **build hook**, called server-side when a post is published, edited or unpublished. |
| Writers | Specialists and Apprentices can create and submit drafts. Only Guardians publish, unpublish, archive and send newsletters. |
| Images | Pinata, with an automated upload pipeline (section 3b). |
| Subscribers | Import the Paragraph CSV as is (already downloaded). |
| Arweave | Port the reference flow as is: **Wander (AR wallet) + `@ardrive/turbo-sdk` `ArconnectSigner`**. A per-archive, opt-in "Connect Wander wallet" button inside the archive panel, fully separate from the Guardian wallet login. No Ethereum signing. |

## 1. What the reference repo gives us

| Area | Reference implementation | Reuse |
|---|---|---|
| Post editor | TipTap v3, `PostEditor.jsx` (698 lines), toolbar, table bubble menu, image upload, collapsible block, scheduled publishing, soft delete | Copy, port to TS, restyle |
| Editor schema | `lib/tiptap/extensions.js` already supports every Paragraph node type (embedly cards, YouTube, details, emoji, task lists, tables) | Copy as is, because ALANA's old posts are also Paragraph content |
| Arweave archive | `ArweaveArchivePanel.jsx` + `@ardrive/turbo-sdk`, content SHA-256, `arweave_tx_id`, `arweave_version`, `content_hash` | Copy, then improve (section 4) |
| Newsletter | Separate restricted TipTap config (email-safe), drafts in `newsletter_sends`, Resend, `send-newsletter`, double opt-in (`subscribe`, `send-confirmation`, `confirm-subscriber`, `unsubscribe`) | Copy functions, restyle email template |
| Subscribers | List, search, status, CSV, Paragraph CSV importer (`paragraphSubscribers.js`) | Copy |
| Analytics | `post_views`, `newsletter_clicks`, `track-click`, Recharts dashboard | Copy, harden (section 6) |
| SEO | `prerender-blog.mjs` writes static `dist/blog/<slug>/index.html` with title, description, canonical, OG, Twitter, Article + Breadcrumb JSON-LD; per-post SEO overrides (`seo_title`, `seo_description`, `seo_image_url`); sitemap | Copy, adapt to our build |
| Migration scripts | `backup-paragraph.mjs` (Paragraph API to local JSON/HTML/MD), `import-posts.mjs` (re-hosts images, rewrites URLs, upserts) | Reuse nearly verbatim |

Not copied: the 3D homepage, worlds pages, HUD, NOVA, the Stella-specific design,
Netlify config.

## 2. Where ALANA differs (design decisions)

1. **Auth.** The reference uses Supabase Auth magic link plus RLS that checks one
   hardcoded email. ALANA must not do that (see `SECURITY.md`). All admin reads
   and writes go through the `alana-website-guardian` Edge Function: wallet
   signature, active Guardian key on Optimism, 30-minute origin-bound session,
   allowlisted mutations, rate limits, audit log. New tables stay RLS-on with no
   `anon` or `authenticated` access. The panel reuses the existing `AuthContext`
   and `guardianApi`.
2. **Multiple authors.** The reference is single-author. ALANA has Stella,
   Shellpen Writes, Sogand, Greyscale, Lutra and more. Add `author_name`,
   `author_member_id` (links to `community_members` for the avatar) and show a
   byline plus an author filter.
3. **Hosting and SEO snapshots.** Netlify rebuilds on every push to GitHub, so
   the reference's prerender step (`prerender-blog.mjs`) runs there with Netlify's
   larger build memory. Publishing a post calls a Netlify build hook so static
   HTML for crawlers appears without a code push. See section 7b for the setup.
4. **Stack gaps.** ALANA is React 18.3.1 (pinned), TypeScript, `react-router`
   (not `-dom`), Phosphor icons, Tailwind 4. The reference is React 19, JS and
   `react-router-dom`. TipTap v3 works on React 18. Components get ported to TS.
5. **Images.** Re-host to a store that the existing `optimizedImageUrl` can
   resize. Blog images go to Pinata, so the deferred blog image optimisation comes
   for free (`optimizedImageUrl`, `srcSet`).
6. **Sanitising.** `SECURITY.md` lists "replace regex HTML cleanup with a
   maintained allowlist sanitiser". Do it server-side on save (in the Edge
   Function) and client-side on render (DOMPurify) as part of this work.

## 3. Data model (Supabase migrations, RLS on, no anon policies)

- `blog_posts`: id, slug (unique), title, subtitle, excerpt, categories[],
  hero_image_url, body_json, body_html, status (draft, scheduled, published),
  published_at, updated_at, deleted_at, author_name, author_member_id,
  seo_title, seo_description, seo_image_url, reading_time, is_hero,
  display_order, visible, paragraph_id (unique, import key and old-URL mapping),
  arweave_tx_id, arweave_version, content_hash, arweave_archived_at.
  This absorbs `blog_curations` (hero, order, visibility).
- `blog_subscribers`: id, email (unique, nullable), name, wallet_address,
  status (pending, active, unsubscribed, bounced, complained), source,
  consent_at, confirmed_at, unsubscribed_at, confirm_token,
  unsubscribe_token.
- `newsletter_issues`, `newsletter_send_log`, `newsletter_clicks`.
- `post_views` (path, post_id, referrer, viewed_at). Written only by the Edge
  Function, never by direct anon insert (the reference allows anonymous insert,
  which is easy to spam).
- Guardian function: add resources `posts`, `newsletters`, `subscribers`,
  `analytics`, each with allowlisted fields, validation, rate limits and audit
  entries. Public reads return only published posts, sanitised.

## 3b. Pinata image automation

- Browser never holds the Pinata JWT. Editor upload (drag, paste, file picker) and
  the importer both call a Guardian-function route `media/upload-url`, which checks
  the session, enforces type (jpeg, png, webp, gif, avif) and size limits, rate
  limits, and returns a short-lived signed Pinata upload URL.
- After upload the editor stores the `ipfs/<cid>` URL on the dedicated Pinata
  gateway, plus width and height read client-side, so articles reserve space and
  use `srcSet` through `optimizedImageUrl`.
- Client-side pre-processing before upload: downscale to max 2400px, re-encode
  large PNG and JPEG to WebP, strip EXIF, so uploads stay small.
- A `blog_media` table (cid, url, width, height, bytes, uploaded_by, post_id)
  tracks assets. Phase 2 importer fills it, and an "unused media" report in the
  admin lists images no post references.
- Pinata secrets live in the Supabase secret manager.

## 4. Arweave archiving (the feature to keep)

Correction to my first pass: the reference already does exactly what you use
today, and Ethereum signing is dropped from the plan. How it works in
`ArweaveArchivePanel.jsx` and `PostEditor.jsx`:

1. **Connect.** Button "Connect Wander wallet" calls
   `window.arweaveWallet.connect(['ACCESS_ADDRESS','ACCESS_PUBLIC_KEY','SIGN_TRANSACTION','SIGNATURE'])`
   and shows the short address. Nothing is stored, and it never touches the
   site login. If Wander is missing it shows an install message.
2. **Snapshot.** "Archive" first saves the post, then builds a standalone HTML
   page (`buildArchiveHtml`: title, subtitle, hero image URL, body HTML, inline
   styles, no site CSS). Images stay as URLs.
3. **Dedupe.** SHA-256 of the HTML. If a tx exists and the hash is unchanged, it
   stops with "No changes" and spends nothing.
4. **Upload.** Dynamic `import('@ardrive/turbo-sdk/web')`, then
   `new ArconnectSigner(window.arweaveWallet)`, `TurboFactory.authenticated({ signer })`,
   `turbo.uploadFile(...)` with tags `Content-Type: text/html` and `App-Name`.
   Wander signs inside the extension, so the key never reaches the page or server.
5. **Record.** Saves `arweave_tx_id`, increments `arweave_version`, stores
   `content_hash`. The panel links to `https://arweave.net/<tx>`.
6. **Payment (what I should have been clearer about).** Turbo bills the signing
   wallet's Turbo credit balance, and small uploads are free (about 100 KiB).
   The reference does not buy credits in the panel, so larger archives need credits
   in that wallet beforehand, purchased with AR at turbo-topup (ArDrive). Our
   panel can show the wallet's credit balance and a top-up link so a failed
   upload is explained.
7. **Build config.** `vite-plugin-node-polyfills` (crypto, stream, buffer, process)
   plus `define: { global: 'globalThis' }`. In ALANA the Figma wrapper merges
   `vite.config.ts`, so these go there. The SDK is imported only from the admin
   chunk, so the public bundle is unaffected.

Port as is, then add these ALANA improvements (all optional, one at a time):
- Extra tags: `App-Name=alana-blog-archive`, `Slug`, `Author`, `Published-At`,
  `Version`, `Content-Hash`.
- Archive images too. The reference leaves image URLs pointing at the host, which
  is the weak spot of a permanent archive. Upload each Pinata image as its own
  data item and rewrite the archived HTML to `ar://` / `arweave.net` URLs, or
  inline small ones as data URIs.
- Archive the author's byline and original publish date in the page.
- Public "Archived on Arweave" badge and link on the article.
- Only Guardian sessions may archive. The Wander connection is in addition to,
  and independent of, the Guardian wallet signature.
- Bulk archive for imported old posts (needs credits; show an estimate first).

## 5. Newsletter

- Resend, verified sending domain on `the-alana-project.xyz`, secrets in the
  Supabase secret manager.
- Functions: `subscribe`, `send-confirmation`, `confirm-subscriber`,
  `unsubscribe`, `send-newsletter` (Guardian-session-authorised instead of
  admin email), `track-click`.
- Restricted email-safe editor and "Draft as newsletter" from a published post.
- Replace the Paragraph subscribe link in `BlogSubscribePanel` with an on-site
  form (email, optional wallet). Keep the current styling.
- Existing Paragraph subscribers: import the already downloaded CSV as is, with
  the reference's mapper, marked active. Dedupe by email, keep the source tag.

## 6. Analytics

- Cookieless view counter and newsletter click counts, shown in the panel
  (30/90/180/365 days, top posts, send performance, Arweave-archived count).
- Views are posted through the Edge Function with rate limiting and bot
  filtering. No visitor IDs, no PII. GA4 stays consent-gated as today.
- Update the Privacy page to describe the counters.

## 7. SEO

- Per-post title, description, canonical, OG and Twitter tags, plus
  `Article` and `BreadcrumbList` JSON-LD.
- Static prerender of `/blog` and `/blog/<slug>` at build (adapted from
  `prerender-blog.mjs`), `sitemap.xml` and RSS generated from published posts,
  and 301/canonical handling so old Paragraph URLs map to new slugs.
- Keep slugs identical to Paragraph so existing links and search rankings
  carry over.
- Our `Seo.tsx` already handles client-side tags. Extend it with article
  schema.

## 8. Importing the old articles

1. Run the reference `backup-paragraph.mjs` against publication
   `the-alana-project` (public API, read-only). It saves each post as
   `meta.json`, `content.tiptap.json`, `content.html` and `content.md`, plus
   image lists. Keep this backup in the repo, or as a private archive, as a
   permanent source of truth.
2. Resolve authors from Paragraph's authors array to `community_members`.
3. Run an adapted `import-posts.mjs`: upload every image (hero, inline, embed
   thumbnails) to Pinata/Storage, rewrite URLs in both the TipTap JSON and
   HTML, upsert on `paragraph_id`/slug, set `published_at` to the original
   date, status `published`.
4. Migrate `blog_curations` (hidden posts, order, hero) into the new columns,
   mapped by Paragraph guid.
5. Verify: post count equals Paragraph's, zero leftover
   `storage.googleapis.com/papyrus_images` URLs, spot check rendering of embeds,
   YouTube, tables and details blocks, open each post in the editor and save
   without content loss (`verify-editor-schema.mjs`).
6. Optionally archive all imported posts to Arweave in one batch from the panel.
7. Cut over: switch `/blog` to the first-party source, keep the Paragraph RSS
   path as a temporary fallback behind a flag, then remove it and rotate the
   Paragraph API credential (open item in `SECURITY.md`).

## 7b. Netlify build hook

1. Netlify: Site configuration, Build and deploy, Continuous deployment, Build
   hooks, Add build hook. Name it `blog-publish`, branch `main`. Copy the URL.
2. Store it as the Supabase secret `NETLIFY_BUILD_HOOK_URL`. Never in client code.
3. The Guardian function POSTs to it after a post is published, edited while
   published, unpublished or deleted. Debounce so a burst of saves triggers one
   build.
4. Scheduled posts: a `pg_cron` job fires the hook at each scheduled time.
5. Netlify environment variables for the prerender step: `SUPABASE_URL`, public
   anon key, `VITE_*` values. Add `netlify.toml` (build command, SPA redirect,
   headers, redirects for old Paragraph URLs).

## 8b. Roles and draft workflow

- Reads for drafts and writes need a session. Guardians keep the current
  Guardian session. Add a lower **author** session for Specialists and
  Apprentices, verified server-side from their on-chain membership, scoped to
  create and edit their own posts with status `draft` or `in_review`.
- Only Guardian sessions may set `published`, schedule, unpublish, delete, archive
  to Arweave or send newsletters. Enforced in the function, not the UI.
- Editor shows "Submit for review". Guardians get a review queue with a diff view.
- Every write is audit-logged, as with other Guardian resources.

## 9. Phases

| Phase | Deliverable | Verify |
|---|---|---|
| 0 | Back up Paragraph content, create Pinata and Netlify build hook secrets | Backup folder complete |
| 1 | Migrations, `posts` and `blog_media` resources, author sessions, Pinata upload route, public read endpoint | Anon table reads still 401, public reads work, author cannot publish |
| 2 | Import pipeline run on a staging copy, then production | Count and image checks pass |
| 3 | Public blog reads from first-party data (index, article, authors, hero, curation), same ALANA design | Visual parity with current blog |
| 4 | Admin Blog tab: list, TipTap editor, Pinata images, SEO fields, review queue, scheduling, soft delete | Create, edit, submit, publish, restore |
| 5 | Arweave archive panel and public badge | Test archive of one post, hash dedupe |
| 6 | SEO: prerender on Netlify, build hook, sitemap, RSS, JSON-LD, redirects | Publish triggers rebuild, Rich Results and social preview tests |
| 7 | Newsletter: subscribe form, double opt-in, composer, send, unsubscribe | Test send to Gmail and Apple Mail |
| 8 | Analytics panel and view and click tracking | Counters match test traffic |
| 9 | Subscriber import, cutover, remove Paragraph code, rotate credential | Live checks on production domain |

Phases 1 to 4 deliver a working blog and editor. Phases 5 to 8 can ship
independently after that.

## 10. Remaining items to verify during the work

1. Turbo credit balance API for the connected Wander address (to show balance and
   estimate cost before a bulk archive).
2. Which membership NFTs identify Specialists and Apprentices on-chain, for the
   author session.
3. Resend sending domain verification for `the-alana-project.xyz`.
