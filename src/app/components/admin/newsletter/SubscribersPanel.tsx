import { useIsGuardian } from '../useIsGuardian';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Trash } from '@phosphor-icons/react';
import {
  addSubscriber, deleteSubscriber, importSubscribers, listSubscribers, updateSubscriber,
  type ImportRow, type Subscriber, type SubscriberStatus,
} from '../../../services/newsletterService';
import { askConfirm } from '../adminUiState';
import { SelectMenu } from '../SelectMenu';
import { detectColumns, download, parseCsv, toCsv } from './csv';

const BUTTON =
  'font-mono text-xs uppercase tracking-widest px-4 py-2.5 border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] hover:bg-[#262424] hover:text-accent hover:border-accent transition-colors disabled:opacity-50 disabled:pointer-events-none';
const FIELD = 'font-sans text-sm bg-transparent border-b border-foreground focus:border-accent outline-none pb-1 w-full transition-colors';
const LABEL = 'font-mono text-[10px] uppercase tracking-widest text-muted-foreground block mb-1';
const PAGE = 50;

const STATUS_TABS: { id: SubscriberStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'pending', label: 'Pending' },
  { id: 'unsubscribed', label: 'Unsubscribed' },
  { id: 'bounced', label: 'Bounced' },
  { id: 'complained', label: 'Complaints' },
];

const dateText = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export function SubscribersPanel() {
  const isGuardian = useIsGuardian();
  const [rows, setRows] = useState<Subscriber[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<SubscriberStatus | 'all'>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<null | 'add' | 'import'>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listSubscribers({ status, q: query.trim(), page, size: PAGE });
      setRows(res.data);
      setTotal(res.total);
      setCounts(res.counts);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load subscribers');
    } finally {
      setLoading(false);
    }
  }, [status, query, page]);

  useEffect(() => { const t = setTimeout(() => void load(), query ? 250 : 0); return () => clearTimeout(t); }, [load, query]);

  async function exportAll() {
    try {
      const all: Subscriber[] = [];
      for (let p = 0; ; p++) {
        const res = await listSubscribers({ status, q: query.trim(), page: p, size: 200 });
        all.push(...res.data);
        if (res.data.length < 200) break;
      }
      download(`alana-subscribers-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([
        ['email', 'name', 'wallet', 'status', 'source', 'subscribed_at', 'unsubscribed_at'],
        ...all.map(s => [s.email, s.name, s.wallet_address, s.status, s.source, s.consent_at ?? s.created_at, s.unsubscribed_at]),
      ]));
      toast.success(`Exported ${all.length} subscribers`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Export failed');
    }
  }

  async function setRowStatus(s: Subscriber, next: SubscriberStatus) {
    try { await updateSubscriber({ id: s.id, status: next }); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Could not update'); }
  }

  async function remove(s: Subscriber) {
    if (!(await askConfirm(`Delete ${s.email} from the list? This cannot be undone.`, 'Delete'))) return;
    try { await deleteSubscriber(s.id); toast.success('Subscriber deleted'); await load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Could not delete'); }
  }

  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex flex-wrap gap-x-1 gap-y-2 border-b border-foreground">
          {STATUS_TABS.map(t => (
            <button key={t.id} onClick={() => { setStatus(t.id); setPage(0); }}
              className={`px-3 h-9 font-mono text-[11px] uppercase tracking-widest transition-colors ${status === t.id ? 'text-foreground border-b-2 border-accent -mb-px' : 'text-muted-foreground hover:text-foreground'}`}>
              {t.label}
              <span className="ml-1.5 opacity-60">{t.id === 'all' ? Object.values(counts).reduce((a, b) => a + b, 0) : counts[t.id] ?? 0}</span>
            </button>
          ))}
        </div>
        {isGuardian && (
          <div className="flex items-center gap-2">
            <button className={BUTTON} onClick={() => setPanel(p => (p === 'add' ? null : 'add'))}>Add</button>
            <button className={BUTTON} onClick={() => setPanel(p => (p === 'import' ? null : 'import'))}>Import CSV</button>
            <button className={BUTTON} onClick={exportAll}>Export</button>
          </div>
        )}
      </div>

      {panel === 'add' && <AddForm onDone={() => { setPanel(null); void load(); }} />}
      {panel === 'import' && <ImportForm onDone={() => { setPanel(null); setStatus('all'); setPage(0); void load(); }} />}

      <input value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} placeholder="Search email or name"
        className="font-sans text-sm bg-transparent border-b border-foreground focus:border-accent outline-none w-full max-w-xs" />

      {error && <p className="font-mono text-xs text-destructive">{error}</p>}
      {loading && <p className="font-mono text-xs text-muted-foreground">Loading…</p>}
      {!loading && !error && rows.length === 0 && <p className="font-mono text-xs text-muted-foreground">No subscribers here yet.</p>}

      <ul className="divide-y divide-foreground border-y border-foreground">
        {rows.map(s => (
          <li key={s.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="min-w-0 flex-1">
              <p className="font-sans text-sm truncate">{s.email}</p>
              <p className="font-mono text-[10px] text-muted-foreground truncate">
                {[s.name, s.email.endsWith('@ethermail.io') && s.wallet_address ? 'Ethermail wallet' : null, s.source, dateText(s.consent_at ?? s.created_at)].filter(Boolean).join(' · ')}
              </p>
            </div>
            {isGuardian ? (
              <>
              <SelectMenu variant="pill" ariaLabel={`Status of ${s.email}`} value={s.status} onChange={v => void setRowStatus(s, v as SubscriberStatus)} options={STATUS_TABS.filter(t => t.id !== 'all').map(t => ({ value: t.id, label: t.label }))} />
              <button className="p-1.5 text-muted-foreground hover:text-red-500" title="Delete" aria-label={`Delete ${s.email}`} onClick={() => remove(s)}>
                <Trash size={18} />
              </button>
              </>
            ) : (
              <span className="font-mono text-[10px] uppercase tracking-widest px-2 py-1 border border-foreground rounded-[4px]">{s.status}</span>
            )}
          </li>
        ))}
      </ul>

      {pages > 1 && (
        <div className="flex items-center gap-3 font-mono text-xs">
          <button className="underline disabled:opacity-40 disabled:no-underline" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button>
          <span className="text-muted-foreground">Page {page + 1} of {pages}</span>
          <button className="underline disabled:opacity-40 disabled:no-underline" disabled={page + 1 >= pages} onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}

function AddForm({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [wallet, setWallet] = useState('');
  const [confirmFirst, setConfirmFirst] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (!email.trim() && !wallet.trim()) { toast.error('Enter an email address or a wallet address'); setSaving(false); return; }
      await addSubscriber({ email, name, wallet, status: confirmFirst ? 'pending' : 'active' });
      toast.success(confirmFirst ? 'Added. A confirmation email was sent.' : 'Subscriber added');
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="border border-foreground rounded-[4px] p-5 grid gap-5 md:grid-cols-3">
      <div><label className={LABEL}>Email</label><input className={FIELD} type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
      <div><label className={LABEL}>Name (optional)</label><input className={FIELD} value={name} onChange={e => setName(e.target.value)} /></div>
      <div><label className={LABEL}>Wallet</label><input className={FIELD} value={wallet} onChange={e => setWallet(e.target.value)} placeholder="0x…" /></div>
      <p className="md:col-span-3 font-mono text-[11px] text-muted-foreground">
        Enter an email, a wallet, or both. With only a wallet, newsletters go to its Ethermail inbox (0x…@ethermail.io).
      </p>
      <label className="md:col-span-3 flex items-center gap-2 font-mono text-xs">
        <input type="checkbox" className="accent-[#262424]" checked={confirmFirst} onChange={e => setConfirmFirst(e.target.checked)} />
        Send a confirmation email first (otherwise they are added as active, because you already have their consent)
      </label>
      <div className="md:col-span-3"><button className={BUTTON} type="submit" disabled={saving || (!email.trim() && !wallet.trim())}>{saving ? 'Adding…' : 'Add subscriber'}</button></div>
    </form>
  );
}

function ImportForm({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [source, setSource] = useState('paragraph-import');
  const [progress, setProgress] = useState<string | null>(null);

  async function pick(file: File) {
    const parsed = parseCsv(await file.text());
    if (parsed.length === 0) { toast.error('That file is empty'); return; }
    const cols = detectColumns(parsed);
    const body = cols.hasHeader ? parsed.slice(1) : parsed;
    setHasHeader(cols.hasHeader);
    setFileName(file.name);
    setRows(body.map(r => ({
      email: (cols.email >= 0 ? r[cols.email] ?? '' : '').trim(),
      name: cols.name >= 0 ? r[cols.name]?.trim() : undefined,
      wallet: cols.wallet >= 0 ? r[cols.wallet]?.trim() : undefined,
      date: cols.date >= 0 ? r[cols.date]?.trim() : undefined,
      status: cols.status >= 0 ? r[cols.status]?.trim().toLowerCase() : undefined,
    })));
  }

  async function run() {
    let added = 0, skipped = 0, invalid = 0;
    try {
      for (let i = 0; i < rows.length; i += 500) {
        setProgress(`Importing ${Math.min(i + 500, rows.length)} of ${rows.length}…`);
        const r = await importSubscribers(rows.slice(i, i + 500), source.trim() || 'import');
        added += r.added; skipped += r.skipped; invalid += r.invalid;
      }
      toast.success(`Imported ${added} new subscribers. ${skipped} already on the list, ${invalid} invalid.`);
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
      setProgress(null);
    }
  }

  const valid = rows.filter(r => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r.email) || /^0x[a-fA-F0-9]{40}$/.test(r.email) || /^0x[a-fA-F0-9]{40}$/.test((r.wallet ?? '').trim())).length;

  return (
    <div className="border border-foreground rounded-[4px] p-5 space-y-4">
      <p className="font-mono text-[11px] text-muted-foreground leading-relaxed max-w-2xl">
        Upload a CSV with an <strong>email</strong> column, or a <strong>wallet</strong> column for people who only have a wallet (they are mailed through Ethermail). Optional columns: name, status, and a subscribed date.
        People already on the list are skipped, and imported people are added as active.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <button className={BUTTON} onClick={() => input.current?.click()} disabled={progress !== null}>{fileName ? 'Choose another file' : 'Choose CSV file'}</button>
        <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ''; }} />
        <div className="w-48">
          <label className={LABEL}>Source label</label>
          <input className={FIELD} value={source} onChange={e => setSource(e.target.value)} />
        </div>
      </div>
      {rows.length > 0 && (
        <>
          <p className="font-sans text-sm">
            <span className="font-medium">{fileName}</span>: {rows.length} rows, {valid} valid email or wallet addresses
            {!hasHeader && ' (no header row found, using the first column with email addresses)'}.
          </p>
          <ul className="font-mono text-[11px] text-muted-foreground space-y-0.5">
            {rows.slice(0, 5).map((r, i) => <li key={i} className="truncate">{r.email}{r.name ? ` · ${r.name}` : ''}{r.date ? ` · ${r.date}` : ''}</li>)}
            {rows.length > 5 && <li>… and {rows.length - 5} more</li>}
          </ul>
          <button className={BUTTON} onClick={run} disabled={progress !== null || valid === 0}>{progress ?? `Import ${valid} subscribers`}</button>
        </>
      )}
    </div>
  );
}
