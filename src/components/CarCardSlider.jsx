import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react';
import { useRef, useState } from 'react';

/**
 * Componente para manejar la presentación visual, swipe táctil interactivo a 120fps
 * y carrusel continuo dentro de la tarjeta del vehículo.
 * Principio SRP: Aislar la interacción gestual y controles de la foto.
 */
export default function CarCardSlider({
  photos = [],
  photo,
  marca,
  modelo,
  estado,
  activeIndex = 0,
  totalPhotos = 1,
  onOpenModal,
  onPrev,
  onNext,
  onPrefetch,
  priority = false,
}) {
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const swipeStartXRef = useRef(null);
  const swipeStartYRef = useRef(null);
  const touchStartTimeRef = useRef(0);
  const hasDeterminedDirectionRef = useRef(false);
  const isSwipingRef = useRef(false);

  const availablePhotos = Array.isArray(photos) && photos.length > 0
    ? photos
    : [photo].filter(Boolean);

  const effectiveTotal = Math.max(totalPhotos, availablePhotos.length);
  const hasMultiplePhotos = effectiveTotal > 1;

  // Safe index within available photos
  const safeActiveIndex = availablePhotos.length > 0
    ? Math.min(activeIndex, availablePhotos.length - 1)
    : 0;

  const handleTouchStart = (event) => {
    onPrefetch?.();
    if (!hasMultiplePhotos || !event.touches[0]) return;
    swipeStartXRef.current = event.touches[0].clientX;
    swipeStartYRef.current = event.touches[0].clientY;
    touchStartTimeRef.current = Date.now();
    hasDeterminedDirectionRef.current = false;
    isSwipingRef.current = false;
  };

  const handleTouchMove = (event) => {
    if (!hasMultiplePhotos || swipeStartXRef.current === null || !event.touches[0]) return;
    const currentX = event.touches[0].clientX;
    const currentY = event.touches[0].clientY;
    const deltaX = currentX - swipeStartXRef.current;
    const deltaY = currentY - swipeStartYRef.current;

    // Discriminar entre scroll vertical y swipe horizontal
    if (!hasDeterminedDirectionRef.current) {
      if (Math.abs(deltaY) > 8 && Math.abs(deltaY) > Math.abs(deltaX)) {
        // Es un scroll vertical nativo: soltar control para no trabar la página
        swipeStartXRef.current = null;
        return;
      }
      if (Math.abs(deltaX) > 8 && Math.abs(deltaX) > Math.abs(deltaY)) {
        // Es un swipe horizontal deliberado
        hasDeterminedDirectionRef.current = true;
        isSwipingRef.current = true;
        setIsDragging(true);
      }
    }

    if (hasDeterminedDirectionRef.current) {
      // Resistencia elástica en los bordes si no hay más fotos en esa dirección
      const isAtStart = safeActiveIndex === 0 && deltaX > 0;
      const isAtEnd = safeActiveIndex === availablePhotos.length - 1 && deltaX < 0;
      const appliedOffset = isAtStart || isAtEnd ? deltaX * 0.35 : deltaX;
      setDragOffset(appliedOffset);
    }
  };

  const handleTouchEnd = (event) => {
    if (!hasMultiplePhotos || swipeStartXRef.current === null) {
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    const swipeEndX = event.changedTouches?.[0]?.clientX ?? swipeStartXRef.current;
    const deltaX = swipeEndX - swipeStartXRef.current;
    const duration = Date.now() - touchStartTimeRef.current;
    const velocity = Math.abs(deltaX) / Math.max(duration, 1);

    swipeStartXRef.current = null;
    swipeStartYRef.current = null;
    setIsDragging(false);
    setDragOffset(0);

    // Umbral de swipe: 35px o flick rápido con velocidad > 0.25px/ms
    if (Math.abs(deltaX) >= 35 || (Math.abs(deltaX) >= 15 && velocity > 0.25)) {
      isSwipingRef.current = true;
      if (deltaX > 0) {
        onPrev(event, 'swipe');
      } else {
        onNext(event, 'swipe');
      }
      setTimeout(() => {
        isSwipingRef.current = false;
      }, 200);
    } else if (hasDeterminedDirectionRef.current) {
      setTimeout(() => {
        isSwipingRef.current = false;
      }, 200);
    }
  };

  const handleCardClick = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSwipingRef.current || isDragging) {
      isSwipingRef.current = false;
      return;
    }
    onOpenModal(activeIndex);
  };

  return (
    <div
      className="relative overflow-hidden bg-slate-100 dark:bg-dm-800 touch-pan-y select-none"
      style={{ touchAction: 'pan-y' }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      <button
        type="button"
        onClick={handleCardClick}
        aria-label={`Abrir galería de ${marca} ${modelo}`}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2 cursor-pointer overflow-hidden"
      >
        {/* Carril de fotos con aceleración por GPU y seguimiento táctil 1:1 */}
        {availablePhotos.length > 1 ? (
          <div
            className="flex w-full h-56 sm:h-60 transform-gpu"
            style={{
              transform: isDragging
                ? `translate3d(calc(-${safeActiveIndex * 100}% + ${dragOffset}px), 0, 0)`
                : `translate3d(-${safeActiveIndex * 100}%, 0, 0)`,
              transition: isDragging ? 'none' : 'transform 300ms cubic-bezier(0.25, 1, 0.5, 1)',
              willChange: isDragging ? 'transform' : 'auto',
            }}
          >
            {availablePhotos.map((imgSrc, idx) => (
              <div key={idx} className="min-w-full w-full h-full flex-shrink-0 overflow-hidden">
                <img
                  src={imgSrc}
                  alt={`${marca} ${modelo} ${idx + 1}`}
                  width={640}
                  height={400}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                  className="h-full w-full object-cover aspect-[16/10] transition duration-500 md:group-hover:scale-105 pointer-events-none"
                  loading={priority && idx === 0 ? 'eager' : 'lazy'}
                  fetchPriority={priority && idx === 0 ? 'high' : 'auto'}
                  decoding={priority && idx === 0 ? 'sync' : 'async'}
                />
              </div>
            ))}
          </div>
        ) : (
          <img
            src={availablePhotos[0] || photo}
            alt={`${marca} ${modelo}`}
            width={640}
            height={400}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
            className="h-56 sm:h-60 w-full object-cover aspect-[16/10] transition duration-500 md:group-hover:scale-105 pointer-events-none"
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding={priority ? 'sync' : 'async'}
          />
        )}

        {/* Estado badge */}
        <div className="absolute left-3 top-3 rounded-full bg-white/95 dark:bg-dm-950/95 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white shadow pointer-events-none z-10">
          {estado}
        </div>

        {/* Counter badge */}
        <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/85 px-2.5 py-1 text-xs font-semibold text-white shadow-lg pointer-events-none z-10">
          <ImageIcon className="h-3.5 w-3.5" />
          {activeIndex + 1}/{effectiveTotal}
        </div>

        {/* Paginación elástica dinámica estilo iOS */}
        {hasMultiplePhotos && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/70 border border-white/10 z-10 pointer-events-none transition-opacity duration-300">
            {Array.from({ length: Math.min(effectiveTotal, 6) }).map((_, i) => {
              const isActive = i === (activeIndex % Math.min(effectiveTotal, 6));
              return (
                <span
                  key={i}
                  className={`transition-all duration-300 rounded-full ${
                    isActive
                      ? 'w-3.5 h-1 bg-accent-400 shadow-sm shadow-accent-400'
                      : 'w-1 h-1 bg-white/40'
                  }`}
                />
              );
            })}
          </div>
        )}
      </button>

      {hasMultiplePhotos && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onPrev(e, 'arrow');
            }}
            aria-label="Ver foto anterior"
            className="gallery-control left-2 sm:left-3 !z-30 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4 pointer-events-none" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onNext(e, 'arrow');
            }}
            aria-label="Ver foto siguiente"
            className="gallery-control right-2 sm:right-3 !z-30 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4 pointer-events-none" />
          </button>
        </>
      )}
    </div>
  );
}
