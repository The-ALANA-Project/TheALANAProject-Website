import { useEffect, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import { subscribeToNewsletter } from '../services/newsletterService';
import { classifyContact, contactLabel } from './NewsletterSignup';

export const SUBSCRIBE_SEEN_KEY = 'alana-subscribe-popup-v1';

const FIELD =
  'h-11 w-full rounded-[4px] border border-foreground bg-white px-4 font-sans text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-accent';

// Sign-up popup. Same card as the Guardian authorization panel, over a blurred, dimmed page.
export function SubscribeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [wallet, setWallet] = useState('');
  const [trap, setTrap] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const t = setTimeout(() => first.current?.focus(), 50);
    return () => { document.removeEventListener('keydown', onKey); clearTimeout(t); };
  }, [open, onClose]);

  // A fresh form each time it is reopened after a finished sign-up.
  useEffect(() => { if (open && state === 'done') { setState('idle'); setEmail(''); setWallet(''); setName(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;

  const emailOk = classifyContact(email) === 'email';
  const walletKind = classifyContact(wallet);
  const walletOk = walletKind === 'wallet' || walletKind === 'ens';
  // Either an email or a wallet/ENS is enough. Anything typed must be valid.
  const problem =
    !email.trim() && !wallet.trim() ? 'Add an email address or a wallet / ENS name.'
    : email.trim() && !emailOk ? 'That email address does not look right.'
    : wallet.trim() && !walletOk ? 'Enter a wallet address (0x…) or an ENS name (name.eth).'
    : '';
  const ethermail = !email.trim() && walletOk;
  const sentTo = email.trim() ? email.trim() : contactLabel(wallet);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (problem) { setState('error'); setMessage(problem); return; }
    setState('busy');
    try {
      await subscribeToNewsletter({
        email: email.trim(), wallet: wallet.trim(), name: name.trim() || undefined, website: trap,
      });
      try { localStorage.setItem(SUBSCRIBE_SEEN_KEY, 'subscribed'); } catch { /* storage unavailable */ }
      setState('done');
    } catch (err) {
      setState('error');
      setMessage(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }

  return (
    <>
      {/* Same dimmed, blurred backdrop as the site menu */}
      <div className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm animate-in fade-in duration-300" style={{ top: '80px' }} onClick={onClose} aria-hidden="true" />
      <div className="pointer-events-none fixed inset-0 z-[81] flex items-center justify-center px-6" style={{ top: '80px' }}>
        <div
          role="dialog" aria-modal="true" aria-labelledby="subscribe-title"
          className="pointer-events-auto relative w-full max-w-md space-y-5 rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] border border-foreground bg-[#F3F3F3] p-8 text-center shadow-2xl animate-in fade-in zoom-in-95 duration-300"
        >
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-[4px] text-muted-foreground transition-colors hover:text-foreground">
            <X size={18} />
          </button>

          {state === 'done' ? (
            <div className="space-y-4 py-2" role="status">
              <h2 id="subscribe-title" className="text-2xl font-sans">Check your inbox</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                We sent a confirmation link to <strong className="text-foreground">{sentTo}</strong>. Open it to finish subscribing.
              </p>
              <button type="button" onClick={onClose}
                className="h-11 w-full rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] border border-accent bg-accent px-6 text-accent-foreground shadow-lg transition-colors hover:bg-foreground hover:text-accent">
                Continue reading
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5" noValidate>
              <div className="space-y-2">
                <h2 id="subscribe-title" className="text-2xl font-sans">Subscribe to ALANA&apos;s Blog</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  New stories, project updates and perspectives from The ALANA Project community, straight to your inbox.
                </p>
              </div>

              <div className="space-y-3 text-left">
                <div>
                  <label htmlFor="sub-name" className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Name or handle</label>
                  <input ref={first} id="sub-name" type="text" autoComplete="nickname" maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="How should we call you?" className={FIELD} />
                </div>
                <div>
                  <label htmlFor="sub-email" className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Email</label>
                  <input id="sub-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); if (state === 'error') setState('idle'); }} placeholder="you@example.com" className={FIELD} />
                </div>
                <div>
                  <label htmlFor="sub-wallet" className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Wallet or ENS <span className="normal-case tracking-normal">(optional with email)</span></label>
                  <input id="sub-wallet" type="text" autoComplete="off" spellCheck={false} value={wallet} onChange={e => { setWallet(e.target.value); if (state === 'error') setState('idle'); }} placeholder="name.eth or 0x…" className={FIELD} />
                </div>
                <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={e => setTrap(e.target.value)} className="hidden" />
              </div>

              <button type="submit" disabled={state === 'busy' || (!email.trim() && !wallet.trim())}
                className="h-11 w-full rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] border border-accent bg-accent px-6 text-accent-foreground shadow-lg transition-colors hover:bg-foreground hover:text-accent disabled:pointer-events-none disabled:opacity-60">
                {state === 'busy' ? 'Subscribing…' : 'Subscribe'}
              </button>

              {state === 'error' && <p className="font-mono text-xs text-destructive" role="alert">{message}</p>}
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
                {ethermail ? 'Without an email, confirmation goes to your Ethermail inbox. ' : 'You will confirm by email. '}Unsubscribe any time.
              </p>
            </form>
          )}
        </div>
      </div>
    </>
  );
}
