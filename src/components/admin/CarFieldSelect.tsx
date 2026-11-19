import type { KeyboardEvent } from 'react';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import '../filter-menu.css';
import './car-field-select.css';

type SelectProps = { id: string; label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; className?: string; invalid?: boolean };
const CarFieldSelect = forwardRef<HTMLButtonElement, SelectProps>(function CarFieldSelect({ id, label, value, options, onChange, className, invalid = false }, ref) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [position, setPosition] = useState<{ width: number; maxHeight: number; left: number; top: number } | null>(null);
  const selectedIndex = options.findIndex(option => option.value === value);
  const selected = options[selectedIndex];
  const listId = `${id}-options`;
  useImperativeHandle(ref, () => trigger.current as HTMLButtonElement);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop || 0;
      const viewportHeight = viewport?.height || window.innerHeight;
      const viewportWidth = viewport?.width || window.innerWidth;
      const bottom = viewportTop + viewportHeight;
      const below = bottom - rect.bottom - 14;
      const above = rect.top - viewportTop - 14;
      const height = Math.min(280, options.length * 42 + 14);
      const upward = below < height && above > below;
      const maxHeight = Math.max(42, Math.min(height, upward ? above : below));
      const width = Math.min(rect.width, viewportWidth - 24);
      setPosition({ width, maxHeight, left: Math.max(12, Math.min(rect.left, viewportWidth - width - 12)),
        top: upward ? rect.top - maxHeight - 6 : rect.bottom + 6 });
    };
    place();
    const onScroll = (event: Event) => { if (!(event.target instanceof Node) || !panel.current?.contains(event.target)) place(); };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    window.visualViewport?.addEventListener('resize', place);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
      window.visualViewport?.removeEventListener('resize', place);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || (!trigger.current?.contains(event.target) && !panel.current?.contains(event.target))) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  // Only move the menu's own scroll area; keep the form and window still.
  useLayoutEffect(() => {
    const option = panel.current?.querySelector<HTMLElement>(`[data-option-index="${active}"]`);
    const list = panel.current;
    if (!option || !list) return;
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight;
  }, [active, open, position]);

  const choose = (index: number) => {
    onChange(options[index].value);
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  const keydown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Tab') { setOpen(false); return; }
    if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus({ preventScroll: true }); return; }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      setActive(event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : open
        ? (active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length : Math.max(0, selectedIndex));
      setOpen(true);
    } else if (open && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault(); choose(active);
    } else if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const index = options.findIndex(option => option.label.toLocaleLowerCase('es').startsWith(event.key.toLocaleLowerCase('es')));
      if (index >= 0) { event.preventDefault(); setActive(index); setOpen(true); }
    }
  };
  return <>
    <button ref={trigger} id={id} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open}
      aria-controls={open ? listId : undefined} aria-activedescendant={open ? `${listId}-${active}` : undefined}
      aria-invalid={invalid} className={`car-field-select touch-manipulation ${className || ''}`}
      onKeyDown={keydown} onBlur={event => { if (!panel.current?.contains(event.relatedTarget)) setOpen(false); }}
      onClick={() => { setActive(Math.max(0, selectedIndex)); setOpen(!open); }}>
      <span>{selected?.label ?? value}</span><ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
    </button>
    {open && position && createPortal(<div className="filter-menu car-field-select-popup" style={{ left: position.left, top: position.top, width: position.width }}>
      <div ref={panel} id={listId} role="listbox" aria-label={label} className="filter-menu-panel" style={{ maxHeight: position.maxHeight }} onKeyDown={keydown}>
        {options.map((option, index) => <button key={option.value} id={`${listId}-${index}`} type="button" role="option" tabIndex={-1}
          data-option-index={index} aria-selected={value === option.value} className={`filter-menu-option touch-manipulation${active === index ? ' is-active' : ''}`}
          onMouseDown={event => event.preventDefault()} onPointerMove={() => setActive(index)} onClick={() => choose(index)}>
          <span>{option.label}</span><Check size={16} aria-hidden="true" className={value === option.value ? '' : 'invisible'} />
        </button>)}
      </div>
    </div>, document.body)}
  </>;
});

export default CarFieldSelect;
