import { useState } from 'react';
import { toast } from 'sonner';
import {
  Check, Envelope, FacebookLogo, LinkedinLogo, LinkSimple, RedditLogo, TelegramLogo, WhatsappLogo, XLogo,
} from '@phosphor-icons/react';

const SITE = 'https://the-alana-project.xyz';

// Share links for an article. Always shares the public address, never the preview or draft origin.
export function ShareBar({ slug, title, label = 'Share', compact = false }: { slug: string; title: string; label?: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const url = `${SITE}/blog/${slug}`;
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);

  const targets = [
    { name: 'X', href: `https://x.com/intent/post?url=${u}&text=${t}`, Icon: XLogo },
    { name: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`, Icon: LinkedinLogo },
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}`, Icon: FacebookLogo },
    { name: 'Telegram', href: `https://t.me/share/url?url=${u}&text=${t}`, Icon: TelegramLogo },
    { name: 'WhatsApp', href: `https://wa.me/?text=${t}%20${u}`, Icon: WhatsappLogo },
    { name: 'Reddit', href: `https://www.reddit.com/submit?url=${u}&title=${t}`, Icon: RedditLogo },
    { name: 'Email', href: `mailto:?subject=${t}&body=${u}`, Icon: Envelope },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Link copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy the link');
    }
  }

  const size = compact ? 'h-9 w-9' : 'h-10 w-10';
  const btn =
    `group relative flex ${size} items-center justify-center rounded-[4px] border border-foreground/40 transition-colors hover:border-accent hover:bg-accent hover:text-accent-foreground`;
  const tip =
    'pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-[4px] bg-foreground px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-background opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100';

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      {!compact && <span className="mr-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">{label}</span>}
      {targets.map(({ name, href, Icon }) => (
        <a key={name} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${name}`} className={btn}>
          <Icon size={compact ? 16 : 18} />
          <span className={tip}>{name}</span>
        </a>
      ))}
      <button type="button" onClick={copy} aria-label="Copy link" className={btn}>
        {copied ? <Check size={compact ? 16 : 18} /> : <LinkSimple size={compact ? 16 : 18} />}
        <span className={tip}>{copied ? 'Copied' : 'Copy link'}</span>
      </button>
    </div>
  );
}
