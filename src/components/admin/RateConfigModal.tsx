import type { FormEvent, PointerEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import { useToast } from '../../contexts/ToastContext.jsx';
import { adminWork } from '../../services/adminWork.js';
import { readAdminExchangeRate } from '../../services/adminCommandAdapters.js';
import { rateKey } from '../../services/adminCommands.js';
import { useAdminWork } from '../../hooks/useAdminWork.js';
import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { Minus, Plus, X } from 'lucide-react';
import './rate-config.css';

const ROW_HEIGHT = 44;
const RELEASE_WINDOW_MS = 100;
const MIN_RELEASE_SPEED = .24;
const MAX_GLIDE_ROWS = 18;
const STALE_RATE_MESSAGE = 'La cotización cambió. Volvé a abrir el formulario para revisar el valor vigente.';

type WheelSample = { y: number; time: number };

export default function RateConfigModal({ onClose }: { onClose?: () => void }) {
  const { usdToArsRate: confirmedRate, configMap, updateUsdToArsRate } = useConfig();
  const work = useAdminWork();
  const previous = work.findLast(entry => entry.command.kind === 'rate' && entry.status === 'pending');
  const usdToArsRate = previous?.command.kind === 'rate' ? previous.command.value : confirmedRate;
  const currentRevision = configMap?.usd_to_ars_revision;
  const [draftBase] = useState(() => ({ value: usdToArsRate, revision: currentRevision, source: previous?.id }));
  const { error } = useToast();
  const cardRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; y: number; value: number; moved: boolean; offset: number; samples: WheelSample[] } | null>(null);
  const [newRate, setNewRate] = useState(String(usdToArsRate));
  const [updatingRate, setUpdatingRate] = useState(false);
  const rateRequestPending = useRef(false);
  const [wheelOffset, setWheelOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [gliding, setGliding] = useState(false);
  const position = useRef(Number(usdToArsRate) || 1);
  const animationFrame = useRef<number | null>(null);
  const wheelTarget = useRef<number | null>(null);

  const stopGlide = useCallback(() => {
    if (animationFrame.current !== null) cancelAnimationFrame(animationFrame.current);
    animationFrame.current = null;
    wheelTarget.current = null;
    setGliding(false);
  }, []);

  useEffect(() => () => {
    if (animationFrame.current !== null) cancelAnimationFrame(animationFrame.current);
  }, []);

  const showPosition = useCallback((next: number) => {
    position.current = Math.max(1, next);
    const value = Math.round(position.current);
    setNewRate(String(value));
    setWheelOffset((value - position.current) * ROW_HEIGHT);
  }, []);

  const glideTo = useCallback((target: number, duration: number) => {
    const start = position.current;
    if (start === target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      wheelTarget.current = null;
      showPosition(target);
      return;
    }
    const started = performance.now();
    setGliding(true);
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / duration));
      showPosition(start + (target - start) * (1 - (1 - progress) ** 3));
      if (progress < 1) animationFrame.current = requestAnimationFrame(tick);
      else stopGlide();
    };
    animationFrame.current = requestAnimationFrame(tick);
  }, [showPosition, stopGlide]);

  const validRate = Number.isInteger(Number(newRate)) && Number(newRate) >= 1;
  const changed = Number(newRate) !== Number(draftBase.value);
  const adjustRate = (delta: number) => {
    stopGlide();
    showPosition(Math.round(position.current) + delta);
  };
  const rowStyle = (offset: number) => {
    const distance = offset + wheelOffset / ROW_HEIGHT;
    const depth = Math.min(Math.abs(distance), 2.5);
    return {
      opacity: Math.max(0, 1 - depth * .37),
      transform: `perspective(300px) rotateX(${distance * -16}deg) scale(${1 - depth * .16})`,
    };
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
      if (updatingRate || drag.current || event.deltaY === 0) return;
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? ROW_HEIGHT * 4 : 1);
      const steps = Math.min(MAX_GLIDE_ROWS, Math.max(1, Math.round(Math.abs(pixels) / ROW_HEIGHT)));
      const target = Math.max(1, (wheelTarget.current ?? Math.round(position.current)) - Math.sign(pixels) * steps);
      stopGlide();
      if (Math.abs(target - position.current) <= 1) showPosition(target);
      else {
        wheelTarget.current = target;
        glideTo(target, 260);
      }
    };
    wheel?.addEventListener('wheel', handleWheel, { passive: false });
    return () => wheel?.removeEventListener('wheel', handleWheel);
  }, [updatingRate, glideTo, showPosition, stopGlide]);

  const finishDrag = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const gesture = drag.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    drag.current = null;
    setDragging(false);
    const selected = Math.round(position.current);
    if (!gesture.moved) {
      showPosition(selected);
      if (!cancelled && gesture.offset) adjustRate(gesture.offset);
      else if (!cancelled) inputRef.current?.focus({ preventScroll: true });
      return;
    }

    const latest = gesture.samples.at(-1);
    const first = gesture.samples.find(sample => event.timeStamp - sample.time <= RELEASE_WINDOW_MS);
    const elapsed = latest && first ? latest.time - first.time : 0;
    const speed = latest && first && elapsed >= 8 ? (first.y - latest.y) / elapsed : 0;
    if (cancelled || Math.abs(speed) < MIN_RELEASE_SPEED) {
      showPosition(selected);
      return;
    }

    const projection = Math.min(MAX_GLIDE_ROWS, Math.abs(speed) * 240 / ROW_HEIGHT);
    const target = Math.max(1, Math.round(position.current + Math.sign(speed) * projection));
    glideTo(target, 250 + 16 * projection);
  };

  const handleUpdateRate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validRate || !changed || rateRequestPending.current) return;
    stopGlide();
    showPosition(Number(newRate));
    rateRequestPending.current = true;
    setUpdatingRate(true);
    try {
      let revision = draftBase.revision;
      const source = draftBase.source;
      const revisionChanged = revision !== undefined && currentRevision !== undefined && revision !== currentRevision;
      if ((previous && previous.id !== source) || (!source && (draftBase.value !== usdToArsRate || revisionChanged))) {
        throw new Error(STALE_RATE_MESSAGE);
      }
      if (!source && revision === undefined) {
        const current = await readAdminExchangeRate();
        revision = current.revision;
        if (current.value != null) updateUsdToArsRate(current.value, current.version, revision);
        const actualRate = current.value == null ? null : Number(current.value);
        if (actualRate !== draftBase.value) throw new Error(STALE_RATE_MESSAGE);
      }
      await adminWork.enqueue({ kind: 'rate', value: Number(newRate), keys: [rateKey],
        revision, source, after: source ? [source] : undefined });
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
          <div ref={wheelRef} className={`rate-config-wheel${dragging ? ' is-dragging' : ''}${gliding ? ' is-gliding' : ''}`} onPointerDown={event => {
              if (updatingRate || event.button > 0 || drag.current) return;
              event.preventDefault();
              stopGlide();
              event.currentTarget.setPointerCapture?.(event.pointerId);
              const row = event.target instanceof Element ? event.target.closest('[data-rate-offset]') : null;
              drag.current = { pointerId: event.pointerId, y: event.clientY, value: position.current, moved: false, offset: Number(row?.getAttribute('data-rate-offset') || 0), samples: [{ y: event.clientY, time: event.timeStamp }] };
            }} onPointerMove={event => {
              if (!drag.current || event.pointerId !== drag.current.pointerId) return;
              const gesture = drag.current;
              const distance = gesture.y - event.clientY;
              gesture.samples = gesture.samples.filter(sample => event.timeStamp - sample.time <= RELEASE_WINDOW_MS);
              gesture.samples.push({ y: event.clientY, time: event.timeStamp });
              if (Math.abs(distance) < 8 && !gesture.moved) return;
              gesture.moved = true;
              setDragging(true);
              showPosition(gesture.value + distance / ROW_HEIGHT);
            }} onPointerUp={event => finishDrag(event)}
            onPointerCancel={event => finishDrag(event, true)}
            onLostPointerCapture={event => finishDrag(event, true)}>
            <div className="rate-config-selection" aria-hidden="true"><span>$</span><span>ARS</span></div>
            <div className="rate-config-drum" style={{ transform: `translateY(${wheelOffset}px)` }}>
              {[-2, -1].map(offset => <div key={offset} className="rate-wheel-value" style={rowStyle(offset)} data-rate-offset={offset} aria-hidden="true">{(Number(newRate) || 1) + offset >= 1 ? (Number(newRate) || 1) + offset : '\u00a0'}</div>)}
              <div className="rate-config-field" style={rowStyle(0)} data-rate-offset="0">
                <input ref={inputRef} id="rate-config-input" type="text" role="spinbutton" aria-label="Nueva cotización en pesos argentinos" aria-valuemin={1} aria-valuenow={validRate ? Number(newRate) : undefined} required inputMode="numeric" pattern="[0-9]+" value={newRate} onChange={event => {
                  stopGlide();
                  const value = event.target.value.replace(/[^0-9]/g, '');
                  position.current = Number(value) || 1;
                  setWheelOffset(0);
                  setNewRate(value);
                }} onKeyDown={event => {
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
            <button type="submit" className="btn-primary touch-manipulation" disabled={updatingRate || !validRate || !changed}>Guardar</button>
          </div>
        </form>
      </div>
    </div>
  );
}
