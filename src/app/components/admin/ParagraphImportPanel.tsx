import { useState } from 'react';
import { importBlogPost, ingestBlogImage, requestBlogRebuild } from '../../services/guardianApi';

interface IndexEntry { id: string; slug: string; title: string; images: number }
type Status = 'pending' | 'working' | 'done' | 'error';

const BUTTON =
  'font-mono text-xs px-4 py-2 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors disabled:opacity-50 disabled:pointer-events-none';

async function mapLimit<T>(items: T[], limit: number, task: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await task(items[next++]);
    }),
  );
}

// One-time tool: copies the backed-up Paragraph articles into the new posts table,
// re-hosting every image on Pinata. Safe to re-run; posts are upserted by Paragraph ID.
export function ParagraphImportPanel() {
  const [entries, setEntries] = useState<IndexEntry[] | null>(null);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState('');

  async function load() {
    setMessage('');
    try {
      const response = await fetch('/blog-import/index.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Import files not found (${response.status})`);
      const list = (await response.json()) as IndexEntry[];
      setEntries(list);
      setStatus(Object.fromEntries(list.map(e => [e.id, 'pending' as Status])));
      setErrors({});
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to load import files');
    }
  }

  function mark(id: string, value: Status, error?: string) {
    setStatus(prev => ({ ...prev, [id]: value }));
    if (error) setErrors(prev => ({ ...prev, [id]: error }));
  }

  async function importOne(entry: IndexEntry) {
    mark(entry.id, 'working');
    try {
      const response = await fetch(`/blog-import/${entry.id}.json`, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Record not found (${response.status})`);
      const record = (await response.json()) as Record<string, unknown> & {
        image_urls: string[]; body_json: unknown; body_html: string;
        hero_image_url: string | null; author_avatar_url: string | null;
      };

      const hosted = new Map<string, { url: string; width: number | null; height: number | null }>();
      await mapLimit(record.image_urls, 3, async (source) => {
        hosted.set(source, await ingestBlogImage(source));
      });

      let json = JSON.stringify(record.body_json);
      let html = record.body_html;
      for (const [source, image] of hosted) {
        json = json.split(source).join(image.url);
        html = html.split(source).join(image.url);
      }
      const hero = record.hero_image_url ? hosted.get(record.hero_image_url) : undefined;
      const avatar = record.author_avatar_url ? hosted.get(record.author_avatar_url) : undefined;

      const { image_urls: _images, ...rest } = record;
      await importBlogPost({
        ...rest,
        body_json: JSON.parse(json),
        body_html: html,
        hero_image_url: hero?.url ?? null,
        hero_image_width: hero?.width ?? null,
        hero_image_height: hero?.height ?? null,
        author_avatar_url: avatar?.url ?? null,
      });
      mark(entry.id, 'done');
    } catch (err) {
      mark(entry.id, 'error', err instanceof Error ? err.message : 'Import failed');
    }
  }

  async function run() {
    if (!entries) return;
    setRunning(true);
    setMessage('');
    for (const entry of entries) {
      if (status[entry.id] === 'done') continue;
      await importOne(entry);
    }
    setRunning(false);
    setMessage('Import finished. Review any errors below, then run it again to retry them.');
  }

  async function rebuild() {
    try {
      const { requested } = await requestBlogRebuild();
      setMessage(requested ? 'Rebuild requested on Netlify.' : 'Netlify build hook is not configured.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Rebuild failed');
    }
  }

  const done = Object.values(status).filter(s => s === 'done').length;
  const failed = Object.values(status).filter(s => s === 'error').length;

  return (
    <section className="mb-10 border border-foreground/20 rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] p-6 space-y-4">
      <div>
        <h3 className="font-sans text-lg font-medium">Import archived Paragraph articles</h3>
        <p className="font-mono text-xs text-muted-foreground mt-1 max-w-2xl">
          One-time Guardian tool. Copies each article into the new blog, re-hosts its images on Pinata,
          and keeps slugs, dates, authors, tags and hero settings. Safe to run again.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {!entries && <button type="button" onClick={load} className={BUTTON}>Load archive</button>}
        {entries && (
          <>
            <button type="button" onClick={run} disabled={running} className={BUTTON}>
              {running ? 'Importing...' : done > 0 ? 'Continue import' : `Import ${entries.length} articles`}
            </button>
            <button type="button" onClick={rebuild} disabled={running} className={BUTTON}>Request site rebuild</button>
            <span className="font-mono text-xs text-muted-foreground">
              {done} / {entries.length} imported{failed ? `, ${failed} failed` : ''}
            </span>
          </>
        )}
      </div>

      {message && <p className="font-mono text-xs">{message}</p>}

      {entries && (
        <ul className="max-h-72 overflow-y-auto divide-y divide-foreground/10 border-t border-foreground/10">
          {entries.map(entry => (
            <li key={entry.id} className="flex items-start justify-between gap-4 py-2">
              <div className="min-w-0">
                <p className="font-sans text-sm truncate">{entry.title}</p>
                {errors[entry.id] && <p className="font-mono text-[11px] text-red-600">{errors[entry.id]}</p>}
              </div>
              <span className="font-mono text-[11px] shrink-0 text-muted-foreground">{status[entry.id]}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
