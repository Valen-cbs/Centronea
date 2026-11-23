import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUpDown, Check, ChevronDown } from 'lucide-react';
import './filter-menu.css';

interface FilterMenuProps {
  value?: string;
  options: readonly { value: string; label: string; description?: string; shortLabel?: string }[];
  onChange?: (value: string) => void;
  label?: string;
}

export default function FilterMenu({ value, options, onChange, label = 'Ordenar vehículos' }: FilterMenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const selected = options.find(option => option.value === value);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => { if (!(event.target instanceof Node) || !root.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  const focusOption = (index: number) => root.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]')[index]?.focus({ preventScroll: true });
  return <div ref={root} className="filter-menu" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus({ preventScroll: true }); }
  }}>
    <button ref={trigger} type="button" className="filter-menu-trigger touch-manipulation" aria-label={selected ? `${label}: ${selected.label}` : label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} onKeyDown={event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); setOpen(true);
        requestAnimationFrame(() => focusOption(event.key === 'ArrowUp' ? options.length - 1 : 0));
      }
    }}>
      <ArrowUpDown size={16} aria-hidden="true" />
      <span>{selected?.shortLabel ?? selected?.label ?? label}{!selected?.shortLabel && selected?.description && <small>{selected.description}</small>}</span>
      <ChevronDown size={15} className="filter-menu-chevron" aria-hidden="true" />
    </button>
    {open && <div id={id} role="menu" aria-label={label} className="filter-menu-panel">
      <p className="filter-menu-caption">{label}</p>
      {options.map((option, index) => <button key={option.value} type="button" role="menuitemradio" aria-checked={value === option.value} className="filter-menu-option touch-manipulation" onClick={() => {
        onChange?.(option.value); setOpen(false); trigger.current?.focus({ preventScroll: true });
      }} onKeyDown={event => {
        const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        focusOption(event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
      }}><span>{option.label}{option.description && <small>{option.description}</small>}</span><Check size={16} aria-hidden="true" className={value === option.value ? '' : 'invisible'} /></button>)}
    </div>}
  </div>;
}
