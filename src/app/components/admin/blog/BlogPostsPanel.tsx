import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  listPosts, postAction, setPostStatus, type PostStatus, type PostSummary,
} from '../../../services/blogAdminService';

// The editor (TipTap) is large; load it only when a post is opened.
const PostEditor = lazy(() => import('./PostEditor'));

const BUTTON =
  'font-mono text-xs px-4 py-2 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors disabled:opacity-50 disabled:pointer-events-none';
const SMALL =
  'font-mono text-[10px] uppercase tracking-widest px-2.5 py-1 border border-foreground/40 rounded-[4px] hover:border-accent hover:text-accent transition-colors disabled:opacity-40';

type Filter = 'all' | PostStatus | 'trash';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in_review', label: 'Review queue' },
  { id: 'draft', label: 'Drafts' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'published', label: 'Published' },
  { id: 'trash', label: 'Trash' },
];
const STATUS_LABEL: Record<PostStatus, string> = {
  draft: 'Draft', in_review: 'In review', scheduled: 'Scheduled', published: 'Published',
};

const dateText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export function BlogPostsPanel() {
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [trashed, setTrashed] = useState<PostSummary[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ id: string | null } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [live, bin] = await Promise.all([listPosts(false), listPosts(true)]);
      setPosts(live);
      setTrashed(bin);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load posts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: posts.length, trash: trashed.length };
    for (const p of posts) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [posts, trashed]);

  const rows = useMemo(() => {
    const source = filter === 'trash' ? trashed : filter === 'all' ? posts : posts.filter(p => p.status === filter);
    const q = query.trim().toLowerCase();
    return q
      ? source.filter(p => `${p.title} ${p.slug} ${p.author_name ?? ''}`.toLowerCase().includes(q))
      : source;
  }, [filter, posts, trashed, query]);

  async function act(id: string, task: () => Promise<unknown>, success: string) {
    setBusyId(id);
    try { await task(); toast.success(success); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Action failed'); }
    finally { setBusyId(null); }
  }

  if (editing) {
    return (
      <Suspense fallback={<p className="font-mono text-xs text-muted-foreground">Loading editor…</p>}>
        <PostEditor
          key={editing.id ?? 'new'}
          postId={editing.id}
          onClose={() => { setEditing(null); void load(); }}
          onChanged={() => void load()}
        />
      </Suspense>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-sans text-xl">Posts</h3>
          <p className="font-mono text-[11px] text-muted-foreground">
            Write, review and publish articles. Published posts appear on the blog when the first-party source is active.
          </p>
        </div>
        <button className={BUTTON} onClick={() => setEditing({ id: null })}>New post</button>
      </div>

      <div className="flex flex-wrap items-center gap-x-1 gap-y-2 border-b border-foreground/20">
        {FILTERS.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 h-9 font-mono text-[11px] uppercase tracking-widest transition-colors ${
              filter === f.id ? 'text-foreground border-b-2 border-accent -mb-px' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {f.label}
            <span className="ml-1.5 opacity-60">{counts[f.id] ?? 0}</span>
          </button>
        ))}
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search title, slug or author"
          className="ml-auto mb-1 font-sans text-sm bg-transparent border-b border-foreground/20 focus:border-foreground outline-none w-56"
        />
      </div>

      {error && <p className="font-mono text-xs text-destructive">{error}</p>}
      {loading && <p className="font-mono text-xs text-muted-foreground">Loading…</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="font-mono text-xs text-muted-foreground">
          {filter === 'in_review' ? 'Nothing is waiting for review.' : 'No posts here yet.'}
        </p>
      )}

      <ul className="divide-y divide-foreground/10">
        {rows.map(p => (
          <li key={p.id} className="py-3 flex flex-wrap items-center gap-4">
            {p.hero_image_url
              ? <img src={p.hero_image_url} alt="" className="w-16 h-12 object-cover rounded-[4px] border border-foreground/20" loading="lazy" />
              : <div className="w-16 h-12 rounded-[4px] border border-dashed border-foreground/20" />}
            <div className="min-w-0 flex-1">
              <button className="text-left font-sans text-base hover:text-accent truncate max-w-full" onClick={() => !p.deleted_at && setEditing({ id: p.id })}>
                {p.title}
              </button>
              <p className="font-mono text-[10px] text-muted-foreground truncate">
                /blog/{p.slug} · {p.author_name ?? 'ALANA'} · {p.status === 'scheduled' ? `goes live ${dateText(p.scheduled_for)}` : dateText(p.published_at ?? p.updated_at)}
                {!p.visible && ' · hidden'}
                {p.arweave_tx_id && ' · archived'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {p.is_hero && <span className="font-mono text-[10px] uppercase tracking-widest text-accent">Featured</span>}
              <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-1 border border-foreground/30 rounded-[4px]">
                {STATUS_LABEL[p.status]}
              </span>
              {p.deleted_at ? (
                <button className={SMALL} disabled={busyId === p.id} onClick={() => act(p.id, () => postAction(p.id, 'restore'), 'Restored as draft')}>Restore</button>
              ) : (
                <>
                  {p.status === 'in_review' && (
                    <button className={SMALL} disabled={busyId === p.id}
                      onClick={() => window.confirm(`Publish "${p.title}" now?`) && act(p.id, () => setPostStatus(p.id, 'published'), 'Published')}>
                      Approve
                    </button>
                  )}
                  <button className={SMALL} onClick={() => setEditing({ id: p.id })}>Edit</button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
