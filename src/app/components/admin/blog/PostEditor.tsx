import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import { toast } from 'sonner';
import { blogEditorExtensions } from '../../../blog/editorExtensions';
import {
  getPost, postAction, savePost, setPostStatus, uploadBlogMedia,
  type PostFull, type PostStatus,
} from '../../../services/blogAdminService';
import { EditorToolbar } from './EditorToolbar';
import { editorCss } from './editorStyles';
import { IMAGE_ACCEPT, prepareImage } from './prepareImage';

const BUTTON =
  'font-mono text-xs px-4 py-2 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors disabled:opacity-50 disabled:pointer-events-none';
const BUTTON_PRIMARY = `${BUTTON} bg-accent text-accent-foreground border-accent`;
const FIELD = 'font-sans text-sm bg-transparent border-b border-foreground/20 focus:border-foreground outline-none pb-0.5 w-full transition-colors';
const LABEL = 'font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1 block';

const slugify = (value: string) =>
  value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

// <input type="datetime-local"> works in local time; the API wants ISO.
const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

export const STATUS_LABEL: Record<PostStatus, string> = {
  draft: 'Draft', in_review: 'In review', scheduled: 'Scheduled', published: 'Published',
};

interface Props {
  postId: string | null;
  onClose: () => void;
  onChanged: () => void;
}

export default function PostEditor({ postId, onClose, onChanged }: Props) {
  const [post, setPost] = useState<PostFull | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!postId) return;
    let live = true;
    getPost(postId).then(p => live && setPost(p)).catch(e => live && setError(e instanceof Error ? e.message : 'Unable to load post'));
    return () => { live = false; };
  }, [postId]);

  if (postId && !post) {
    return (
      <div className="space-y-3">
        <button className={BUTTON} onClick={onClose}>Back to posts</button>
        <p className="font-mono text-xs text-muted-foreground">{error || 'Loading post…'}</p>
      </div>
    );
  }
  return <EditorForm initial={post} onClose={onClose} onChanged={onChanged} />;
}

function EditorForm({ initial, onClose, onChanged }: { initial: PostFull | null; onClose: () => void; onChanged: () => void }) {
  const [id, setId] = useState<string | null>(initial?.id ?? null);
  const [status, setStatus] = useState<PostStatus>(initial?.status ?? 'draft');
  const [isHero, setIsHero] = useState(initial?.is_hero ?? false);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [author, setAuthor] = useState(initial?.author_name ?? 'ALANA');
  const [tags, setTags] = useState((initial?.tags ?? []).join(', '));
  const [hero, setHero] = useState({
    url: initial?.hero_image_url ?? '', width: initial?.hero_image_width ?? null, height: initial?.hero_image_height ?? null,
  });
  const [seoTitle, setSeoTitle] = useState(initial?.seo_title ?? '');
  const [seoDescription, setSeoDescription] = useState(initial?.seo_description ?? '');
  const [seoImage, setSeoImage] = useState(initial?.seo_image_url ?? '');
  const [publishedAt, setPublishedAt] = useState(toLocalInput(initial?.published_at ?? null));
  const [visible, setVisible] = useState(initial?.visible ?? true);
  const [scheduleAt, setScheduleAt] = useState(toLocalInput(initial?.scheduled_for ?? null));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const initialPublished = useRef(toLocalInput(initial?.published_at ?? null));
  const editorRef = useRef<Editor | null>(null);
  const heroInput = useRef<HTMLInputElement>(null);

  const touch = useCallback(() => setDirty(true), []);

  const uploadImage = useCallback(async (file: File) => {
    setUploading(true);
    try {
      const prepared = await prepareImage(file);
      const media = await uploadBlogMedia(prepared.blob, prepared.width, prepared.height);
      return { url: media.url, width: media.width ?? prepared.width, height: media.height ?? prepared.height };
    } finally {
      setUploading(false);
    }
  }, []);

  const insertImage = useCallback(async (file: File) => {
    try {
      const alt = window.prompt('Describe the image for screen readers (optional)') ?? '';
      const img = await uploadImage(file);
      editorRef.current?.chain().focus().setImage({
        src: img.url, alt, ...(img.width ? { width: img.width } : {}), ...(img.height ? { height: img.height } : {}),
      } as never).run();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Image upload failed');
    }
  }, [uploadImage]);

  const editor = useEditor({
    extensions: blogEditorExtensions,
    content: (initial?.body_json as object | null) || initial?.body_html || '',
    shouldRerenderOnTransaction: true,
    onUpdate: () => setDirty(true),
    editorProps: {
      handlePaste: (_view, event) => {
        const file = Array.from(event.clipboardData?.files ?? []).find(f => f.type.startsWith('image/'));
        if (!file) return false;
        void insertImage(file);
        return true;
      },
      handleDrop: (_view, event) => {
        const file = Array.from(event.dataTransfer?.files ?? []).find(f => f.type.startsWith('image/'));
        if (!file) return false;
        event.preventDefault();
        void insertImage(file);
        return true;
      },
    },
  });
  editorRef.current = editor;

  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);

  const tagList = useMemo(() => tags.split(',').map(t => t.trim()).filter(Boolean), [tags]);

  async function save(): Promise<PostFull> {
    if (!editor) throw new Error('Editor is not ready');
    const saved = await savePost({
      id,
      slug: slug || slugify(title),
      title,
      subtitle,
      body_json: editor.getJSON(),
      body_html: editor.getHTML(),
      tags: tagList,
      author_name: author || 'ALANA',
      hero_image_url: hero.url || null,
      hero_image_width: hero.url ? hero.width : null,
      hero_image_height: hero.url ? hero.height : null,
      seo_title: seoTitle,
      seo_description: seoDescription,
      seo_image_url: seoImage || null,
      visible,
      ...(publishedAt !== initialPublished.current ? { published_at: fromLocalInput(publishedAt) } : {}),
    });
    setId(saved.id);
    setSlug(saved.slug);
    setSlugTouched(true);
    setDirty(false);
    onChanged();
    return saved;
  }

  async function run(label: string, task: () => Promise<void>) {
    setBusy(label);
    try { await task(); } catch (e) { toast.error(e instanceof Error ? e.message : `${label} failed`); } finally { setBusy(null); }
  }

  const saveDraft = () => run('Save', async () => { await save(); toast.success('Saved'); });

  const changeStatus = (next: PostStatus, message: string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    return run(message, async () => {
      const saved = await save();
      const updated = await setPostStatus(saved.id, next, next === 'scheduled' ? fromLocalInput(scheduleAt) ?? undefined : undefined);
      setStatus(updated.status);
      onChanged();
      toast.success(message);
    });
  };

  const unpublish = () => {
    if (!id || !window.confirm('Move this post back to draft? It will disappear from the public blog.')) return;
    return run('Moved to draft', async () => {
      const updated = await setPostStatus(id, 'draft');
      setStatus(updated.status);
      onChanged();
      toast.success('Moved to draft');
    });
  };

  const trash = () => {
    if (!id || !window.confirm('Move this post to the trash? You can restore it later.')) return;
    return run('Trash', async () => { await postAction(id, 'trash'); onChanged(); onClose(); });
  };

  const toggleHero = () => {
    if (!id) return;
    return run('Hero', async () => {
      const updated = await postAction(id, isHero ? 'clearHero' : 'setHero');
      setIsHero(updated.is_hero);
      onChanged();
      toast.success(updated.is_hero ? 'Set as the featured post' : 'Removed from featured');
    });
  };

  async function pickHero(file: File) {
    try {
      const img = await uploadImage(file);
      setHero({ url: img.url, width: img.width, height: img.height });
      touch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Image upload failed');
    }
  }

  const leave = () => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return;
    onClose();
  };

  const disabled = busy !== null || uploading;
  const canSave = title.trim().length > 0 && (slug.trim().length > 0 || title.trim().length > 0);

  return (
    <div className="post-editor space-y-6">
      <style>{editorCss}</style>

      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-3">
          <button className={BUTTON} onClick={leave}>Back to posts</button>
          <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-1 border border-foreground/30 rounded-[4px]">
            {STATUS_LABEL[status]}
          </span>
          {isHero && <span className="font-mono text-[10px] uppercase tracking-widest text-accent">Featured</span>}
          {dirty && <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Unsaved changes</span>}
          {uploading && <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Uploading image…</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={BUTTON} disabled={disabled || !canSave} onClick={saveDraft}>{busy === 'Save' ? 'Saving…' : 'Save'}</button>
          {(status === 'draft') && (
            <button className={BUTTON} disabled={disabled || !canSave} onClick={() => changeStatus('in_review', 'Submitted for review')}>Submit for review</button>
          )}
          {status !== 'published' && (
            <button className={BUTTON_PRIMARY} disabled={disabled || !canSave} onClick={() => changeStatus('published', 'Published', 'Publish this post to the public blog now?')}>Publish</button>
          )}
          {(status === 'published' || status === 'scheduled' || status === 'in_review') && (
            <button className={BUTTON} disabled={disabled} onClick={unpublish}>{status === 'in_review' ? 'Back to draft' : 'Unpublish'}</button>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-8 items-start">
        <div className="space-y-4 min-w-0">
          <input
            className="w-full bg-transparent font-sans text-3xl font-bold outline-none border-b border-transparent focus:border-foreground/30 pb-1"
            placeholder="Title"
            value={title}
            onChange={e => {
              setTitle(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
              touch();
            }}
          />
          <input
            className="w-full bg-transparent font-sans text-lg text-muted-foreground outline-none border-b border-transparent focus:border-foreground/30 pb-1"
            placeholder="Subtitle"
            value={subtitle}
            onChange={e => { setSubtitle(e.target.value); touch(); }}
          />
          {editor ? <EditorToolbar editor={editor} onPickImage={insertImage} /> : null}
          <div className="border border-foreground/20 rounded-[4px] p-5 bg-background/60">
            <EditorContent editor={editor} />
          </div>
        </div>

        <aside className="space-y-6 lg:sticky lg:top-6">
          <section className="space-y-3">
            <h4 className={LABEL}>Details</h4>
            <div>
              <label className={LABEL}>Slug</label>
              <input className={FIELD} value={slug} onChange={e => { setSlug(e.target.value.toLowerCase()); setSlugTouched(true); touch(); }} placeholder="my-post-title" />
              <p className="font-mono text-[10px] text-muted-foreground mt-1">/blog/{slug || '…'}</p>
            </div>
            <div>
              <label className={LABEL}>Author</label>
              <input className={FIELD} value={author} onChange={e => { setAuthor(e.target.value); touch(); }} />
            </div>
            <div>
              <label className={LABEL}>Tags (comma separated)</label>
              <input className={FIELD} value={tags} onChange={e => { setTags(e.target.value); touch(); }} placeholder="web3, wallets" />
            </div>
            <div>
              <label className={LABEL}>Publish date</label>
              <input type="datetime-local" className={FIELD} value={publishedAt} onChange={e => { setPublishedAt(e.target.value); touch(); }} />
              <p className="font-mono text-[10px] text-muted-foreground mt-1">Leave empty to use the moment of publishing.</p>
            </div>
            <label className="flex items-center gap-2 font-mono text-xs">
              <input type="checkbox" checked={visible} onChange={e => { setVisible(e.target.checked); touch(); }} />
              Visible on the public blog
            </label>
          </section>

          <section className="space-y-3">
            <h4 className={LABEL}>Cover image</h4>
            {hero.url && <img src={hero.url} alt="" className="w-full rounded-[4px] border border-foreground/20" />}
            <div className="flex gap-2">
              <button className={BUTTON} disabled={disabled} onClick={() => heroInput.current?.click()}>{hero.url ? 'Replace' : 'Upload'}</button>
              {hero.url && <button className={BUTTON} disabled={disabled} onClick={() => { setHero({ url: '', width: null, height: null }); touch(); }}>Remove</button>}
            </div>
            <input ref={heroInput} type="file" accept={IMAGE_ACCEPT} className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) void pickHero(f); e.target.value = ''; }} />
          </section>

          <section className="space-y-3">
            <h4 className={LABEL}>Search and sharing</h4>
            <div>
              <label className={LABEL}>SEO title</label>
              <input className={FIELD} value={seoTitle} maxLength={120} onChange={e => { setSeoTitle(e.target.value); touch(); }} placeholder={title || 'Defaults to the title'} />
              <p className="font-mono text-[10px] text-muted-foreground mt-1">{seoTitle.length}/120</p>
            </div>
            <div>
              <label className={LABEL}>SEO description</label>
              <textarea className={`${FIELD} resize-none`} rows={3} value={seoDescription} maxLength={320} onChange={e => { setSeoDescription(e.target.value); touch(); }} placeholder="Defaults to the opening of the article" />
              <p className="font-mono text-[10px] text-muted-foreground mt-1">{seoDescription.length}/320 (aim for 155)</p>
            </div>
            <div>
              <label className={LABEL}>Share image URL</label>
              <input className={FIELD} value={seoImage} onChange={e => { setSeoImage(e.target.value); touch(); }} placeholder="Defaults to the cover image" />
            </div>
          </section>

          <section className="space-y-3">
            <h4 className={LABEL}>Schedule</h4>
            <input type="datetime-local" className={FIELD} value={scheduleAt} onChange={e => setScheduleAt(e.target.value)} />
            <button className={BUTTON} disabled={disabled || !canSave || !scheduleAt || status === 'published'}
              onClick={() => changeStatus('scheduled', 'Scheduled')}>
              {status === 'scheduled' ? 'Reschedule' : 'Schedule publishing'}
            </button>
          </section>

          {id && (
            <section className="space-y-3">
              <h4 className={LABEL}>Post</h4>
              <div className="flex flex-wrap gap-2">
                {status === 'published' && <button className={BUTTON} disabled={disabled} onClick={toggleHero}>{isHero ? 'Remove from featured' : 'Make featured'}</button>}
                <button className={BUTTON} disabled={disabled} onClick={trash}>Move to trash</button>
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
