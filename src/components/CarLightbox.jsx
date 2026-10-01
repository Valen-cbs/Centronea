import { ChevronLeft, ChevronRight, ImageIcon, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useMotionValue, useTransform, animate } from 'framer-motion';
import { trackCarPhotoNavigation } from '../lib/analytics.js';

/**
 * CarLightbox - Visor de fotos a pantalla completa estilo iOS Photos
 * Incluye:
 * - Arrastrar hacia abajo para cerrar (Swipe-down to dismiss fluido a 120fps en GPU compositor)
 * - Gesto multitáctil natural de pellizco (Pinch-to-zoom) fluido en móviles sin textos explicativos
 * - Paneo fluido con 1 dedo cuando está ampliado
 * - Doble toque para zoom rápido (1x <-> 2.2x)
 * - Escalamiento de foto y desvanecimiento dinámico de fondo reactivo al tirón
 * - Desvanecimiento gradual de controles al arrastrar (focus exclusivo en foto)
 * - Navegación táctil horizontal con bloqueo de eje (evita diagonales accidentales)
 * - Precarga en memoria de fotos adyacentes para transición a 0ms
 * - Tira inferior de miniaturas auto-centrada
 */
export default function CarLightbox({
  isOpen,
  onClose,
  photos = [],
  currentIndex = 0,
  onNavigate,
  autoTitle = '',
  totalCount = 0,
  carId = '',
}) {
  const hasMultiplePhotos = (totalCount || photos.length) > 1;
  const currentPhoto = photos[currentIndex] ?? photos[0];
  const activeThumbnailRef = useRef(null);
  const thumbnailsContainerRef = useRef(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const [direction, setDirection] = useState(0);
  const lastTapRef = useRef(0);

  // Valores de movimiento en tiempo real ejecutados 100% en el compositor de la GPU (0 re-renders)
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const scale = useMotionValue(1);
  const panX = useMotionValue(0);
  const panY = useMotionValue(0);

  const pinchRef = useRef({
    initialDist: 0,
    initialScale: 1,
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
  });

  // Referencias para arrastre y paneo con ratón en PC (desktop UX)
  const isMouseDownRef = useRef(false);
  const mouseStartPosRef = useRef({ x: 0, y: 0 });
  const mouseStartPanRef = useRef({ x: 0, y: 0 });
  const didMouseDragRef = useRef(false);

  // Transformaciones derivadas en GPU durante el arrastre vertical de cierre
  const backdropOpacity = useTransform(y, [0, 240], [1, 0.35]);
  const dismissScale = useTransform(y, [0, 240], [1, 0.82]);
  const chromeOpacity = useTransform(y, [0, 80], [1, 0]);

  const resetZoom = useCallback(() => {
    scale.set(1);
    panX.set(0);
    panY.set(0);
    isMouseDownRef.current = false;
    didMouseDragRef.current = false;
    setIsZoomed(false);
  }, [scale, panX, panY]);

  // Precarga contigua en memoria del navegador de foto anterior y siguiente para 0ms de retardo
  useEffect(() => {
    if (!isOpen || photos.length <= 1) return;
    const nextIdx = currentIndex === photos.length - 1 ? 0 : currentIndex + 1;
    const prevIdx = currentIndex === 0 ? photos.length - 1 : currentIndex - 1;
    [photos[nextIdx], photos[prevIdx]].filter(Boolean).forEach((url) => {
      const img = new Image();
      img.src = url;
    });
  }, [photos, currentIndex, isOpen]);

  // Reiniciar coordenadas y zoom al cambiar foto o abrir/cerrar
  useEffect(() => {
    x.set(0);
    y.set(0);
    resetZoom();
  }, [currentIndex, isOpen, x, y, resetZoom]);

  const handlePrev = (method = 'arrow') => {
    if (!photos.length) return;
    resetZoom();
    setDirection(-1);
    const nextIndex = currentIndex === 0 ? photos.length - 1 : currentIndex - 1;
    onNavigate(nextIndex);
    trackCarPhotoNavigation({
      carId,
      carTitle: autoTitle,
      photoIndex: nextIndex + 1,
      totalPhotos: totalCount || photos.length,
      method,
    });
  };

  const handleNext = (method = 'arrow') => {
    if (!photos.length) return;
    resetZoom();
    setDirection(1);
    const nextIndex = currentIndex === photos.length - 1 ? 0 : currentIndex + 1;
    onNavigate(nextIndex);
    trackCarPhotoNavigation({
      carId,
      carTitle: autoTitle,
      photoIndex: nextIndex + 1,
      totalPhotos: totalCount || photos.length,
      method,
    });
  };

  // Gestos multitáctiles de pellizco (Pinch-to-zoom) y paneo para móviles
  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchRef.current.initialDist = dist;
      pinchRef.current.initialScale = scale.get();
    } else if (e.touches.length === 1 && scale.get() > 1.05) {
      pinchRef.current.startX = e.touches[0].clientX;
      pinchRef.current.startY = e.touches[0].clientY;
      pinchRef.current.startPanX = panX.get();
      pinchRef.current.startPanY = panY.get();
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length === 2 && pinchRef.current.initialDist > 0) {
      if (e.cancelable) e.preventDefault();
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const factor = dist / pinchRef.current.initialDist;
      const targetScale = Math.min(Math.max(pinchRef.current.initialScale * factor, 0.9), 4.5);
      scale.set(targetScale);
      if (targetScale > 1.08 && !isZoomed) {
        setIsZoomed(true);
      } else if (targetScale <= 1.02 && isZoomed) {
        setIsZoomed(false);
      }
    } else if (e.touches.length === 1 && scale.get() > 1.05) {
      const dx = e.touches[0].clientX - pinchRef.current.startX;
      const dy = e.touches[0].clientY - pinchRef.current.startY;
      const maxPan = (scale.get() - 1) * 200;
      panX.set(Math.min(Math.max(pinchRef.current.startPanX + dx, -maxPan), maxPan));
      panY.set(Math.min(Math.max(pinchRef.current.startPanY + dy, -maxPan), maxPan));
    }
  };

  const handleTouchEnd = (e) => {
    if (e.touches.length === 0) {
      const currentScale = scale.get();
      if (currentScale < 1.05) {
        animate(scale, 1, { type: 'spring', damping: 26, stiffness: 280 });
        animate(panX, 0, { type: 'spring', damping: 26, stiffness: 280 });
        animate(panY, 0, { type: 'spring', damping: 26, stiffness: 280 });
        setIsZoomed(false);
      } else if (currentScale > 4) {
        animate(scale, 4, { type: 'spring', damping: 26, stiffness: 280 });
      }
      pinchRef.current.initialDist = 0;
    }
  };

  // Paneo y arrastre con ratón en desktop cuando la imagen está ampliada
  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    if (scale.get() > 1.05) {
      isMouseDownRef.current = true;
      mouseStartPosRef.current = { x: e.clientX, y: e.clientY };
      mouseStartPanRef.current = { x: panX.get(), y: panY.get() };
      didMouseDragRef.current = false;
    }
  };

  const handleMouseMove = (e) => {
    if (!isMouseDownRef.current || scale.get() <= 1.05) return;
    const dx = e.clientX - mouseStartPosRef.current.x;
    const dy = e.clientY - mouseStartPosRef.current.y;

    if (!didMouseDragRef.current && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      didMouseDragRef.current = true;
    }

    if (didMouseDragRef.current) {
      const maxPan = (scale.get() - 1) * 200;
      panX.set(Math.min(Math.max(mouseStartPanRef.current.x + dx, -maxPan), maxPan));
      panY.set(Math.min(Math.max(mouseStartPanRef.current.y + dy, -maxPan), maxPan));
    }
  };

  const handleMouseUp = () => {
    if (isMouseDownRef.current) {
      isMouseDownRef.current = false;
      if (didMouseDragRef.current) {
        setTimeout(() => {
          didMouseDragRef.current = false;
        }, 120);
      }
    }
  };

  const handleMouseLeave = () => {
    if (isMouseDownRef.current) {
      isMouseDownRef.current = false;
      if (didMouseDragRef.current) {
        setTimeout(() => {
          didMouseDragRef.current = false;
        }, 120);
      }
    }
  };

  // Zoom progresivo con rueda de ratón en PC
  const handleWheel = (e) => {
    if (Math.abs(e.deltaY) < 1) return;
    const currentScale = scale.get();
    const factor = e.deltaY < 0 ? 1.15 : 0.88;
    const targetScale = Math.min(Math.max(currentScale * factor, 1), 4);

    if (targetScale <= 1.04) {
      animate(scale, 1, { type: 'spring', damping: 26, stiffness: 280 });
      animate(panX, 0, { type: 'spring', damping: 26, stiffness: 280 });
      animate(panY, 0, { type: 'spring', damping: 26, stiffness: 280 });
      setIsZoomed(false);
    } else {
      scale.set(targetScale);
      const maxPan = (targetScale - 1) * 200;
      panX.set(Math.min(Math.max(panX.get(), -maxPan), maxPan));
      panY.set(Math.min(Math.max(panY.get(), -maxPan), maxPan));
      if (!isZoomed) setIsZoomed(true);
    }
  };

  // Doble toque para zoom fluido 1x <-> 2.2x
  const handleDoubleTap = (e) => {
    e.stopPropagation();
    if (didMouseDragRef.current) {
      didMouseDragRef.current = false;
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      if (scale.get() > 1.05) {
        animate(scale, 1, { type: 'spring', damping: 26, stiffness: 280 });
        animate(panX, 0, { type: 'spring', damping: 26, stiffness: 280 });
        animate(panY, 0, { type: 'spring', damping: 26, stiffness: 280 });
        setIsZoomed(false);
      } else {
        animate(scale, 2.2, { type: 'spring', damping: 26, stiffness: 280 });
        setIsZoomed(true);
      }
    }
    lastTapRef.current = now;
  };

  // Auto-scroll centrado de la miniatura activa sin alterar el viewport vertical de la página
  useEffect(() => {
    const container = thumbnailsContainerRef.current;
    const thumb = activeThumbnailRef.current;
    if (container && thumb) {
      const targetLeft =
        thumb.offsetLeft - (container.clientWidth - thumb.clientWidth) / 2;
      if (typeof container.scrollTo === 'function') {
        container.scrollTo({
          left: Math.max(0, targetLeft),
          behavior: 'smooth',
        });
      } else {
        container.scrollLeft = Math.max(0, targetLeft);
      }
    }
  }, [currentIndex]);

  // Referencia estable al handler de teclado para no recrear listeners
  const keyHandlerRef = useRef(null);
  keyHandlerRef.current = { handlePrev, handleNext, onClose, photosLength: photos.length };

  useEffect(() => {
    if (!isOpen) {
      resetZoom();
      return undefined;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      const { handlePrev: prev, handleNext: next, onClose: close, photosLength } = keyHandlerRef.current;
      if (event.key === 'Escape') close();
      if (photosLength > 1) {
        if (event.key === 'ArrowLeft') prev('keyboard');
        if (event.key === 'ArrowRight') next('keyboard');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-between px-3 py-3 sm:px-6 sm:py-5 select-none overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Galería de ${autoTitle}`}
          onClick={() => {
            resetZoom();
            onClose();
          }}
        >
          {/* Fondo cinematográfico reactivo al gesto de deslizar hacia abajo */}
          <motion.div
            style={{ opacity: backdropOpacity }}
            className="absolute inset-0 bg-black/95 dark:bg-slate-950/95 pointer-events-none"
          />

          {/* Barra superior con contador y botón cerrar */}
          <motion.div
            style={{ opacity: chromeOpacity }}
            className="relative z-20 flex w-full max-w-6xl items-center justify-between gap-4 pt-1 sm:pt-0"
          >
            {/* Indicador de arrastre estilo iOS Sheet en móviles */}
            <div className="absolute left-1/2 top-0 -translate-x-1/2 w-12 h-1.5 rounded-full bg-white/30 sm:hidden pointer-events-none" />

            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg">
              <ImageIcon className="h-4 w-4 text-accent-400" />
              <span>
                {currentIndex + 1} de {totalCount || photos.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                aria-label="Cerrar galería"
                className="rounded-full border border-white/15 bg-white/10 p-2 text-white shadow-lg transition hover:bg-white/25 hover:scale-105 focus:outline-none active:scale-95"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </motion.div>

          {/* Contenedor central con soporte gestual nativo iOS */}
          <div
            className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center py-2 sm:py-3 touch-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Flecha izquierda en Desktop */}
            {hasMultiplePhotos && photos.length > 1 && (
              <motion.button
                style={{ opacity: chromeOpacity }}
                type="button"
                onClick={handlePrev}
                aria-label="Imagen anterior"
                className="hidden sm:flex absolute left-4 lg:left-8 z-30 rounded-full border border-white/15 bg-white/10 p-3.5 text-white shadow-xl transition hover:bg-white/25 hover:scale-105 active:scale-95"
              >
                <ChevronLeft className="h-6 w-6" />
              </motion.button>
            )}

            {/* Contenedor de gestos táctiles con bloqueo direccional y física fluida estilo iOS */}
            <motion.div
              style={{ x, y }}
              drag={!isZoomed}
              dragDirectionLock
              dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
              dragElastic={{
                top: 0.05,
                bottom: 0.75,
                left: hasMultiplePhotos ? 0.45 : 0.05,
                right: hasMultiplePhotos ? 0.45 : 0.05,
              }}
              onDragEnd={(e, { offset, velocity }) => {
                if (isZoomed) return;
                // 1. Arrastre hacia abajo para cerrar (iOS swipe-down to dismiss)
                if (offset.y > 80 || velocity.y > 350) {
                  onClose();
                  return;
                }

                // 2. Arrastre horizontal para pasar de foto (iOS swipe left/right)
                if (hasMultiplePhotos && Math.abs(offset.x) > Math.abs(offset.y)) {
                  if (offset.x < -40 || velocity.x < -250) {
                    animate(x, 0, { duration: 0.16, ease: 'easeOut' });
                    handleNext('swipe');
                    return;
                  }
                  if (offset.x > 40 || velocity.x > 250) {
                    animate(x, 0, { duration: 0.16, ease: 'easeOut' });
                    handlePrev('swipe');
                    return;
                  }
                }
              }}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseLeave}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onClick={handleDoubleTap}
              className="cursor-grab active:cursor-grabbing relative flex items-center justify-center max-h-[calc(100vh-13rem)] sm:max-h-[calc(100vh-12rem)] max-w-[min(96vw,1100px)] w-full touch-none select-none"
            >
              {/* Capa de escala reactiva al tirón hacia abajo (GPU compositor) */}
              <motion.div
                style={{ scale: dismissScale }}
                className="relative flex items-center justify-center w-full h-full transform-gpu will-change-transform"
              >
                {/* Capa de zoom controlado por gestos táctiles de pellizco y doble toque */}
                <motion.div
                  style={{ scale, x: panX, y: panY }}
                  className="relative flex items-center justify-center w-full h-full transform-gpu"
                >
                  <AnimatePresence initial={false} custom={direction}>
                    <motion.img
                      key={`lightbox-img-${currentIndex}`}
                      custom={direction}
                      variants={{
                        enter: (dir) => ({
                          x: dir > 0 ? 80 : dir < 0 ? -80 : 0,
                          opacity: 0,
                          scale: 0.96,
                        }),
                        center: {
                          x: 0,
                          opacity: 1,
                          scale: 1,
                        },
                        exit: (dir) => ({
                          x: dir > 0 ? -80 : dir < 0 ? 80 : 0,
                          opacity: 0,
                          scale: 0.96,
                        }),
                      }}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      transition={{
                        x: { type: 'tween', ease: [0.16, 1, 0.3, 1], duration: 0.22 },
                        opacity: { duration: 0.16, ease: 'easeOut' },
                        scale: { duration: 0.16, ease: 'easeOut' },
                      }}
                      src={currentPhoto}
                      alt={autoTitle}
                      draggable={false}
                      className="max-h-[calc(100vh-13rem)] sm:max-h-[calc(100vh-12rem)] w-auto max-w-full select-none rounded-xl sm:rounded-2xl object-contain shadow-2xl pointer-events-auto transform-gpu"
                    />
                  </AnimatePresence>
                </motion.div>
              </motion.div>
            </motion.div>

            {/* Flecha derecha en Desktop */}
            {hasMultiplePhotos && photos.length > 1 && (
              <motion.button
                style={{ opacity: chromeOpacity }}
                type="button"
                onClick={handleNext}
                aria-label="Imagen siguiente"
                className="hidden sm:flex absolute right-4 lg:right-8 z-30 rounded-full border border-white/15 bg-white/10 p-3.5 text-white shadow-xl transition hover:bg-white/25 hover:scale-105 active:scale-95"
              >
                <ChevronRight className="h-6 w-6" />
              </motion.button>
            )}
          </div>

          {/* Controles de navegación en móviles */}
          {hasMultiplePhotos && photos.length > 1 && (
            <motion.div
              style={{ opacity: chromeOpacity }}
              className="flex sm:hidden items-center justify-center gap-4 py-1.5 z-20 w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Foto anterior"
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white shadow-lg active:bg-white/20 active:scale-95 transition"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Anterior</span>
              </button>

              <span className="text-xs font-medium text-white/80 tracking-wider">
                {currentIndex + 1} / {totalCount || photos.length}
              </span>

              <button
                type="button"
                onClick={handleNext}
                aria-label="Foto siguiente"
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white shadow-lg active:bg-white/20 active:scale-95 transition"
              >
                <span>Siguiente</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </motion.div>
          )}

          {/* Tira inferior de miniaturas con auto-centrado */}
          {hasMultiplePhotos && photos.length > 1 && (
            <motion.div
              ref={thumbnailsContainerRef}
              style={{ opacity: chromeOpacity }}
              className="relative z-20 flex w-full max-w-4xl gap-2.5 overflow-x-auto rounded-2xl border border-white/15 bg-slate-900/90 p-2 shadow-xl overscroll-contain scroll-smooth"
              onClick={(e) => e.stopPropagation()}
            >
              {photos.map((photo, index) => {
                const isActive = currentIndex === index;
                return (
                  <button
                    key={`lightbox-thumb-${index}`}
                    ref={isActive ? activeThumbnailRef : null}
                    type="button"
                    onClick={() => {
                      setIsZoomed(false);
                      setDirection(index > currentIndex ? 1 : -1);
                      onNavigate(index);
                      trackCarPhotoNavigation({
                        carId,
                        carTitle: autoTitle,
                        photoIndex: index + 1,
                        totalPhotos: totalCount || photos.length,
                        method: 'thumbnail',
                      });
                    }}
                    className={`h-12 sm:h-14 w-16 sm:w-20 shrink-0 overflow-hidden rounded-xl border transition-all duration-300 ${
                      isActive
                        ? 'border-accent-400 ring-2 ring-accent-400/60 scale-105 shadow-lg shadow-accent-500/20'
                        : 'border-white/10 opacity-50 hover:opacity-100 hover:scale-100'
                    }`}
                  >
                    <img
                      src={photo}
                      alt={`Miniatura ${index + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </button>
                );
              })}
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
