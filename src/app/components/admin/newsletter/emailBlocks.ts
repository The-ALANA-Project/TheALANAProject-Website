import { mergeAttributes, Node } from '@tiptap/core';
import { Table } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableRow } from '@tiptap/extension-table-row';
import { TaskItem, TaskList } from '@tiptap/extension-list';

// Blocks that exist in the newsletter editor. Each one saves as plain semantic HTML with a
// data- marker; the Edge Function turns those into email-safe, inline-styled markup.

export const YOUTUBE_ID = /^[\w-]{11}$/;
const YOUTUBE_URL = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/;

export function extractYoutubeId(input: string): string | null {
  const v = input.trim();
  if (YOUTUBE_ID.test(v)) return v;
  return v.match(YOUTUBE_URL)?.[1] ?? null;
}

export const YoutubeLink = Node.create({
  name: 'youtubeLink',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() { return { videoId: { default: '', rendered: false } }; },
  parseHTML() {
    return [{ tag: 'div[data-youtube]', getAttrs: el => ({ videoId: (el as HTMLElement).getAttribute('data-youtube') ?? '' }) }];
  },
  renderHTML({ node }) {
    return ['div', { 'data-youtube': node.attrs.videoId }, ['img', { src: `https://img.youtube.com/vi/${node.attrs.videoId}/mqdefault.jpg`, alt: 'YouTube video' }]];
  },
});

export const Gallery = Node.create({
  name: 'gallery',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() { return { images: { default: [], rendered: false } }; },
  parseHTML() {
    return [{
      tag: 'div[data-gallery]',
      getAttrs: el => {
        try { const v = JSON.parse((el as HTMLElement).getAttribute('data-gallery') ?? '[]'); return { images: Array.isArray(v) ? v.filter(x => typeof x === 'string') : [] }; }
        catch { return { images: [] }; }
      },
    }];
  },
  renderHTML({ node }) {
    const images: string[] = node.attrs.images ?? [];
    return ['div', { 'data-gallery': JSON.stringify(images) }, ...images.map(src => ['img', { src, alt: '' }] as const)];
  },
});

// A boxed block with a title bar. Always fully visible: email cannot collapse things.
export const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'calloutTitle calloutContent',
  defining: true,
  parseHTML() { return [{ tag: 'div[data-callout]' }]; },
  renderHTML() { return ['div', { 'data-callout': '' }, 0]; },
});
export const CalloutTitle = Node.create({
  name: 'calloutTitle',
  content: 'inline*',
  parseHTML() { return [{ tag: 'p[data-callout-title]' }]; },
  renderHTML() { return ['p', { 'data-callout-title': '' }, 0]; },
});
export const CalloutContent = Node.create({
  name: 'calloutContent',
  content: 'block+',
  parseHTML() { return [{ tag: 'div[data-callout-content]' }]; },
  renderHTML() { return ['div', { 'data-callout-content': '' }, 0]; },
});

// Email clients cannot render real checkboxes, so a task item saves as a drawn box plus text.
const EmailTaskItem = TaskItem.extend({
  renderHTML({ node, HTMLAttributes }) {
    const checked = !!node.attrs.checked;
    return [
      'li', mergeAttributes(HTMLAttributes, { 'data-type': 'taskItem', 'data-checked': String(checked) }),
      ['span', { 'data-box': checked ? '1' : '0' }],
      ['span', { 'data-task-text': '' }, 0],
    ];
  },
});

export const blockExtensions = [
  TaskList,
  EmailTaskItem.configure({ nested: false }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  YoutubeLink,
  Gallery,
  Callout,
  CalloutTitle,
  CalloutContent,
];

export const CALLOUT_DOC = {
  type: 'callout',
  content: [
    { type: 'calloutTitle', content: [{ type: 'text', text: 'Title' }] },
    { type: 'calloutContent', content: [{ type: 'paragraph' }] },
  ],
};
