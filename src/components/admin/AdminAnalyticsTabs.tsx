import type { PointerEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { BarChart3, GripVertical } from 'lucide-react';

const STORAGE_KEY = 'centronea_admin_analytics_order_v1';
const DEFAULT_ORDER = ['vercel', 'google'] as const;
type Provider = typeof DEFAULT_ORDER[number];
type TabDrag = { id: Provider; offset: number };
type TabPointer = {
  id: Provider; pointerId: number; x: number; y: number; width: number;
  min: number; max: number; dragging: boolean; handle: HTMLSpanElement;
};
const LABELS = { vercel: 'Vercel Analytics', google: 'Google Analytics' };

function validOrder(value: unknown): value is Provider[] {
  return Array.isArray(value) && value.length === 2 && new Set(value).size === 2 && value.every(item => DEFAULT_ORDER.includes(item));
}

export function readAnalyticsOrder(): Provider[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as unknown;
    if (validOrder(value)) return value;
  } catch {}
  return [...DEFAULT_ORDER];
}

export default function AdminAnalyticsTabs({ provider, onSelect }: { provider: Provider; onSelect: (provider: Provider) => void }) {
  const [order, setOrder] = useState(readAnalyticsOrder);
  const [drag, setDrag] = useState<TabDrag | null>(null);
  const pointer = useRef<TabPointer | null>(null);
  const suppressClickUntil = useRef(0);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(order)); } catch {}
  }, [order]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = readAnalyticsOrder();
      setOrder(next);
      onSelect(next[0]);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [onSelect]);

  const move = (id: Provider, direction: number) => {
    const index = order.indexOf(id);
    if (index + direction < 0 || index + direction >= order.length) return;
    const next = [...order].reverse();
    setOrder(next);
    onSelect(next[0]);
    setAnnouncement(`${LABELS[next[0]]} se mostrará primero.`);
  };

  const finish = (event: PointerEvent<HTMLSpanElement>, cancelled = false) => {
    const current = pointer.current;
    if (!current || current.pointerId !== event.pointerId) return;
    pointer.current = null;
    setDrag(null);
    if (current.dragging) {
      suppressClickUntil.current = Date.now() + 300;
      const offset = event.clientX - current.x;
      if (!cancelled && Math.abs(offset) > current.width / 2) move(current.id, offset > 0 ? 1 : -1);
    }
    if (current.handle?.hasPointerCapture?.(event.pointerId)) current.handle.releasePointerCapture(event.pointerId);
  };

  return <>
    <div className="admin-home-provider-tabs admin-section-tabs" role="tablist" aria-label="Fuente de analíticas">
      {order.map(value => <button type="button" role="tab" key={value} id={`analytics-tab-${value}`} aria-controls="analytics-panel" aria-selected={provider === value} tabIndex={provider === value ? 0 : -1}
        className={drag?.id === value ? 'is-dragging' : undefined} style={drag?.id === value ? { transform: `translateX(${drag.offset}px)` } : undefined}
        onClick={event => { if (event.detail === 0 || Date.now() >= suppressClickUntil.current) onSelect(value); }}
        onKeyDown={event => {
          if (event.altKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
            event.preventDefault();
            move(value, event.key === 'ArrowLeft' ? -1 : 1);
            return;
          }
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            const next = event.key === 'Home' ? order[0] : event.key === 'End' ? order[order.length - 1] : order[(order.indexOf(value) + 1) % 2];
            onSelect(next);
            document.getElementById(`analytics-tab-${next}`)?.focus({ preventScroll: true });
          }
        }}>
        {value === 'google' ? <BarChart3 aria-hidden="true" /> : <span className="admin-home-vercel-mark" aria-hidden="true">▲</span>}
        <span>{LABELS[value]}</span>
        <span className="admin-home-provider-grip" aria-hidden="true" title="Arrastrar para reordenar"
          onPointerDown={event => {
            if (event.button !== 0 || event.isPrimary === false || pointer.current) return;
            const tab = event.currentTarget.parentElement;
            if (!tab?.parentElement) return;
            const rect = tab.getBoundingClientRect();
            const parent = tab.parentElement.getBoundingClientRect();
            pointer.current = { id: value, pointerId: event.pointerId, x: event.clientX, y: event.clientY, width: rect.width, min: parent.left - rect.left, max: parent.right - rect.right, dragging: false, handle: event.currentTarget };
            event.currentTarget.setPointerCapture?.(event.pointerId);
            event.stopPropagation();
          }}
          onPointerMove={event => {
            const current = pointer.current;
            if (!current || current.pointerId !== event.pointerId) return;
            const offset = event.clientX - current.x;
            if (!current.dragging && (Math.abs(offset) < 5 || Math.abs(offset) < Math.abs(event.clientY - current.y))) return;
            current.dragging = true;
            event.preventDefault();
            event.stopPropagation();
            setDrag({ id: value, offset: Math.max(current.min, Math.min(current.max, offset)) });
          }}
          onPointerUp={event => { event.stopPropagation(); finish(event); }}
          onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}><GripVertical aria-hidden="true" /></span>
      </button>)}
    </div>
    <span role="status" className="sr-only">{announcement}</span>
  </>;
}
