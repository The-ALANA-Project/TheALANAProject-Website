import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarBlank, CaretLeft, CaretRight } from '@phosphor-icons/react';

// Calendar pop-up with a time selector. The value uses the same local format as
// <input type="datetime-local"> ("YYYY-MM-DDTHH:mm", empty when unset).
const pad = (n: number) => String(n).padStart(2, '0');
const toValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const parse = (v: string) => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export function DateTimePicker({ value, onChange, placeholder = 'Pick a date and time', className = '' }: {
  value: string; onChange: (value: string) => void; placeholder?: string; className?: string;
}) {
  const selected = parse(value);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => { const d = selected ?? new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const days = useMemo(() => {
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const lead = (first.getDay() + 6) % 7; // Monday first
    const count = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => i + 1)] as (number | null)[];
  }, [view]);

  const base = selected ?? (() => { const d = new Date(); d.setHours(9, 0, 0, 0); return d; })();
  const today = new Date();
  const label = selected
    ? selected.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';

  const pickDay = (day: number) => {
    const d = new Date(view.getFullYear(), view.getMonth(), day, base.getHours(), base.getMinutes());
    onChange(toValue(d));
  };
  const setTime = (h: number, m: number) => {
    const d = new Date(base); d.setHours(h, m, 0, 0); onChange(toValue(d));
  };

  return (
    <div className={`relative ${className}`} ref={root}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-haspopup="dialog" aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 border-b border-foreground pb-1 text-left font-sans text-sm hover:border-accent transition-colors"
      >
        <span className={label ? '' : 'text-muted-foreground'}>{label || placeholder}</span>
        <CalendarBlank size={16} className="shrink-0" />
      </button>

      {open && (
        <div role="dialog" aria-label="Choose date and time"
          className="absolute left-0 top-full z-50 mt-2 w-72 border border-foreground bg-background p-4 shadow-lg rounded-[4px]">
          <div className="flex items-center justify-between mb-3">
            <button type="button" className="p-1 hover:text-accent" aria-label="Previous month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}><CaretLeft size={14} /></button>
            <span className="font-mono text-xs uppercase tracking-widest">
              {view.toLocaleString('en-GB', { month: 'long', year: 'numeric' })}
            </span>
            <button type="button" className="p-1 hover:text-accent" aria-label="Next month" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}><CaretRight size={14} /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map(w => <span key={w} className="font-mono text-[10px] uppercase text-muted-foreground py-1">{w}</span>)}
            {days.map((day, i) => {
              if (day === null) return <span key={`b${i}`} />;
              const isSel = !!selected && selected.getFullYear() === view.getFullYear() && selected.getMonth() === view.getMonth() && selected.getDate() === day;
              const isToday = today.getFullYear() === view.getFullYear() && today.getMonth() === view.getMonth() && today.getDate() === day;
              return (
                <button
                  key={day} type="button" onClick={() => pickDay(day)}
                  className={`h-8 rounded-[4px] font-sans text-sm transition-colors ${
                    isSel ? 'bg-foreground text-background' : isToday ? 'border border-accent hover:bg-foreground/10' : 'hover:bg-foreground/10'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-foreground pt-3">
            <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mr-auto">Time</span>
            <select aria-label="Hour" value={base.getHours()} onChange={e => setTime(Number(e.target.value), base.getMinutes())}
              className="bg-transparent border border-foreground rounded-[4px] font-mono text-xs px-1.5 py-1">
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{pad(h)}</option>)}
            </select>
            <span>:</span>
            <select aria-label="Minute" value={Math.floor(base.getMinutes() / 5) * 5} onChange={e => setTime(base.getHours(), Number(e.target.value))}
              className="bg-transparent border border-foreground rounded-[4px] font-mono text-xs px-1.5 py-1">
              {Array.from({ length: 12 }, (_, i) => i * 5).map(m => <option key={m} value={m}>{pad(m)}</option>)}
            </select>
          </div>
          <div className="mt-3 flex justify-between">
            <button type="button" className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground" onClick={() => { onChange(''); setOpen(false); }}>Clear</button>
            <button type="button" className="font-mono text-[10px] uppercase tracking-widest hover:text-accent" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
