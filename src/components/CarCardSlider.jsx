import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react';
import { useRef } from 'react';

/**
 * Componente para manejar la presentación visual, swipe y carrusel en miniatura
 * dentro de la tarjeta del vehículo.
 * Principio SRP: Aislar la interacción táctil y controles visuales de la foto.
 */
export default function CarCardSlider({
  photo,
  marca,
  modelo,
  estado,
  activeIndex,
  totalPhotos,
  onOpenModal,
  onPrev,
  onNext,
  priority = false,
}) {
  const swipeStartXRef = useRef(null);
  const swipeStartYRef = useRef(null);
  const isSwipingRef = useRef(false);
  const hasMultiplePhotos = totalPhotos > 1;

  const handleTouchStart = (event) => {
    if (!hasMultiplePhotos) return;
    isSwipingRef.current = false;
    swipeStartXRef.current = event.touches[0].clientX;
    swipeStartYRef.current = event.touches[0].clientY;
  };

  const handleTouchMove = (event) => {
    if (!hasMultiplePhotos || swipeStartXRef.current === null) return;
    const currentX = event.touches[0].clientX;
    const currentY = event.touches[0].clientY;
    const deltaX = Math.abs(currentX - swipeStartXRef.current);
    const deltaY = Math.abs(currentY - swipeStartYRef.current);
    if (deltaX > 10 && deltaX > deltaY) {
      isSwipingRef.current = true;
    }
  };

  const handleTouchEnd = (event) => {
    if (!hasMultiplePhotos || swipeStartXRef.current === null) return;
    const swipeEndX = event.changedTouches[0].clientX;
    const swipeDistance = swipeEndX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;

    if (Math.abs(swipeDistance) >= 30) {
      isSwipingRef.current = true;
      if (swipeDistance > 0) {
        onPrev(event, 'swipe');
      } else {
        onNext(event, 'swipe');
      }
      setTimeout(() => {
        isSwipingRef.current = false;
      }, 150);
    } else {
      isSwipingRef.current = false;
    }
  };

  const handleCardClick = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSwipingRef.current) {
      isSwipingRef.current = false;
      return;
    }
    onOpenModal(activeIndex);
  };

  return (
    <div
      className="relative overflow-hidden bg-slate-100 dark:bg-dm-800"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <button
        type="button"
        onClick={handleCardClick}
        aria-label={`Abrir galería de ${marca} ${modelo}`}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2 cursor-pointer"
      >
        <img
          src={photo}
          alt={`${marca} ${modelo}`}
          width={640}
          height={400}
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
          className="h-56 sm:h-60 w-full object-cover aspect-[16/10] transition duration-500 group-hover:scale-105 pointer-events-none"
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding={priority ? 'sync' : 'async'}
        />
        {/* Estado badge */}
        <div className="absolute left-3 top-3 rounded-full bg-white/90 dark:bg-dm-950/90 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white shadow backdrop-blur pointer-events-none">
          {estado}
        </div>
        {/* Counter badge */}
        <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-2.5 py-1 text-xs font-semibold text-white shadow-lg backdrop-blur pointer-events-none">
          <ImageIcon className="h-3.5 w-3.5" />
          {activeIndex + 1}/{totalPhotos}
        </div>

        {/* Paginación elástica dinámica estilo iOS */}
        {hasMultiplePhotos && (
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-950/60 backdrop-blur-md border border-white/10 z-10 pointer-events-none transition-opacity duration-300">
            {Array.from({ length: Math.min(totalPhotos, 6) }).map((_, i) => {
              const isActive = i === activeIndex;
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
