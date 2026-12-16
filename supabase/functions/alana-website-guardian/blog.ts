// Blog routes for the alana-website-guardian Edge Function.
// Guardians manage everything; "author" sessions (Specialists and Apprentices)
// may only create and edit their own drafts and submit them for review.
import sanitizeHtml from "npm:sanitize-html@2.17.0";
import { imageSize } from "npm:image-size@2.0.2";

type Role = "guardian" | "author";

export interface BlogDeps {
  app: any;
  routePrefix: string;
  supabase: any;
  requireMember: (c: any) => Promise<
    { walletAddress: string; sessionId: string; role: Role } | null
  >;
  enforceRateLimit: (wallet: string, action: string, limit: number) => Promise<boolean>;
  audit: (
    wallet: string,
    action: string,
    resource: string,
    recordId: string | null,
    success: boolean,
    requestId: string,
    errorMessage?: string,
  ) => Promise<void>;
  jsonError: (c: any, status: number, error: string) => Response;
}

const PINATA_GATEWAY = Deno.env.get("PINATA_GATEWAY") || "pink-quick-lizard-297.mypinata.cloud";
const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const MEDIA_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const INGEST_MAX_BYTES = 25 * 1024 * 1024;
const ARWEAVE_TX_RE = /^[A-Za-z0-9_-]{43}$/;

const LIST_FIELDS =
  "id,slug,title,subtitle,hero_image_url,hero_image_width,hero_image_height,tags,author_name,author_avatar_url,writer_ids,status,published_at,scheduled_for,is_hero,visible,display_order,created_by,arweave_tx_id,arweave_version,deleted_at,created_at,updated_at";
const PUBLIC_LIST_FIELDS =
  "id,paragraph_id,excerpt,reading_time_min,slug,title,subtitle,hero_image_url,hero_image_width,hero_image_height,tags,author_name,author_avatar_url,published_at,is_hero,visible,display_order,arweave_tx_id,updated_at";
const FULL_FIELDS = `${LIST_FIELDS},body_json,body_html,seo_title,seo_description,seo_image_url,content_hash,arweave_archived_at`;
const PUBLIC_FULL_FIELDS = `${PUBLIC_LIST_FIELDS},body_html,seo_title,seo_description,seo_image_url`;

export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      "img", "figure", "figcaption", "video", "source", "iframe",
      "details", "summary", "u", "s", "mark", "h1", "h2", "span", "div",
      "input", "label", "col", "colgroup",
    ],
    allowedAttributes: {
      "*": ["class", "data-type", "data-align", "data-checked"],
      h1: ["id"], h2: ["id"], h3: ["id"], h4: ["id"], h5: ["id"], h6: ["id"],
      input: ["type", "checked", "disabled"],
      // Attribute-only embed placeholders: the public page rebuilds the real
      // player or card from these and must validate every URL before use.
      div: ["data", "videoid", "src", "format"],
      span: ["name"],
      col: ["span", "width"],
      a: ["href", "name", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading", "decoding", "srcset", "sizes"],
      video: ["src", "poster", "controls", "playsinline", "width", "height"],
      source: ["src", "type"],
      iframe: ["src", "width", "height", "allowfullscreen", "title", "loading"],
      details: ["open"],
      td: ["colspan", "rowspan"],
      th: ["colspan", "rowspan"],
      ol: ["start"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["https"], video: ["https"], source: ["https"], iframe: ["https"] },
    allowedIframeHostnames: [
      "www.youtube.com", "www.youtube-nocookie.com", "player.vimeo.com",
      "open.spotify.com", "w.soundcloud.com",
    ],
    exclusiveFilter: (frame: { tag: string; attribs: Record<string, string> }) =>
      frame.tag === "input" && frame.attribs.type !== "checkbox",
    transformTags: {
      a: (_tag: string, attribs: Record<string, string>) => ({
        tagName: "a",
        attribs: { ...attribs, rel: "noopener noreferrer" },
      }),
    },
  });
}

function cleanText(value: unknown, max: number): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error("Invalid text field");
  const trimmed = value.trim();
  if (trimmed.length > max) throw new Error("A text field is too long");
  return trimmed === "" ? null : trimmed;
}

function cleanUrl(value: unknown): string | null {
  const text = cleanText(value, 2048);
  if (!text) return null;
  const url = new URL(text);
  if (url.protocol !== "https:") throw new Error("Image URLs must use https");
  return url.toString();
}

function cleanInt(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 20000) throw new Error("Invalid image size");
  return n;
}

function cleanDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const t = Date.parse(String(value));
  if (Number.isNaN(t)) throw new Error("Invalid date");
  return new Date(t).toISOString();
}

export function registerBlogRoutes(deps: BlogDeps) {
  const { app, routePrefix, supabase, requireMember, enforceRateLimit, audit, jsonError } = deps;
  const P = routePrefix;

  // Asks Netlify to rebuild so prerendered SEO pages stay current. Fire and forget.
  function triggerBuild(reason: string) {
    const hook = Deno.env.get("NETLIFY_BUILD_HOOK_URL");
    if (!hook) return;
    const request = fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trigger_title: `Blog: ${reason}` }),
    }).catch((error) => console.error("Netlify build hook failed", error));
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil?.(request);
  }


  // Bylines come from the writers directory so naming stays consistent.
  async function authorFromWriters(ids: string[]): Promise<{ author_name: string; author_avatar_url: string | null } | null> {
    if (ids.length === 0) return null;
    const found = await supabase.from("blog_writers").select("id,name,avatar_url").in("id", ids);
    if (found.error || !found.data?.length) return null;
    const byId = new Map<string, { name: string; avatar_url: string | null }>(
      found.data.map((w: any) => [w.id, w]),
    );
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean) as { name: string; avatar_url: string | null }[];
    if (ordered.length === 0) return null;
    return { author_name: ordered.map((w) => w.name).join(", "), author_avatar_url: ordered[0].avatar_url };
  }

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;


  // A scheduled post whose time has passed is live. Flip its status so the admin
  // lists show it as published, and rebuild the static pages once.
  async function promoteDuePosts() {
    const due = await supabase.from("posts")
      .update({ status: "published", scheduled_for: null })
      .eq("status", "scheduled").lte("scheduled_for", new Date().toISOString()).is("deleted_at", null)
      .select("slug");
    if (!due.error && (due.data?.length ?? 0) > 0) triggerBuild(`scheduled post went live: ${due.data![0].slug}`);
  }

  const publicFilter = (query: any) =>
    query
      .is("deleted_at", null)
      .eq("visible", true)
      .or(`status.eq.published,and(status.eq.scheduled,scheduled_for.lte.${new Date().toISOString()})`);

  // ---------- Public reads (registered before the generic /public/:resource route)
  app.get(`${P}/public/posts`, async (c: any) => {
    await promoteDuePosts();
    const { data, error } = await publicFilter(
      supabase.from("posts").select(PUBLIC_LIST_FIELDS),
    ).order("published_at", { ascending: false });
    if (error) return jsonError(c, 500, "Unable to load posts");
    c.header("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return c.json({ data: data ?? [] });
  });

  app.get(`${P}/public/posts/:slug`, async (c: any) => {
    await promoteDuePosts();
    const { data, error } = await publicFilter(
      supabase.from("posts").select(PUBLIC_FULL_FIELDS).eq("slug", c.req.param("slug")),
    ).maybeSingle();
    if (error) return jsonError(c, 500, "Unable to load post");
    if (!data) return jsonError(c, 404, "Post not found");
    c.header("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    return c.json({ data });
  });


  // ---------- Writers directory
  app.get(`${P}/admin/writers`, async (c: any) => {
    const member = await requireMember(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    const { data, error } = await supabase.from("blog_writers")
      .select("id,name,avatar_url,created_at").order("name", { ascending: true });
    if (error) return jsonError(c, 500, "Unable to load writers");
    return c.json({ data: data ?? [] });
  });

  app.post(`${P}/admin/writers/save`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireMember(c);
    if (!member || member.role !== "guardian") return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "write.writers", 40))) return jsonError(c, 429, "Too many changes");
    const wallet = member.walletAddress.toLowerCase();
    const body = await c.req.json().catch(() => ({}));
    const id = typeof body.id === "string" && UUID_RE.test(body.id) ? body.id : null;
    try {
      const name = cleanText(body.name, 80);
      if (!name) throw new Error("A handle is required");
      const row = { name, avatar_url: cleanUrl(body.avatar_url), updated_at: new Date().toISOString() };
      const result = id
        ? await supabase.from("blog_writers").update(row).eq("id", id).select("id,name,avatar_url,created_at").single()
        : await supabase.from("blog_writers").insert(row).select("id,name,avatar_url,created_at").single();
      if (result.error) {
        throw new Error(result.error.code === "23505" ? "A writer with that handle already exists" : "Unable to save writer");
      }
      // Renames and new avatars flow into every post that credits this writer.
      if (id) {
        const posts = await supabase.from("posts").select("id,writer_ids").contains("writer_ids", [id]);
        for (const post of posts.data ?? []) {
          const author = await authorFromWriters(post.writer_ids ?? []);
          if (author) await supabase.from("posts").update(author).eq("id", post.id);
        }
        if ((posts.data ?? []).length > 0) triggerBuild(`writer ${name} updated`);
      }
      await audit(wallet, id ? "update" : "create", "writers", result.data.id, true, requestId);
      return c.json({ data: result.data });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save writer";
      await audit(wallet, "save", "writers", id ?? "new", false, requestId, message);
      return jsonError(c, 400, message);
    }
  });

  app.post(`${P}/admin/writers/delete`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireMember(c);
    if (!member || member.role !== "guardian") return jsonError(c, 401, "Guardian session is invalid or expired");
    const wallet = member.walletAddress.toLowerCase();
    const body = await c.req.json().catch(() => ({}));
    const id = typeof body.id === "string" && UUID_RE.test(body.id) ? body.id : null;
    try {
      if (!id) throw new Error("Missing writer ID");
      const used = await supabase.from("posts").select("id", { count: "exact", head: true }).contains("writer_ids", [id]);
      if ((used.count ?? 0) > 0) throw new Error(`This writer is credited on ${used.count} post(s). Change those posts first.`);
      const result = await supabase.from("blog_writers").delete().eq("id", id);
      if (result.error) throw new Error("Unable to delete writer");
      await audit(wallet, "delete", "writers", id, true, requestId);
      return c.json({ data: { deleted: true } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to delete writer";
      await audit(wallet, "delete", "writers", id ?? "unknown", false, requestId, message);
      return jsonError(c, 400, message);
    }
  });

  // ---------- Admin reads
  app.get(`${P}/admin/posts`, async (c: any) => {
    const member = await requireMember(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    await promoteDuePosts();
    if (!(await enforceRateLimit(member.walletAddress, "read.posts", 120))) {
      return jsonError(c, 429, "Too many requests");
    }
    let query = supabase.from("posts").select(LIST_FIELDS);
    query = c.req.query("trash") === "1" && member.role === "guardian"
      ? query.not("deleted_at", "is", null)
      : query.is("deleted_at", null);
    if (member.role === "author") query = query.eq("created_by", member.walletAddress.toLowerCase());
    const { data, error } = await query.order("updated_at", { ascending: false });
    if (error) return jsonError(c, 500, "Unable to load posts");
    return c.json({ data: data ?? [] });
  });

  app.get(`${P}/admin/posts/:id`, async (c: any) => {
    const member = await requireMember(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    let query = supabase.from("posts").select(FULL_FIELDS).eq("id", c.req.param("id"));
    if (member.role === "author") query = query.eq("created_by", member.walletAddress.toLowerCase());
    const { data, error } = await query.maybeSingle();
    if (error) return jsonError(c, 400, "Invalid post ID");
    if (!data) return jsonError(c, 404, "Post not found");
    return c.json({ data });
  });

  // ---------- Save (create or update)
  app.post(`${P}/admin/posts/save`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireMember(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "write.posts", 60))) {
      return jsonError(c, 429, "Too many changes");
    }

    const body = await c.req.json().catch(() => ({}));
    const wallet = member.walletAddress.toLowerCase();
    let recordId: string | null = typeof body.id === "string" ? body.id : null;
    try {
      let existing: any = null;
      if (recordId) {
        const found = await supabase.from("posts")
          .select("id,slug,status,created_by,published_at,deleted_at")
          .eq("id", recordId).maybeSingle();
        if (found.error || !found.data) throw new Error("Post not found");
        existing = found.data;
        if (existing.deleted_at) throw new Error("Restore the post before editing it");
        if (member.role === "author") {
          if (existing.created_by !== wallet) throw new Error("You can only edit your own drafts");
          if (!["draft", "in_review"].includes(existing.status)) {
            throw new Error("Published posts can only be edited by Guardians");
          }
        }
      }

      const title = cleanText(body.title, 300);
      if (!title) throw new Error("A title is required");
      const slug = cleanText(body.slug, 160);
      if (!slug) throw new Error("A slug is required");
      // Imported Paragraph slugs may contain legacy characters; keep them unless changed.
      if (!(existing && existing.slug === slug) && !SLUG_RE.test(slug)) {
        throw new Error("Slug may only use lowercase letters, numbers and hyphens");
      }

      const bodyJson = body.body_json ?? null;
      if (bodyJson !== null && (typeof bodyJson !== "object" || JSON.stringify(bodyJson).length > 2_000_000)) {
        throw new Error("Invalid article content");
      }
      const bodyHtml = typeof body.body_html === "string" ? body.body_html : "";
      if (bodyHtml.length > 2_000_000) throw new Error("Article is too large");

      const tags = Array.isArray(body.tags)
        ? body.tags.slice(0, 30).map((t: unknown) => cleanText(t, 60)).filter(Boolean)
        : [];

      const row: Record<string, unknown> = {
        slug,
        title,
        subtitle: cleanText(body.subtitle, 500),
        body_json: bodyJson,
        body_html: sanitizeArticleHtml(bodyHtml),
        hero_image_url: cleanUrl(body.hero_image_url),
        hero_image_width: cleanInt(body.hero_image_width),
        hero_image_height: cleanInt(body.hero_image_height),
        tags,
        author_name: cleanText(body.author_name, 120) ?? "ALANA",
        author_avatar_url: cleanUrl(body.author_avatar_url),
        seo_title: cleanText(body.seo_title, 120),
        seo_description: cleanText(body.seo_description, 320),
        seo_image_url: cleanUrl(body.seo_image_url),
        updated_by: wallet,
      };

      if (Array.isArray(body.writer_ids)) {
        const ids = body.writer_ids.filter((v: unknown): v is string => typeof v === "string" && UUID_RE.test(v)).slice(0, 8);
        const author = await authorFromWriters(ids);
        if (author) {
          row.writer_ids = ids;
          row.author_name = author.author_name;
          row.author_avatar_url = author.author_avatar_url;
        } else if (ids.length === 0) {
          row.writer_ids = [];
        }
      }

      if (member.role === "guardian") {
        if (typeof body.visible === "boolean") row.visible = body.visible;
        if ("display_order" in body) row.display_order = cleanInt(body.display_order);
        if ("published_at" in body) row.published_at = cleanDate(body.published_at);
      }

      let result;
      if (existing) {
        result = await supabase.from("posts").update(row).eq("id", existing.id)
          .select(FULL_FIELDS).single();
      } else {
        result = await supabase.from("posts")
          .insert({ ...row, status: "draft", created_by: wallet })
          .select(FULL_FIELDS).single();
      }
      if (result.error) {
        if (result.error.code === "23505") throw new Error("That slug is already in use");
        throw new Error("Unable to save post");
      }
      recordId = result.data.id;
      await audit(wallet, existing ? "update" : "create", "posts", recordId, true, requestId);
      if (result.data.status === "published") triggerBuild(`updated ${result.data.slug}`);
      return c.json({ data: result.data });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Save failed";
      await audit(wallet, "save", "posts", recordId, false, requestId, message);
      return jsonError(c, 400, message);
    }
  });

  // ---------- Workflow
  app.post(`${P}/admin/posts/status`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireMember(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "write.posts", 60))) {
      return jsonError(c, 429, "Too many changes");
    }
    const body = await c.req.json().catch(() => ({}));
    const wallet = member.walletAddress.toLowerCase();
    const id = typeof body.id === "string" ? body.id : null;
    const next = body.status;
    try {
      if (!id || !["draft", "in_review", "scheduled", "published"].includes(next)) {
        throw new Error("Invalid status change");
      }
      const found = await supabase.from("posts")
        .select("id,slug,status,created_by,published_at,deleted_at").eq("id", id).maybeSingle();
      if (found.error || !found.data || found.data.deleted_at) throw new Error("Post not found");
      const post = found.data;

      if (member.role === "author") {
        if (post.created_by !== wallet) throw new Error("You can only change your own drafts");
        if (!["draft", "in_review"].includes(post.status) || !["draft", "in_review"].includes(next)) {
          throw new Error("Only Guardians can publish or unpublish");
        }
      }

      const update: Record<string, unknown> = { status: next, updated_by: wallet };
      if (next === "published") {
        update.published_at = post.published_at ?? new Date().toISOString();
        update.scheduled_for = null;
      } else if (next === "scheduled") {
        const when = cleanDate(body.scheduled_for);
        if (!when || Date.parse(when) <= Date.now()) throw new Error("Choose a future date to schedule");
        update.scheduled_for = when;
        update.published_at = when;
      } else {
        update.scheduled_for = null;
      }

      const result = await supabase.from("posts").update(update).eq("id", id)
        .select(LIST_FIELDS).single();
      if (result.error) throw new Error("Unable to update status");
      await audit(wallet, `status.${next}`, "posts", id, true, requestId);
      if (post.status === "published" || next === "published" || next === "scheduled") {
        triggerBuild(`${next} ${post.slug}`);
      }
      return c.json({ data: result.data });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Status change failed";
      await audit(wallet, "status", "posts", id, false, requestId, message);
      return jsonError(c, 400, message);
    }
  });

  // Guardian-only: trash, restore, hero, archive record.
  app.post(`${P}/admin/posts/action`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireMember(c);
    if (!member || member.role !== "guardian") return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "write.posts", 60))) {
      return jsonError(c, 429, "Too many changes");
    }
    const body = await c.req.json().catch(() => ({}));
    const wallet = member.walletAddress.toLowerCase();
    const id = typeof body.id === "string" ? body.id : null;
    const action = body.action;
    try {
      if (!id) throw new Error("Missing post ID");
      let result;
      if (action === "trash") {
        result = await supabase.from("posts")
          .update({ deleted_at: new Date().toISOString(), is_hero: false, updated_by: wallet })
          .eq("id", id).select(LIST_FIELDS).single();
      } else if (action === "restore") {
        result = await supabase.from("posts")
          .update({ deleted_at: null, status: "draft", updated_by: wallet })
          .eq("id", id).select(LIST_FIELDS).single();
      } else if (action === "setHero") {
        const clear = await supabase.from("posts").update({ is_hero: false }).eq("is_hero", true);
        if (clear.error) throw new Error("Unable to update hero");
        result = await supabase.from("posts")
          .update({ is_hero: true, updated_by: wallet }).eq("id", id)
          .select(LIST_FIELDS).single();
      } else if (action === "clearHero") {
        result = await supabase.from("posts")
          .update({ is_hero: false, updated_by: wallet }).eq("id", id)
          .select(LIST_FIELDS).single();
      } else if (action === "hide" || action === "show") {
        result = await supabase.from("posts")
          .update({ visible: action === "show", updated_by: wallet }).eq("id", id)
          .select(LIST_FIELDS).single();
      } else if (action === "recordArchive") {
        const txId = body.txId;
        const hash = body.hash;
        if (typeof txId !== "string" || !ARWEAVE_TX_RE.test(txId)) throw new Error("Invalid Arweave transaction ID");
        if (typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash)) throw new Error("Invalid content hash");
        const current = await supabase.from("posts").select("arweave_version").eq("id", id).single();
        if (current.error) throw new Error("Post not found");
        result = await supabase.from("posts").update({
          arweave_tx_id: txId,
          content_hash: hash,
          arweave_version: (current.data.arweave_version ?? 0) + 1,
          arweave_archived_at: new Date().toISOString(),
          updated_by: wallet,
        }).eq("id", id).select(LIST_FIELDS).single();
      } else {
        throw new Error("Action is not allowed");
      }
      if (result.error) throw new Error("Unable to update post");
      await audit(wallet, action, "posts", id, true, requestId);
      triggerBuild(`${action} ${result.data.slug}`);
      return c.json({ data: result.data });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Action failed";
      await audit(wallet, String(action), "posts", id, false, requestId, message);
      return jsonError(c, 400, message);
    }
  });

  // ---------- Media upload to Pinata (JWT stays server-side)
  app.post(`${P}/admin/media/upload`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireMember(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "upload.blog-media", 20))) {
      return jsonError(c, 429, "Too many uploads");
    }
    const jwt = Deno.env.get("PINATA_JWT")?.trim();
    if (!jwt) return jsonError(c, 503, "Image hosting is not configured");

    const wallet = member.walletAddress.toLowerCase();
    const form = await c.req.parseBody();
    const file = form.file;
    if (!(file instanceof File) || !MEDIA_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_MEDIA_BYTES) {
      return jsonError(c, 400, "Upload a JPEG, PNG, WebP, GIF or AVIF image up to 10 MB");
    }
    try {
      const width = cleanInt(form.width);
      const height = cleanInt(form.height);
      const upload = new FormData();
      upload.append("file", file, `${crypto.randomUUID()}.${file.type.split("/")[1]}`);
      upload.append("network", "public");
      upload.append("name", `alana-blog-${requestId}`);
      const response = await fetch("https://uploads.pinata.cloud/v3/files", {
        method: "POST",
        headers: { Authorization: `Bearer ${jwt}` },
        body: upload,
      });
      if (!response.ok) throw new Error(`Pinata responded ${response.status}`);
      const cid = (await response.json())?.data?.cid;
      if (typeof cid !== "string" || !/^[a-zA-Z0-9]+$/.test(cid)) throw new Error("Invalid Pinata response");

      const url = `https://${PINATA_GATEWAY}/ipfs/${cid}`;
      const media = await supabase.from("blog_media").upsert({
        cid, url, mime_type: file.type, bytes: file.size, width, height, uploaded_by: wallet,
      }, { onConflict: "cid" }).select("id,cid,url,width,height").single();
      if (media.error) throw new Error("Unable to record upload");
      await audit(wallet, "upload", "blog-media", cid, true, requestId);
      return c.json({ data: media.data });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Upload failed";
      console.error("Blog media upload failed", message);
      await audit(wallet, "upload", "blog-media", null, false, requestId, message);
      return jsonError(c, 502, "Image upload failed");
    }
  });

  // ---------- Paragraph import (Guardian only)
  // Copies one remote image to Pinata. Only the old Paragraph image hosts are allowed,
  // so this cannot be used to make the function fetch arbitrary URLs.
  function ingestSourceAllowed(value: string): boolean {
    try {
      const url = new URL(value);
      if (url.protocol !== "https:") return false;
      if (url.hostname === "storage.googleapis.com") return url.pathname.startsWith("/papyrus_images/");
      return url.hostname === "img.paragraph.com" || url.hostname === "img.paragraph.xyz";
    } catch {
      return false;
    }
  }

  app.post(`${P}/admin/media/ingest`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireMember(c);
    if (!member || member.role !== "guardian") return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "ingest.blog-media", 300))) {
      return jsonError(c, 429, "Too many requests");
    }
    const jwt = Deno.env.get("PINATA_JWT")?.trim();
    if (!jwt) return jsonError(c, 503, "Image hosting is not configured");

    const wallet = member.walletAddress.toLowerCase();
    const body = await c.req.json().catch(() => ({}));
    const sourceUrl = body.url;
    if (typeof sourceUrl !== "string" || !ingestSourceAllowed(sourceUrl)) {
      return jsonError(c, 400, "Image source is not allowed");
    }
    try {
      const known = await supabase.from("blog_media")
        .select("url,width,height").eq("source_url", sourceUrl).maybeSingle();
      if (known.data) return c.json({ data: known.data });

      const remote = await fetch(sourceUrl, { signal: AbortSignal.timeout(25_000) });
      if (!remote.ok) throw new Error(`Source responded ${remote.status}`);
      const type = (remote.headers.get("content-type") || "").split(";")[0].trim();
      // SVG is accepted for imports only (never the editor upload), and only when it is
      // plain static markup: no scripts, event handlers, foreignObject or external refs.
      const isSvg = type === "image/svg+xml";
      if (!isSvg && !MEDIA_TYPES.has(type)) throw new Error(`Unsupported image type: ${type || "unknown"}`);
      const bytes = new Uint8Array(await remote.arrayBuffer());
      if (bytes.length === 0 || bytes.length > INGEST_MAX_BYTES) {
        throw new Error(`Image size is not allowed (${bytes.length} bytes)`);
      }
      if (isSvg) {
        const text = new TextDecoder().decode(bytes);
        if (bytes.length > 512 * 1024 || /<script|<foreignObject|<iframe|<!ENTITY|\son[a-z]+\s*=|javascript:|(?:xlink:)?href\s*=\s*["'](?!#)/i.test(text)) {
          throw new Error("SVG contains disallowed content");
        }
      }

      let width: number | null = null;
      let height: number | null = null;
      try {
        const size = imageSize(bytes);
        width = size.width ?? null;
        height = size.height ?? null;
      } catch {
        // dimensions are optional
      }

      const upload = new FormData();
      upload.append("file", new File([bytes], `${crypto.randomUUID()}.${isSvg ? "svg" : type.split("/")[1]}`, { type }));
      upload.append("network", "public");
      upload.append("name", `alana-blog-import-${requestId}`);
      const response = await fetch("https://uploads.pinata.cloud/v3/files", {
        method: "POST",
        headers: { Authorization: `Bearer ${jwt}` },
        body: upload,
      });
      if (!response.ok) throw new Error(`Pinata responded ${response.status}`);
      const cid = (await response.json())?.data?.cid;
      if (typeof cid !== "string" || !/^[a-zA-Z0-9]+$/.test(cid)) throw new Error("Invalid Pinata response");

      const url = `https://${PINATA_GATEWAY}/ipfs/${cid}`;
      const saved = await supabase.from("blog_media").upsert({
        cid, url, mime_type: type, bytes: bytes.length, width, height,
        uploaded_by: wallet, source_url: sourceUrl,
      }, { onConflict: "cid" }).select("url,width,height").single();
      if (saved.error) throw new Error("Unable to record image");
      await audit(wallet, "ingest", "blog-media", cid, true, requestId);
      return c.json({ data: saved.data });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Ingest failed";
      await audit(wallet, "ingest", "blog-media", sourceUrl, false, requestId, message);
      return jsonError(c, 502, message);
    }
  });

  app.post(`${P}/admin/posts/import`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireMember(c);
    if (!member || member.role !== "guardian") return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "import.posts", 90))) {
      return jsonError(c, 429, "Too many requests");
    }
    const wallet = member.walletAddress.toLowerCase();
    const post = (await c.req.json().catch(() => ({}))).post ?? {};
    const paragraphId = typeof post.paragraph_id === "string" ? post.paragraph_id : null;
    try {
      if (!paragraphId || !/^[A-Za-z0-9]{10,40}$/.test(paragraphId)) throw new Error("Invalid Paragraph ID");
      const title = cleanText(post.title, 300);
      const slug = cleanText(post.slug, 160);
      if (!title || !slug || /[\s/?#%]/.test(slug)) throw new Error("A title and a URL-safe slug are required");
      const bodyHtml = typeof post.body_html === "string" ? post.body_html : "";
      if (!bodyHtml || bodyHtml.length > 2_000_000) throw new Error("Invalid article content");
      if (!post.body_json || typeof post.body_json !== "object") throw new Error("Invalid article content");

      const row = {
        paragraph_id: paragraphId,
        slug,
        title,
        subtitle: cleanText(post.subtitle, 500),
        body_json: post.body_json,
        body_html: sanitizeArticleHtml(bodyHtml),
        hero_image_url: cleanUrl(post.hero_image_url),
        hero_image_width: cleanInt(post.hero_image_width),
        hero_image_height: cleanInt(post.hero_image_height),
        tags: Array.isArray(post.tags)
          ? post.tags.slice(0, 40).map((t: unknown) => cleanText(t, 60)).filter(Boolean)
          : [],
        author_name: cleanText(post.author_name, 160) ?? "ALANA",
        author_avatar_url: cleanUrl(post.author_avatar_url),
        status: "published",
        published_at: cleanDate(post.published_at) ?? new Date().toISOString(),
        visible: post.visible !== false,
        is_hero: post.is_hero === true,
        display_order: cleanInt(post.display_order),
        created_by: wallet,
        updated_by: wallet,
      };
      const result = await supabase.from("posts")
        .upsert(row, { onConflict: "paragraph_id" })
        .select("id,slug").single();
      if (result.error) throw new Error(result.error.code === "23505" ? "Slug or hero already in use" : "Unable to save post");
      await audit(wallet, "import", "posts", result.data.id, true, requestId);
      return c.json({ data: result.data });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Import failed";
      await audit(wallet, "import", "posts", paragraphId, false, requestId, message);
      return jsonError(c, 400, message);
    }
  });

  app.post(`${P}/admin/blog/rebuild`, async (c: any) => {
    const member = await requireMember(c);
    if (!member || member.role !== "guardian") return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "rebuild.blog", 5))) {
      return jsonError(c, 429, "Too many requests");
    }
    triggerBuild("manual rebuild");
    return c.json({ data: { requested: Deno.env.get("NETLIFY_BUILD_HOOK_URL") ? true : false } });
  });
}
