// Newsletter routes for the alana-website-guardian Edge Function.
// Public: subscribe (double opt-in), confirm, unsubscribe (also one-click), Resend webhook.
// Guardian only: subscribers (list, add, import, edit, delete), issues, preview, test and send.
import type { BlogDeps } from "./blog.ts";
import { CONTACT_EMAIL, SITE_URL, renderConfirmation, renderNewsletter, type EmailIssue } from "./newsletter-email.ts";

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const WALLET_RE = /^0x[a-fA-F0-9]{40}$/;
// Every wallet has an Ethermail inbox at <address>@ethermail.io, so a wallet alone is enough.
const ethermailAddress = (wallet: string) => `${wallet.toLowerCase()}@ethermail.io`;

// An ENS name (stella.eth) also has an Ethermail inbox, at <name>@ethermail.io.
const ENS_RE = /^(?:[a-z0-9-]+\.)+eth$/;

// Accepts an email, a wallet, an ENS name, or both email and wallet. A wallet without an email is mailed through Ethermail.
function resolveContact(emailInput: unknown, walletInput: unknown): { email: string; wallet: string | null } | null {
  const rawEmail = clean(emailInput, 254)?.toLowerCase() ?? "";
  const rawWallet = clean(walletInput, 64)?.toLowerCase() ?? "";
  let wallet = WALLET_RE.test(rawWallet) ? rawWallet : null;
  const ens = ENS_RE.test(rawWallet) ? rawWallet : null; // the wallet field also accepts an ENS name
  let email = rawEmail;
  if (WALLET_RE.test(rawEmail)) { wallet = wallet ?? rawEmail; email = ""; } // a wallet typed into the email field
  if (ENS_RE.test(rawEmail)) email = `${rawEmail}@ethermail.io`; // an ENS name typed into the email field
  if (!email && ens) email = `${ens}@ethermail.io`;
  if (!email && wallet) email = ethermailAddress(wallet);
  return EMAIL_RE.test(email) ? { email, wallet } : null;
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["pending", "active", "unsubscribed", "bounced", "complained"];
const BATCH_SIZE = 100;
const SEND_BUDGET_MS = 100_000; // stop before the Edge Function time limit; the admin UI continues

const SUBSCRIBER_FIELDS =
  "id,email,name,wallet_address,status,source,consent_at,confirmed_at,unsubscribed_at,created_at";
const ISSUE_FIELDS =
  "id,subject,preheader,header_image_url,title,subtitle,author_name,published_label,body_html,body_json,post_id,cta_url,status,recipients_count,sent_count,failed_count,sent_at,created_at,updated_at";

function token(bytes = 24): string {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(data).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function clean(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return text ? text.slice(0, max) : null;
}

function cleanUrl(value: unknown): string | null {
  const text = clean(value, 2048);
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function registerNewsletterRoutes(deps: BlogDeps) {
  const { app, routePrefix, supabase, requireMember, enforceRateLimit, audit, jsonError } = deps;
  const P = routePrefix;
  const functionBase = `${Deno.env.get("SUPABASE_URL")}/functions/v1${routePrefix}`;

  const from = () => Deno.env.get("NEWSLETTER_FROM")?.trim();
  const replyTo = () => Deno.env.get("NEWSLETTER_REPLY_TO")?.trim() || CONTACT_EMAIL;
  const resendKey = () => Deno.env.get("RESEND_API_KEY")?.trim();

  async function requireGuardian(c: any) {
    const member = await requireMember(c);
    return member && member.role === "guardian" ? member : null;
  }

  // Viewing the newsletter area is open to every member; sending and editing stay Guardian-only.
  async function requireViewer(c: any) {
    return await requireMember(c);
  }
  const maskEmail = (e: string) => e.replace(/^(.).*(@.*)$/, "$1•••$2");
  const maskWallet = (w: string | null) => (w ? `${w.slice(0, 6)}…${w.slice(-4)}` : null);

  // ---------- Resend
  async function resendSend(message: Record<string, unknown>): Promise<{ id?: string; error?: string }> {
    const key = resendKey();
    if (!key || !from()) return { error: "Email sending is not configured" };
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: from(), reply_to: replyTo(), ...message }),
    });
    const body = await res.json().catch(() => ({}));
    return res.ok ? { id: body.id } : { error: body.message || `Resend responded ${res.status}` };
  }

  // Up to 100 emails per request. Permissive validation reports bad addresses per
  // recipient instead of failing the whole batch.
  async function resendBatch(messages: Record<string, unknown>[], idempotencyKey: string):
    Promise<{ ids: (string | null)[]; errors: Map<number, string>; fatal?: string }> {
    const key = resendKey();
    if (!key || !from()) return { ids: [], errors: new Map(), fatal: "Email sending is not configured" };
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
        "x-batch-validation": "permissive",
      },
      body: JSON.stringify(messages.map((m) => ({ from: from(), reply_to: replyTo(), ...m }))),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ids: [], errors: new Map(), fatal: body.message || `Resend responded ${res.status}` };
    const errors = new Map<number, string>();
    for (const e of body.errors ?? []) errors.set(e.index, e.message ?? "Rejected");
    const ids: (string | null)[] = new Array(messages.length).fill(null);
    let cursor = 0;
    for (let i = 0; i < messages.length; i++) {
      if (errors.has(i)) continue;
      ids[i] = body.data?.[cursor++]?.id ?? null;
    }
    return { ids, errors };
  }

  const confirmUrl = (t: string) => `${SITE_URL}/newsletter/confirm?token=${t}`;
  const unsubscribeUrl = (t: string) => `${SITE_URL}/newsletter/unsubscribe?token=${t}`;
  const oneClickUrl = (t: string) => `${functionBase}/public/newsletter/unsubscribe-one-click?token=${t}`;

  async function sendConfirmation(email: string, confirmToken: string) {
    const mail = renderConfirmation(confirmUrl(confirmToken));
    return resendSend({ to: [email], subject: mail.subject, html: mail.html, text: mail.text });
  }

  // ---------- Public
  app.post(`${P}/public/newsletter/subscribe`, async (c: any) => {
    const body = await c.req.json().catch(() => ({}));
    const ok = () => c.json({ data: { ok: true } });
    // Honeypot: real visitors never see or fill this field.
    if (typeof body.website === "string" && body.website.trim() !== "") return ok();

    const contact = resolveContact(body.email, body.wallet);
    if (!contact) return jsonError(c, 400, "Enter a valid email address, ENS name or wallet address");
    const { email, wallet } = contact;
    const ip = (c.req.header("x-forwarded-for") ?? "unknown").split(",")[0].trim();
    if (!(await enforceRateLimit(`ip:${ip}`, "newsletter.subscribe", 6))) return jsonError(c, 429, "Too many attempts. Please try again in a minute.");
    if (!(await enforceRateLimit(`mail:${email}`, "newsletter.subscribe.email", 2))) return ok();

    const name = clean(body.name, 120);

    const existing = await supabase.from("blog_subscribers")
      .select("id,status,confirm_token").eq("email", email).maybeSingle();
    if (existing.error) return jsonError(c, 500, "Unable to subscribe right now");

    let confirmToken: string | null = null;
    if (!existing.data) {
      confirmToken = token();
      const inserted = await supabase.from("blog_subscribers").insert({
        email, name, wallet_address: wallet, status: "pending", source: "website",
        consent_at: new Date().toISOString(), confirm_token: confirmToken, unsubscribe_token: token(),
      });
      if (inserted.error) return jsonError(c, 500, "Unable to subscribe right now");
    } else if (existing.data.status === "pending") {
      confirmToken = existing.data.confirm_token ?? token();
      await supabase.from("blog_subscribers").update({ confirm_token: confirmToken, updated_at: new Date().toISOString() }).eq("id", existing.data.id);
    } else if (existing.data.status === "unsubscribed") {
      // They are asking to come back: start a fresh double opt-in.
      confirmToken = token();
      await supabase.from("blog_subscribers").update({
        status: "pending", confirm_token: confirmToken, consent_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }).eq("id", existing.data.id);
    }
    // Active, bounced and complained addresses get the same neutral answer.
    if (confirmToken) {
      const sent = await sendConfirmation(email, confirmToken);
      if (sent.error) console.error("Confirmation email failed", sent.error);
    }
    return ok();
  });

  app.post(`${P}/public/newsletter/confirm`, async (c: any) => {
    const body = await c.req.json().catch(() => ({}));
    const t = typeof body.token === "string" ? body.token : "";
    if (!/^[a-f0-9]{16,64}$/.test(t)) return c.json({ data: { status: "invalid" } });
    const found = await supabase.from("blog_subscribers").select("id,status").eq("confirm_token", t).maybeSingle();
    if (found.error || !found.data) return c.json({ data: { status: "invalid" } });
    if (found.data.status === "active") return c.json({ data: { status: "already" } });
    if (found.data.status !== "pending") return c.json({ data: { status: "invalid" } });
    await supabase.from("blog_subscribers").update({
      status: "active", confirmed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq("id", found.data.id);
    return c.json({ data: { status: "confirmed" } });
  });

  async function unsubscribeByToken(t: string): Promise<boolean> {
    if (!/^[a-f0-9]{16,64}$/.test(t)) return false;
    const result = await supabase.from("blog_subscribers").update({
      status: "unsubscribed", unsubscribed_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    }).eq("unsubscribe_token", t).select("id");
    return !result.error && (result.data?.length ?? 0) > 0;
  }

  app.post(`${P}/public/newsletter/unsubscribe`, async (c: any) => {
    const body = await c.req.json().catch(() => ({}));
    const done = await unsubscribeByToken(typeof body.token === "string" ? body.token : "");
    return c.json({ data: { status: done ? "unsubscribed" : "invalid" } });
  });

  // RFC 8058 one-click unsubscribe: mail providers POST here straight from the inbox.
  app.post(`${P}/public/newsletter/unsubscribe-one-click`, async (c: any) => {
    const done = await unsubscribeByToken(c.req.query("token") ?? "");
    return c.json({ data: { status: done ? "unsubscribed" : "invalid" } });
  });

  // Resend webhook (Svix signatures): hard bounces and spam complaints stop future sends.
  app.post(`${P}/public/newsletter/webhook`, async (c: any) => {
    const secret = Deno.env.get("RESEND_WEBHOOK_SECRET")?.trim();
    if (!secret) return jsonError(c, 503, "Webhook is not configured");
    const raw = await c.req.text();
    const id = c.req.header("svix-id") ?? "";
    const timestamp = c.req.header("svix-timestamp") ?? "";
    const signatures = (c.req.header("svix-signature") ?? "").split(" ");
    if (!id || !timestamp || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return jsonError(c, 400, "Invalid webhook");
    const keyBytes = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (ch) => ch.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${raw}`));
    const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
    if (!signatures.some((s) => s.split(",")[1] === expected)) return jsonError(c, 401, "Invalid signature");

    const event = JSON.parse(raw);
    const to = Array.isArray(event.data?.to) ? String(event.data.to[0] ?? "").toLowerCase() : "";
    if (to) {
      if (event.type === "email.complained") {
        await supabase.from("blog_subscribers").update({ status: "complained", updated_at: new Date().toISOString() }).eq("email", to);
      } else if (event.type === "email.bounced" && event.data?.bounce?.type !== "Transient") {
        await supabase.from("blog_subscribers").update({ status: "bounced", updated_at: new Date().toISOString() }).eq("email", to);
      }
    }
    return c.json({ data: { ok: true } });
  });

  // ---------- Admin: subscribers
  app.get(`${P}/admin/newsletter/subscribers`, async (c: any) => {
    const member = await requireViewer(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    const status = c.req.query("status");
    const q = (c.req.query("q") ?? "").trim().toLowerCase().replace(/[%,()]/g, "");
    const page = Math.max(0, Number(c.req.query("page") ?? 0) || 0);
    const size = Math.min(200, Math.max(10, Number(c.req.query("size") ?? 50) || 50));

    let query = supabase.from("blog_subscribers").select(SUBSCRIBER_FIELDS, { count: "exact" });
    if (STATUSES.includes(status)) query = query.eq("status", status);
    if (q) query = query.or(`email.ilike.%${q}%,name.ilike.%${q}%`);
    const list = await query.order("created_at", { ascending: false }).range(page * size, page * size + size - 1);
    if (list.error) return jsonError(c, 500, "Unable to load subscribers");

    const counts: Record<string, number> = {};
    await Promise.all(STATUSES.map(async (s) => {
      const r = await supabase.from("blog_subscribers").select("id", { count: "exact", head: true }).eq("status", s);
      counts[s] = r.count ?? 0;
    }));
    // Only Guardians see real addresses; other members see the list with masked contact data.
    const rows = member.role === "guardian"
      ? list.data ?? []
      : (list.data ?? []).map((r: any) => ({ ...r, email: maskEmail(String(r.email ?? "")), wallet_address: maskWallet(r.wallet_address) }));
    return c.json({ data: rows, total: list.count ?? 0, counts });
  });

  app.post(`${P}/admin/newsletter/subscribers/add`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireGuardian(c);
    if (!member) return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "write.subscribers", 60))) return jsonError(c, 429, "Too many changes");
    const body = await c.req.json().catch(() => ({}));
    const contact = resolveContact(body.email, body.wallet);
    if (!contact) return jsonError(c, 400, "Enter a valid email address or a wallet address");
    const { email, wallet } = contact;
    // "pending" sends the normal confirmation email; "active" records consent the admin already holds.
    const asPending = body.status === "pending";
    const now = new Date().toISOString();
    const confirmToken = asPending ? token() : null;
    const inserted = await supabase.from("blog_subscribers").insert({
      email, name: clean(body.name, 120), wallet_address: wallet,
      status: asPending ? "pending" : "active", source: "manual",
      consent_at: now, confirmed_at: asPending ? null : now,
      confirm_token: confirmToken, unsubscribe_token: token(),
    }).select(SUBSCRIBER_FIELDS).single();
    if (inserted.error) {
      return jsonError(c, 400, inserted.error.code === "23505" ? "That email is already on the list" : "Unable to add subscriber");
    }
    if (asPending && confirmToken) await sendConfirmation(email, confirmToken);
    await audit(member.walletAddress, "create", "subscribers", inserted.data.id, true, requestId);
    return c.json({ data: inserted.data });
  });

  // CSV import: the browser parses the file and sends rows in chunks.
  app.post(`${P}/admin/newsletter/subscribers/import`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireGuardian(c);
    if (!member) return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "import.subscribers", 30))) return jsonError(c, 429, "Too many requests");
    const body = await c.req.json().catch(() => ({}));
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, 500) : [];
    const source = clean(body.source, 40) ?? "import";

    const seen = new Set<string>();
    const records: Record<string, unknown>[] = [];
    let invalid = 0;
    for (const row of rows) {
      const contact = resolveContact(row?.email, row?.wallet);
      if (!contact) { invalid++; continue; }
      const { email, wallet } = contact;
      if (seen.has(email)) continue;
      seen.add(email);
      const when = row?.date && !Number.isNaN(Date.parse(row.date)) ? new Date(row.date).toISOString() : new Date().toISOString();
      const status = STATUSES.includes(row?.status) ? row.status : "active";
      records.push({
        email,
        name: clean(row?.name, 120),
        wallet_address: wallet,
        status,
        source,
        consent_at: when,
        confirmed_at: status === "active" ? when : null,
        unsubscribed_at: status === "unsubscribed" ? when : null,
        unsubscribe_token: token(),
      });
    }
    let added = 0;
    if (records.length > 0) {
      const result = await supabase.from("blog_subscribers")
        .upsert(records, { onConflict: "email", ignoreDuplicates: true }).select("id");
      if (result.error) return jsonError(c, 400, "Import failed");
      added = result.data?.length ?? 0;
    }
    await audit(member.walletAddress, "import", "subscribers", `${added}/${rows.length}`, true, requestId);
    return c.json({ data: { added, skipped: records.length - added, invalid, received: rows.length } });
  });

  app.post(`${P}/admin/newsletter/subscribers/update`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireGuardian(c);
    if (!member) return jsonError(c, 401, "Guardian session is invalid or expired");
    const body = await c.req.json().catch(() => ({}));
    if (typeof body.id !== "string" || !UUID_RE.test(body.id)) return jsonError(c, 400, "Missing subscriber ID");
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (STATUSES.includes(body.status)) {
      update.status = body.status;
      if (body.status === "active") update.confirmed_at = new Date().toISOString();
      if (body.status === "unsubscribed") update.unsubscribed_at = new Date().toISOString();
    }
    if ("name" in body) update.name = clean(body.name, 120);
    if ("wallet" in body) update.wallet_address = typeof body.wallet === "string" && WALLET_RE.test(body.wallet.trim()) ? body.wallet.trim().toLowerCase() : null;
    const result = await supabase.from("blog_subscribers").update(update).eq("id", body.id).select(SUBSCRIBER_FIELDS).single();
    if (result.error) return jsonError(c, 400, "Unable to update subscriber");
    await audit(member.walletAddress, "update", "subscribers", body.id, true, requestId);
    return c.json({ data: result.data });
  });

  app.post(`${P}/admin/newsletter/subscribers/delete`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireGuardian(c);
    if (!member) return jsonError(c, 401, "Guardian session is invalid or expired");
    const body = await c.req.json().catch(() => ({}));
    if (typeof body.id !== "string" || !UUID_RE.test(body.id)) return jsonError(c, 400, "Missing subscriber ID");
    const result = await supabase.from("blog_subscribers").delete().eq("id", body.id);
    if (result.error) return jsonError(c, 400, "Unable to delete subscriber");
    await audit(member.walletAddress, "delete", "subscribers", body.id, true, requestId);
    return c.json({ data: { deleted: true } });
  });

  // ---------- Admin: issues
  app.get(`${P}/admin/newsletter/issues`, async (c: any) => {
    const member = await requireViewer(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    const result = await supabase.from("newsletter_issues")
      .select("id,subject,title,status,post_id,recipients_count,sent_count,failed_count,sent_at,updated_at,header_image_url")
      .order("updated_at", { ascending: false }).limit(200);
    if (result.error) return jsonError(c, 500, "Unable to load issues");
    return c.json({ data: result.data ?? [] });
  });

  app.get(`${P}/admin/newsletter/issues/:id`, async (c: any) => {
    const member = await requireViewer(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    const id = c.req.param("id");
    if (!UUID_RE.test(id)) return jsonError(c, 400, "Invalid issue ID");
    const result = await supabase.from("newsletter_issues").select(ISSUE_FIELDS).eq("id", id).maybeSingle();
    if (result.error || !result.data) return jsonError(c, 404, "Issue not found");
    return c.json({ data: result.data });
  });

  function issueFromBody(body: any): EmailIssue & { post_id: string | null; body_json: unknown } {
    return {
      subject: clean(body.subject, 200) ?? "",
      preheader: clean(body.preheader, 200),
      header_image_url: cleanUrl(body.header_image_url),
      title: clean(body.title, 300) ?? "",
      subtitle: clean(body.subtitle, 500),
      author_name: clean(body.author_name, 160),
      published_label: clean(body.published_label, 80),
      body_html: typeof body.body_html === "string" ? body.body_html.slice(0, 1_000_000) : "",
      cta_url: cleanUrl(body.cta_url),
      post_id: typeof body.post_id === "string" && UUID_RE.test(body.post_id) ? body.post_id : null,
      body_json: body.body_json && typeof body.body_json === "object" ? body.body_json : null,
    };
  }

  app.post(`${P}/admin/newsletter/issues/save`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireGuardian(c);
    if (!member) return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "write.issues", 60))) return jsonError(c, 429, "Too many changes");
    const body = await c.req.json().catch(() => ({}));
    const fields = { ...issueFromBody(body), updated_at: new Date().toISOString() };
    const id = typeof body.id === "string" && UUID_RE.test(body.id) ? body.id : null;
    if (id) {
      const current = await supabase.from("newsletter_issues").select("status").eq("id", id).maybeSingle();
      if (current.data && current.data.status !== "draft") return jsonError(c, 400, "A sent issue can no longer be edited");
    }
    const result = id
      ? await supabase.from("newsletter_issues").update(fields).eq("id", id).select(ISSUE_FIELDS).single()
      : await supabase.from("newsletter_issues").insert({ ...fields, created_by: member.walletAddress.toLowerCase() }).select(ISSUE_FIELDS).single();
    if (result.error) return jsonError(c, 400, "Unable to save the issue");
    await audit(member.walletAddress, id ? "update" : "create", "newsletter", result.data.id, true, requestId);
    return c.json({ data: result.data });
  });

  app.post(`${P}/admin/newsletter/issues/delete`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireGuardian(c);
    if (!member) return jsonError(c, 401, "Guardian session is invalid or expired");
    const body = await c.req.json().catch(() => ({}));
    if (typeof body.id !== "string" || !UUID_RE.test(body.id)) return jsonError(c, 400, "Missing issue ID");
    const result = await supabase.from("newsletter_issues").delete().eq("id", body.id).eq("status", "draft").select("id");
    if (result.error || !result.data?.length) return jsonError(c, 400, "Only drafts can be deleted");
    await audit(member.walletAddress, "delete", "newsletter", body.id, true, requestId);
    return c.json({ data: { deleted: true } });
  });

  app.post(`${P}/admin/newsletter/preview`, async (c: any) => {
    const member = await requireViewer(c);
    if (!member) return jsonError(c, 401, "Session is invalid or expired");
    const previewBody = await c.req.json().catch(() => ({}));
    const issue = issueFromBody(previewBody);
    issue.published_label = clean(previewBody.date_label, 80) ?? issue.published_label;
    const mail = renderNewsletter(issue, `${SITE_URL}/newsletter/unsubscribe?token=preview`);
    return c.json({ data: { html: mail.html } });
  });

  app.post(`${P}/admin/newsletter/test`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireGuardian(c);
    if (!member) return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "send.test", 10))) return jsonError(c, 429, "Too many test sends");
    const body = await c.req.json().catch(() => ({}));
    const to = clean(body.to, 254)?.toLowerCase() ?? "";
    if (!EMAIL_RE.test(to)) return jsonError(c, 400, "Enter a valid email address");
    const issue = issueFromBody(body);
    issue.published_label = clean(body.date_label, 80) ?? issue.published_label;
    if (!issue.subject || !issue.title) return jsonError(c, 400, "Add a subject and a title first");
    const mail = renderNewsletter(issue, `${SITE_URL}/newsletter/unsubscribe?token=test`);
    const sent = await resendSend({ to: [to], subject: `[Test] ${issue.subject}`, html: mail.html, text: mail.text });
    if (sent.error) return jsonError(c, 502, sent.error);
    await audit(member.walletAddress, "test", "newsletter", to, true, requestId);
    return c.json({ data: { sent: true } });
  });

  // Sends in batches and can be called repeatedly: each call continues where the
  // last one stopped, so an interrupted send never mails anyone twice.
  app.post(`${P}/admin/newsletter/send`, async (c: any) => {
    const requestId = crypto.randomUUID();
    const member = await requireGuardian(c);
    if (!member) return jsonError(c, 401, "Guardian session is invalid or expired");
    if (!(await enforceRateLimit(member.walletAddress, "send.issue", 30))) return jsonError(c, 429, "Too many requests");
    const body = await c.req.json().catch(() => ({}));
    const id = typeof body.id === "string" && UUID_RE.test(body.id) ? body.id : null;
    if (!id) return jsonError(c, 400, "Missing issue ID");
    const started = Date.now();

    const found = await supabase.from("newsletter_issues").select(ISSUE_FIELDS).eq("id", id).maybeSingle();
    if (found.error || !found.data) return jsonError(c, 404, "Issue not found");
    const issue = found.data;
    // The date line is the day of sending.
    issue.published_label = clean(body.date_label, 80) ??
      new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
    if (issue.status === "sent") return jsonError(c, 400, "This issue was already sent");
    if (!issue.subject || !issue.title) return jsonError(c, 400, "Add a subject and a title first");
    if (!resendKey() || !from()) return jsonError(c, 503, "Email sending is not configured");

    const active = await supabase.from("blog_subscribers").select("id", { count: "exact", head: true }).eq("status", "active");
    if (issue.status === "draft") {
      await supabase.from("newsletter_issues").update({ status: "sending", recipients_count: active.count ?? 0, updated_at: new Date().toISOString() }).eq("id", id);
    }

    let cursor: string | null = null;
    let finished = false;
    while (Date.now() - started < SEND_BUDGET_MS) {
      let q = supabase.from("blog_subscribers").select("id,email,unsubscribe_token").eq("status", "active").order("id").limit(BATCH_SIZE);
      if (cursor) q = q.gt("id", cursor);
      const page = await q;
      if (page.error) return jsonError(c, 500, "Unable to load recipients");
      const rows = page.data ?? [];
      if (rows.length === 0) { finished = true; break; }
      cursor = rows[rows.length - 1].id;

      const logged = await supabase.from("newsletter_send_log").select("subscriber_id").eq("issue_id", id).in("subscriber_id", rows.map((r: any) => r.id));
      const done = new Set((logged.data ?? []).map((r: any) => r.subscriber_id));
      const todo = rows.filter((r: any) => !done.has(r.id));
      if (todo.length > 0) {
        const messages = todo.map((r: any) => {
          const mail = renderNewsletter(issue, unsubscribeUrl(r.unsubscribe_token));
          return {
            to: [r.email],
            subject: issue.subject,
            html: mail.html,
            text: mail.text,
            headers: {
              "List-Unsubscribe": `<${oneClickUrl(r.unsubscribe_token)}>, <mailto:${CONTACT_EMAIL}?subject=unsubscribe>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          };
        });
        const result = await resendBatch(messages, `${id}:${todo[0].id}:${todo.length}`);
        if (result.fatal) {
          await audit(member.walletAddress, "send", "newsletter", id, false, requestId, result.fatal);
          return jsonError(c, 502, `Sending stopped: ${result.fatal}. Press send again to continue.`);
        }
        await supabase.from("newsletter_send_log").insert(todo.map((r: any, i: number) => ({
          issue_id: id,
          subscriber_id: r.id,
          status: result.errors.has(i) ? "failed" : "sent",
          resend_id: result.ids[i],
          error: result.errors.get(i) ?? null,
        })));
        await sleep(600); // Resend allows two requests per second
      }
      if (rows.length < BATCH_SIZE) { finished = true; break; }
    }

    const counts = await Promise.all(["sent", "failed"].map((s) =>
      supabase.from("newsletter_send_log").select("id", { count: "exact", head: true }).eq("issue_id", id).eq("status", s)));
    const sentCount = counts[0].count ?? 0;
    const failedCount = counts[1].count ?? 0;
    const update: Record<string, unknown> = { sent_count: sentCount, failed_count: failedCount, updated_at: new Date().toISOString() };
    if (finished) { update.status = "sent"; update.sent_at = new Date().toISOString(); }
    await supabase.from("newsletter_issues").update(update).eq("id", id);
    if (finished) await audit(member.walletAddress, "send", "newsletter", id, true, requestId);
    return c.json({ data: { done: finished, sent: sentCount, failed: failedCount, recipients: active.count ?? 0 } });
  });
}
