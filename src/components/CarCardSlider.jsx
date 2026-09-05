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
}) {
  const swipeStartXRef = useRef(null);
  const hasMultiplePhotos = totalPhotos > 1;

  const handleTouchStart = (event) => {
    if (!hasMultiplePhotos) return;
    swipeStartXRef.current = event.touches[0].clientX;
  };

  const handleTouchEnd = (event) => {
    if (!hasMultiplePhotos || swipeStartXRef.current === null) return;
    const swipeEndX = event.changedTouches[0].clientX;
    const swipeDistance = swipeEndX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (Math.abs(swipeDistance) < 40) return;

    if (swipeDistance > 0) {
      onPrev(event);
    } else {
      onNext(event);
    }
  };

  return (
    <div
      className="relative overflow-hidden bg-slate-100 dark:bg-dm-800"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <button
        type="button"
        onClick={() => onOpenModal(activeIndex)}
        aria-label={`Abrir galería de ${marca} ${modelo}`}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2"
      >
        <img
          src={photo}
          alt={`${marca} ${modelo}`}
          className="h-56 sm:h-60 w-full object-cover transition duration-500 group-hover:scale-105"
          loading="lazy"
          decoding="async"
        />
        {/* Estado badge */}
        <div className="absolute left-3 top-3 rounded-full bg-white/90 dark:bg-dm-950/90 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white shadow backdrop-blur">
          {estado}
        </div>
        {/* Counter badge */}
        <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-2.5 py-1 text-xs font-semibold text-white shadow-lg backdrop-blur">
          <ImageIcon className="h-3.5 w-3.5" />
          {activeIndex + 1}/{totalPhotos}
        </div>
      </button>

      {hasMultiplePhotos && (
        <>
          <button
            type="button"
            onClick={onPrev}
            aria-label="Ver foto anterior"
            className="gallery-control left-2 sm:left-3 md:pointer-events-none md:opacity-0 md:group-hover:pointer-events-auto md:group-hover:opacity-90 md:focus:pointer-events-auto md:focus:opacity-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Ver foto siguiente"
            className="gallery-control right-2 sm:right-3 md:pointer-events-none md:opacity-0 md:group-hover:pointer-events-auto md:group-hover:opacity-90 md:focus:pointer-events-auto md:focus:opacity-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  );
}
