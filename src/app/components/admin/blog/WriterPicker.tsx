import { useEffect, useRef, useState } from 'react';
import { CaretDown, Check } from '@phosphor-icons/react';
import type { Writer } from '../../../services/blogAdminService';
import { Avatar } from './WritersPanel';

// Dropdown to credit one or more writers from the writers directory.
export function WriterPicker({ writers, selected, onChange, legacyName }: {
  writers: Writer[]; selected: string[]; onChange: (ids: string[]) => void; legacyName?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const chosen = selected.map(id => writers.find(w => w.id === id)).filter(Boolean) as Writer[];
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);

  return (
    <div className="relative" ref={root}>
      <button type="button" onClick={() => setOpen(o => !o)} aria-haspopup="listbox" aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 border-b border-foreground pb-1 text-left font-sans text-sm hover:border-accent transition-colors">
        <span className="flex flex-wrap items-center gap-2 min-w-0">
          {chosen.length === 0 && <span className="text-muted-foreground">{legacyName ? `${legacyName} (not in the writers list)` : 'Choose writers'}</span>}
          {chosen.map(w => (
            <span key={w.id} className="inline-flex items-center gap-1.5">
              <Avatar url={w.avatar_url} name={w.name} size={20} />{w.name}
            </span>
          ))}
        </span>
        <CaretDown size={12} className="shrink-0" />
      </button>
      {open && (
        <ul role="listbox" aria-multiselectable className="absolute left-0 top-full z-50 mt-2 max-h-64 w-full overflow-y-auto border border-foreground bg-background shadow-lg rounded-[4px] py-1">
          {writers.length === 0 && <li className="px-4 py-2 font-mono text-xs text-muted-foreground">No writers yet. Add them under Blog, Writers.</li>}
          {writers.map(w => {
            const on = selected.includes(w.id);
            return (
              <li key={w.id}>
                <button type="button" role="option" aria-selected={on} onClick={() => toggle(w.id)}
                  className="w-full flex items-center gap-3 px-4 py-2 text-left font-sans text-sm hover:bg-foreground/5">
                  <Avatar url={w.avatar_url} name={w.name} size={24} />
                  <span className="flex-1 truncate">{w.name}</span>
                  {on && <Check size={14} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
