import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { PencilSimple, Trash, UserCircle } from '@phosphor-icons/react';
import {
  deleteWriter, listPosts, listWriters, saveWriter, uploadBlogMedia, type Writer,
} from '../../../services/blogAdminService';
import { askConfirm } from '../adminUiState';
import { IMAGE_ACCEPT, prepareAvatar } from './prepareImage';

const BUTTON =
  'font-mono text-xs uppercase tracking-widest px-4 py-2.5 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors disabled:opacity-50 disabled:pointer-events-none';
const FIELD = 'font-sans text-sm bg-transparent border-b border-foreground focus:border-accent outline-none pb-1 w-full transition-colors';
const LABEL = 'font-mono text-[10px] uppercase tracking-widest text-muted-foreground block mb-1';

export function Avatar({ url, name, size = 40 }: { url: string | null; name: string; size?: number }) {
  return url ? (
    <img src={url} alt={name} width={size} height={size} className="rounded-full border border-foreground object-cover shrink-0" style={{ width: size, height: size }} />
  ) : (
    <span className="rounded-full border border-dashed border-foreground flex items-center justify-center text-muted-foreground shrink-0" style={{ width: size, height: size }}>
      <UserCircle size={size * 0.6} />
    </span>
  );
}

// Name + avatar form used for both adding and editing a writer.
function WriterForm({ initial, onSave, onCancel, saving }: {
  initial: { name: string; avatar_url: string | null };
  onSave: (value: { name: string; avatar_url: string | null }) => void;
  onCancel?: () => void;
  saving: boolean;
}) {
  const [name, setName] = useState(initial.name);
  const [avatar, setAvatar] = useState(initial.avatar_url);
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function pick(file: File) {
    setUploading(true);
    try {
      const prepared = await prepareAvatar(file);
      const media = await uploadBlogMedia(prepared.blob, prepared.width, prepared.height);
      setAvatar(media.url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Avatar upload failed');
    } finally {
      setUploading(false);
    }
  }

  return (
    <form className="flex flex-wrap items-end gap-5" onSubmit={e => { e.preventDefault(); onSave({ name: name.trim(), avatar_url: avatar }); }}>
      <div>
        <span className={LABEL}>Avatar</span>
        <button type="button" onClick={() => input.current?.click()} disabled={uploading} className="relative block rounded-full" title="Upload avatar">
          <Avatar url={avatar} name={name || 'Avatar'} size={56} />
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-background/70 font-mono text-[9px] uppercase tracking-widest opacity-0 hover:opacity-100 transition-opacity">
            {uploading ? '…' : avatar ? 'Change' : 'Upload'}
          </span>
        </button>
        <input ref={input} type="file" accept={IMAGE_ACCEPT} className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ''; }} />
      </div>
      <div className="flex-1 min-w-[12rem]">
        <label className={LABEL}>Handle</label>
        <input className={FIELD} value={name} onChange={e => setName(e.target.value)} placeholder="How the name appears under articles" maxLength={80} />
      </div>
      <div className="flex gap-2">
        <button type="submit" className={BUTTON} disabled={saving || uploading || !name.trim()}>{saving ? 'Saving…' : 'Save'}</button>
        {onCancel && <button type="button" className={BUTTON} onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

export function WritersPanel() {
  const [writers, setWriters] = useState<Writer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let list = await listWriters();
      if (list.length === 0) {
        // First visit: create the writers we already know from existing articles.
        const posts = await listPosts(false);
        const known = new Map<string, string | null>();
        for (const p of posts) {
          const name = p.author_name?.trim();
          if (name && !known.has(name)) known.set(name, p.author_avatar_url ?? null);
        }
        for (const [name, avatar_url] of known) {
          try { await saveWriter({ name, avatar_url }); } catch { /* skip duplicates */ }
        }
        list = await listWriters();
      }
      setWriters(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load writers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(id: string | null, value: { name: string; avatar_url: string | null }) {
    setSaving(true);
    try {
      await saveWriter({ id, ...value });
      toast.success(id ? 'Writer updated' : 'Writer added');
      setEditingId(null);
      setAdding(false);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  async function remove(w: Writer) {
    if (!(await askConfirm(`Delete the writer "${w.name}"?`, 'Delete'))) return;
    try {
      await deleteWriter(w.id);
      toast.success('Writer deleted');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not delete');
    }
  }

  return (
    <section className="space-y-5">
      <p className="font-mono text-xs text-muted-foreground leading-relaxed max-w-2xl">
        Every article credits one or more writers from this list, so names and avatars stay consistent.
        Changing a handle or avatar here updates all of that writer's articles.
      </p>

      {error && <p className="font-mono text-xs text-destructive">{error}</p>}
      {loading && <p className="font-mono text-xs text-muted-foreground">Loading…</p>}

      <ul className="divide-y divide-foreground border-y border-foreground">
        {writers.map(w => (
          <li key={w.id} className="py-4">
            {editingId === w.id ? (
              <WriterForm initial={w} saving={saving} onSave={v => save(w.id, v)} onCancel={() => setEditingId(null)} />
            ) : (
              <div className="flex items-center gap-4">
                <Avatar url={w.avatar_url} name={w.name} />
                <p className="flex-1 font-sans text-base truncate">{w.name}</p>
                <button className="p-1.5 text-muted-foreground hover:text-foreground" title="Edit" aria-label={`Edit ${w.name}`} onClick={() => { setAdding(false); setEditingId(w.id); }}>
                  <PencilSimple size={18} />
                </button>
                <button className="p-1.5 text-muted-foreground hover:text-red-500" title="Delete" aria-label={`Delete ${w.name}`} onClick={() => remove(w)}>
                  <Trash size={18} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {adding ? (
        <div className="border border-foreground rounded-[4px] p-5">
          <WriterForm initial={{ name: '', avatar_url: null }} saving={saving} onSave={v => save(null, v)} onCancel={() => setAdding(false)} />
        </div>
      ) : (
        <button className={BUTTON} onClick={() => { setEditingId(null); setAdding(true); }}>Add writer</button>
      )}
    </section>
  );
}
