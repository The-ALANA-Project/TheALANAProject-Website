import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import { toast } from 'sonner';
import { CalendarBlank, CaretDown, CaretLeft, DotsThree, FloppyDisk, Gear, ImageSquare, PaperPlaneTilt, RocketLaunch } from '@phosphor-icons/react';
import { askConfirm, askText, setAdminUi } from '../adminUiState';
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
const GHOST = 'flex items-center gap-1.5 h-8 px-2.5 rounded-[4px] font-mono text-[11px] uppercase tracking-widest hover:bg-foreground/10 transition-colors';
const BUTTON_PRIMARY = `${BUTTON} bg-accent text-accent-foreground border-accent`;
const FIELD = 'font-sans text-sm bg-transparent border-b border-foreground focus:border-foreground outline-none pb-0.5 w-full transition-colors';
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

function FloatBtn({ label, onClick, disabled = false, active = false, primary = false, children }: {
  label: string; onClick: () => void; disabled?: boolean; active?: boolean; primary?: boolean; children: React.ReactNode;
}) {
  return (
    <button
      type="button" aria-label={label} aria-pressed={active || undefined} disabled={disabled} onClick={onClick}
      className={`group relative flex h-10 w-10 items-center justify-center rounded-[6px] transition-colors disabled:opacity-40 disabled:pointer-events-none ${
        primary ? 'bg-accent text-accent-foreground hover:bg-foreground hover:text-accent' : active ? 'bg-foreground text-background' : 'hover:bg-foreground/10'
      }`}
    >
      {children}
      <span className="pointer-events-none absolute right-full mr-3 whitespace-nowrap rounded-[4px] bg-foreground px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    </button>
  );
}

function Accordion({ id, title, current, setCurrent, children }: {
  id: string; title: string; current: string; setCurrent: (id: string) => void; children: React.ReactNode;
}) {
  return (
    <section className="border-b border-foreground">
      <button className="w-full flex items-center justify-between py-3 font-mono text-[11px] uppercase tracking-widest" onClick={() => setCurrent(current === id ? '' : id)} aria-expanded={current === id}>
        {title}
        <CaretDown size={12} className={`transition-transform ${current === id ? '' : '-rotate-90'}`} />
      </button>
      {current === id && <div className="pb-5 space-y-4">{children}</div>}
    </section>
  );
}

function MenuItem({ onClick, children, busy, close, danger = false, off = false }: {
  onClick: () => void; children: React.ReactNode; busy: boolean; close: () => void; danger?: boolean; off?: boolean;
}) {
  return (
    <button disabled={off || busy} onClick={() => { close(); onClick(); }}
      className={`w-full text-left px-4 py-2 font-sans text-sm hover:bg-foreground/5 disabled:opacity-40 ${danger ? 'text-destructive' : ''}`}>
      {children}
    </button>
  );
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

  const userEdited = useRef(false);
  const touch = useCallback(() => setDirty(true), []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [section, setSection] = useState<string>('details');
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setAdminUi({ dirty }); return () => setAdminUi({ dirty: false }); }, [dirty]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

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
      const alt = (await askText('Describe the image for screen readers (optional)', '', 'Insert image')) ?? '';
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
    onFocus: () => { userEdited.current = true; },
    onUpdate: () => { if (userEdited.current) setDirty(true); },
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

  const changeStatus = async (next: PostStatus, message: string, confirmText?: string) => {
    if (confirmText && !(await askConfirm(confirmText, 'Publish'))) return;
    return run(message, async () => {
      const saved = await save();
      const updated = await setPostStatus(saved.id, next, next === 'scheduled' ? fromLocalInput(scheduleAt) ?? undefined : undefined);
      setStatus(updated.status);
      onChanged();
      toast.success(message);
    });
  };

  const unpublish = async () => {
    if (!id || !(await askConfirm('Move this post back to draft? It will disappear from the public blog.', 'Move to draft'))) return;
    return run('Moved to draft', async () => {
      const updated = await setPostStatus(id, 'draft');
      setStatus(updated.status);
      onChanged();
      toast.success('Moved to draft');
    });
  };

  const trash = async () => {
    if (!id || !(await askConfirm('Move this post to the trash? You can restore it later.', 'Move to trash'))) return;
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

  const leave = async () => {
    if (dirty && !(await askConfirm('You have unsaved changes. Leave without saving?', 'Leave'))) return;
    onClose();
  };

  const disabled = busy !== null || uploading;
  const canSave = title.trim().length > 0;
  const openSection = (id: string) => { setSettingsOpen(true); setSection(id); setMenuOpen(false); };

  const primary = status === 'published'
    ? { label: busy === 'Save' ? 'Saving…' : 'Update', run: saveDraft }
    : { label: busy === 'Publish' ? 'Publishing…' : 'Publish', run: () => changeStatus('published', 'Published', 'Publish this post to the public blog now?') };

  return (
    <div className="post-editor">
      <style>{editorCss}</style>

      {/* Floating icon bar */}
      <nav
        aria-label="Post actions"
        className="fixed top-1/2 z-40 flex -translate-y-1/2 flex-col items-center gap-1 rounded-[10px] border border-foreground bg-background p-1.5 shadow-lg transition-[right] duration-200"
        style={{ right: settingsOpen ? 356 : 16 }}
      >
        <FloatBtn label="Back to posts" onClick={leave}><CaretLeft size={18} /></FloatBtn>
        <span className="my-0.5 h-px w-6 bg-foreground" />
        <FloatBtn label="Settings" active={settingsOpen} onClick={() => setSettingsOpen(o => !o)}><Gear size={18} /></FloatBtn>
        <FloatBtn label={status === 'published' ? 'Update' : 'Save draft'} disabled={disabled || !canSave} onClick={saveDraft}><FloppyDisk size={18} /></FloatBtn>
        {status === 'draft' && (
          <FloatBtn label="Submit for review" disabled={disabled || !canSave} onClick={() => changeStatus('in_review', 'Submitted for review')}><PaperPlaneTilt size={18} /></FloatBtn>
        )}
        {status !== 'published' && (
          <FloatBtn label={status === 'scheduled' ? 'Reschedule' : 'Schedule'} disabled={disabled || !canSave} onClick={() => openSection('schedule')}><CalendarBlank size={18} /></FloatBtn>
        )}
        {status !== 'published' && (
          <FloatBtn label="Publish" primary disabled={disabled || !canSave} onClick={() => changeStatus('published', 'Published', 'Publish this post to the public blog now?')}><RocketLaunch size={18} /></FloatBtn>
        )}
        {(id || status !== 'draft') && (
          <>
            <span className="my-0.5 h-px w-6 bg-foreground" />
            <div className="relative" ref={menuRef}>
              <FloatBtn label="More" active={menuOpen} onClick={() => setMenuOpen(o => !o)}><DotsThree size={20} weight="bold" /></FloatBtn>
              {menuOpen && (
                <div className="absolute right-full top-0 mr-3 w-56 py-1 border border-foreground bg-background shadow-lg rounded-[4px]">
                  {(status === 'published' || status === 'scheduled' || status === 'in_review') && (
                    <MenuItem busy={disabled} close={() => setMenuOpen(false)} onClick={unpublish}>{status === 'in_review' ? 'Back to draft' : 'Unpublish'}</MenuItem>
                  )}
                  {id && status === 'published' && <MenuItem busy={disabled} close={() => setMenuOpen(false)} onClick={toggleHero}>{isHero ? 'Remove from featured' : 'Make featured'}</MenuItem>}
                  {id && <MenuItem busy={disabled} close={() => setMenuOpen(false)} danger onClick={trash}>Move to trash</MenuItem>}
                </div>
              )}
            </div>
          </>
        )}
      </nav>

      <div className="flex items-start">
        {/* Writing canvas */}
        <div className="flex-1 min-w-0 py-10">
          <div className="max-w-[720px] mx-auto space-y-5">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 border border-foreground rounded-[4px]">{STATUS_LABEL[status]}</span>
              {isHero && <span className="font-mono text-[10px] uppercase tracking-widest text-accent">Featured</span>}
              <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                {uploading ? 'Uploading image…' : dirty ? 'Unsaved changes' : id ? 'All changes saved' : ''}
              </span>
            </div>
            {hero.url ? (
              <div className="group relative">
                <img src={hero.url} alt="" className="w-full h-auto rounded-[4px] border border-foreground" />
                <div className="absolute right-3 top-3 flex gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <button className={`${BUTTON} bg-background`} disabled={disabled} onClick={() => heroInput.current?.click()}>Replace</button>
                  <button className={`${BUTTON} bg-background`} disabled={disabled} onClick={() => { setHero({ url: '', width: null, height: null }); touch(); }}>Remove</button>
                </div>
              </div>
            ) : (
              <button
                className="w-full flex items-center justify-center gap-2 h-24 border border-dashed border-foreground rounded-[4px] font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground hover:border-foreground transition-colors"
                disabled={disabled} onClick={() => heroInput.current?.click()}
              >
                <ImageSquare size={18} /> Add cover image
              </button>
            )}
            <input ref={heroInput} type="file" accept={IMAGE_ACCEPT} className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) void pickHero(f); e.target.value = ''; }} />

            <input
              className="w-full bg-transparent font-sans text-4xl font-bold leading-tight outline-none placeholder:text-foreground/25"
              placeholder="Title"
              value={title}
              onChange={e => {
                setTitle(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
                touch();
              }}
            />
            <input
              className="w-full bg-transparent font-sans text-xl text-muted-foreground outline-none placeholder:text-foreground/25"
              placeholder="Add a subtitle"
              value={subtitle}
              onChange={e => { setSubtitle(e.target.value); touch(); }}
            />
            {editor ? <EditorToolbar editor={editor} onPickImage={insertImage} /> : null}
            <EditorContent editor={editor} />
          </div>
        </div>

        {/* Settings drawer: closed by default to keep the page calm */}
        {settingsOpen && (
          <aside className="fixed right-0 top-20 bottom-0 z-30 w-[340px] max-w-full overflow-y-auto border-l border-foreground bg-background px-5 shadow-xl">
            <Accordion id="details" title="Details" current={section} setCurrent={setSection}>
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
            </Accordion>

            <Accordion id="seo" title="Search and sharing" current={section} setCurrent={setSection}>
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
            </Accordion>

            <Accordion id="schedule" title="Schedule" current={section} setCurrent={setSection}>
              <input type="datetime-local" className={FIELD} value={scheduleAt} onChange={e => setScheduleAt(e.target.value)} />
              <button className={BUTTON} disabled={disabled || !canSave || !scheduleAt || status === 'published'}
                onClick={() => changeStatus('scheduled', 'Scheduled')}>
                {status === 'scheduled' ? 'Reschedule' : 'Schedule publishing'}
              </button>
              <p className="font-mono text-[10px] text-muted-foreground">Needs an active Guardian membership.</p>
            </Accordion>
          </aside>
        )}
      </div>
    </div>
  );
}
