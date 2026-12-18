import { useIsGuardian } from '../useIsGuardian';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ArrowCounterClockwise, Eye, EyeSlash, PencilSimple, Star } from '@phosphor-icons/react';
import { askConfirm, setAdminUi } from '../adminUiState';
import {
  listPosts, postAction, setPostStatus, type PostStatus, type PostSummary,
} from '../../../services/blogAdminService';

// The editor (TipTap) is large; load it only when a post is opened.
const PostEditor = lazy(() => import('./PostEditor'));

const BUTTON =
  'font-mono text-xs px-4 py-2 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors disabled:opacity-50 disabled:pointer-events-none';
const SMALL =
  'font-mono text-[10px] uppercase tracking-widest px-2.5 py-1 border border-foreground rounded-[4px] hover:border-accent hover:text-accent transition-colors disabled:opacity-40';

export type Filter = 'all' | PostStatus | 'trash';
export const FILTERS: { id: Filter; label: string }[] = [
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

const TITLES: Record<Filter, { title: string; hint: string }> = {
  all: { title: 'All posts', hint: 'Every article, newest first by publishing date. Feature or hide published articles right here.' },
  in_review: { title: 'Review queue', hint: 'Drafts submitted for a Guardian to approve.' },
  draft: { title: 'Drafts', hint: 'Work in progress. Not visible to readers.' },
  scheduled: { title: 'Scheduled', hint: 'Queued to go live at a set time.' },
  published: { title: 'Published', hint: 'Live on the blog.' },
  trash: { title: 'Trash', hint: 'Restore a post to bring it back as a draft.' },
};

function IconBtn({ label, onClick, disabled, active = false, children }: {
  label: string; onClick: () => void; disabled?: boolean; active?: boolean; children: React.ReactNode;
}) {
  return (
    <button
      type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-[4px] transition-colors disabled:opacity-40 ${
        active ? 'text-accent' : 'text-muted-foreground hover:text-foreground'
      } hover:bg-foreground/10`}
    >
      {children}
    </button>
  );
}

export function BlogPostsPanel({ filter = 'all', onCounts, creating = false, onDone }: {
  filter?: Filter; onCounts?: (c: Record<string, number>) => void; creating?: boolean; onDone?: () => void;
}) {
  const [posts, setPosts] = useState<PostSummary[]>([]);
  const [trashed, setTrashed] = useState<PostSummary[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ id: string | null } | null>(creating ? { id: null } : null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const isGuardian = useIsGuardian();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [live, bin] = await Promise.all([listPosts(false), isGuardian ? listPosts(true) : Promise.resolve([])]);
      setPosts(live);
      setTrashed(bin);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load posts');
    } finally {
      setLoading(false);
    }
  }, [isGuardian]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    setAdminUi({ editing: Boolean(editing) });
    return () => setAdminUi({ editing: false });
  }, [editing]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: posts.length, trash: trashed.length };
    for (const p of posts) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [posts, trashed]);

  useEffect(() => { onCounts?.(counts); }, [counts, onCounts]);

  const rows = useMemo(() => {
    const source = filter === 'trash' ? trashed : filter === 'all' ? posts : posts.filter(p => p.status === filter);
    const q = query.trim().toLowerCase();
    const matched = q
      ? source.filter(p => `${p.title} ${p.slug} ${p.author_name ?? ''}`.toLowerCase().includes(q))
      : source;
    // Newest publishing date first; posts without one fall back to their last edit.
    const when = (p: PostSummary) => Date.parse(p.published_at ?? p.scheduled_for ?? p.updated_at) || 0;
    return [...matched].sort((a, b) => when(b) - when(a));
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
          onClose={() => { setEditing(null); void load(); if (creating) onDone?.(); }}
          onChanged={() => void load()}
        />
      </Suspense>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="font-sans text-2xl">
            {TITLES[filter].title}
            <span className="ml-2 font-mono text-xs text-muted-foreground">{counts[filter] ?? 0}</span>
          </h3>
          <p className="font-mono text-[11px] text-muted-foreground mt-1">{TITLES[filter].hint}</p>
        </div>
        <div className="flex items-center gap-3">
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search posts"
            className="font-sans text-sm bg-transparent border-b border-foreground focus:border-foreground outline-none w-44"
          />
        </div>
      </div>

      {error && <p className="font-mono text-xs text-destructive">{error}</p>}
      {loading && <p className="font-mono text-xs text-muted-foreground">Loading…</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="font-mono text-xs text-muted-foreground">
          {filter === 'in_review' ? 'Nothing is waiting for review.' : 'No posts here yet.'}
        </p>
      )}

      <ul className="divide-y divide-foreground">
        {rows.map(p => (
          <li key={p.id} className="py-3 flex flex-wrap items-center gap-4">
            {p.hero_image_url
              ? <img src={p.hero_image_url} alt="" className="h-14 w-auto max-w-[7rem] rounded-[4px] border border-foreground" loading="lazy" />
              : <div className="w-20 h-14 rounded-[4px] border border-dashed border-foreground" />}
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
            <div className="flex items-center gap-1">
              {p.status !== 'published' && (
                <span className="mr-2 font-mono text-[10px] uppercase tracking-widest px-2 py-1 border border-foreground rounded-[4px]">
                  {STATUS_LABEL[p.status]}
                </span>
              )}
              {p.deleted_at ? (
                <IconBtn label="Restore as draft" disabled={busyId === p.id} onClick={() => act(p.id, () => postAction(p.id, 'restore'), 'Restored as draft')}>
                  <ArrowCounterClockwise size={18} />
                </IconBtn>
              ) : (
                <>
                  {isGuardian && p.status === 'published' && (
                    <>
                      <IconBtn
                        label={p.is_hero ? 'Featured: click to unfeature' : 'Feature this post'}
                        active={p.is_hero} disabled={busyId === p.id}
                        onClick={() => act(p.id, () => postAction(p.id, p.is_hero ? 'clearHero' : 'setHero'), p.is_hero ? 'Removed from featured' : 'Set as the featured post')}
                      >
                        <Star size={18} weight={p.is_hero ? 'fill' : 'regular'} />
                      </IconBtn>
                      <IconBtn
                        label={p.visible ? 'Visible: click to hide' : 'Hidden: click to show'}
                        active={!p.visible} disabled={busyId === p.id}
                        onClick={() => act(p.id, () => postAction(p.id, p.visible ? 'hide' : 'show'), p.visible ? 'Hidden from the blog' : 'Visible on the blog')}
                      >
                        {p.visible ? <Eye size={18} /> : <EyeSlash size={18} />}
                      </IconBtn>
                    </>
                  )}
                  <IconBtn label="Edit" onClick={() => setEditing({ id: p.id })}><PencilSimple size={18} /></IconBtn>
                  {isGuardian && (
                    <input
                      type="checkbox"
                      className="ml-2 h-4 w-4 accent-[#262424]"
                      checked={p.status === 'published'}
                      disabled={busyId === p.id}
                      title={p.status === 'published' ? 'Published: untick to move back to draft' : 'Tick to publish now'}
                      aria-label="Published"
                      onChange={async e => {
                        if (e.target.checked) {
                          if (await askConfirm(`Publish "${p.title}" now?`, 'Publish')) await act(p.id, () => setPostStatus(p.id, 'published'), 'Published');
                        } else if (await askConfirm(`Move "${p.title}" back to draft? It will disappear from the public blog.`, 'Move to draft')) {
                          await act(p.id, () => setPostStatus(p.id, 'draft'), 'Moved to draft');
                        }
                      }}
                    />
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
