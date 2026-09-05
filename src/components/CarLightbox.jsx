import { ChevronLeft, ChevronRight, ImageIcon, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/**
 * Componente modal de pantalla completa para visualizar la galería de fotos.
 * Principio SRP: Su única responsabilidad es renderizar el lightbox y controlar
 * la navegación de imágenes a nivel de modal.
 */
export default function CarLightbox({
  isOpen,
  onClose,
  photos = [],
  currentIndex = 0,
  onNavigate,
  autoTitle = '',
  totalCount = 0,
}) {
  const hasMultiplePhotos = (totalCount || photos.length) > 1;
  const currentPhoto = photos[currentIndex] ?? photos[0];
  const touchStartX = useRef(null);

  const handlePrev = () => {
    if (!photos.length) return;
    const nextIndex = currentIndex === 0 ? photos.length - 1 : currentIndex - 1;
    onNavigate(nextIndex);
  };

  const handleNext = () => {
    if (!photos.length) return;
    const nextIndex = currentIndex === photos.length - 1 ? 0 : currentIndex + 1;
    onNavigate(nextIndex);
  };

  // Soporte de gestos táctiles (swipe hacia izquierda o derecha en móviles)
  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const deltaX = touchStartX.current - touchEndX;
    touchStartX.current = null;

    if (Math.abs(deltaX) > 45) {
      if (deltaX > 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
      if (event.key === 'ArrowLeft' && photos.length > 1) {
        handlePrev();
      }
      if (event.key === 'ArrowRight' && photos.length > 1) {
        handleNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, photos.length, currentIndex]);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-between bg-slate-950/95 px-3 py-4 sm:px-6 sm:py-5 backdrop-blur-md select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Galería de ${autoTitle}`}
      onClick={onClose}
    >
      {/* Barra superior con contador y botón cerrar */}
      <div className="relative z-20 flex w-full max-w-6xl items-center justify-between gap-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur">
          <ImageIcon className="h-4 w-4" />
          {currentIndex + 1} de {totalCount || photos.length}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar galería"
          className="rounded-full border border-white/10 bg-white/10 p-2.5 text-white shadow-lg backdrop-blur transition hover:bg-white/20 focus:outline-none"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Contenedor de la foto principal (limpio y sin botones superpuestos en móviles) */}
      <div
        className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center py-2 sm:py-4"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Flecha izquierda en Desktop (en los laterales oscuros, fuera del auto) */}
        {hasMultiplePhotos && photos.length > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Imagen anterior"
            className="hidden sm:flex absolute left-4 lg:left-8 z-20 rounded-full border border-white/15 bg-white/10 p-3.5 text-white shadow-xl backdrop-blur transition hover:bg-white/25 hover:scale-105"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}

        {/* Imagen del vehículo libre de interferencias visuales */}
        <img
          src={currentPhoto}
          alt={autoTitle}
          className="max-h-[calc(100vh-14rem)] sm:max-h-[calc(100vh-13rem)] w-auto max-w-[min(96vw,1100px)] select-none rounded-2xl object-contain shadow-2xl transition-all"
        />

        {/* Flecha derecha en Desktop */}
        {hasMultiplePhotos && photos.length > 1 && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="Imagen siguiente"
            className="hidden sm:flex absolute right-4 lg:right-8 z-20 rounded-full border border-white/15 bg-white/10 p-3.5 text-white shadow-xl backdrop-blur transition hover:bg-white/25 hover:scale-105"
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>

      {/* Controles de navegación en móviles: ubicados DEBAJO de la foto para no tapar el vehículo */}
      {hasMultiplePhotos && photos.length > 1 && (
        <div
          className="flex sm:hidden items-center justify-center gap-6 py-2 z-20 w-full"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Foto anterior"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur active:bg-white/20"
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
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur active:bg-white/20"
          >
            <span>Siguiente</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Miniaturas inferiores */}
      {hasMultiplePhotos && photos.length > 1 && (
        <div
          className="relative z-20 flex w-full max-w-4xl gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-white/10 p-2 shadow-2xl backdrop-blur"
          onClick={(e) => e.stopPropagation()}
        >
          {photos.map((photo, index) => (
            <button
              key={`lightbox-photo-${index}`}
              type="button"
              onClick={() => onNavigate(index)}
              className={`h-12 sm:h-14 w-16 sm:w-20 shrink-0 overflow-hidden rounded-xl border transition ${
                currentIndex === index
                  ? 'border-accent-400 ring-2 ring-accent-400/50'
                  : 'border-white/10 opacity-60 hover:opacity-100'
              }`}
            >
              <img
                src={photo}
                alt={`Miniatura ${index + 1}`}
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}
