import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import { toast } from 'sonner';
import { CalendarBlank, EnvelopeSimple, CaretDown, DotsThree, FloppyDisk, Gear, ImageSquare, PaperPlaneTilt, RocketLaunch } from '@phosphor-icons/react';
import { askConfirm, askText, navigateAdmin, setAdminUi } from '../adminUiState';
import { useIsGuardian } from '../useIsGuardian';
import { getStoredGuardianSession } from '../../../services/guardianApi';
import { issueFromPost } from '../newsletter/fromPost';
import { listIssues, saveIssue } from '../../../services/newsletterService';
import { blogEditorExtensions } from '../../../blog/editorExtensions';
import {
  getPost, listWriters, postAction, savePost, setPostStatus, uploadBlogMedia,
  type PostFull, type PostStatus, type Writer,
} from '../../../services/blogAdminService';
import { ArchivePanel, ArweaveLogo, type ArchiveState } from './ArchivePanel';
import { DateTimePicker } from './DateTimePicker';
import { EditorToolbar } from './EditorToolbar';
import { WriterPicker } from './WriterPicker';
import { editorCss } from './editorStyles';
import { IMAGE_ACCEPT, prepareCover, prepareImage, type PreparedImage } from './prepareImage';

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
      className={`group relative flex h-9 w-9 items-center justify-center rounded-[6px] transition-colors disabled:opacity-40 disabled:pointer-events-none ${
        primary ? 'bg-accent text-accent-foreground hover:bg-foreground hover:text-accent' : active ? 'bg-foreground text-background' : 'hover:bg-foreground/10'
      }`}
    >
      {children}
      <span className="pointer-events-none absolute top-full left-1/2 z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-foreground px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        {label}
      </span>
    </button>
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
  // Guardians control everything. Specialists and Apprentices can edit and submit their own
  // drafts; any other post opens read-only. The server enforces the same rules.
  const isGuardian = useIsGuardian();
  const me = getStoredGuardianSession()?.walletAddress?.toLowerCase();
  const ownDraft = !initial || (initial.created_by?.toLowerCase() === me && ['draft', 'in_review'].includes(status));
  const canEdit = isGuardian || ownDraft;
  const [isHero, setIsHero] = useState(initial?.is_hero ?? false);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [subtitle, setSubtitle] = useState(initial?.subtitle ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(initial));
  const [author] = useState(initial?.author_name ?? 'ALANA');
  const [archive, setArchive] = useState<ArchiveState>({
    txId: initial?.arweave_tx_id ?? null,
    version: initial?.arweave_version ?? 0,
    hash: initial?.content_hash ?? null,
    at: initial?.arweave_archived_at ?? null,
  });
  const [writers, setWriters] = useState<Writer[]>([]);
  const [writerIds, setWriterIds] = useState<string[]>(initial?.writer_ids ?? []);
  const writersReady = useRef(false);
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
  const [panel, setPanel] = useState<null | 'settings' | 'schedule' | 'archive'>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listWriters().then(list => {
      setWriters(list);
      // Older posts only have a name: pre-select the matching writers.
      if (!writersReady.current && writerIds.length === 0 && initial?.author_name) {
        const names = initial.author_name.split(/,|&| and /i).map(n => n.trim().toLowerCase()).filter(Boolean);
        const ids = names.map(n => list.find(w => w.name.toLowerCase() === n)?.id).filter(Boolean) as string[];
        if (ids.length === names.length) setWriterIds(ids);
      }
      writersReady.current = true;
    }).catch(() => { /* the picker simply stays empty */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { setAdminUi({ dirty }); return () => setAdminUi({ dirty: false }); }, [dirty]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen]);

  const uploadImage = useCallback(async (file: File, prepare: (f: File) => Promise<PreparedImage> = prepareImage) => {
    setUploading(true);
    try {
      const prepared = await prepare(file);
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
    editable: canEdit,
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
      author_name: writers.length && writerIds.length
        ? writerIds.map(id => writers.find(w => w.id === id)?.name).filter(Boolean).join(', ')
        : author || 'ALANA',
      writer_ids: writerIds,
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

  // Opens the newsletter version of this post: title, subtitle, first five sentences and a
  // Read Now button that links to the article. An existing draft for the post is reused.
  const draftNewsletter = () => run('Newsletter', async () => {
    const saved = await save();
    const existing = (await listIssues()).find(i => i.post_id === saved.id && i.status === 'draft');
    if (existing) {
      toast.message('Opened the newsletter draft you already started for this post');
      navigateAdmin('newsletter/issues', existing.id);
      return;
    }
    const issue = await saveIssue(issueFromPost(saved));
    if (saved.status !== 'published') toast.message('Remember to publish the post before you send the newsletter, so the Read Now button works.');
    navigateAdmin('newsletter/issues', issue.id);
  });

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
      const img = await uploadImage(file, prepareCover);
      setHero({ url: img.url, width: img.width, height: img.height });
      touch();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Image upload failed');
    }
  }

  const disabled = busy !== null || uploading;
  const canSave = title.trim().length > 0;
  const togglePanel = (name: 'settings' | 'schedule' | 'archive') => { setPanel(cur => (cur === name ? null : name)); setMenuOpen(false); };

  const primary = status === 'published'
    ? { label: busy === 'Save' ? 'Saving…' : 'Update', run: saveDraft }
    : { label: busy === 'Publish' ? 'Publishing…' : 'Publish', run: () => changeStatus('published', 'Published', 'Publish this post to the public blog now?') };

  return (
    <div className="post-editor">
      <style>{editorCss}</style>

      {/* Action bar: icons only */}
      <div className="sticky top-20 z-30 flex h-14 items-center gap-2 border-b border-foreground bg-background/95 backdrop-blur">
        <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 border border-foreground rounded-[4px]">{STATUS_LABEL[status]}</span>
        {isHero && <span className="font-mono text-[10px] uppercase tracking-widest text-accent">Featured</span>}
        {!canEdit && <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">View only</span>}
        <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          {uploading ? 'Uploading image…' : dirty ? 'Unsaved changes' : id ? 'All changes saved' : ''}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <FloatBtn label="Settings" active={panel === 'settings'} onClick={() => togglePanel('settings')}><Gear size={18} /></FloatBtn>
          <FloatBtn label={status === 'published' ? 'Update' : 'Save draft'} disabled={disabled || !canSave || !canEdit} onClick={saveDraft}><FloppyDisk size={18} /></FloatBtn>
          {status === 'draft' && (
            <FloatBtn label="Submit for review" disabled={disabled || !canSave || !canEdit} onClick={() => changeStatus('in_review', 'Submitted for review')}><PaperPlaneTilt size={18} /></FloatBtn>
          )}
          {isGuardian && status !== 'published' && (
            <FloatBtn label={status === 'scheduled' ? 'Reschedule' : 'Schedule'} active={panel === 'schedule'} disabled={disabled || !canSave} onClick={() => togglePanel('schedule')}><CalendarBlank size={18} /></FloatBtn>
          )}
          {isGuardian && canSave && (
            <FloatBtn label="Draft as newsletter" disabled={disabled} onClick={draftNewsletter}><EnvelopeSimple size={18} /></FloatBtn>
          )}
          {isGuardian && id && status === 'published' && (
            <FloatBtn label={archive.txId ? 'Arweave archive' : 'Archive on Arweave'} active={panel === 'archive'} onClick={() => togglePanel('archive')}><ArweaveLogo size={20} dimmed={!archive.txId && panel !== 'archive'} inverted={panel === 'archive'} /></FloatBtn>
          )}
          {isGuardian && status !== 'published' && (
            <FloatBtn label="Publish" primary disabled={disabled || !canSave} onClick={() => changeStatus('published', 'Published', 'Publish this post to the public blog now?')}><RocketLaunch size={18} /></FloatBtn>
          )}
          {(isGuardian ? (id || status !== 'draft') : (canEdit && status === 'in_review')) && (
            <div className="relative" ref={menuRef}>
              <FloatBtn label="More" active={menuOpen} onClick={() => setMenuOpen(o => !o)}><DotsThree size={20} weight="bold" /></FloatBtn>
              {menuOpen && (
                <div className="absolute right-0 top-full z-50 mt-2 w-56 py-1 border border-foreground bg-background shadow-lg rounded-[4px]">
                  {(status === 'published' || status === 'scheduled' || status === 'in_review') && (
                    <MenuItem busy={disabled} close={() => setMenuOpen(false)} onClick={unpublish}>{status === 'in_review' ? 'Back to draft' : 'Unpublish'}</MenuItem>
                  )}
                  {isGuardian && id && status === 'published' && <MenuItem busy={disabled} close={() => setMenuOpen(false)} onClick={toggleHero}>{isHero ? 'Remove from featured' : 'Make featured'}</MenuItem>}
                  {isGuardian && id && <MenuItem busy={disabled} close={() => setMenuOpen(false)} danger onClick={trash}>Move to trash</MenuItem>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Menus open directly underneath the action bar */}
      {panel === 'settings' && (
        <fieldset disabled={!canEdit} className="border-b border-foreground py-6 grid gap-x-12 gap-y-6 md:grid-cols-2 min-w-0">
          <section className="space-y-4">
            <h4 className={LABEL}>Details</h4>
          <div>
            <label className={LABEL}>Slug</label>
            <input className={FIELD} value={slug} onChange={e => { setSlug(e.target.value.toLowerCase()); setSlugTouched(true); touch(); }} placeholder="my-post-title" />
            <p className="font-mono text-[10px] text-muted-foreground mt-1">/blog/{slug || '…'}</p>
          </div>
          <div>
            <label className={LABEL}>Writers</label>
            <WriterPicker writers={writers} selected={writerIds} onChange={ids => { setWriterIds(ids); touch(); }} legacyName={initial?.author_name ?? undefined} />
          </div>
          <div>
            <label className={LABEL}>Tags (comma separated)</label>
            <input className={FIELD} value={tags} onChange={e => { setTags(e.target.value); touch(); }} placeholder="web3, wallets" />
          </div>
          {isGuardian && (
            <>
          <div>
            <label className={LABEL}>Publish date</label>
            <DateTimePicker value={publishedAt} onChange={v => { setPublishedAt(v); touch(); }} placeholder="Defaults to the moment of publishing" />
            <p className="font-mono text-[10px] text-muted-foreground mt-1">Leave empty to use the moment of publishing.</p>
          </div>
          <label className="flex items-center gap-2 font-mono text-xs">
            <input type="checkbox" checked={visible} onChange={e => { setVisible(e.target.checked); touch(); }} />
            Visible on the public blog
          </label>
            </>
          )}
          </section>
          <section className="space-y-4">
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
        </fieldset>
      )}
      {isGuardian && panel === 'archive' && (
        <ArchivePanel
          postId={id} published={status === 'published'} dirty={dirty} archive={archive}
          save={save} onArchived={next => { setArchive(next); onChanged(); }}
        />
      )}
      {isGuardian && panel === 'schedule' && (
        <div className="border-b border-foreground py-6 max-w-md space-y-4">
          <h4 className={LABEL}>Schedule</h4>
          <DateTimePicker value={scheduleAt} onChange={setScheduleAt} placeholder="Pick a date and time" />
          <button className={BUTTON} disabled={disabled || !canSave || !scheduleAt || status === 'published'}
            onClick={() => changeStatus('scheduled', 'Scheduled')}>
            {status === 'scheduled' ? 'Reschedule' : 'Schedule publishing'}
          </button>
          <p className="font-mono text-[10px] text-muted-foreground">Needs an active Guardian membership.</p>
        </div>
      )}

      <div className="flex items-start">
        {/* Writing canvas */}
        <div className="flex-1 min-w-0 py-10">
          <fieldset disabled={!canEdit} className="relative max-w-[720px] mx-auto space-y-5 min-w-0">
            {editor ? (
              <div className="lg:absolute lg:right-full lg:mr-5 lg:top-0 lg:h-full">
                <EditorToolbar editor={editor} onPickImage={insertImage} />
              </div>
            ) : null}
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
            <EditorContent editor={editor} />
          </fieldset>
        </div>

      </div>
    </div>
  );
}
