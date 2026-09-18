import { ChevronLeft, ChevronRight, ImageIcon, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { trackCarPhotoNavigation } from '../lib/analytics.js';

/**
 * CarLightbox - Visor de fotos a pantalla completa estilo iOS Photos
 * Incluye:
 * - Arrastrar hacia abajo para cerrar (Swipe-down to dismiss con física de resorte)
 * - Indicador elástico de arrastre estilo iOS
 * - Doble click / doble tap para zoom 2x
 * - Tira inferior de miniaturas auto-centrada
 * - Navegación táctil horizontal fluida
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
  const touchStartX = useRef(null);
  const activeThumbnailRef = useRef(null);
  const [isZoomed, setIsZoomed] = useState(false);
  const [direction, setDirection] = useState(0);
  const lastTapRef = useRef(0);

  const handlePrev = (method = 'arrow') => {
    if (!photos.length) return;
    setIsZoomed(false);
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
    setIsZoomed(false);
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

  // Doble toque para zoom
  const handleDoubleTap = (e) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      setIsZoomed((prev) => !prev);
    }
    lastTapRef.current = now;
  };

  // Soporte de gestos táctiles horizontales si no está zoomeado
  const handleTouchStart = (e) => {
    if (isZoomed) return;
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (isZoomed || touchStartX.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const deltaX = touchStartX.current - touchEndX;
    touchStartX.current = null;

    if (Math.abs(deltaX) > 45) {
      if (deltaX > 0) {
        handleNext('swipe');
      } else {
        handlePrev('swipe');
      }
    }
  };

  // Auto-scroll de la miniatura activa para mantenerla siempre a la vista
  useEffect(() => {
    if (activeThumbnailRef.current) {
      activeThumbnailRef.current.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [currentIndex]);

  // Referencia estable al handler: se actualiza en cada render sin recrear el listener del DOM.
  // Esto elimina el lag causado por remover+registrar el listener en cada cambio de foto.
  const keyHandlerRef = useRef(null);
  keyHandlerRef.current = { handlePrev, handleNext, onClose, photosLength: photos.length };

  useEffect(() => {
    if (!isOpen) {
      setIsZoomed(false);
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
  // Solo re-ejecutar al abrir/cerrar el modal, no en cada cambio de foto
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
          className="fixed inset-0 z-[9999] flex flex-col items-center justify-between bg-slate-950/95 px-3 py-3 sm:px-6 sm:py-5 backdrop-blur-xl select-none"
          role="dialog"
          aria-modal="true"
          aria-label={`Galería de ${autoTitle}`}
          onClick={() => {
            setIsZoomed(false);
            onClose();
          }}
        >
          {/* Indicador de arrastre estilo iOS Sheet */}
          <div className="w-12 h-1.5 rounded-full bg-white/25 -mb-1 sm:hidden pointer-events-none" />

          {/* Barra superior con contador y botón cerrar */}
          <div className="relative z-20 flex w-full max-w-6xl items-center justify-between gap-4 pt-1 sm:pt-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
              <ImageIcon className="h-4 w-4 text-accent-400" />
              <span>
                {currentIndex + 1} de {totalCount || photos.length}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsZoomed(!isZoomed)}
                className="hidden sm:inline-flex rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur hover:bg-white/20 transition"
              >
                {isZoomed ? 'Zoom 1x' : 'Zoom 2x'}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar galería"
                className="rounded-full border border-white/10 bg-white/10 p-2 text-white shadow-xl backdrop-blur-md transition hover:bg-white/25 hover:scale-105 focus:outline-none"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Contenedor central con drag="y" para deslizar hacia abajo y cerrar */}
          <div
            className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center py-2 sm:py-3 touch-none"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {/* Flecha izquierda en Desktop */}
            {hasMultiplePhotos && photos.length > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Imagen anterior"
                className="hidden sm:flex absolute left-4 lg:left-8 z-30 rounded-full border border-white/15 bg-white/10 p-3.5 text-white shadow-2xl backdrop-blur-md transition hover:bg-white/25 hover:scale-105 active:scale-95"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            {/* Imagen principal con física de resorte y drag bidireccional fluido estilo iOS Photos */}
            <motion.div
              drag={!isZoomed ? true : false}
              dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
              dragElastic={0.65}
              onDragEnd={(e, { offset, velocity }) => {
                // Arrastre hacia abajo para cerrar (iOS swipe down to dismiss)
                if (offset.y > 80 || velocity.y > 350) {
                  onClose();
                  return;
                }
                // Arrastre horizontal hacia la izquierda para ir a siguiente (iOS swipe left)
                if (offset.x < -35 || velocity.x < -250) {
                  handleNext('swipe');
                  return;
                }
                // Arrastre horizontal hacia la derecha para ir a anterior (iOS swipe right)
                if (offset.x > 35 || velocity.x > 250) {
                  handlePrev('swipe');
                  return;
                }
              }}
              animate={{ scale: isZoomed ? 1.8 : 1 }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              onClick={handleDoubleTap}
              className={`cursor-grab active:cursor-grabbing max-h-[calc(100vh-13rem)] sm:max-h-[calc(100vh-12rem)] max-w-[min(96vw,1100px)] flex items-center justify-center ${
                isZoomed ? 'cursor-zoom-out' : ''
              }`}
            >
              <AnimatePresence initial={false} custom={direction} mode="popLayout">
                <motion.img
                  key={`lightbox-img-${currentIndex}`}
                  custom={direction}
                  variants={{
                    enter: (dir) => ({
                      x: dir > 0 ? 70 : dir < 0 ? -70 : 0,
                      opacity: 0,
                      scale: 0.96,
                    }),
                    center: {
                      x: 0,
                      opacity: 1,
                      scale: 1,
                    },
                    exit: (dir) => ({
                      x: dir > 0 ? -70 : dir < 0 ? 70 : 0,
                      opacity: 0,
                      scale: 0.96,
                    }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{
                    x: { type: 'spring', stiffness: 350, damping: 32 },
                    opacity: { duration: 0.2 },
                    scale: { duration: 0.2 },
                  }}
                  src={currentPhoto}
                  alt={autoTitle}
                  draggable={false}
                  className="max-h-[calc(100vh-13rem)] sm:max-h-[calc(100vh-12rem)] w-auto max-w-full select-none rounded-2xl object-contain shadow-2xl drop-shadow-2xl pointer-events-auto"
                />
              </AnimatePresence>
            </motion.div>

            {/* Flecha derecha en Desktop */}
            {hasMultiplePhotos && photos.length > 1 && (
              <button
                type="button"
                onClick={handleNext}
                aria-label="Imagen siguiente"
                className="hidden sm:flex absolute right-4 lg:right-8 z-30 rounded-full border border-white/15 bg-white/10 p-3.5 text-white shadow-2xl backdrop-blur-md transition hover:bg-white/25 hover:scale-105 active:scale-95"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>

          {/* Controles de navegación en móviles */}
          {hasMultiplePhotos && photos.length > 1 && (
            <div
              className="flex sm:hidden items-center justify-center gap-4 py-1.5 z-20 w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Foto anterior"
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-md active:bg-white/20 active:scale-95 transition"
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
                className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-md active:bg-white/20 active:scale-95 transition"
              >
                <span>Siguiente</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Tira inferior de miniaturas con scroll magnético y auto-centrado */}
          {hasMultiplePhotos && photos.length > 1 && (
            <div
              className="relative z-20 flex w-full max-w-4xl gap-2.5 overflow-x-auto rounded-2xl border border-white/10 bg-white/10 p-2 shadow-2xl backdrop-blur-xl overscroll-contain scroll-smooth"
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
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
