import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Icon } from '@phosphor-icons/react';
import {
  Article, CalendarBlank, CaretDown, CheckCircle, DownloadSimple, List, Megaphone, PencilSimple, PencilSimpleLine,
  Quotes, SidebarSimple, Star, Tray, Trash, User, UsersThree, VideoCamera, Wrench, X, Stack,
} from '@phosphor-icons/react';
import { closeDialog, confirmLeave, useAdminUi, useDialogRequest } from './adminUiState';

export interface NavItem { id: string; label: string; icon: Icon; badge?: number }
export interface NavGroup { id: string; label: string; icon: Icon; items: NavItem[] }

export const NAV: NavGroup[] = [
  {
    id: 'blog', label: 'Blog', icon: Article, items: [
      { id: 'blog/new', label: 'New post', icon: PencilSimpleLine },
      { id: 'blog/all', label: 'All posts', icon: Stack },
      { id: 'blog/in_review', label: 'Review queue', icon: Tray },
      { id: 'blog/draft', label: 'Drafts', icon: PencilSimple },
      { id: 'blog/scheduled', label: 'Scheduled', icon: CalendarBlank },
      { id: 'blog/published', label: 'Published', icon: CheckCircle },
      { id: 'blog/trash', label: 'Trash', icon: Trash },
      { id: 'blog/curation', label: 'Featured and order', icon: Star },
      { id: 'blog/import', label: 'Paragraph import', icon: DownloadSimple },
    ],
  },
  { id: 'hub', label: 'HUB', icon: VideoCamera, items: [{ id: 'hub/webinars', label: 'Webinars', icon: VideoCamera }] },
  {
    id: 'community', label: 'Community', icon: UsersThree, items: [
      { id: 'community/ticker', label: 'Ticker', icon: Megaphone },
      { id: 'community/members', label: 'Members', icon: User },
      { id: 'community/stories', label: 'Stories', icon: Quotes },
      { id: 'community/tools', label: 'Tools', icon: Wrench },
    ],
  },
];

export const labelFor = (id: string) => {
  for (const g of NAV) for (const i of g.items) if (i.id === id) return { group: g.label, item: i.label };
  return { group: 'Guardian Panel', item: '' };
};

function DialogHost() {
  const req = useDialogRequest();
  const [text, setText] = useState('');
  useEffect(() => { setText(req?.initial ?? ''); }, [req]);
  if (!req) return null;
  const done = (v: string | boolean | null) => closeDialog(v);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4" onClick={() => done(req.kind === 'confirm' ? false : null)}>
      <div
        role="dialog" aria-modal="true"
        className="w-full max-w-md bg-background border border-foreground rounded-tl-[4px] rounded-tr-none rounded-br-[24px] rounded-bl-[4px] p-6 space-y-4 shadow-xl"
        onClick={e => e.stopPropagation()}
        onKeyDown={e => { if (e.key === 'Escape') done(req.kind === 'confirm' ? false : null); }}
      >
        <p className="font-sans text-sm leading-relaxed">{req.message}</p>
        {req.kind === 'text' && (
          <input
            autoFocus value={text} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') done(text); }}
            className="w-full font-sans text-sm bg-transparent border-b border-foreground/30 focus:border-foreground outline-none pb-1"
          />
        )}
        <div className="flex justify-end gap-2">
          {req.kind !== 'notice' && (
            <button className="font-mono text-xs px-4 py-2 border border-foreground/40 rounded-[4px] hover:border-foreground" onClick={() => done(req.kind === 'confirm' ? false : null)}>Cancel</button>
          )}
          <button autoFocus={req.kind !== 'text'} className="font-mono text-xs px-4 py-2 border border-accent bg-accent text-accent-foreground rounded-[4px]"
            onClick={() => done(req.kind === 'text' ? text : req.kind === 'confirm' ? true : null)}>
            {req.confirmLabel ?? 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}

interface Props {
  active: string;
  onSelect: (id: string) => void;
  badges?: Record<string, number>;
  children: ReactNode;
}

export function AdminShell({ active, onSelect, badges = {}, children }: Props) {
  const { editing } = useAdminUi();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('alana-admin-collapsed') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({ [active.split('/')[0]]: true });
  const wasEditing = useRef(false);

  // Fold the sidebar away while writing, so the page stays calm.
  useEffect(() => {
    if (editing && !wasEditing.current) setCollapsed(true);
    wasEditing.current = editing;
  }, [editing]);

  useEffect(() => { localStorage.setItem('alana-admin-collapsed', collapsed ? '1' : '0'); }, [collapsed]);
  useEffect(() => { setOpen(o => ({ ...o, [active.split('/')[0]]: true })); }, [active]);

  const go = async (id: string) => {
    if (id !== active && !(await confirmLeave())) return;
    onSelect(id);
    setMobileOpen(false);
  };

  const here = labelFor(active);

  return (
    <div className={`w-full min-h-[calc(100vh-5rem)] transition-[padding] duration-200 ${collapsed ? '' : 'lg:pl-64'}`}>
      <DialogHost />
      {mobileOpen && <div className="fixed inset-x-0 bottom-0 top-20 z-40 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} />}

      <aside
        className={`z-50 flex flex-col border-r border-foreground/15 bg-background transition-[width,transform] duration-200
          fixed top-20 bottom-0 left-0 w-72 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0
          ${collapsed ? 'lg:w-[60px]' : 'lg:w-64'}`}
        aria-label="Guardian Panel navigation"
      >
        <div className={`flex items-center h-14 px-3 border-b border-foreground/10 ${collapsed ? 'lg:justify-center' : 'justify-between'}`}>
          <span className={`font-mono text-[11px] uppercase tracking-widest ${collapsed ? 'lg:hidden' : ''}`}>Guardian Panel</span>
          <button
            className="hidden lg:flex h-8 w-8 items-center justify-center rounded-[4px] hover:bg-foreground/10"
            onClick={() => setCollapsed(c => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Fold sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Fold sidebar'}
          >
            <SidebarSimple size={18} />
          </button>
          <button className="lg:hidden h-8 w-8 flex items-center justify-center" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 space-y-1">
          {NAV.map(group => {
            const GroupIcon = group.icon;
            const isOpen = open[group.id] && !collapsed;
            const groupActive = active.startsWith(`${group.id}/`);
            const groupBadge = group.items.reduce((n, i) => n + (badges[i.id] ?? 0), 0);
            return (
              <div key={group.id}>
                <button
                  className={`w-full flex items-center gap-3 h-10 px-4 font-mono text-[11px] uppercase tracking-widest transition-colors hover:bg-foreground/5 ${
                    groupActive ? 'text-foreground' : 'text-muted-foreground'
                  } ${collapsed ? 'lg:justify-center lg:px-0' : ''}`}
                  title={group.label}
                  onClick={() => {
                    if (collapsed) { setCollapsed(false); setOpen(o => ({ ...o, [group.id]: true })); if (!groupActive) void go(group.items[0].id); return; }
                    setOpen(o => ({ ...o, [group.id]: !o[group.id] }));
                  }}
                >
                  <span className="relative shrink-0">
                    <GroupIcon size={18} weight={groupActive ? 'fill' : 'regular'} />
                    {collapsed && groupBadge > 0 && <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-accent" />}
                  </span>
                  <span className={`flex-1 text-left ${collapsed ? 'lg:hidden' : ''}`}>{group.label}</span>
                  <CaretDown size={12} className={`transition-transform ${isOpen ? '' : '-rotate-90'} ${collapsed ? 'lg:hidden' : ''}`} />
                </button>

                {isOpen && (
                  <ul className="mt-0.5 mb-2">
                    {group.items.map(item => {
                      const Ico = item.icon;
                      const on = item.id === active;
                      const badge = badges[item.id];
                      return (
                        <li key={item.id}>
                          <button
                            onClick={() => go(item.id)}
                            aria-current={on ? 'page' : undefined}
                            className={`w-full flex items-center gap-3 h-9 pl-7 pr-4 text-sm font-sans text-left transition-colors border-l-2 ${
                              on
                                ? 'border-accent bg-foreground/5 text-foreground'
                                : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-foreground/5'
                            }`}
                          >
                            <Ico size={16} weight={on ? 'fill' : 'regular'} className="shrink-0" />
                            <span className="flex-1 truncate">{item.label}</span>
                            {badge ? (
                              <span className="font-mono text-[10px] px-1.5 rounded-full bg-accent text-accent-foreground">{badge}</span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      <div className="min-w-0">
        <div className="lg:hidden flex items-center gap-3 px-4 h-12 border-b border-foreground/10">
          <button className="h-8 w-8 flex items-center justify-center" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <List size={20} />
          </button>
          <span className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            {here.group}{here.item ? ` / ${here.item}` : ''}
          </span>
        </div>
        <div className="px-8 md:px-16 py-8 max-w-6xl mx-auto w-full">
          <p className="hidden lg:block font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-6">
            {here.group}{here.item ? <> <span className="opacity-50">/</span> <span className="text-foreground">{here.item}</span></> : null}
          </p>
          {children}
        </div>
      </div>
    </div>
  );
}
