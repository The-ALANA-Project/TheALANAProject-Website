import type { IssueFields } from '../../../services/newsletterService';
import type { PostFull } from '../../../services/blogAdminService';
import { buttonHtml } from './emailButton';

// First five sentences of the article text (paragraphs only, so headings do not run in).
export function firstSentences(html: string, count = 5): string {
  const doc = new DOMParser().parseFromString(html || '', 'text/html');
  const paragraphs = Array.from(doc.querySelectorAll('p'))
    .map(p => (p.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const text = (paragraphs.length ? paragraphs.join(' ') : (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim());
  const sentences = text.match(/[^.!?]+(?:[.!?]+["')\]]*|$)(?:\s+|$)/g) ?? [];
  return sentences.slice(0, count).join('').trim();
}

const todayLabel = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The newsletter version of a post: teaser plus a READ NOW button that links to the article. */
export function issueFromPost(post: PostFull): IssueFields {
  const teaser = firstSentences(post.body_html ?? '');
  return {
    subject: post.title,
    preheader: post.subtitle ?? '',
    header_image_url: post.hero_image_url ?? '',
    title: post.title,
    subtitle: post.subtitle ?? '',
    author_name: post.author_name ?? '',
    // The date line is the day the newsletter goes out, not the article's publish date.
    published_label: todayLabel(),
    // The teaser always ends with one space and three dots.
    body_html: `${teaser ? `<p>${escapeHtml(teaser)} ...</p>` : ''}${buttonHtml(`https://the-alana-project.xyz/blog/${post.slug}`)}`,
    cta_url: '',
    post_id: post.id,
  };
}
