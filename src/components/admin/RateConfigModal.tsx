import type { FormEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { useToast } from '../../contexts/ToastContext.jsx';
import { api } from '../../lib/apiClient.js';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { Minus, Plus, Loader2, X } from 'lucide-react';
import './rate-config.css';

const ROW_HEIGHT = 44;

export default function RateConfigModal({ onClose }: { onClose?: () => void }) {
  const { usdToArsRate, updateUsdToArsRate } = useConfig();
  const { success, error } = useToast();
  const cardRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; y: number; value: number; moved: boolean; offset: number } | null>(null);
  const [newRate, setNewRate] = useState(String(usdToArsRate));
  const [updatingRate, setUpdatingRate] = useState(false);
  const rateRequestPending = useRef(false);
  const [wheelOffset, setWheelOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const validRate = Number.isInteger(Number(newRate)) && Number(newRate) >= 1;
  const changed = Number(newRate) !== Number(usdToArsRate);
  const adjustRate = (delta: number) => setNewRate(value => String(Math.max(1, (Number(value) || 1) + delta)));
  const rowStyle = (offset: number) => {
    const distance = Math.abs(offset + wheelOffset / ROW_HEIGHT);
    return { opacity: Math.max(0, 1 - distance * .42), transform: `scale(${1 - Math.min(distance, 2) * .2})` };
  };

  useDialogFocus({ isOpen: true, dialogRef: cardRef, onClose, canClose: !updatingRate });

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const roots = [document.documentElement, document.body];
    const originalStyles = roots.map(element => ({
      overflow: element.style.overflow,
      overscrollBehavior: element.style.overscrollBehavior,
    }));
    roots.forEach(element => {
      element.style.overflow = 'hidden';
      element.style.overscrollBehavior = 'none';
    });

    // La tarjeta puede desplazarse en pantallas bajas; ningún gesto llega al admin.
    const isolateScroll = (event: Event, deltaY: number) => {
      const card = cardRef.current;
      const canScrollCard = event.target instanceof Node && card?.contains(event.target) && !wheelRef.current?.contains(event.target) &&
        (deltaY < 0 ? card.scrollTop > 0 : deltaY > 0 && card.scrollTop + card.clientHeight < card.scrollHeight - 1);
      if (!canScrollCard && event.cancelable) event.preventDefault();
      event.stopPropagation();
    };
    let touchY = 0;
    const handleTouchStart = (event: TouchEvent) => { touchY = event.touches[0]?.clientY ?? 0; };
    const handleTouchMove = (event: TouchEvent) => {
      const nextY = event.touches[0]?.clientY ?? touchY;
      isolateScroll(event, touchY - nextY);
      touchY = nextY;
    };
    const handleWheel = (event: WheelEvent) => isolateScroll(event, event.deltaY);
    overlay.addEventListener('wheel', handleWheel, { passive: false });
    overlay.addEventListener('touchstart', handleTouchStart, { passive: true });
    overlay.addEventListener('touchmove', handleTouchMove, { passive: false });
    return () => {
      overlay.removeEventListener('wheel', handleWheel);
      overlay.removeEventListener('touchstart', handleTouchStart);
      overlay.removeEventListener('touchmove', handleTouchMove);
      roots.forEach((element, index) => Object.assign(element.style, originalStyles[index]));
    };
  }, []);

  useEffect(() => {
    const wheel = wheelRef.current;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (updatingRate || event.deltaY === 0) return;
      setNewRate(value => String(Math.max(1, (Number(value) || 1) + (event.deltaY < 0 ? 1 : -1))));
    };
    wheel?.addEventListener('wheel', handleWheel, { passive: false });
    return () => wheel?.removeEventListener('wheel', handleWheel);
  }, [updatingRate]);

  const endDrag = () => {
    drag.current = null;
    setDragging(false);
    setWheelOffset(0);
  };

  const handleUpdateRate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validRate || !changed || rateRequestPending.current) return;
    rateRequestPending.current = true;
    setUpdatingRate(true);
    try {
      const result = await api.put<{ version?: string | null }>('/api/config', { clave: 'usd_to_ars_rate', valor: newRate });
      updateUsdToArsRate(newRate, result?.version ?? null);
      success('Cotización actualizada correctamente');
      onClose?.();
    } catch (cause) {
      error((cause instanceof Error && cause.message) || 'Error al actualizar la cotización.');
    } finally {
      rateRequestPending.current = false;
      setUpdatingRate(false);
    }
  };

  return (
    <div ref={overlayRef} className="rate-config-overlay" role="dialog" aria-modal="true" aria-labelledby="rate-config-title">
      <div className="rate-config-backdrop" onClick={() => !updatingRate && onClose?.()} />
      <div ref={cardRef} className="rate-config-card">
        <header className="rate-config-header">
          <h3 id="rate-config-title">Cotización del dólar</h3>
          <button type="button" onClick={onClose} disabled={updatingRate} className="rate-config-close touch-manipulation" aria-label="Cerrar cotización"><X size={18} /></button>
        </header>
        <form onSubmit={handleUpdateRate}>
          <div ref={wheelRef} className={`rate-config-wheel${dragging ? ' is-dragging' : ''}`} onPointerDown={event => {
              if (updatingRate || event.button > 0 || drag.current) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture?.(event.pointerId);
              const row = event.target instanceof Element ? event.target.closest('[data-rate-offset]') : null;
              drag.current = { pointerId: event.pointerId, y: event.clientY, value: Number(newRate) || 1, moved: false, offset: Number(row?.getAttribute('data-rate-offset') || 0) };
            }} onPointerMove={event => {
              if (!drag.current || event.pointerId !== drag.current.pointerId) return;
              const distance = drag.current.y - event.clientY;
              if (Math.abs(distance) < 8 && !drag.current.moved) return;
              drag.current.moved = true;
              setDragging(true);
              const value = Math.max(1, drag.current.value + Math.round(distance / ROW_HEIGHT));
              setNewRate(String(value));
              setWheelOffset(Math.max(-ROW_HEIGHT / 2, Math.min(ROW_HEIGHT / 2, -distance + (value - drag.current.value) * ROW_HEIGHT)));
            }} onPointerUp={event => {
              if (!drag.current || event.pointerId !== drag.current.pointerId) return;
              if (!drag.current.moved) {
                if (drag.current.offset) adjustRate(drag.current.offset);
                else inputRef.current?.focus({ preventScroll: true });
              }
              endDrag();
            }} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
            <div className="rate-config-selection" aria-hidden="true"><span>$</span><span>ARS</span></div>
            <div className="rate-config-drum" style={{ transform: `translateY(${wheelOffset}px)` }}>
              {[-2, -1].map(offset => <div key={offset} className="rate-wheel-value" style={rowStyle(offset)} data-rate-offset={offset} aria-hidden="true">{(Number(newRate) || 1) + offset >= 1 ? (Number(newRate) || 1) + offset : '\u00a0'}</div>)}
              <div className="rate-config-field" style={rowStyle(0)} data-rate-offset="0">
                <input ref={inputRef} id="rate-config-input" type="text" role="spinbutton" aria-label="Nueva cotización en pesos argentinos" aria-valuemin={1} aria-valuenow={validRate ? Number(newRate) : undefined} required inputMode="numeric" pattern="[0-9]+" value={newRate} onChange={e => setNewRate(e.target.value.replace(/[^0-9]/g, ''))} onKeyDown={event => {
                if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); adjustRate(event.key === 'ArrowUp' ? 1 : -1); }
                }} disabled={updatingRate} autoComplete="off" />
              </div>
              {[1, 2].map(offset => <div key={offset} className="rate-wheel-value" style={rowStyle(offset)} data-rate-offset={offset} aria-hidden="true">{(Number(newRate) || 1) + offset}</div>)}
            </div>
          </div>
          <div className="rate-config-stepper">
            <button type="button" className="touch-manipulation" aria-label="Disminuir cotización" disabled={updatingRate || Number(newRate) <= 1} onClick={() => adjustRate(-1)}><Minus size={18} aria-hidden="true" /></button>
            <span aria-hidden="true" />
            <button type="button" className="touch-manipulation" aria-label="Aumentar cotización" disabled={updatingRate} onClick={() => adjustRate(1)}><Plus size={18} aria-hidden="true" /></button>
          </div>
          <div className="rate-config-actions">
            <button type="button" onClick={onClose} className="btn-secondary touch-manipulation" disabled={updatingRate}>Cancelar</button>
            <button type="submit" className="btn-primary touch-manipulation" disabled={updatingRate || !validRate || !changed}>{updatingRate && <Loader2 size={16} className="animate-spin" />}<span>{updatingRate ? 'Guardando…' : 'Guardar'}</span></button>
          </div>
        </form>
      </div>
    </div>
  );
}
