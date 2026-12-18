import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { toast } from 'sonner';
import {
  CursorClick, Eye, FloppyDisk, Images, ImageSquare, Info, LinkSimple, ListBullets, ListChecks, ListNumbers, Minus, PaperPlaneTilt, Quotes,
  RocketLaunch, Table as TableIcon, TextB, TextItalic, TextUnderline, YoutubeLogo,
} from '@phosphor-icons/react';
import {
  getIssue, previewIssue, saveIssue, sendIssue, sendTestIssue, todayLabel, type IssueFields,
} from '../../../services/newsletterService';
import { uploadBlogMedia } from '../../../services/blogAdminService';
import { askConfirm, askText, setAdminUi } from '../adminUiState';
import { IMAGE_ACCEPT, prepareCover, prepareImage } from '../blog/prepareImage';
import { buttonHtml, DEFAULT_BUTTON_LABEL, EmailButton, hasButton } from './emailButton';
import { editorCss } from '../blog/editorStyles';
import { blockExtensions, CALLOUT_DOC, extractYoutubeId } from './emailBlocks';

const FIELD = 'font-sans text-sm bg-transparent border-b border-foreground focus:border-accent outline-none pb-1 w-full transition-colors';
const LABEL = 'font-mono text-[10px] uppercase tracking-widest text-muted-foreground block mb-1';
const BUTTON =
  'font-mono text-xs uppercase tracking-widest px-4 py-2.5 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors disabled:opacity-50 disabled:pointer-events-none';

const today = todayLabel;
const EMPTY: IssueFields = {
  subject: '', preheader: '', header_image_url: '', title: '', subtitle: '', author_name: '',
  published_label: today(), body_html: '', cta_url: '', post_id: null,
};

function IconBtn({ label, onClick, disabled = false, active = false, primary = false, children }: {
  label: string; onClick: () => void; disabled?: boolean; active?: boolean; primary?: boolean; children: React.ReactNode;
}) {
  return (
    <button type="button" aria-label={label} aria-pressed={active || undefined} disabled={disabled} onClick={onClick}
      className={`group relative flex h-9 w-9 items-center justify-center rounded-[6px] transition-colors disabled:opacity-40 disabled:pointer-events-none ${
        primary ? 'bg-accent text-accent-foreground hover:bg-foreground hover:text-accent' : active ? 'bg-foreground text-background' : 'hover:bg-foreground/10'
      }`}>
      {children}
      <span className="pointer-events-none absolute top-full left-1/2 z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-foreground px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-background opacity-0 transition-opacity group-hover:opacity-100">
        {label}
      </span>
    </button>
  );
}

function Tool({ label, active = false, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={active} onMouseDown={e => e.preventDefault()} onClick={onClick}
      className={`h-8 min-w-8 px-2 inline-flex items-center justify-center rounded-[4px] font-mono text-xs transition-colors ${active ? 'bg-foreground text-background' : 'hover:bg-foreground/10'}`}>
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-1 h-5 w-px bg-foreground/25" aria-hidden />;

function ButtonDialog({ initial, creating, onSave, onRemove, onCancel }: {
  initial: { label: string; href: string };
  creating: boolean;
  onSave: (label: string, href: string) => void;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState(initial.label);
  const [href, setHref] = useState(initial.href);
  const valid = /^https?:\/\//i.test(href.trim());
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4" onClick={onCancel}>
      <form
        className="w-full max-w-md bg-background border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] p-6 space-y-5 shadow-xl"
        onClick={e => e.stopPropagation()}
        onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}
        onSubmit={e => { e.preventDefault(); if (valid && label.trim()) onSave(label.trim(), href.trim()); }}
      >
        <div><label className={LABEL}>Button text</label><input autoFocus className={FIELD} value={label} maxLength={40} onChange={e => setLabel(e.target.value)} /></div>
        <div><label className={LABEL}>Link</label><input className={FIELD} value={href} onChange={e => setHref(e.target.value)} placeholder="https://…" /></div>
        <div className="flex items-center justify-between gap-2">
          {creating ? <span /> : <button type="button" className="font-mono text-xs text-destructive hover:underline" onClick={onRemove}>Remove button</button>}
          <div className="flex gap-2">
            <button type="button" className="font-mono text-xs px-4 py-2 border border-foreground/40 rounded-[4px] hover:border-foreground" onClick={onCancel}>Cancel</button>
            <button type="submit" disabled={!valid || !label.trim()} className="font-mono text-xs px-4 py-2 border border-accent bg-accent text-accent-foreground rounded-[4px] disabled:opacity-50">{creating ? 'Add button' : 'Save'}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

export default function IssueEditor({ issueId, onClose, readOnly = false }: { issueId: string | null; onClose: () => void; readOnly?: boolean }) {
  const [id, setId] = useState<string | null>(issueId);
  const [loaded, setLoaded] = useState(issueId === null);
  const [status, setStatus] = useState<'draft' | 'sending' | 'sent'>('draft');
  const [counts, setCounts] = useState({ sent: 0, failed: 0, recipients: 0, at: '' });
  const [fields, setFields] = useState<IssueFields>(EMPTY);
  const [dirty, setDirty] = useState(false);
  const [panel, setPanel] = useState<null | 'preview' | 'test'>(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [testTo, setTestTo] = useState(() => localStorage.getItem('alana-newsletter-test') ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [buttonEdit, setButtonEdit] = useState<{ pos: number | null; label: string; href: string } | null>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const loadedHtml = useRef('');

  const set = <K extends keyof IssueFields>(key: K, value: IssueFields[K]) => { setFields(f => ({ ...f, [key]: value })); setDirty(true); };
  const locked = status !== 'draft' || readOnly;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false } }),
      Image,
      EmailButton,
      ...blockExtensions,
      Placeholder.configure({ placeholder: 'Write the newsletter…' }),
    ],
    content: '',
    shouldRerenderOnTransaction: true,
    editorProps: {
      // The button is a real link; keep the browser from following it while editing.
      handleDOMEvents: {
        click: (_view, event) => {
          if ((event.target as HTMLElement | null)?.closest?.('a')) event.preventDefault();
          return false;
        },
      },
      handleClickOn: (_view, _pos, node, nodePos) => {
        if (node.type.name !== 'emailButton') return false;
        setButtonEdit({ pos: nodePos, label: node.attrs.label, href: node.attrs.href });
        return true;
      },
    },
    onUpdate: ({ editor: e }) => { if (e.isFocused) { setDirty(true); setFields(f => ({ ...f, body_html: e.getHTML(), body_json: e.getJSON() })); } },
  });

  useEffect(() => { setAdminUi({ dirty }); return () => setAdminUi({ dirty: false }); }, [dirty]);
  useEffect(() => { setAdminUi({ editing: true }); return () => setAdminUi({ editing: false }); }, []);

  useEffect(() => {
    if (!issueId) return;
    getIssue(issueId).then(issue => {
      setStatus(issue.status);
      setCounts({ sent: issue.sent_count, failed: issue.failed_count, recipients: issue.recipients_count, at: issue.sent_at ?? '' });
      setFields({
        subject: issue.subject, preheader: issue.preheader ?? '', header_image_url: issue.header_image_url ?? '',
        title: issue.title, subtitle: issue.subtitle ?? '', author_name: issue.author_name ?? '',
        published_label: issue.published_label ?? '', body_html: issue.body_html, body_json: issue.body_json,
        cta_url: '', post_id: issue.post_id ?? null,
      });
      // Older drafts kept the button link in a separate field: turn it into a button block.
      loadedHtml.current = issue.cta_url && !hasButton(issue.body_html) ? issue.body_html + buttonHtml(issue.cta_url) : issue.body_html;
      setLoaded(true);
    }).catch(e => toast.error(e instanceof Error ? e.message : 'Unable to load the issue'));
  }, [issueId]);

  useEffect(() => {
    if (editor && loaded) { editor.commands.setContent(loadedHtml.current || ''); editor.setEditable(!locked); }
  }, [editor, loaded, locked]);

  const payload = useCallback((): IssueFields => ({
    ...fields,
    published_label: today(),
    body_html: editor?.getHTML() ?? fields.body_html,
    body_json: editor?.getJSON() ?? fields.body_json,
  }), [fields, editor]);

  async function run(label: string, task: () => Promise<void>) {
    setBusy(label);
    try { await task(); } catch (e) { toast.error(e instanceof Error ? e.message : `${label} failed`); } finally { setBusy(null); }
  }

  async function save() {
    const saved = await saveIssue({ ...payload(), id });
    setId(saved.id);
    setDirty(false);
    return saved.id;
  }

  async function pickCover(file: File) {
    await run('Uploading', async () => {
      const prepared = await prepareCover(file);
      const media = await uploadBlogMedia(prepared.blob, prepared.width, prepared.height);
      set('header_image_url', media.url);
    });
  }

  async function insertImage(file: File) {
    await run('Uploading', async () => {
      const prepared = await prepareImage(file);
      const media = await uploadBlogMedia(prepared.blob, prepared.width, prepared.height);
      editor?.chain().focus().setImage({ src: media.url, alt: '' }).run();
    });
  }

  async function insertGallery(files: File[]) {
    await run('Uploading', async () => {
      const urls: string[] = [];
      for (const file of files.slice(0, 4)) {
        const prepared = await prepareImage(file);
        urls.push((await uploadBlogMedia(prepared.blob, prepared.width, prepared.height)).url);
      }
      if (urls.length) editor?.chain().focus().insertContent({ type: 'gallery', attrs: { images: urls } }).run();
    });
  }

  async function insertYoutube() {
    const input = await askText('YouTube video link or ID', '', 'Add video');
    if (!input) return;
    const videoId = extractYoutubeId(input);
    if (!videoId) { toast.error('Paste the full YouTube link or the 11-character video ID.'); return; }
    editor?.chain().focus().insertContent({ type: 'youtubeLink', attrs: { videoId } }).run();
  }

  async function setLink() {
    if (!editor) return;
    const previous = editor.getAttributes('link').href as string | undefined;
    const url = await askText('Link URL (leave empty to remove)', previous ?? 'https://', 'Set link');
    if (url === null) return;
    if (url.trim() === '') { editor.chain().focus().extendMarkRange('link').unsetLink().run(); return; }
    try {
      const parsed = new URL(url.trim());
      if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol)) throw new Error();
      editor.chain().focus().extendMarkRange('link').setLink({ href: parsed.toString() }).run();
    } catch { toast.error('Enter a full link starting with https://'); }
  }

  async function togglePreview() {
    if (panel === 'preview') { setPanel(null); return; }
    await run('Preview', async () => { setPreviewHtml((await previewIssue(payload())).html); setPanel('preview'); });
  }

  async function sendTest() {
    await run('Test', async () => {
      localStorage.setItem('alana-newsletter-test', testTo);
      await sendTestIssue(payload(), testTo.trim());
      toast.success(`Test email sent to ${testTo.trim()}`);
    });
  }

  async function sendNow() {
    const f = payload();
    if (!f.subject.trim() || !f.title.trim()) { toast.error('Add a subject and a title first'); return; }
    if (!(await askConfirm(`Send "${f.subject}" to all active subscribers now? This cannot be undone.`, 'Send newsletter'))) return;
    await run('Sending', async () => {
      const issueId = await save();
      setStatus('sending');
      for (;;) {
        const r = await sendIssue(issueId);
        setCounts(c => ({ ...c, sent: r.sent, failed: r.failed, recipients: r.recipients }));
        if (r.done) { toast.success(`Sent to ${r.sent} subscribers${r.failed ? `, ${r.failed} failed` : ''}`); setStatus('sent'); break; }
      }
    });
  }

  const busyOrLocked = busy !== null || locked;

  if (!loaded) return <p className="font-mono text-xs text-muted-foreground">Loading…</p>;

  return (
    <div className="post-editor">
      <style>{editorCss}</style>
      <style>{`
        .post-editor .ProseMirror div[data-email-button] { margin: 8px 0 28px; }
        .post-editor .ProseMirror div[data-email-button] a {
          display: inline-block; cursor: pointer; text-decoration: none;
          padding: 13px 28px; background: #DCC2FE; color: #262424; border: 1px solid #262424;
          border-radius: 4px 0 24px 4px; font: 500 14px/1.2 Roboto, Helvetica, Arial, sans-serif; letter-spacing: .04em;
        }
        .post-editor .ProseMirror div[data-youtube], .post-editor .ProseMirror div[data-gallery] { margin: 12px 0; cursor: default; }
        .post-editor .ProseMirror div[data-youtube] img { display: block; width: 100%; max-width: 480px; border-radius: 4px; }
        .post-editor .ProseMirror div[data-gallery] { display: flex; gap: 8px; }
        .post-editor .ProseMirror div[data-gallery] img { flex: 1 1 0; min-width: 0; margin: 0; border-radius: 4px; }
        .post-editor .ProseMirror div[data-callout] { border: 1px solid #262424; border-radius: 4px; margin: 16px 0; overflow: hidden; }
        .post-editor .ProseMirror p[data-callout-title] { margin: 0; padding: 10px 16px; background: #DCC2FE; font-weight: 700; }
        .post-editor .ProseMirror div[data-callout-content] { padding: 12px 16px; }
        .post-editor .ProseMirror table { margin: 16px 0; }
        .post-editor .ProseMirror th, .post-editor .ProseMirror td { border: 1px solid #262424; padding: 6px 10px; text-align: left; vertical-align: top; }
        .post-editor .ProseMirror th { background: #DCC2FE; }
        .post-editor .ProseMirror ul[data-type="taskList"] { list-style: none; padding-left: 4px; }
        .post-editor .ProseMirror ul[data-type="taskList"] li { display: flex; align-items: flex-start; gap: 8px; }
        .post-editor .ProseMirror ul[data-type="taskList"] li > label { margin-top: 4px; }
        .post-editor .ProseMirror ul[data-type="taskList"] li > div { flex: 1; }
        .post-editor .ProseMirror .ProseMirror-selectednode a { outline: 2px solid #262424; outline-offset: 3px; }
      `}</style>
      {buttonEdit && (
        <ButtonDialog
          initial={buttonEdit}
          onCancel={() => setButtonEdit(null)}
          creating={buttonEdit.pos === null}
          onRemove={() => { if (buttonEdit.pos !== null) editor?.chain().focus().setNodeSelection(buttonEdit.pos).deleteSelection().run(); setButtonEdit(null); }}
          onSave={(label, href) => {
            if (buttonEdit.pos === null) editor?.chain().focus().insertContent({ type: 'emailButton', attrs: { label, href } }).run();
            else editor?.chain().focus().setNodeSelection(buttonEdit.pos).updateAttributes('emailButton', { label, href }).run();
            setButtonEdit(null);
          }}
        />
      )}

      <div className="sticky top-20 z-30 flex h-14 items-center gap-2 border-b border-foreground bg-background/95 backdrop-blur">
        <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-0.5 border border-foreground rounded-[4px]">
          {status === 'draft' ? 'Draft' : status === 'sending' ? 'Sending' : 'Sent'}
        </span>
        <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          {busy ? `${busy}…` : locked ? '' : dirty ? 'Unsaved changes' : id ? 'All changes saved' : ''}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <IconBtn label="Preview" active={panel === 'preview'} disabled={busy !== null} onClick={togglePreview}><Eye size={18} /></IconBtn>
          {!locked && (
            <>
              <IconBtn label="Save draft" disabled={busyOrLocked} onClick={() => run('Save', async () => { await save(); toast.success('Draft saved'); })}><FloppyDisk size={18} /></IconBtn>
              <IconBtn label="Send a test" active={panel === 'test'} disabled={busy !== null} onClick={() => setPanel(p => (p === 'test' ? null : 'test'))}><PaperPlaneTilt size={18} /></IconBtn>
              <IconBtn label="Send to subscribers" primary disabled={busyOrLocked} onClick={sendNow}><RocketLaunch size={18} /></IconBtn>
            </>
          )}
        </div>
      </div>

      {panel === 'test' && (
        <div className="border-b border-foreground py-5 flex flex-wrap items-end gap-4 max-w-xl">
          <div className="flex-1 min-w-[14rem]">
            <label className={LABEL}>Send a test to</label>
            <input className={FIELD} type="email" value={testTo} onChange={e => setTestTo(e.target.value)} placeholder="you@example.com" />
          </div>
          <button className={BUTTON} disabled={busy !== null || !testTo.trim()} onClick={sendTest}>Send test</button>
        </div>
      )}
      {panel === 'preview' && (
        <div className="border-b border-foreground py-5">
          <iframe title="Newsletter preview" sandbox="" srcDoc={previewHtml} className="w-full h-[720px] border border-foreground bg-white" />
        </div>
      )}

      <div className="py-10 max-w-[720px] mx-auto space-y-6">
        {locked && (
          <p className="font-mono text-xs border border-foreground rounded-[4px] p-4">
            {readOnly && status === 'draft' ? 'View only. Newsletters are written and sent by Guardians.' : status === 'sending' ? 'This issue is being sent.' : `Sent${counts.at ? ` on ${new Date(counts.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''} to ${counts.sent} subscribers${counts.failed ? ` (${counts.failed} failed)` : ''}. Sent issues are read-only.`}
          </p>
        )}

        <div className="grid gap-5 md:grid-cols-2">
          <div><label className={LABEL}>Subject line</label><input className={FIELD} disabled={locked} value={fields.subject} onChange={e => set('subject', e.target.value)} /></div>
          <div><label className={LABEL}>Preview text</label><input className={FIELD} disabled={locked} value={fields.preheader} onChange={e => set('preheader', e.target.value)} placeholder="Shown next to the subject in the inbox" /></div>
        </div>

        <div>
          <label className={LABEL}>Header image</label>
          {fields.header_image_url ? (
            <div className="group relative">
              <img src={fields.header_image_url} alt="" className="w-full h-auto rounded-[4px] border border-foreground" />
              {!locked && (
                <div className="absolute right-3 top-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button className={`${BUTTON} bg-background`} onClick={() => coverInput.current?.click()}>Replace</button>
                  <button className={`${BUTTON} bg-background`} onClick={() => set('header_image_url', '')}>Remove</button>
                </div>
              )}
            </div>
          ) : (
            !locked && (
              <button className="w-full flex items-center justify-center gap-2 h-24 border border-dashed border-foreground rounded-[4px] font-mono text-[11px] uppercase tracking-widest text-muted-foreground hover:text-foreground"
                onClick={() => coverInput.current?.click()}><ImageSquare size={18} /> Add header image</button>
            )
          )}
          <input ref={coverInput} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void pickCover(f); e.target.value = ''; }} />
        </div>

        <input className="w-full bg-transparent font-sans text-4xl font-bold leading-tight outline-none placeholder:text-foreground/25" placeholder="Title" disabled={locked} value={fields.title} onChange={e => set('title', e.target.value)} />
        <input className="w-full bg-transparent font-sans text-xl text-muted-foreground outline-none placeholder:text-foreground/25" placeholder="Add a subtitle" disabled={locked} value={fields.subtitle} onChange={e => set('subtitle', e.target.value)} />

        <div className="grid gap-5 md:grid-cols-2">
          <div><label className={LABEL}>Author</label><input className={FIELD} disabled={locked} value={fields.author_name} onChange={e => set('author_name', e.target.value)} /></div>
        </div>

        {editor && !locked && (
          <div className="flex flex-wrap items-center gap-0.5 border border-foreground rounded-[4px] p-1 bg-background sticky top-36 z-20">
            <Tool label="Heading" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</Tool>
            <Tool label="Subheading" active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>H3</Tool>
            <Tool label="Small heading" active={editor.isActive('heading', { level: 4 })} onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}>H4</Tool>
            <Sep />
            <Tool label="Bold" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><TextB size={16} /></Tool>
            <Tool label="Italic" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><TextItalic size={16} /></Tool>
            <Tool label="Underline" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><TextUnderline size={16} /></Tool>
            <Tool label="Link" active={editor.isActive('link')} onClick={setLink}><LinkSimple size={16} /></Tool>
            <Sep />
            <Tool label="Bulleted list" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><ListBullets size={16} /></Tool>
            <Tool label="Numbered list" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><ListNumbers size={16} /></Tool>
            <Tool label="Task list" active={editor.isActive('taskList')} onClick={() => editor.chain().focus().toggleTaskList().run()}><ListChecks size={16} /></Tool>
            <Tool label="Quote" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Quotes size={16} /></Tool>
            <Tool label="Separation line" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Minus size={16} /></Tool>
            <Sep />
            <Tool label="Image" onClick={() => { const i = document.createElement('input'); i.type = 'file'; i.accept = IMAGE_ACCEPT; i.onchange = () => { const f = i.files?.[0]; if (f) void insertImage(f); }; i.click(); }}><ImageSquare size={16} /></Tool>
            <Tool label="Gallery: up to 4 images side by side" onClick={() => { const i = document.createElement('input'); i.type = 'file'; i.accept = IMAGE_ACCEPT; i.multiple = true; i.onchange = () => { const f = Array.from(i.files ?? []); if (f.length) void insertGallery(f); }; i.click(); }}><Images size={16} /></Tool>
            <Tool label="Table" active={editor.isActive('table')} onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon size={16} /></Tool>
            <Tool label="Callout box" active={editor.isActive('callout')} onClick={() => editor.chain().focus().insertContent(CALLOUT_DOC).run()}><Info size={16} /></Tool>
            <Tool label="YouTube video (thumbnail linking to the video)" onClick={() => void insertYoutube()}><YoutubeLogo size={16} /></Tool>
            <Sep />
            <Tool label="Add a button with its own text and link" onClick={() => setButtonEdit({ pos: null, label: DEFAULT_BUTTON_LABEL, href: 'https://' })}>
              <CursorClick size={16} /><span className="ml-1.5 uppercase tracking-widest text-[10px]">Button</span>
            </Tool>
            {editor.isActive('table') && (
              <div className="basis-full flex flex-wrap items-center gap-0.5 border-t border-foreground/20 mt-1 pt-1">
                <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground px-2">Table</span>
                <Tool label="Add row below" onClick={() => editor.chain().focus().addRowAfter().run()}>+ Row</Tool>
                <Tool label="Add column right" onClick={() => editor.chain().focus().addColumnAfter().run()}>+ Column</Tool>
                <Tool label="Delete row" onClick={() => editor.chain().focus().deleteRow().run()}>- Row</Tool>
                <Tool label="Delete column" onClick={() => editor.chain().focus().deleteColumn().run()}>- Column</Tool>
                <Tool label="Delete table" onClick={() => editor.chain().focus().deleteTable().run()}>Delete table</Tool>
              </div>
            )}
          </div>
        )}
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
