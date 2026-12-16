import { useState } from 'react';
import { subscribeToNewsletter } from '../services/newsletterService';

export type ContactKind = 'wallet' | 'ens' | 'email' | 'other';
export function classifyContact(input: string): ContactKind {
  const v = input.trim().toLowerCase();
  if (/^0x[a-f0-9]{40}$/.test(v)) return 'wallet';
  if (/^(?:[a-z0-9-]+\.)+eth$/.test(v)) return 'ens';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'email';
  return 'other';
}
export const contactLabel = (input: string) => {
  const v = input.trim();
  return classifyContact(v) === 'wallet' ? `your Ethermail inbox (${v.slice(0, 6)}…${v.slice(-4)})`
    : classifyContact(v) === 'ens' ? `your Ethermail inbox (${v})` : v;
};

// Email sign-up with double opt-in. The hidden "website" field is a honeypot for bots.
export function NewsletterSignup({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const [email, setEmail] = useState('');
  const [trap, setTrap] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const isEthermail = ['wallet', 'ens'].includes(classifyContact(email));
  const [message, setMessage] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState('busy');
    try {
      await subscribeToNewsletter({ email: email.trim(), website: trap });
      setState('done');
    } catch (err) {
      setState('error');
      setMessage(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    }
  }

  const light = tone === 'light';
  if (state === 'done') {
    return (
      <p className={`font-sans text-base ${light ? 'text-[#F3F3F3]' : 'text-foreground'}`} role="status">
        Almost there. We sent a confirmation link to{' '}
        <strong>{contactLabel(email)}</strong>.
        Please open it to finish subscribing.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="w-full max-w-md mx-auto space-y-3" noValidate>
      <div className="flex flex-col sm:flex-row gap-3">
        <label className="sr-only" htmlFor="newsletter-email">Email, ENS or wallet address</label>
        <input
          id="newsletter-email" type="text" inputMode="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}
          placeholder="Email, ENS or wallet address"
          className={`flex-1 h-11 px-4 rounded-[4px] border font-sans text-sm outline-none transition-colors ${
            light ? 'bg-white/10 border-white/40 text-white placeholder:text-white/60 focus:border-accent' : 'bg-transparent border-foreground focus:border-accent'
          }`}
        />
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={e => setTrap(e.target.value)} className="hidden" />
        <button
          type="submit" disabled={state === 'busy' || !email.trim()}
          className="h-11 px-6 rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] border border-accent bg-accent text-accent-foreground font-sans text-sm shadow-lg hover:bg-foreground hover:text-accent transition-colors disabled:opacity-60 disabled:pointer-events-none"
        >
          {state === 'busy' ? 'Subscribing…' : 'Subscribe'}
        </button>
      </div>
      <p className={`font-mono text-[11px] ${light ? 'text-[#F3F3F3]/70' : 'text-muted-foreground'}`}>
        {isEthermail ? 'We will send the confirmation link to your Ethermail inbox.' : 'We will email you a link to confirm.'} You can unsubscribe at any time.
      </p>
      {state === 'error' && <p className="font-mono text-xs text-red-300" role="alert">{message}</p>}
    </form>
  );
}
