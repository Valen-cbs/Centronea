import type { PointerEvent, ReactNode } from 'react';
import type { VehicleId } from '../types/catalog.js';
import type { PhotoNavigationMethod } from '../lib/analytics.js';
import { ChevronLeft, ChevronRight, Crop, ImageIcon, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useMotionValue, animate, useReducedMotion } from 'framer-motion';
import { trackCarPhotoNavigation } from '../lib/analytics.js';

// Un único controlador de punteros para mouse, lápiz y uno o dos dedos.
interface LightboxProps {
  isOpen: boolean;
  onClose: () => void;
  photos?: string[];
  currentIndex?: number;
  onNavigate: (index: number) => void;
  autoTitle?: string;
  totalCount?: number;
  carId?: VehicleId;
  onEdit?: ((index: number) => void) | null;
  feedback?: ReactNode;
}
type Point = { x: number; y: number };
type Gesture = { pinch: true; distance: number; scale: number } | (Point & {
  pinch?: false; time: number; axis: 'x' | 'y' | null; panX: number; panY: number; zoomed: boolean;
});
export default function CarLightbox({ isOpen, onClose, photos = [], currentIndex = 0,
  onNavigate, autoTitle = '', totalCount = 0, carId = '', onEdit = null, feedback }: LightboxProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const animation = useRef<{ stop(): void } | null>(null);
  const busy = useRef(false);
  const suppressClick = useRef(false);
  const lastTap = useRef(0);
  const [zoomed, setZoomed] = useState(false);
  const reducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const multiple = photos.length > 1;
  const wrap = (index: number) => (index + photos.length) % photos.length;

  const reset = useCallback(() => {
    animation.current?.stop();
    busy.current = false;
    x.set(0); y.set(0); scale.set(1); panX.set(0); panY.set(0);
    setZoomed(false);
  }, [x, y, scale, panX, panY]);

  useLayoutEffect(() => { reset(); }, [currentIndex, isOpen, reset]);
  useEffect(() => () => animation.current?.stop(), []);

  useEffect(() => {
    if (!isOpen || !multiple) return;
    [photos[(currentIndex + 1) % photos.length], photos[(currentIndex + photos.length - 1) % photos.length]].forEach((src) => {
      const image = new Image();
      image.src = src;
      image.decode?.().catch(() => {});
    });
  }, [isOpen, photos, currentIndex, multiple]);

  /** @param {number} index @param {'arrow'|'keyboard'|'swipe'|'thumbnail'} method */
  const navigate = (index: number, method: PhotoNavigationMethod = 'arrow') => {
    if (busy.current || index === currentIndex || !photos.length) return;
    reset();
    onNavigate(index);
    trackCarPhotoNavigation({ carId, carTitle: autoTitle, photoIndex: index + 1,
      totalPhotos: totalCount || photos.length, method });
  };

  // El límite se calcula con la foto realmente visible, no con un valor fijo.
  const pan = (nextX: number, nextY: number, nextScale = scale.get()) => {
    const stage = stageRef.current;
    const image = stage?.querySelector('[data-active-photo]');
    if (!stage || !image) return;
    const maxX = Math.max(0, (image.clientWidth * nextScale - stage.clientWidth) / 2);
    const maxY = Math.max(0, (image.clientHeight * nextScale - stage.clientHeight) / 2);
    panX.set(Math.max(-maxX, Math.min(maxX, nextX)));
    panY.set(Math.max(-maxY, Math.min(maxY, nextY)));
  };

  const setScale = (value: number) => {
    const next = Math.max(1, Math.min(4, value));
    scale.set(next);
    setZoomed(next > 1.01);
    pan(panX.get(), panY.get(), next);
  };

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (busy.current || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    suppressClick.current = false;
    const points = [...pointers.current.values()];
    if (points.length === 2) {
      x.set(0); y.set(0);
      gesture.current = { pinch: true, distance: Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y), scale: scale.get() };
      suppressClick.current = true;
    } else if (points.length === 1) {
      animation.current?.stop();
      gesture.current = { x: event.clientX, y: event.clientY, time: performance.now(), axis: null,
        panX: panX.get(), panY: panY.get(), zoomed: scale.get() > 1.01 };
    }
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;
    const points = [...pointers.current.values()];
    if (g.pinch) {
      if (points.length === 2 && g.distance > 0) {
        setScale(g.scale * Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) / g.distance);
      }
      return;
    }
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 6) suppressClick.current = true;
    if (g.zoomed) { pan(g.panX + dx, g.panY + dy); return; }
    if (!g.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) g.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (g.axis === 'x') x.set(multiple ? dx : dx * 0.15);
    if (g.axis === 'y') y.set(Math.max(0, dy) * 0.7);
  };

  const finish = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.delete(event.pointerId);
    const g = gesture.current;
    if (pointers.current.size || !g) return;
    gesture.current = null;
    if (g.pinch || g.zoomed) return;
    const dx = event.clientX - g.x;
    const dy = event.clientY - g.y;
    const velocity = Math.abs(dx) / Math.max(1, performance.now() - g.time);
    if (!cancelled && g.axis === 'y' && dy > 110) { onClose(); return; }
    const stage = stageRef.current;
    if (!cancelled && stage && multiple && g.axis === 'x' && (Math.abs(dx) > Math.min(100, stage.clientWidth * 0.2) || (Math.abs(dx) > 24 && velocity > 0.45))) {
      const direction = dx < 0 ? 1 : -1;
      busy.current = true;
      animation.current = animate(x, -direction * stage.clientWidth, {
        duration: reducedMotion ? 0 : 0.16, ease: 'easeOut',
        onComplete: () => { busy.current = false; navigate(wrap(currentIndex + direction), 'swipe'); },
      });
    } else {
      animation.current = animate(x, 0, { duration: reducedMotion ? 0 : 0.16 });
      animate(y, 0, { duration: reducedMotion ? 0 : 0.16 });
    }
  };

  const handlers = useRef({ navigate, onClose, multiple, currentIndex });
  handlers.current = { navigate, onClose, multiple, currentIndex };
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    const activePointers = pointers.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus({ preventScroll: true });
    const keydown = (event: KeyboardEvent) => {
      const h = handlers.current;
      if (event.key === 'Escape') h.onClose();
      if (h.multiple && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        h.navigate((h.currentIndex + (event.key === 'ArrowLeft' ? photos.length - 1 : 1)) % photos.length, 'keyboard');
      }
      if (event.key === 'Tab') {
        const buttons = [...(dialogRef.current?.querySelectorAll('button') ?? [])].filter((button) => button.getClientRects().length);
        const first = buttons[0]; const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus({ preventScroll: true }); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus({ preventScroll: true }); }
      }
    };
    window.addEventListener('keydown', keydown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', keydown);
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
      activePointers.clear();
    };
  }, [isOpen, photos.length]);

  useEffect(() => {
    const container = thumbsRef.current;
    const thumb = container?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (container && thumb) container.scrollTo?.({ left: Math.max(0, thumb.offsetLeft - (container.clientWidth - thumb.clientWidth) / 2), behavior: reducedMotion ? 'auto' : 'smooth' });
  }, [currentIndex, isOpen, reducedMotion]);

  if (!isOpen || typeof document === 'undefined') return null;
  const control = 'flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full border border-white/15 bg-zinc-900 text-white transition-colors hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400';
  return createPortal(
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Galería de ${autoTitle}`}
      className="fixed inset-0 z-[9999] flex h-dvh flex-col overflow-hidden bg-[#090909] text-white select-none"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="flex shrink-0 items-center justify-between gap-3 px-3 py-2 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <ImageIcon className="h-4 w-4 shrink-0 text-amber-400" />
          <span className="truncate text-sm font-medium text-zinc-200">{autoTitle}</span>
        </div>
        <span className="ml-auto shrink-0 text-xs tabular-nums text-zinc-400" aria-live="polite">{currentIndex + 1} de {totalCount || photos.length}</span>
        {onEdit && <button type="button" className={`${control} sm:w-auto sm:gap-2 sm:px-4`}
          aria-label="Recortar imagen" title="Recortar imagen" onClick={() => onEdit(currentIndex)}>
          <Crop className="h-4 w-4 text-amber-300" aria-hidden="true" />
          <span className="hidden text-xs font-medium sm:inline">Recortar</span>
        </button>}
        <button ref={closeRef} type="button" className={control} aria-label="Cerrar galería" onClick={onClose}><X className="h-5 w-5" /></button>
      </div>
      {feedback && <div className="shrink-0 border-b border-white/10 px-3 py-2 text-sm sm:px-5">{feedback}</div>}
      <div ref={stageRef} data-gallery-stage className="relative min-h-0 flex-1 overflow-hidden touch-none"
        onPointerDown={start} onPointerMove={move} onPointerUp={finish}
        onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)}
        onWheel={(event) => setScale(scale.get() * (event.deltaY < 0 ? 1.12 : 0.89))}
        onClick={() => {
          if (suppressClick.current) return;
          const now = Date.now();
          if (now - lastTap.current < 300) { setScale(scale.get() > 1.01 ? 1 : 2.2); lastTap.current = 0; }
          else lastTap.current = now;
        }} style={{ cursor: zoomed ? 'move' : multiple ? 'grab' : 'default' }}>
        <motion.div style={{ x, y }} className="absolute inset-0">
          {(multiple ? [-1, 0, 1] : [0]).map((offset) => (
            <div key={offset} className="absolute inset-0 flex items-center justify-center" style={{ left: `${offset * 100}%`, right: `${-offset * 100}%` }} aria-hidden={offset !== 0}>
              <motion.img src={photos[wrap(currentIndex + offset)]} alt={offset === 0 ? autoTitle : ''}
                data-active-photo={offset === 0 ? '' : undefined} draggable={false}
                style={offset === 0 ? { scale, x: panX, y: panY } : undefined}
                className="max-h-full max-w-full w-auto h-auto object-contain pointer-events-none select-none transform-gpu shadow-2xl"
                decoding="async" />
            </div>
          ))}
        </motion.div>
      </div>
      {multiple && <div className="flex shrink-0 items-center gap-2 border-t border-white/10 px-2 py-2 sm:gap-4 sm:px-5">
        <button type="button" className={control} aria-label="Imagen anterior" onClick={() => navigate(wrap(currentIndex - 1))}><ChevronLeft className="h-5 w-5" /></button>
        <div ref={thumbsRef} className="relative flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain no-scrollbar py-1" style={{ scrollbarWidth: 'none' }}>
          {photos.map((photo, index) => <button key={index} type="button" aria-label={`Miniatura ${index + 1}`} aria-current={index === currentIndex ? 'true' : undefined}
            onClick={() => navigate(index, 'thumbnail')}
            className={`h-12 w-16 sm:h-14 sm:w-20 shrink-0 touch-manipulation overflow-hidden rounded-md border-2 transition-opacity ${index === currentIndex ? 'border-amber-400 opacity-100' : 'border-transparent opacity-50 hover:opacity-100'}`}>
            <img src={photo} alt={`Miniatura ${index + 1}`} draggable={false} className="h-full w-full object-cover" loading="lazy" decoding="async" />
          </button>)}
        </div>
        <button type="button" className={control} aria-label="Imagen siguiente" onClick={() => navigate(wrap(currentIndex + 1))}><ChevronRight className="h-5 w-5" /></button>
      </div>}
    </div>, document.body,
  );
}
