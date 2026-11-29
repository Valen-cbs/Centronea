import { catalogPhotoUrl, photoDisplayUrl } from '../lib/photoDisplayUrl.js';
import type { PointerEvent, ReactNode } from 'react';
import type { VehicleId } from '../types/catalog.js';
import type { PhotoNavigationMethod } from '../lib/analytics.js';
import { ChevronLeft, ChevronRight, Crop, ImageIcon, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, useMotionValue, useTransform, animate, useReducedMotion } from 'framer-motion';
import type { MotionStyle } from 'framer-motion';
import { trackCarPhotoNavigation } from '../lib/analytics.js';
import GalleryThumbnailStrip from './GalleryThumbnailStrip.jsx';
import { useDialogFocus } from '../hooks/useDialogFocus.js';

export { warmGalleryPreviews } from '../services/galleryPreviews.js';

// Un único controlador de punteros para mouse, lápiz y uno o dos dedos.
export interface LightboxProps {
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
type PhotoBounds = { width: number; height: number; fitWidth: number; fitHeight: number };
type ZoomOrigin = PhotoBounds & { scale: number; anchor: Point; pan: Point; center: Point };
type Gesture =
  | { kind: 'pinch'; distance: number; origin: ZoomOrigin }
  | { kind: 'pan'; start: Point; pan: Point; bounds: PhotoBounds; canTap: boolean }
  | { kind: 'swipe'; start: Point; time: number; axis: 'x' | 'y' | null; width: number; offset: number };

function photoBounds(stage: HTMLDivElement): PhotoBounds {
  const { clientWidth: width, clientHeight: height } = stage;
  const image = stage.querySelector<HTMLImageElement>('[data-active-photo]');
  const imageWidth = image?.naturalWidth || width || 1;
  const imageHeight = image?.naturalHeight || height || 1;
  const fit = Math.min(width / imageWidth, height / imageHeight);
  return { width, height, fitWidth: imageWidth * fit, fitHeight: imageHeight * fit };
}

function midpoint(first: Point, second: Point): Point {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

type ImageStatus = 'loading' | 'ready' | 'failed';

async function decodePhoto(image: HTMLImageElement): Promise<ImageStatus> {
  try {
    await image.decode();
    return 'ready';
  } catch {
    return image.naturalWidth > 0 ? 'ready' : 'failed';
  }
}

function LightboxPhoto({ original, preview, title, offset, transform, requestOriginal, onActiveOriginalSettled, onVisiblePhotoSettled }: {
  original: string;
  preview: string;
  title: string;
  offset: number;
  transform?: MotionStyle;
  requestOriginal: boolean;
  onActiveOriginalSettled: (original: string) => void;
  onVisiblePhotoSettled: () => void;
}) {
  const [originalStatus, setOriginalStatus] = useState<ImageStatus>('loading');
  const [previewStatus, setPreviewStatus] = useState<ImageStatus>('loading');
  const [originalRequested, setOriginalRequested] = useState(requestOriginal);
  const active = offset === 0;
  const hasPreview = preview !== original;
  const showPreview = hasPreview && previewStatus !== 'failed' && originalStatus !== 'ready';
  const imageClass = 'absolute inset-0 h-full w-full object-contain pointer-events-none select-none';

  useEffect(() => {
    if (requestOriginal) setOriginalRequested(true);
  }, [requestOriginal]);

  useEffect(() => {
    if (active && originalStatus !== 'loading') onActiveOriginalSettled(original);
  }, [active, onActiveOriginalSettled, original, originalStatus]);

  const visibleStatus = showPreview ? previewStatus : originalStatus;
  useLayoutEffect(() => {
    if (active && visibleStatus !== 'loading') onVisiblePhotoSettled();
  }, [active, visibleStatus, onVisiblePhotoSettled]);

  return (
    <div className="absolute inset-0" style={{ left: `${offset * 100}%`, right: `${-offset * 100}%` }} aria-hidden={!active}>
      <motion.div className="absolute inset-0" style={transform}>
        {showPreview && <img src={preview} alt={active ? title : ''} data-active-photo={active ? '' : undefined}
          fetchPriority={active ? 'high' : 'auto'} draggable={false} className={imageClass} decoding="async"
          onLoad={async ({ currentTarget }) => setPreviewStatus(await decodePhoto(currentTarget))}
          onError={() => setPreviewStatus('failed')} />}
        {(requestOriginal || originalRequested || !hasPreview) && <img src={original} alt={active && !showPreview ? title : ''}
          aria-hidden={showPreview || undefined} data-active-photo={active && !showPreview ? '' : undefined}
          fetchPriority={!active ? 'low' : hasPreview ? 'auto' : 'high'}
          draggable={false} className={showPreview ? `${imageClass} invisible` : imageClass} decoding="async"
          onLoad={async ({ currentTarget }) => setOriginalStatus(await decodePhoto(currentTarget))}
          onError={() => setOriginalStatus('failed')} />}
      </motion.div>
    </div>
  );
}

export default function CarLightbox({ isOpen, onClose, photos = [], currentIndex = 0,
  onNavigate, autoTitle = '', totalCount = 0, carId = '', onEdit = null, feedback,
}: LightboxProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const closeAnimation = useRef<{ stop(): void } | null>(null);
  const pendingSlide = useRef<{ index: number; offset: number } | null>(null);
  const zoomAnimation = useRef<{ stop(): void } | null>(null);
  const closing = useRef(false);
  const lastTap = useRef<(Point & { time: number }) | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [openingReady, setOpeningReady] = useState(false);
  const revealOpeningPhoto = useCallback(() => setOpeningReady(true), []);
  const [settledOriginal, setSettledOriginal] = useState<string>();
  const reducedMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const exitProgress = useMotionValue(0);
  const photoY = useTransform(() => y.get() + 40 * exitProgress.get());
  const opacity = useTransform(exitProgress, value => 1 - value);
  const backdropOpacity = useTransform(y, value => 1 - Math.min(value / 450, 0.45));
  const scale = useMotionValue(1);
  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const multiple = photos.length > 1;
  const wrap = (index: number) => (index + photos.length) % photos.length;
  // Preparar los originales vecinos después de que termine la foto que se está viendo.
  // Las miniaturas contiguas ya pueden mostrarse durante el gesto.
  const canWarmNeighbors = Boolean(settledOriginal && settledOriginal === photoDisplayUrl(photos[wrap(currentIndex)]));

  const settleSlide = useCallback(() => {
    if (!x.get()) return;
    if (reducedMotion) x.jump(0);
    else animate(x, 0, { duration: 0.14, ease: [0.2, 0.65, 0.3, 1] });
  }, [x, reducedMotion]);

  const reset = useCallback(() => {
    zoomAnimation.current?.stop();
    closeAnimation.current?.stop();
    closing.current = false;
    pointers.current.clear();
    gesture.current = null;
    lastTap.current = null;
    x.jump(0); y.jump(0); exitProgress.jump(0); scale.set(1); panX.set(0); panY.set(0);
    // Recentrar en el mismo commit que reposiciona las fotos, antes del próximo fotograma.
    if (trackRef.current) trackRef.current.style.transform = 'none';
    setZoomed(false);
  }, [x, y, exitProgress, scale, panX, panY]);

  useLayoutEffect(() => {
    reset();
    const slide = pendingSlide.current;
    pendingSlide.current = null;
    if (!isOpen) {
      setSettledOriginal(undefined);
      setOpeningReady(false);
    }
    if (isOpen && !reducedMotion && slide?.index === currentIndex) {
      // Al cambiar de índice, conservar la posición de ambas fotos antes de completar el recorrido.
      x.jump(slide.offset);
      if (trackRef.current) trackRef.current.style.transform = `translateX(${slide.offset}px)`;
      settleSlide();
    }
  }, [currentIndex, isOpen, reducedMotion, reset, settleSlide, x]);
  useLayoutEffect(() => () => { zoomAnimation.current?.stop(); closeAnimation.current?.stop(); x.stop(); y.stop(); }, [x, y]);

  /** @param {number} index @param {'arrow'|'keyboard'|'swipe'|'thumbnail'} method */
  const navigate = (index: number, method: PhotoNavigationMethod = 'arrow') => {
    if (closing.current || index === currentIndex || !photos.length) return;
    onNavigate(index);
    trackCarPhotoNavigation({ carId, carTitle: autoTitle, photoIndex: index + 1,
      totalPhotos: totalCount || photos.length, method });
  };

  const pan = (nextX: number, nextY: number, bounds: PhotoBounds, nextScale = scale.get()) => {
    const maxX = Math.max(0, (bounds.fitWidth * nextScale - bounds.width) / 2);
    const maxY = Math.max(0, (bounds.fitHeight * nextScale - bounds.height) / 2);
    panX.set(Math.max(-maxX, Math.min(maxX, nextX)));
    panY.set(Math.max(-maxY, Math.min(maxY, nextY)));
  };

  const zoomOrigin = (anchor: Point): ZoomOrigin => {
    const stage = stageRef.current!;
    const rect = stage.getBoundingClientRect();
    return { ...photoBounds(stage), anchor, scale: scale.get(), pan: { x: panX.get(), y: panY.get() },
      center: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } };
  };

  const zoomTo = (value: number, origin: ZoomOrigin, point = origin.anchor) => {
    const next = Math.max(1, Math.min(4, value));
    const ratio = next / origin.scale;
    const translated = (axis: 'x' | 'y') =>
      point[axis] - origin.center[axis] - (origin.anchor[axis] - origin.center[axis] - origin.pan[axis]) * ratio;
    if ((next > 1.01) !== (scale.get() > 1.01)) setZoomed(next > 1.01);
    scale.set(next);
    pan(translated('x'), translated('y'), origin, next);
  };

  const startPan = (start: Point, stage: HTMLDivElement, canTap: boolean): Gesture => ({
    kind: 'pan', start, pan: { x: panX.get(), y: panY.get() }, bounds: photoBounds(stage), canTap,
  });

  const tap = (point: Point) => {
    const now = performance.now();
    const previous = lastTap.current;
    if (!previous || now - previous.time >= 300 || Math.hypot(point.x - previous.x, point.y - previous.y) > 40) {
      lastTap.current = { ...point, time: now };
      return;
    }
    lastTap.current = null;
    const origin = zoomOrigin(point);
    const target = origin.scale > 1.01 ? 1 : 2.2;
    if (reducedMotion) zoomTo(target, origin);
    else zoomAnimation.current = animate(origin.scale, target, {
      duration: 0.16, ease: 'easeOut', onUpdate: value => zoomTo(value, origin),
    });
  };

  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (closing.current || pointers.current.size >= 2 || (event.pointerType === 'mouse' && event.button !== 0)) return;
    zoomAnimation.current?.stop();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const point = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size === 2) {
      const [first, second] = pointers.current.values();
      x.jump(0);
      y.jump(0);
      lastTap.current = null;
      gesture.current = { kind: 'pinch', distance: Math.hypot(second.x - first.x, second.y - first.y),
        origin: zoomOrigin(midpoint(first, second)) };
    } else if (scale.get() > 1.01) {
      gesture.current = startPan(point, event.currentTarget, true);
    } else {
      x.stop();
      gesture.current = { kind: 'swipe', start: point, offset: x.get(), width: event.currentTarget.clientWidth,
        time: performance.now(), axis: null };
    }
  };

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const activeGesture = gesture.current;
    if (!activeGesture || !pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activeGesture.kind === 'pinch') {
      const [first, second] = pointers.current.values();
      if (second && activeGesture.distance > 0) {
        zoomTo(activeGesture.origin.scale * Math.hypot(second.x - first.x, second.y - first.y) / activeGesture.distance,
          activeGesture.origin, midpoint(first, second));
      }
      return;
    }
    const dx = event.clientX - activeGesture.start.x;
    const dy = event.clientY - activeGesture.start.y;
    const dragging = Math.max(Math.abs(dx), Math.abs(dy)) > 6;
    if (activeGesture.kind === 'pan') {
      if (dragging) activeGesture.canTap = false;
      pan(activeGesture.pan.x + dx, activeGesture.pan.y + dy, activeGesture.bounds);
      return;
    }
    if (!activeGesture.axis && dragging) {
      activeGesture.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (activeGesture.axis === 'y') {
        settleSlide();
        y.stop();
        activeGesture.offset = y.get();
      }
    }
    if (activeGesture.axis === 'x') {
      const { width, offset } = activeGesture;
      x.set(multiple ? Math.max(-width, Math.min(width, offset + dx)) : offset + dx * 0.15);
    }
    if (activeGesture.axis === 'y') y.set(Math.max(0, activeGesture.offset + dy));
  };

  const finish = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!pointers.current.has(event.pointerId)) return;
    const activeGesture = gesture.current;
    // Usar también la última posición, aunque el navegador haya agrupado pointermove.
    if (!cancelled) move(event);
    pointers.current.delete(event.pointerId);
    if (activeGesture?.kind === 'pinch' && pointers.current.size === 1) {
      const [point] = pointers.current.values();
      gesture.current = startPan(point, event.currentTarget, false);
      return;
    }
    gesture.current = null;
    if (!activeGesture || activeGesture.kind === 'pinch') return;
    const isTap = activeGesture.kind === 'pan' ? activeGesture.canTap : activeGesture.axis === null;
    if (isTap && !cancelled) tap({ x: event.clientX, y: event.clientY });
    else lastTap.current = null;
    if (activeGesture.kind === 'pan') return;

    const dx = event.clientX - activeGesture.start.x;
    const dy = event.clientY - activeGesture.start.y;
    const elapsed = Math.max(1, performance.now() - activeGesture.time);
    const touch = event.pointerType === 'touch';
    if (!cancelled && activeGesture.axis === 'y' && (dy > 110 || (touch && dy > 56 && dy / elapsed > 0.5))) {
      if (reducedMotion) { onClose(); return; }
      closing.current = true;
      closeAnimation.current = animate(exitProgress, 1, {
        duration: 0.14, ease: 'easeOut', onComplete: onClose,
      });
      return;
    }
    const distance = Math.abs(dx);
    const width = activeGesture.width;
    if (!cancelled && multiple && activeGesture.axis === 'x' &&
        (distance > Math.min(100, width * (touch ? 0.16 : 0.2)) || (distance > 24 && distance / elapsed > 0.45))) {
      const direction = dx < 0 ? 1 : -1;
      const index = wrap(currentIndex + direction);
      pendingSlide.current = { index, offset: x.get() + direction * width };
      navigate(index, 'swipe');
      return;
    }
    settleSlide();
    if (y.get()) {
      if (reducedMotion) y.jump(0);
      else animate(y, 0, { duration: 0.14, ease: 'easeOut' });
    }
  };

  useDialogFocus({
    isOpen, dialogRef, onClose, initialFocusRef: closeRef,
    onKeyDown(event) {
      if (multiple && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        navigate(wrap(currentIndex + (event.key === 'ArrowLeft' ? -1 : 1)), 'keyboard');
      }
    },
  });
  useEffect(() => {
    if (!isOpen) return;
    const activePointers = pointers.current;
    const stage = stageRef.current;
    const preventBrowserZoom = (event: WheelEvent) => event.preventDefault();
    stage?.addEventListener('wheel', preventBrowserZoom, { passive: false });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      stage?.removeEventListener('wheel', preventBrowserZoom);
      document.body.style.overflow = overflow;
      activePointers.clear();
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;
  const control = 'flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-full border border-white/15 bg-zinc-900 text-white transition-colors hover:bg-zinc-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-400';
  return createPortal(
    <motion.div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Galería de ${autoTitle}`}
      className="fixed inset-0 z-[9999] isolate flex h-dvh flex-col overflow-hidden text-white select-none overscroll-none"
      style={{ opacity, paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[#090909]" style={{ opacity: backdropOpacity }} />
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
      <div ref={stageRef} data-gallery-stage className={`${openingReady ? 'gallery-photo-entrance' : 'gallery-photo-pending'} relative min-h-0 flex-1 overflow-hidden touch-none`}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish}
        onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)}
        onWheel={event => {
          zoomAnimation.current?.stop();
          const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? event.currentTarget.clientHeight : 1);
          zoomTo(scale.get() * Math.exp(-delta * 0.0025), zoomOrigin({ x: event.clientX, y: event.clientY }));
        }}
        style={{ cursor: zoomed ? 'move' : multiple ? 'grab' : 'default' }}>
        <motion.div ref={trackRef} style={{ x, y: photoY }} className="absolute inset-0 will-change-transform">
          {(multiple ? [0, 1, -1] : [0]).map(offset => {
            const index = wrap(currentIndex + offset);
            const source = photos[index];
            if (!source) return null;
            const mirrored = photos.length === 2 && offset === -1;
            return <LightboxPhoto key={JSON.stringify([index, source, mirrored])}
              original={photoDisplayUrl(source)} preview={catalogPhotoUrl(source)} title={autoTitle} offset={offset}
              requestOriginal={offset === 0 || canWarmNeighbors} onActiveOriginalSettled={setSettledOriginal} onVisiblePhotoSettled={revealOpeningPhoto}
              transform={offset === 0 ? { scale, x: panX, y: panY } : undefined} />;
          })}
        </motion.div>
      </div>
      {(multiple || totalCount > 1) && <div className="flex shrink-0 items-center gap-2 border-t border-white/10 px-2 py-2 sm:gap-4 sm:px-5">
        <button type="button" className={control} aria-label="Imagen anterior" disabled={!multiple} onClick={() => navigate(wrap(currentIndex - 1))}><ChevronLeft className="h-5 w-5" /></button>
        <GalleryThumbnailStrip photos={photos} currentIndex={currentIndex}
          onNavigate={index => navigate(index, 'thumbnail')} reducedMotion={reducedMotion} />
        <button type="button" className={control} aria-label="Imagen siguiente" disabled={!multiple} onClick={() => navigate(wrap(currentIndex + 1))}><ChevronRight className="h-5 w-5" /></button>
      </div>}
    </motion.div>, document.body,
  );
}
