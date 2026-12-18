import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PencilSimple, Trash } from '@phosphor-icons/react';
import { deleteIssue, listIssues, type IssueSummary } from '../../../services/newsletterService';
import { askConfirm } from '../adminUiState';
import { useIsGuardian } from '../useIsGuardian';

// TipTap is large: only load the editor when an issue is opened.
const IssueEditor = lazy(() => import('./IssueEditor'));

const dateText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export function IssuesPanel({ creating = false, openId = null, onDone }: { creating?: boolean; openId?: string | null; onDone?: () => void }) {
  const isGuardian = useIsGuardian();
  const [issues, setIssues] = useState<IssueSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ id: string | null } | null>(creating ? { id: null } : openId ? { id: openId } : null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try { setIssues(await listIssues()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load issues'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (editing) {
    return (
      <Suspense fallback={<p className="font-mono text-xs text-muted-foreground">Loading editor…</p>}>
        <IssueEditor key={editing.id ?? 'new'} issueId={editing.id} readOnly={!isGuardian} onClose={() => { setEditing(null); void load(); if (creating) onDone?.(); }} />
      </Suspense>
    );
  }

  async function remove(i: IssueSummary) {
    if (!(await askConfirm(`Delete the draft "${i.subject || i.title || 'Untitled'}"?`, 'Delete'))) return;
    try { await deleteIssue(i.id); toast.success('Draft deleted'); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Could not delete'); }
  }

  return (
    <section className="space-y-5">
      {error && <p className="font-mono text-xs text-destructive">{error}</p>}
      {loading && <p className="font-mono text-xs text-muted-foreground">Loading…</p>}
      {!loading && !error && issues.length === 0 && <p className="font-mono text-xs text-muted-foreground">No issues yet. Use New issue in the sidebar to write the first one.</p>}
      <ul className="divide-y divide-foreground border-y border-foreground">
        {issues.map(i => (
          <li key={i.id} className="py-3 flex flex-wrap items-center gap-4">
            {i.header_image_url
              ? <img src={i.header_image_url} alt="" className="h-14 w-auto max-w-[7rem] rounded-[4px] border border-foreground" loading="lazy" />
              : <div className="w-20 h-14 rounded-[4px] border border-dashed border-foreground" />}
            <div className="min-w-0 flex-1">
              <button className="text-left font-sans text-base hover:text-accent truncate max-w-full" onClick={() => setEditing({ id: i.id })}>{i.subject || i.title || 'Untitled issue'}</button>
              <p className="font-mono text-[10px] text-muted-foreground truncate">
                {i.status === 'sent' ? `Sent ${dateText(i.sent_at)} to ${i.sent_count}${i.failed_count ? ` (${i.failed_count} failed)` : ''}` : `Edited ${dateText(i.updated_at)}`}
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-1 border border-foreground rounded-[4px]">{i.status === 'draft' ? 'Draft' : i.status === 'sending' ? 'Sending' : 'Sent'}</span>
            <button className="p-1.5 text-muted-foreground hover:text-foreground" title={i.status === 'sent' || !isGuardian ? 'View' : 'Edit'} aria-label="Open issue" onClick={() => setEditing({ id: i.id })}><PencilSimple size={18} /></button>
            {isGuardian && i.status === 'draft' && (
              <button className="p-1.5 text-muted-foreground hover:text-red-500" title="Delete draft" aria-label="Delete draft" onClick={() => remove(i)}><Trash size={18} /></button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
