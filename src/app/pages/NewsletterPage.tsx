import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Seo } from '../components/Seo';
import { confirmSubscription, unsubscribeFromNewsletter } from '../services/newsletterService';



function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <Seo title={title} path="/newsletter" noIndex />
      <div className="min-h-[60vh] flex items-center justify-center px-8 py-16">
        <div className="w-full max-w-md space-y-5 text-center">{children}</div>
      </div>
    </>
  );
}

const linkClass = 'inline-block font-mono text-xs uppercase tracking-widest px-4 py-2.5 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors';

export function NewsletterConfirmPage() {
  const [params] = useSearchParams();
  const [state, setState] = useState<'working' | 'confirmed' | 'already' | 'invalid'>('working');
  useEffect(() => {
    const token = params.get('token') ?? '';
    confirmSubscription(token).then(r => setState(r.status)).catch(() => setState('invalid'));
  }, [params]);

  return (
    <Shell title="Confirm subscription">
      {state === 'working' && <p className="font-mono text-sm text-muted-foreground">Confirming your subscription…</p>}
      {(state === 'confirmed' || state === 'already') && (
        <>
          <h2 className="text-2xl font-sans">{state === 'confirmed' ? 'You are subscribed' : 'Already confirmed'}</h2>
          <p className="text-muted-foreground">Thank you. New stories and updates from The ALANA Project will land in your inbox.</p>
          <Link to="/blog" className={linkClass}>Read the blog</Link>
        </>
      )}
      {state === 'invalid' && (
        <>
          <h2 className="text-2xl font-sans">This link does not work</h2>
          <p className="text-muted-foreground">The confirmation link is invalid or has expired. You can sign up again from the blog.</p>
          <Link to="/blog" className={linkClass}>Go to the blog</Link>
        </>
      )}
    </Shell>
  );
}

export function NewsletterUnsubscribePage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [state, setState] = useState<'ask' | 'working' | 'done' | 'invalid'>(token ? 'ask' : 'invalid');

  async function run() {
    setState('working');
    try { setState((await unsubscribeFromNewsletter(token)).status === 'unsubscribed' ? 'done' : 'invalid'); }
    catch { setState('invalid'); }
  }

  return (
    <Shell title="Unsubscribe">
      {state === 'ask' && (
        <>
          <h2 className="text-2xl font-sans">Unsubscribe from the newsletter?</h2>
          <p className="text-muted-foreground">You will no longer receive emails from The ALANA Project.</p>
          <button onClick={run} className={linkClass}>Yes, unsubscribe me</button>
        </>
      )}
      {state === 'working' && <p className="font-mono text-sm text-muted-foreground">Unsubscribing…</p>}
      {state === 'done' && (
        <>
          <h2 className="text-2xl font-sans">You are unsubscribed</h2>
          <p className="text-muted-foreground">We are sorry to see you go. You can subscribe again at any time from the blog.</p>
          <Link to="/blog" className={linkClass}>Back to the blog</Link>
        </>
      )}
      {state === 'invalid' && (
        <>
          <h2 className="text-2xl font-sans">This link does not work</h2>
          <p className="text-muted-foreground">The link is invalid. Write to contact@the-alana-project.xyz and we will remove you by hand.</p>
        </>
      )}
    </Shell>
  );
}


