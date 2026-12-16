// Arweave archiving helpers. The Wander wallet signs inside its extension, so no
// key ever reaches this page or the server. The Turbo SDK is loaded on demand.

export const WANDER_PERMISSIONS = ['ACCESS_ADDRESS', 'ACCESS_PUBLIC_KEY', 'SIGN_TRANSACTION', 'SIGNATURE'];
export const TOPUP_URL = 'https://turbo-topup.com';
export const arweaveUrl = (txId: string) => `https://arweave.net/${txId}`;

const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface ArchiveSource {
  slug: string;
  title: string;
  subtitle: string | null;
  hero_image_url: string | null;
  author_name: string | null;
  published_at: string | null;
  body_html: string | null;
}

/** A standalone page: byline, original publish date, no site CSS or scripts. */
export function buildArchiveHtml(p: ArchiveSource): string {
  const date = p.published_at
    ? new Date(p.published_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';
  const body = String(p.body_html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(p.title)} | The ALANA Project</title>
<style>
body{margin:0;background:#f3f3f3;color:#262424;font:18px/1.7 Georgia,'Times New Roman',serif}
main{max-width:720px;margin:0 auto;padding:48px 24px}
h1{font:700 34px/1.2 Helvetica,Arial,sans-serif;margin:0 0 8px}
h2,h3,h4{font-family:Helvetica,Arial,sans-serif;line-height:1.3}
.sub{font:20px/1.4 Helvetica,Arial,sans-serif;color:#6b6767;margin:0 0 20px}
.by{font:14px Helvetica,Arial,sans-serif;color:#6b6767;margin:0 0 32px;padding-bottom:24px;border-bottom:1px solid #262424}
img{max-width:100%;height:auto}a{color:#262424}
blockquote{border-left:3px solid #262424;margin-left:0;padding-left:16px}
pre,code{background:#e6e6e6;padding:2px 4px}table{border-collapse:collapse}td,th{border:1px solid #262424;padding:6px 10px}
footer{margin-top:48px;padding-top:16px;border-top:1px solid #262424;font:12px Helvetica,Arial,sans-serif;color:#6b6767}
</style>
</head>
<body>
<main>
<article>
<h1>${esc(p.title)}</h1>
${p.subtitle ? `<p class="sub">${esc(p.subtitle)}</p>` : ''}
<p class="by">${esc(p.author_name || 'ALANA')}${date ? ` · ${esc(date)}` : ''}</p>
${p.hero_image_url ? `<p><img src="${esc(p.hero_image_url)}" alt="" /></p>` : ''}
${body}
</article>
<footer>Archived from https://the-alana-project.xyz/blog/${esc(p.slug)}</footer>
</main>
</body>
</html>`;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export const hasWander = () => typeof window !== 'undefined' && Boolean(window.arweaveWallet);

export async function connectWander(): Promise<string> {
  if (!window.arweaveWallet) throw new Error('Wander wallet not found');
  await window.arweaveWallet.connect(WANDER_PERMISSIONS as never);
  return window.arweaveWallet.getActiveAddress();
}

/** The connected address if the page already has permission, otherwise null. */
export async function activeWanderAddress(): Promise<string | null> {
  try {
    if (!window.arweaveWallet) return null;
    return (await window.arweaveWallet.getActiveAddress()) || null;
  } catch {
    return null;
  }
}

export async function disconnectWander(): Promise<void> {
  try { await window.arweaveWallet?.disconnect(); } catch { /* already disconnected */ }
}

async function turbo() {
  const { TurboFactory, ArconnectSigner } = await import('@ardrive/turbo-sdk/web');
  return { TurboFactory, ArconnectSigner };
}

export interface ArchiveQuote {
  bytes: number;
  /** Credits needed, 0 when the upload falls in the free tier. */
  cost: number;
  free: boolean;
  /** Credits in the connected wallet's Turbo balance. */
  balance: number;
}

const WINC_PER_CREDIT = 1e12;

export async function quoteArchive(bytes: number): Promise<ArchiveQuote> {
  const { TurboFactory, ArconnectSigner } = await turbo();
  const signer = new ArconnectSigner(window.arweaveWallet);
  const authed = TurboFactory.authenticated({ signer });
  const [prices, balance, free] = await Promise.all([
    TurboFactory.unauthenticated().getUploadCosts({ bytes: [bytes] }),
    authed.getBalance().catch(() => ({ winc: '0' })),
    authed.getFreeStatus().catch(() => null),
  ]);
  const cost = Number(prices[0]?.winc ?? 0) / WINC_PER_CREDIT;
  const freeBytes = free && typeof (free as { bytesRemaining?: number | null }).bytesRemaining !== 'undefined'
    ? (free as { bytesRemaining: number | null }).bytesRemaining
    : 0;
  const isFree = freeBytes === null || bytes <= (freeBytes ?? 0) || cost === 0;
  return { bytes, cost: isFree ? 0 : cost, free: isFree, balance: Number(balance.winc) / WINC_PER_CREDIT };
}

export async function uploadArchive(html: string, tags: Record<string, string>): Promise<string> {
  const { TurboFactory, ArconnectSigner } = await turbo();
  const signer = new ArconnectSigner(window.arweaveWallet);
  const authed = TurboFactory.authenticated({ signer });
  const blob = new Blob([html], { type: 'text/html' });
  const result = await authed.uploadFile({
    fileStreamFactory: () => blob.stream(),
    fileSizeFactory: () => blob.size,
    dataItemOpts: {
      tags: [
        { name: 'Content-Type', value: 'text/html' },
        ...Object.entries(tags).filter(([, v]) => v).map(([name, value]) => ({ name, value })),
      ],
    },
  });
  return result.id;
}
