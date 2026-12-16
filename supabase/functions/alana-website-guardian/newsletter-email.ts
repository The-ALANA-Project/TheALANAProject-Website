// Email templates for the newsletter. Table-based layout with inline styles, so it
// renders in Gmail, Apple Mail and Outlook. Social links are plain text links.
import sanitizeHtml from "npm:sanitize-html@2.17.0";

export const SITE_URL = "https://the-alana-project.xyz";
export const LOGO_URL = `${SITE_URL}/email/alana-logo.png`;
export const CONTACT_EMAIL = "contact@the-alana-project.xyz";

const SOCIALS: [string, string][] = [
  ["Website", "https://the-alana-project.xyz/"],
  ["TikTok", "https://www.tiktok.com/@the_alana_project"],
  ["LinkedIn", "https://www.linkedin.com/company/the-alana-project/"],
  ["YouTube", "https://www.youtube.com/channel/UCD15TuEOTarAN9JATOQOd1A"],
  ["Telegram", "https://t.me/+1To9sD5l3T8zMjIy"],
  ["Instagram", "https://www.instagram.com/the_alana_project/"],
  ["GitHub", "https://github.com/the-alana-project"],
];

const INK = "#262424";
const MUTED = "#4f4b4b";
const LAVENDER = "#DCC2FE"; // Digital Lavender, the brand accent: page background on the sides
const PAPER = "#F3F3F3"; // ALANA off-white: the centre column
const SANS = "Roboto, Helvetica, Arial, sans-serif";
// Same shape as the website buttons (small top-left, square top-right, large bottom-right).
// The dark outline keeps the lavender fill visible on the lavender email background.
const BUTTON = `display:inline-block;padding:13px 28px;background:${"#DCC2FE"};border:1px solid ${"#262424"};border-radius:4px 0 24px 4px;font-family:Roboto, Helvetica, Arial, sans-serif;font-size:14px;font-weight:500;letter-spacing:0.04em;color:${"#262424"};text-decoration:none;`;
const MONO = "'Roboto Mono', Menlo, 'Courier New', monospace";

export const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Resize and re-encode images served from the Pinata gateway so they stay light
// and render everywhere (no WebP/AVIF/SVG in email).
function emailImage(url: string, width: number, jpeg = false): string {
  try {
    const u = new URL(url);
    if (!u.hostname.endsWith("mypinata.cloud")) return url;
    u.searchParams.set("img-width", String(width));
    u.searchParams.set("img-quality", "82");
    if (jpeg) u.searchParams.set("img-format", "jpeg");
    return u.toString();
  } catch {
    return url;
  }
}

const P = `margin:0 0 20px;font-family:${SANS};font-size:17px;line-height:1.7;color:${INK};`;
const STYLE: Record<string, string> = {
  p: P,
  h2: `margin:36px 0 14px;font-family:${SANS};font-size:25px;line-height:1.3;font-weight:700;color:${INK};`,
  h3: `margin:30px 0 12px;font-family:${SANS};font-size:21px;line-height:1.35;font-weight:700;color:${INK};`,
  h4: `margin:26px 0 10px;font-family:${SANS};font-size:18px;line-height:1.4;font-weight:700;color:${INK};`,
  blockquote: `margin:0 0 20px;padding:0 0 0 16px;border-left:3px solid ${INK};font-family:${SANS};font-size:17px;line-height:1.7;color:${INK};`,
  ul: `margin:0 0 20px;padding:0 0 0 24px;font-family:${SANS};font-size:17px;line-height:1.7;color:${INK};`,
  ol: `margin:0 0 20px;padding:0 0 0 24px;font-family:${SANS};font-size:17px;line-height:1.7;color:${INK};`,
  li: `margin:0 0 8px;`,
  pre: `margin:0 0 20px;padding:12px 14px;background:rgba(255,255,255,0.55);font-family:${MONO};font-size:14px;line-height:1.5;color:${INK};white-space:pre-wrap;`,
  code: `font-family:${MONO};font-size:15px;background:rgba(255,255,255,0.55);padding:1px 4px;`,
  hr: `border:0;border-top:1px solid ${INK};margin:28px 0;`,
};

const CELL = `border:1px solid ${INK};padding:8px 12px;font-family:${SANS};font-size:15px;line-height:1.5;color:${INK};text-align:left;vertical-align:top;`;
const unescapeAttr = (v: string) => v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// Videos cannot play in email, so they become a thumbnail that links to YouTube.
function youtubeBlock(id: string): string {
  const url = `https://www.youtube.com/watch?v=${id}`;
  const thumb = `https://img.youtube.com/vi/${id}/mqdefault.jpg`;
  return `<a href="${url}" style="display:block;text-decoration:none;margin:24px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;"><tr><td align="center" valign="middle" height="288" background="${thumb}" style="height:288px;background-image:url('${thumb}');background-size:cover;background-position:center;background-repeat:no-repeat;border:1px solid ${INK};"><img src="${SITE_URL}/email/play-icon.png" width="64" height="64" alt="Watch video" style="display:inline-block;border:0;" /></td></tr></table></a>`;
}

// Images side by side as real table cells (CSS grid and flexbox do not work in email).
function galleryBlock(urls: string[]): string {
  const width = Math.floor(100 / Math.max(urls.length, 1));
  const cells = urls
    .map((u, i) => `<td width="${width}%" valign="top" style="padding:0 ${i === urls.length - 1 ? 0 : 8}px 0 0;"><img src="${esc(emailImage(u, 520))}" alt="" style="display:block;width:100%;height:auto;border:0;" /></td>`)
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:24px 0;"><tr>${cells}</tr></table>`;
}

export function emailBody(html: string): string {
  // Blocks that need table markup are swapped for tokens before sanitising, then rebuilt from validated data.
  const blocks: string[] = [];
  const token = (markup: string) => `[[[ALANA-BLOCK-${blocks.push(markup) - 1}]]]`;
  const prepared = html
    .replace(/<div[^>]*\sdata-youtube="([^"]*)"[^>]*>[\s\S]*?<\/div>/gi, (_m, id: string) =>
      /^[\w-]{11}$/.test(id) ? token(youtubeBlock(id)) : "")
    .replace(/<div[^>]*\sdata-gallery="([^"]*)"[^>]*>[\s\S]*?<\/div>/gi, (_m, raw: string) => {
      try {
        const list = JSON.parse(unescapeAttr(raw));
        const urls = (Array.isArray(list) ? list : []).filter((u) => typeof u === "string" && /^https:\/\//i.test(u)).slice(0, 4);
        return urls.length ? token(galleryBlock(urls)) : "";
      } catch { return ""; }
    });

  const withStyle = (tag: string) => (_t: string, attribs: Record<string, string>) => ({
    tagName: tag,
    attribs: { ...(tag === "a" && attribs.href ? { href: attribs.href } : {}), style: STYLE[tag] ?? "" },
  });
  const transform: Record<string, any> = {};
  for (const tag of Object.keys(STYLE)) transform[tag] = withStyle(tag);
  const has = (attribs: Record<string, string>, name: string) => name in attribs;
  transform.a = (_t: string, attribs: Record<string, string>) => ({
    tagName: "a",
    attribs: { href: attribs.href ?? "", style: has(attribs, "data-email-button") ? BUTTON : `color:${INK};text-decoration:underline;` },
  });
  transform.div = (_t: string, attribs: Record<string, string>) => ({
    tagName: "div",
    attribs: {
      style: has(attribs, "data-email-button") ? "margin:8px 0 28px;"
        : has(attribs, "data-callout") ? `border:1px solid ${INK};margin:0 0 24px;`
        : has(attribs, "data-callout-content") ? "padding:16px 16px 0;"
        : "",
    },
  });
  transform.p = (_t: string, attribs: Record<string, string>) => ({
    tagName: "p",
    attribs: {
      style: has(attribs, "data-callout-title")
        ? `margin:0;padding:12px 16px;background:${LAVENDER};border-bottom:1px solid ${INK};font-family:${SANS};font-size:15px;font-weight:700;color:${INK};`
        : P,
    },
  });
  transform.li = (_t: string, attribs: Record<string, string>) => ({
    tagName: "li",
    attribs: { style: attribs["data-type"] === "taskItem" ? "margin:0 0 8px;list-style:none;" : STYLE.li },
  });
  transform.ul = (_t: string, attribs: Record<string, string>) => ({
    tagName: "ul",
    attribs: { style: attribs["data-type"] === "taskList" ? STYLE.ul.replace("padding:0 0 0 24px", "padding:0") : STYLE.ul },
  });
  transform.span = (_t: string, attribs: Record<string, string>) => ({
    tagName: "span",
    attribs: {
      style: has(attribs, "data-box")
        ? `display:inline-block;width:12px;height:12px;margin-right:10px;vertical-align:middle;border:2px solid ${INK};background-color:${attribs["data-box"] === "1" ? INK : "transparent"};`
        : has(attribs, "data-task-text") ? `display:inline;font-family:${SANS};font-size:17px;line-height:1.7;color:${INK};`
        : "",
    },
  });
  transform.table = () => ({ tagName: "table", attribs: { role: "presentation", width: "100%", cellpadding: "0", cellspacing: "0", style: `width:100%;border-collapse:collapse;margin:0 0 24px;` } });
  transform.th = () => ({ tagName: "th", attribs: { style: `${CELL}background:${LAVENDER};font-weight:700;` } });
  transform.td = () => ({ tagName: "td", attribs: { style: CELL } });
  transform.img = (_t: string, attribs: Record<string, string>) => ({
    tagName: "img",
    attribs: {
      src: attribs.src ? emailImage(attribs.src, 1040) : "",
      alt: attribs.alt ?? "",
      style: "display:block;max-width:100%;height:auto;margin:24px 0;border:0;",
    },
  });
  let out = sanitizeHtml(prepared, {
    allowedTags: ["div", "span", "p", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "a", "ul", "ol", "li", "blockquote", "hr", "img", "br", "code", "pre", "table", "thead", "tbody", "tr", "th", "td"],
    allowedAttributes: { a: ["href", "style"], img: ["src", "alt", "style"], table: ["role", "width", "cellpadding", "cellspacing", "style"], "*": ["style"] },
    allowedSchemes: ["https", "http", "mailto"],
    transformTags: transform,
  });
  // Tighten paragraphs inside table cells, and keep a task item's text on the same line as its box.
  const cellP = `margin:0;font-family:${SANS};font-size:15px;line-height:1.5;color:${INK};`;
  out = out
    .replace(/(<t[dh][^>]*>)([\s\S]*?)(<\/t[dh]>)/g, (_m, open, inner, close) =>
      open + inner.replace(/<p style="[^"]*">/g, `<p style="${cellP}">`) + close)
    .replace(/(<span style="display:inline;[^"]*">)<p style="[^"]*">([\s\S]*?)<\/p>/g, "$1$2");
  out = out.replace(/\[\[\[ALANA-BLOCK-(\d+)\]\]\]/g, (_m, i) => blocks[Number(i)] ?? "");
  return out;
}

function textFromHtml(html: string): string {
  return html
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, label) => `${String(label).replace(/<[^>]+>/g, "").trim() || "Link"} (${href})`)
    .replace(/<\/(p|h\d|li|blockquote|pre|div)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function footer(unsubscribeUrl: string | null): string {
  const links = SOCIALS
    .map(([label, href]) => `<a href="${esc(href)}" style="color:${INK};text-decoration:underline;">${esc(label)}</a>`)
    .join(`<span style="color:${INK};">&nbsp;&nbsp;|&nbsp;&nbsp;</span>`);
  return `
<tr><td style="padding:0 48px;"><div style="border-top:1px solid ${INK};font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td style="padding:32px 48px 8px;">
  <a href="${SITE_URL}" style="text-decoration:none;"><img src="${LOGO_URL}" width="140" alt="ALANA" style="display:block;width:140px;height:auto;border:0;" /></a>
</td></tr>
<tr><td style="padding:12px 48px 0;font-family:${SANS};font-size:14px;line-height:2;color:${INK};">${links}</td></tr>
<tr><td style="padding:24px 48px 0;font-family:${SANS};font-size:13px;line-height:1.6;color:${MUTED};">
  ${unsubscribeUrl
    ? `You are receiving this email because you subscribed to updates from The ALANA Project. If you no longer wish to receive them, you can <a href="${esc(unsubscribeUrl)}" style="color:${MUTED};text-decoration:underline;">unsubscribe at any time</a>.`
    : `You are receiving this email because you asked to receive updates from The ALANA Project.`}
  Questions? Write to <a href="mailto:${CONTACT_EMAIL}" style="color:${MUTED};text-decoration:underline;">${CONTACT_EMAIL}</a>.
</td></tr>
<tr><td style="padding:12px 48px 48px;font-family:${SANS};font-size:12px;line-height:1.6;color:${MUTED};">
  This email is provided for general information only. It does not constitute financial, investment, legal or tax advice, and nothing in it is an offer or a recommendation to buy or sell any asset. Digital assets involve risk; do your own research.
</td></tr>`;
}

function shell(opts: { preheader?: string; subject: string; hero?: string | null; inner: string; unsubscribeUrl: string | null }): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="x-apple-disable-message-reformatting" />
<title>${esc(opts.subject)}</title>
</head>
<body style="margin:0;padding:0;background:${LAVENDER};">
${opts.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(opts.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${LAVENDER};">
${opts.hero
    ? `<tr><td align="center" style="padding:0;font-size:0;line-height:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:1200px;border-bottom:1px solid ${INK};"><tr><td style="padding:0;font-size:0;line-height:0;"><img src="${esc(opts.hero)}" width="1200" alt="" style="display:block;width:100%;max-width:1200px;height:auto;border:0;" /></td></tr></table></td></tr>`
    : ""}
<tr><td align="center" style="padding:0 12px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${PAPER};">
${opts.inner}
${footer(opts.unsubscribeUrl)}
  </table>
</td></tr>
</table>
</body>
</html>`;
}

export interface EmailIssue {
  subject: string;
  preheader: string | null;
  header_image_url: string | null;
  title: string;
  subtitle: string | null;
  author_name: string | null;
  published_label: string | null;
  body_html: string;
  cta_url: string | null;
}

export function renderNewsletter(issue: EmailIssue, unsubscribeUrl: string | null): { html: string; text: string } {
  const writtenBy = `Written by ${issue.author_name?.trim() || "ALANA"}`;
  const meta = [writtenBy, issue.published_label].filter(Boolean).join("  ·  ");
  const hasButton = issue.body_html.includes("data-email-button");
  const body = emailBody(issue.body_html);
  const inner = `
<tr><td style="padding:40px 48px 0;">
  <h1 style="margin:0 0 12px;font-family:${SANS};font-size:32px;line-height:1.2;font-weight:700;color:${INK};">${esc(issue.title)}</h1>
  ${issue.subtitle ? `<p style="margin:0 0 20px;font-family:${SANS};font-size:20px;line-height:1.4;color:${MUTED};">${esc(issue.subtitle)}</p>` : ""}
  <p style="margin:0;font-family:${MONO};font-size:13px;letter-spacing:0.03em;color:${MUTED};">${esc(meta)}</p>
</td></tr>
<tr><td style="padding:28px 48px 0;"><div style="border-top:1px solid ${INK};font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td style="padding:32px 48px 8px;">${body}</td></tr>
${issue.cta_url && !hasButton
    ? `<tr><td style="padding:8px 48px 44px;"><a href="${esc(issue.cta_url)}" style="${BUTTON}">Read Now</a></td></tr>`
    : `<tr><td style="padding:0 48px 32px;font-size:0;line-height:0;">&nbsp;</td></tr>`}`;

  const html = shell({
    preheader: issue.preheader ?? undefined,
    subject: issue.subject,
    hero: issue.header_image_url ? emailImage(issue.header_image_url, 2000, true) : null,
    inner,
    unsubscribeUrl,
  });
  const text = [
    issue.title,
    issue.subtitle ?? "",
    meta,
    "",
    textFromHtml(body),
    issue.cta_url && !hasButton ? `\nRead Now: ${issue.cta_url}` : "",
    "",
    "---",
    SOCIALS.map(([l, h]) => `${l}: ${h}`).join("\n"),
    "",
    unsubscribeUrl ? `Unsubscribe: ${unsubscribeUrl}` : "",
    `Questions? ${CONTACT_EMAIL}`,
    "This email is provided for general information only and does not constitute financial, investment, legal or tax advice.",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
  return { html, text };
}

export function renderConfirmation(confirmUrl: string): { html: string; text: string; subject: string } {
  const subject = "Please confirm your subscription";
  const inner = `
<tr><td style="padding:48px 48px 0;">
  <h1 style="margin:0 0 16px;font-family:${SANS};font-size:28px;line-height:1.25;font-weight:700;color:${INK};">Confirm your subscription</h1>
  <p style="${P}">Thanks for your interest in The ALANA Project. Please confirm your email address to start receiving our stories and updates.</p>
  <p style="margin:28px 0 32px;"><a href="${esc(confirmUrl)}" style="${BUTTON}">CONFIRM SUBSCRIPTION</a></p>
  <p style="margin:0 0 32px;font-family:${SANS};font-size:14px;line-height:1.6;color:${MUTED};">If you did not sign up, you can ignore this email and nothing will happen.</p>
</td></tr>`;
  return {
    subject,
    html: shell({ subject, inner, unsubscribeUrl: null }),
    text: `Confirm your subscription\n\nThanks for your interest in The ALANA Project. Please confirm your email address:\n${confirmUrl}\n\nIf you did not sign up, you can ignore this email.\n\nQuestions? ${CONTACT_EMAIL}`,
  };
}
