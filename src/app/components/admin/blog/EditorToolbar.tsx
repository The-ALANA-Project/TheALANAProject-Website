import { useRef, type ReactNode } from 'react';
import type { Editor } from '@tiptap/core';
import {
  ArrowClockwise, ArrowCounterClockwise, ImageSquare, Link as LinkIcon, ListBullets, ListChecks,
  ListNumbers, Minus, Quotes, Table, TextB, TextItalic, TextStrikethrough, TextUnderline, YoutubeLogo, CaretCircleDown,
} from './icons';
import { askText, notify } from '../adminUiState';
import { IMAGE_ACCEPT } from './prepareImage';

function Btn({ label, active, disabled, onClick, children }: {
  label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={e => e.preventDefault()}
      onClick={onClick}
      className={`h-8 min-w-8 px-2 lg:w-9 lg:px-0 inline-flex items-center justify-center rounded-[4px] font-mono text-xs transition-colors disabled:opacity-30 ${
        active ? 'bg-foreground text-background' : 'hover:bg-foreground/10'
      }`}
    >
      {children}
    </button>
  );
}

const Sep = () => <span className="w-px h-5 bg-foreground mx-1 lg:w-5 lg:h-px lg:mx-0 lg:my-1" aria-hidden />;

export function EditorToolbar({ editor, onPickImage }: { editor: Editor; onPickImage: (file: File) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const chain = () => editor.chain().focus();

  async function setLink() {
    const previous = editor.getAttributes('link').href as string | undefined;
    const url = await askText('Link URL (leave empty to remove)', previous ?? 'https://', 'Set link');
    if (url === null) return;
    if (url.trim() === '') { chain().extendMarkRange('link').unsetLink().run(); return; }
    try {
      const parsed = new URL(url.trim());
      if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol)) throw new Error();
      chain().extendMarkRange('link').setLink({ href: parsed.toString() }).run();
    } catch {
      void notify('Enter a full link starting with https://');
    }
  }

  async function addYoutube() {
    const url = await askText('YouTube link', '', 'Insert video');
    if (!url) return;
    const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
    if (!match) { void notify('That does not look like a YouTube link'); return; }
    chain().insertContent({ type: 'youtube', attrs: { videoId: match[1] } }).run();
  }

  function addDetails() {
    chain().insertContent({
      type: 'details',
      content: [
        { type: 'detailsSummary', content: [{ type: 'text', text: 'Summary' }] },
        { type: 'detailsContent', content: [{ type: 'paragraph' }] },
      ],
    }).run();
  }

  return (
    <div className="flex flex-wrap items-center gap-0.5 border border-foreground rounded-[4px] p-1 bg-background shadow-lg sticky top-36 z-20 lg:flex-col lg:flex-nowrap lg:w-fit lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
      <Btn label="Undo" disabled={!editor.can().undo()} onClick={() => chain().undo().run()}><ArrowCounterClockwise size={16} /></Btn>
      <Btn label="Redo" disabled={!editor.can().redo()} onClick={() => chain().redo().run()}><ArrowClockwise size={16} /></Btn>
      <Sep />
      {([2, 3, 4] as const).map(level => (
        <Btn key={level} label={`Heading ${level}`} active={editor.isActive('heading', { level })} onClick={() => chain().toggleHeading({ level }).run()}>H{level}</Btn>
      ))}
      <Btn label="Paragraph" active={editor.isActive('paragraph')} onClick={() => chain().setParagraph().run()}>P</Btn>
      <Sep />
      <Btn label="Bold" active={editor.isActive('bold')} onClick={() => chain().toggleBold().run()}><TextB size={16} /></Btn>
      <Btn label="Italic" active={editor.isActive('italic')} onClick={() => chain().toggleItalic().run()}><TextItalic size={16} /></Btn>
      <Btn label="Underline" active={editor.isActive('underline')} onClick={() => chain().toggleUnderline().run()}><TextUnderline size={16} /></Btn>
      <Btn label="Strikethrough" active={editor.isActive('strike')} onClick={() => chain().toggleStrike().run()}><TextStrikethrough size={16} /></Btn>
      <Btn label="Link" active={editor.isActive('link')} onClick={setLink}><LinkIcon size={16} /></Btn>
      <Sep />
      <Btn label="Bulleted list" active={editor.isActive('bulletList')} onClick={() => chain().toggleBulletList().run()}><ListBullets size={16} /></Btn>
      <Btn label="Numbered list" active={editor.isActive('orderedList')} onClick={() => chain().toggleOrderedList().run()}><ListNumbers size={16} /></Btn>
      <Btn label="Task list" active={editor.isActive('taskList')} onClick={() => chain().toggleList('taskList', 'taskItem').run()}><ListChecks size={16} /></Btn>
      <Btn label="Quote" active={editor.isActive('blockquote')} onClick={() => chain().toggleBlockquote().run()}><Quotes size={16} /></Btn>
      <Btn label="Code block" active={editor.isActive('codeBlock')} onClick={() => chain().toggleCodeBlock().run()}>{'</>'}</Btn>
      <Btn label="Divider" onClick={() => chain().setHorizontalRule().run()}><Minus size={16} /></Btn>
      <Sep />
      <Btn label="Image" onClick={() => fileRef.current?.click()}><ImageSquare size={16} /></Btn>
      <Btn label="YouTube video" onClick={addYoutube}><YoutubeLogo size={16} /></Btn>
      <Btn label="Collapsible block" onClick={addDetails}><CaretCircleDown size={16} /></Btn>
      <Btn label="Table" onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table size={16} /></Btn>
      {editor.isActive('table') && (
        <>
          <Btn label="Add column" onClick={() => chain().addColumnAfter().run()}>+Col</Btn>
          <Btn label="Add row" onClick={() => chain().addRowAfter().run()}>+Row</Btn>
          <Btn label="Delete column" onClick={() => chain().deleteColumn().run()}>-Col</Btn>
          <Btn label="Delete row" onClick={() => chain().deleteRow().run()}>-Row</Btn>
          <Btn label="Delete table" onClick={() => chain().deleteTable().run()}>Del</Btn>
        </>
      )}
      <input
        ref={fileRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          if (file) onPickImage(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}
