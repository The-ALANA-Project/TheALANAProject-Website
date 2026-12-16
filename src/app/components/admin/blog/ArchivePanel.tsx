import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { optimizedImageUrl } from '../../../utils/image';
import { askConfirm } from '../adminUiState';
import { recordArchive, type PostFull } from '../../../services/blogAdminService';
import {
  TOPUP_URL, activeWanderAddress, arweaveUrl, buildArchiveHtml, connectWander, disconnectWander,
  hasWander, quoteArchive, sha256Hex, uploadArchive,
} from './archive';

export const ARWEAVE_LOGO_URL =
  'https://pink-quick-lizard-297.mypinata.cloud/ipfs/bafkreicni23kdxmdh2hgpwvzmo76l3fanlitymwgalzwged43sg4lucfty';

/** The Arweave mark. `inverted` keeps it visible on a dark (active) button. */
export function ArweaveLogo({ size = 20, dimmed = false, inverted = false }: { size?: number; dimmed?: boolean; inverted?: boolean }) {
  return (
    <img
      src={optimizedImageUrl(ARWEAVE_LOGO_URL, size * 2)}
      srcSet={`${optimizedImageUrl(ARWEAVE_LOGO_URL, size * 2)} 1x, ${optimizedImageUrl(ARWEAVE_LOGO_URL, size * 4)} 2x`}
      alt="" width={size} height={size}
      className={`${dimmed ? 'opacity-50' : ''} ${inverted ? 'invert' : ''}`}
      style={{ width: size, height: size }}
    />
  );
}

export interface ArchiveState { txId: string | null; version: number; hash: string | null; at: string | null }

const BUTTON =
  'font-mono text-xs px-4 py-2 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors disabled:opacity-50 disabled:pointer-events-none';
const LABEL = 'font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1 block';
const short = (a: string) => `${a.slice(0, 5)}…${a.slice(-4)}`;
const credits = (n: number) => (n < 0.0001 && n > 0 ? '<0.0001' : n.toFixed(4));

// Permanent copy of the published article on Arweave, signed by the user's own
// Wander wallet. Independent of the Guardian wallet login.
export function ArchivePanel({ postId, published, dirty, archive, save, onArchived }: {
  postId: string | null;
  published: boolean;
  dirty: boolean;
  archive: ArchiveState;
  /** Saves the post first and returns what is stored, so the archive matches the live article. */
  save: () => Promise<PostFull>;
  onArchived: (next: ArchiveState) => void;
}) {
  const [address, setAddress] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const wander = hasWander();

  useEffect(() => { void activeWanderAddress().then(setAddress); }, []);

  async function connect() {
    setBusy('Connecting');
    try { setAddress(await connectWander()); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Could not connect Wander'); }
    finally { setBusy(null); }
  }

  async function archiveNow() {
    if (!postId) return;
    setBusy('Archiving');
    try {
      const saved = await save();
      const html = buildArchiveHtml(saved);
      const hash = await sha256Hex(html);
      if (archive.txId && archive.hash === hash) {
        toast.message('No changes since the last archive. Nothing was uploaded.');
        return;
      }

      const quote = await quoteArchive(new Blob([html]).size);
      if (!quote.free) {
        if (quote.balance < quote.cost) {
          toast.error(`This archive needs about ${credits(quote.cost)} Turbo credits and the wallet has ${credits(quote.balance)}. Top up at turbo-topup.com, then try again.`);
          return;
        }
        const ok = await askConfirm(`Archiving costs about ${credits(quote.cost)} Turbo credits (balance ${credits(quote.balance)}). Continue?`, 'Archive');
        if (!ok) return;
      }

      const version = archive.version + 1;
      const txId = await uploadArchive(html, {
        'App-Name': 'alana-blog-archive',
        Slug: saved.slug,
        Author: saved.author_name ?? '',
        'Published-At': saved.published_at ?? '',
        Version: String(version),
        'Content-Hash': hash,
      });
      const updated = await recordArchive(saved.id, txId, hash);
      onArchived({ txId, version: updated.arweave_version ?? version, hash, at: new Date().toISOString() });
      toast.success('Archived on Arweave');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Archiving failed');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="border-b border-foreground py-6 grid gap-x-12 gap-y-6 md:grid-cols-2">
      <section className="space-y-3">
        <h4 className={`${LABEL} flex items-center gap-2`}><ArweaveLogo size={16} /> Arweave archive</h4>
        {archive.txId ? (
          <p className="font-sans text-sm">
            Archived, version {archive.version}
            {archive.at ? ` on ${new Date(archive.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}.{' '}
            <a className="underline hover:text-accent" href={arweaveUrl(archive.txId)} target="_blank" rel="noopener noreferrer">View on Arweave</a>
          </p>
        ) : (
          <p className="font-sans text-sm text-muted-foreground">Not archived yet.</p>
        )}
        <p className="font-mono text-[11px] text-muted-foreground leading-relaxed">
          Creates a permanent, public copy of the published article. It is signed in your own Wander wallet,
          separate from the Guardian sign-in. Small archives are free. Larger ones use Turbo credits in that wallet.
          If nothing changed since the last archive, nothing is uploaded.
        </p>
      </section>

      <section className="space-y-3">
        <h4 className={LABEL}>Wallet</h4>
        {!wander ? (
          <p className="font-sans text-sm text-muted-foreground">
            Wander wallet not found. Install it from <a className="underline hover:text-accent" href="https://www.wander.app" target="_blank" rel="noopener noreferrer">wander.app</a> and reload this page.
          </p>
        ) : address ? (
          <p className="font-sans text-sm">
            Connected: <span className="font-mono">{short(address)}</span>{' '}
            <button className="underline text-muted-foreground hover:text-foreground" onClick={async () => { await disconnectWander(); setAddress(null); }}>Disconnect</button>
          </p>
        ) : (
          <button className={BUTTON} onClick={connect} disabled={busy !== null}>{busy === 'Connecting' ? 'Connecting…' : 'Connect Wander wallet'}</button>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button className={BUTTON} disabled={!address || !published || !postId || busy !== null} onClick={archiveNow}>
            {busy === 'Archiving' ? 'Archiving…' : archive.txId ? 'Archive new version' : 'Archive on Arweave'}
          </button>
          <a className="font-mono text-[11px] underline text-muted-foreground hover:text-foreground" href={TOPUP_URL} target="_blank" rel="noopener noreferrer">Top up Turbo credits</a>
        </div>
        {!published && <p className="font-mono text-[11px] text-muted-foreground">Only published posts can be archived.</p>}
        {published && dirty && <p className="font-mono text-[11px] text-muted-foreground">Unsaved changes are saved first.</p>}
      </section>
    </div>
  );
}
