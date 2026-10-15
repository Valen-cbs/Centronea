import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react';
import { useRef, useEffect, useState } from 'react';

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
  estado: _estado,
  activeIndex = 0,
  totalPhotos = 1,
  onOpenModal,
  onPrev,
  onNext,
  onPrefetch,
  priority = false,
}) {
  const trackRef = useRef(null);
  const rafIdRef = useRef(null);
  const isDraggingRef = useRef(false);
  const dragOffsetRef = useRef(0);
  const [hasInteracted, setHasInteracted] = useState(false);

  const startXRef = useRef(null);
  const startYRef = useRef(null);
  const startTimeRef = useRef(0);
  const hasMovedRef = useRef(false);
  const didDragRef = useRef(false);

  useEffect(() => {
    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  const availablePhotos = Array.isArray(photos) && photos.length > 0
    ? photos
    : [photo].filter(Boolean);

  const effectiveTotal = Math.max(totalPhotos, availablePhotos.length);
  const hasMultiplePhotos = effectiveTotal > 1;
  const hasPendingPhotos = availablePhotos.length < effectiveTotal;
  const renderedTotal = hasPendingPhotos ? availablePhotos.length + 1 : availablePhotos.length;

  // Safe index within rendered items
  const safeActiveIndex = renderedTotal > 0
    ? Math.min(activeIndex, renderedTotal - 1)
    : 0;

  const handleDragStart = (clientX, clientY) => {
    if (!hasMultiplePhotos) return;
    if (!hasInteracted) setHasInteracted(true);

    startXRef.current = clientX;
    startYRef.current = clientY;
    startTimeRef.current = Date.now();
    hasMovedRef.current = false;
    didDragRef.current = false;
    isDraggingRef.current = false;
  };

  const handleDragMove = (clientX, clientY) => {
    if (!hasMultiplePhotos || startXRef.current === null) return;
    const deltaX = clientX - startXRef.current;
    const deltaY = clientY - startYRef.current;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    // Discriminar entre scroll vertical y arrastre horizontal
    if (!hasMovedRef.current) {
      // Si el gesto tiene componente vertical, liberar de inmediato el control para scroll nativo fluido
      if (absY > 6 && absY >= absX * 0.75) {
        startXRef.current = null;
        startYRef.current = null;
        return;
      }
      // Solo iniciar arrastre horizontal si la intención en X es clara y decidida (umbral de 14px)
      if (absX >= 14 && absX > absY * 1.4) {
        hasMovedRef.current = true;
        didDragRef.current = true;
        isDraggingRef.current = true;
        onPrefetch?.();
      }
    }

    if (hasMovedRef.current) {
      // Resistencia elástica solo en los extremos reales si no hay más fotos
      const isAtRealStart = safeActiveIndex === 0 && deltaX > 0;
      const isAtRealEnd = safeActiveIndex === effectiveTotal - 1 && deltaX < 0;
      const appliedOffset = isAtRealStart || isAtRealEnd ? deltaX * 0.35 : deltaX;

      // Actualización directa del carril en el compositor GPU (0 re-renders de React)
      if (trackRef.current) {
        dragOffsetRef.current = appliedOffset;
        if (rafIdRef.current !== null) return;
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          if (trackRef.current) {
            trackRef.current.style.transition = 'none';
            trackRef.current.style.willChange = 'transform';
            trackRef.current.style.transform = `translate3d(calc(-${safeActiveIndex * 100}% + ${dragOffsetRef.current}px), 0, 0)`;
          }
        });
      }
    }
  };

  const resetTrackPosition = (targetIndex = safeActiveIndex) => {
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = null;
    if (trackRef.current) {
      trackRef.current.style.transition = 'transform 300ms cubic-bezier(0.25, 1, 0.5, 1)';
      trackRef.current.style.transform = `translate3d(-${targetIndex * 100}%, 0, 0)`;
    }
  };

  const handleDragEnd = (clientX, event) => {
    if (!hasMultiplePhotos || startXRef.current === null) {
      isDraggingRef.current = false;
      resetTrackPosition();
      return;
    }

    const deltaX = clientX - startXRef.current;
    const duration = Math.max(1, Date.now() - startTimeRef.current);
    const velocity = Math.abs(deltaX) / duration;

    const movedEnough = Math.abs(deltaX) >= 32 || (Math.abs(deltaX) >= 16 && velocity > 0.25);
    startXRef.current = null;
    startYRef.current = null;
    isDraggingRef.current = false;

    if (hasMovedRef.current && movedEnough) {
      didDragRef.current = true;
      if (deltaX > 0) {
        resetTrackPosition(safeActiveIndex === 0 ? renderedTotal - 1 : safeActiveIndex - 1);
        onPrev(event, 'swipe');
      } else {
        resetTrackPosition(safeActiveIndex === renderedTotal - 1 ? 0 : safeActiveIndex + 1);
        onNext(event, 'swipe');
      }
    } else {
      resetTrackPosition();
    }

    setTimeout(() => {
      didDragRef.current = false;
    }, 150);
  };

  // Touch event handlers (móvil y vitest compatibility)
  const handleTouchStart = (e) => {
    if (!e.touches?.[0]) return;
    handleDragStart(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleTouchMove = (e) => {
    if (!e.touches?.[0]) return;
    handleDragMove(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleTouchEnd = (e) => {
    const endX = e.changedTouches?.[0]?.clientX ?? startXRef.current ?? 0;
    handleDragEnd(endX, e);
  };

  const handleTouchCancel = () => {
    startXRef.current = null;
    startYRef.current = null;
    isDraggingRef.current = false;
    resetTrackPosition();
    setTimeout(() => {
      didDragRef.current = false;
    }, 100);
  };

  // Mouse event handlers (soporte completo de arrastre en desktop)
  const isMouseDownRef = useRef(false);

  const handleMouseDown = (e) => {
    if (e.button !== 0) return;
    isMouseDownRef.current = true;
    onPrefetch?.();
    handleDragStart(e.clientX, e.clientY);
  };

  const handleMouseMove = (e) => {
    if (!isMouseDownRef.current) return;
    handleDragMove(e.clientX, e.clientY);
  };

  const handleMouseUp = (e) => {
    if (!isMouseDownRef.current) return;
    isMouseDownRef.current = false;
    handleDragEnd(e.clientX, e);
  };

  const handleMouseLeave = () => {
    if (!isMouseDownRef.current) return;
    isMouseDownRef.current = false;
    handleTouchCancel();
  };

  const handleCardClick = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (didDragRef.current || isDraggingRef.current) {
      didDragRef.current = false;
      return;
    }
    onOpenModal(activeIndex);
  };

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-[16px] sm:rounded-[20px] bg-slate-100 dark:bg-dm-800 touch-pan-y select-none cursor-grab active:cursor-grabbing"
      style={{ touchAction: 'pan-y' }}
      onMouseEnter={() => {
        onPrefetch?.();
        if (!hasInteracted) setHasInteracted(true);
      }}
      onTouchStart={(e) => {
        if (!hasInteracted) setHasInteracted(true);
        handleTouchStart(e);
      }}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      onMouseDown={(e) => {
        if (!hasInteracted) setHasInteracted(true);
        handleMouseDown(e);
      }}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onClick={handleCardClick}
        aria-label={`Abrir galería de ${marca} ${modelo}`}
        className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2 cursor-pointer overflow-hidden"
      >
        {/* Carril de fotos con aceleración por GPU y seguimiento táctil 1:1 */}
        {renderedTotal > 1 ? (
          <div
            ref={trackRef}
            className="flex aspect-[10/7] w-full transform-gpu"
            onTransitionEnd={() => {
              if (!isDraggingRef.current && trackRef.current) {
                trackRef.current.style.willChange = 'auto';
              }
            }}
            style={{
              transform: `translate3d(-${safeActiveIndex * 100}%, 0, 0)`,
              transition: 'transform 300ms cubic-bezier(0.25, 1, 0.5, 1)',
            }}
          >
            {availablePhotos.map((imgSrc, idx) => {
              const shouldLoad = idx === 0 || idx === safeActiveIndex || (hasInteracted && Math.abs(idx - safeActiveIndex) <= 1) || (priority && idx <= 1);
              return (
                <div key={idx} className="min-w-full w-full h-full flex-shrink-0 overflow-hidden">
                  {shouldLoad ? (
                    <img
                      src={imgSrc}
                      alt={`${marca} ${modelo} ${idx + 1}`}
                      width={640}
                      height={400}
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                      className="h-full w-full object-cover aspect-[16/10] pointer-events-none"
                      loading={shouldLoad ? 'eager' : 'lazy'}
                      fetchPriority={priority && idx === 0 ? 'high' : 'auto'}
                      decoding="async"
                    />
                  ) : (
                    <div className="h-full w-full bg-slate-100 dark:bg-dm-900" />
                  )}
                </div>
              );
            })}
            {hasPendingPhotos && (
              <div
                key="placeholder-loading-slide"
                className="min-w-full w-full h-full flex-shrink-0 overflow-hidden bg-slate-200 dark:bg-dm-800 animate-pulse flex items-center justify-center pointer-events-none"
              >
                <ImageIcon className="h-7 w-7 text-slate-400/80 dark:text-dm-500/80 animate-pulse" />
              </div>
            )}
          </div>
        ) : (
          <img
            src={availablePhotos[0] || photo}
            alt={`${marca} ${modelo}`}
            width={640}
            height={400}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
            className="aspect-[10/7] w-full object-cover pointer-events-none"
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
          />
        )}

        {/* Counter badge (más transparente, sutil y compacto) */}
        <div className="absolute right-2.5 top-2.5 sm:right-3 sm:top-3 inline-flex items-center gap-1 rounded-full bg-black/55 border border-white/15 px-2 py-0.5 text-[11px] font-medium text-white/90 shadow-sm pointer-events-none z-10">
          <ImageIcon className="h-3 w-3" />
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
              onPrefetch?.();
              onPrev(e, 'arrow');
            }}
            aria-label="Ver foto anterior"
            className="gallery-control left-1.5 sm:left-2.5 !z-30 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 pointer-events-none" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onPrefetch?.();
              onNext(e, 'arrow');
            }}
            aria-label="Ver foto siguiente"
            className="gallery-control right-1.5 sm:right-2.5 !z-30 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 pointer-events-none" />
          </button>
        </>
      )}
    </div>
  );
}
