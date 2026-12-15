// Turns the attribute-only placeholders stored in article HTML (YouTube, link
// previews, collapsible blocks) into real elements. Everything is built with
// DOM APIs and textContent, and every URL is validated before use, so article
// HTML can never inject script or arbitrary iframes.

const YOUTUBE_ID = /^[\w-]{11}$/;

function safeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function youtubeIdFromUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '');
    const id = host === 'youtu.be'
      ? url.pathname.slice(1)
      : host === 'youtube.com' && url.pathname === '/watch'
        ? url.searchParams.get('v')
        : null;
    return id && YOUTUBE_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

function youtubeFrame(id: string): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'article-video';
  const iframe = document.createElement('iframe');
  iframe.src = `https://www.youtube-nocookie.com/embed/${id}`;
  iframe.title = 'YouTube video';
  iframe.loading = 'lazy';
  iframe.allowFullscreen = true;
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';
  wrapper.append(iframe);
  return wrapper;
}

function linkCard(meta: Record<string, unknown>, fallbackUrl: string | null): HTMLElement | null {
  const href = safeHttpsUrl(typeof meta.url === 'string' ? meta.url : fallbackUrl);
  if (!href) return null;
  const title = typeof meta.title === 'string' && meta.title ? meta.title : href;
  const description = typeof meta.description === 'string' ? meta.description : '';
  const provider = typeof meta.provider_name === 'string' ? meta.provider_name : new URL(href).hostname;
  const thumb = safeHttpsUrl(typeof meta.thumbnail_url === 'string' ? meta.thumbnail_url : null);

  const card = document.createElement('a');
  card.className = 'paragraph-preview-card';
  card.href = href;
  card.target = '_blank';
  card.rel = 'noopener noreferrer';

  if (thumb) {
    const image = document.createElement('img');
    image.className = 'paragraph-preview-image';
    image.src = thumb;
    image.alt = '';
    image.loading = 'lazy';
    card.append(image);
  }

  const content = document.createElement('span');
  content.className = 'paragraph-preview-content';
  const kicker = document.createElement('span');
  kicker.className = 'paragraph-preview-kicker';
  kicker.textContent = provider;
  const heading = document.createElement('strong');
  heading.className = 'paragraph-preview-title';
  heading.textContent = title;
  content.append(kicker, heading);
  if (description) {
    const text = document.createElement('span');
    text.className = 'paragraph-preview-description';
    text.textContent = description.length > 200 ? `${description.slice(0, 200)}…` : description;
    content.append(text);
  }
  const action = document.createElement('span');
  action.className = 'paragraph-preview-action';
  action.textContent = 'Open link';
  content.append(action);
  card.append(content);
  return card;
}

export function hydrateArticle(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('div[data-type="youtube"]').forEach((node) => {
    const id = node.getAttribute('videoid') ?? '';
    if (YOUTUBE_ID.test(id)) node.replaceWith(youtubeFrame(id));
    else node.remove();
  });

  root.querySelectorAll<HTMLElement>('div[data-type="embedly"]').forEach((node) => {
    const src = node.getAttribute('src');
    let meta: Record<string, unknown> = {};
    try {
      meta = JSON.parse(node.getAttribute('data') ?? '{}');
    } catch {
      // malformed preview data: fall back to the plain link below
    }
    const videoId = youtubeIdFromUrl(safeHttpsUrl(typeof meta.url === 'string' ? meta.url : src));
    const replacement = videoId ? youtubeFrame(videoId) : linkCard(meta, src);
    if (replacement) node.replaceWith(replacement);
    else node.remove();
  });

  root.querySelectorAll<HTMLElement>('div[data-type="details"]').forEach((node) => {
    const summary = node.querySelector<HTMLElement>('[data-type="detailsSummary"]');
    if (!summary || node.dataset.hydrated) return;
    node.dataset.hydrated = 'true';
    summary.setAttribute('role', 'button');
    summary.setAttribute('tabindex', '0');
    summary.setAttribute('aria-expanded', 'false');
    const toggle = () => {
      const open = node.classList.toggle('is-open');
      summary.setAttribute('aria-expanded', String(open));
    };
    summary.addEventListener('click', toggle);
    summary.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggle();
      }
    });
  });
}
