import { Node } from '@tiptap/core';

export const BUTTON_MARKER = 'data-email-button';
export const DEFAULT_BUTTON_LABEL = 'READ NOW';

// The button is a normal block inside the newsletter text: it can sit anywhere,
// be deleted, and be followed by more text. The server turns it into a styled email button.
export const EmailButton = Node.create({
  name: 'emailButton',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      label: { default: DEFAULT_BUTTON_LABEL, rendered: false },
      href: { default: '', rendered: false },
    };
  },

  parseHTML() {
    return [{
      tag: `div[${BUTTON_MARKER}]`,
      getAttrs: el => {
        const a = (el as HTMLElement).querySelector('a');
        return { label: a?.textContent?.trim() || DEFAULT_BUTTON_LABEL, href: a?.getAttribute('href') ?? '' };
      },
    }];
  },

  renderHTML({ node }) {
    return [
      'div', { [BUTTON_MARKER]: '' },
      ['a', { [BUTTON_MARKER]: '', href: node.attrs.href || '#' }, node.attrs.label || DEFAULT_BUTTON_LABEL],
    ];
  },
});

export const buttonHtml = (href: string, label = DEFAULT_BUTTON_LABEL) =>
  `<div ${BUTTON_MARKER}=""><a ${BUTTON_MARKER}="" href="${href.replace(/"/g, '&quot;')}">${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a></div>`;

export const hasButton = (html: string) => html.includes(BUTTON_MARKER);
