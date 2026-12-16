import { useEffect, useRef, useState } from 'react';
import { CaretDown, Check } from '@phosphor-icons/react';

export interface SelectOption { value: string; label: string }

// ALANA dropdown used across the admin panel in place of the browser's native <select>.
export function SelectMenu({ value, onChange, options, placeholder = 'Select…', ariaLabel, variant = 'field', className = '' }: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  /** field: underlined, full width. pill: small bordered chip. */
  variant?: 'field' | 'pill';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = options.find(o => o.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const trigger = variant === 'pill'
    ? 'flex items-center gap-1.5 border border-foreground rounded-[4px] px-2 py-1 font-mono text-[10px] uppercase tracking-widest hover:border-accent'
    : 'w-full flex items-center justify-between gap-2 border-b border-foreground pb-1 text-left font-sans text-sm hover:border-accent';

  return (
    <div className={`relative ${variant === 'pill' ? 'inline-block' : ''} ${className}`} ref={root}>
      <button type="button" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open}
        onClick={() => setOpen(o => !o)} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}
        className={`${trigger} transition-colors`}>
        <span className={current ? '' : 'text-muted-foreground'}>{current?.label ?? placeholder}</span>
        <CaretDown size={12} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <ul role="listbox" className={`absolute left-0 top-full z-50 mt-2 max-h-60 overflow-y-auto border border-foreground bg-background shadow-lg rounded-[4px] py-1 ${variant === 'pill' ? 'min-w-[9rem]' : 'w-full'}`}>
          {options.map(o => (
            <li key={o.value || 'none'}>
              <button type="button" role="option" aria-selected={o.value === value}
                onClick={() => { onChange(o.value); setOpen(false); }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left hover:bg-foreground/5 ${variant === 'pill' ? 'font-mono text-[10px] uppercase tracking-widest' : 'font-sans text-sm'}`}>
                <span>{o.label}</span>
                {o.value === value && <Check size={12} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
