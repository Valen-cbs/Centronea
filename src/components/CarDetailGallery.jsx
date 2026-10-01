import { useEffect, useRef, useState, forwardRef, useImperativeHandle, lazy, Suspense } from 'react';
import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { trackCarPhotoNavigation } from '../lib/analytics.js';

const CarLightbox = lazy(() => import('./CarLightbox.jsx'));

const CarDetailGallery = forwardRef(function CarDetailGallery(
  {
    photos = [],
    totalPhotos = null,
    marca = '',
    modelo = '',
    carId = '',
    primaryPhoto = '',
    onIndexChange,
  },
  ref,
) {
  const [selectedImage, setSelectedImage] = useState(0);
  const [slideDirection, setSlideDirection] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const mainImageRef = useRef(null);

  const touchStartXRef = useRef(null);
  const touchStartYRef = useRef(null);
  const isSwipingRef = useRef(false);

  const isMouseDownRef = useRef(false);
  const mouseStartXRef = useRef(null);
  const mouseStartYRef = useRef(null);
  const lastClientXRef = useRef(null);
  const didMouseDragRef = useRef(false);

  useEffect(() => {
    setSelectedImage(0);
  }, [carId]);

  const displayPhotos = photos.length > 0 ? photos : [primaryPhoto].filter(Boolean);
  const activePhoto = displayPhotos[selectedImage] || primaryPhoto || '';
  const effectiveTotalPhotos = (typeof totalPhotos === 'number' && totalPhotos > 0)
    ? totalPhotos
    : displayPhotos.length;
  const hasMultiplePhotos = effectiveTotalPhotos > 1;
  const isScrollable = effectiveTotalPhotos > 4;

  // Precarga silenciosa en tiempo ocioso del visor Lightbox para apertura instantánea (0ms)
  useEffect(() => {
    const idleCallback = window.requestIdleCallback || ((cb) => setTimeout(cb, 400));
    const cancelCallback = window.cancelIdleCallback || clearTimeout;
    const handle = idleCallback(() => {
      import('./CarLightbox.jsx');
    });
    return () => cancelCallback(handle);
  }, []);

  // Precarga contigua de fotos adyacentes en la caché del navegador para transiciones a 0ms
  useEffect(() => {
    if (displayPhotos.length <= 1) return;
    const nextIdx = selectedImage === displayPhotos.length - 1 ? 0 : selectedImage + 1;
    const prevIdx = selectedImage === 0 ? displayPhotos.length - 1 : selectedImage - 1;
    [displayPhotos[nextIdx], displayPhotos[prevIdx]].filter(Boolean).forEach((url) => {
      const img = new Image();
      img.src = url;
    });
  }, [displayPhotos, selectedImage]);

  const navigateTo = (index, direction = 0, method = 'arrow') => {
    if (index < 0 || index >= displayPhotos.length || index === selectedImage) return;
    setSlideDirection(direction || (index > selectedImage ? 1 : -1));
    setSelectedImage(index);
    onIndexChange?.(index);
    trackCarPhotoNavigation({
      carId,
      carTitle: `${marca} ${modelo}`.trim(),
      photoIndex: index + 1,
      totalPhotos: displayPhotos.length,
      method,
    });
  };

  // Exponer métodos para que el padre (CarDetail) pueda controlar la galería
  useImperativeHandle(ref, () => ({
    navigateTo: (index) => {
      const direction = index > selectedImage ? 1 : -1;
      navigateTo(index, direction, 'thumbnail');
    },
    openLightbox: () => setIsLightboxOpen(true),
    getSelectedIndex: () => selectedImage,
  }));

  const handlePrev = (e, method = 'arrow') => {
    e?.stopPropagation();
    e?.preventDefault();
    const prevIndex = selectedImage === 0 ? displayPhotos.length - 1 : selectedImage - 1;
    navigateTo(prevIndex, -1, method);
  };

  const handleNext = (e, method = 'arrow') => {
    e?.stopPropagation();
    e?.preventDefault();
    const nextIndex = selectedImage === displayPhotos.length - 1 ? 0 : selectedImage + 1;
    navigateTo(nextIndex, 1, method);
  };

  const handleTouchStart = (e) => {
    if (!hasMultiplePhotos || !e.touches[0]) return;
    isSwipingRef.current = false;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e) => {
    if (!hasMultiplePhotos || touchStartXRef.current === null || !e.touches[0]) return;
    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    const deltaX = Math.abs(currentX - touchStartXRef.current);
    const deltaY = Math.abs(currentY - touchStartYRef.current);

    if (deltaX > 10 && deltaX > deltaY) {
      isSwipingRef.current = true;
    }
  };

  const handleTouchEnd = (e) => {
    if (!hasMultiplePhotos || touchStartXRef.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    touchStartYRef.current = null;

    if (Math.abs(deltaX) >= 40) {
      isSwipingRef.current = true;
      if (deltaX > 0) {
        handlePrev(e, 'swipe');
      } else {
        handleNext(e, 'swipe');
      }
      setTimeout(() => {
        isSwipingRef.current = false;
      }, 200);
    } else {
      setTimeout(() => {
        isSwipingRef.current = false;
      }, 50);
    }
  };

  const handleMouseDown = (e) => {
    if (e.button !== 0 || !hasMultiplePhotos) return;
    isMouseDownRef.current = true;
    mouseStartXRef.current = e.clientX;
    mouseStartYRef.current = e.clientY;
    lastClientXRef.current = e.clientX;
    didMouseDragRef.current = false;
  };

  const handleMouseMove = (e) => {
    if (!isMouseDownRef.current || mouseStartXRef.current === null || !hasMultiplePhotos) return;
    lastClientXRef.current = e.clientX;
    const deltaX = e.clientX - mouseStartXRef.current;
    const deltaY = e.clientY - mouseStartYRef.current;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (absX > 10 && absX > absY) {
      isSwipingRef.current = true;
      didMouseDragRef.current = true;
    }
  };

  const handleMouseUp = (e) => {
    if (!isMouseDownRef.current) return;
    isMouseDownRef.current = false;

    if (!hasMultiplePhotos || mouseStartXRef.current === null) {
      mouseStartXRef.current = null;
      mouseStartYRef.current = null;
      lastClientXRef.current = null;
      return;
    }

    const endX = typeof e?.clientX === 'number' && e.clientX !== 0
      ? e.clientX
      : (lastClientXRef.current ?? mouseStartXRef.current);
    const deltaX = endX - mouseStartXRef.current;
    mouseStartXRef.current = null;
    mouseStartYRef.current = null;
    lastClientXRef.current = null;

    if (Math.abs(deltaX) >= 35) {
      isSwipingRef.current = true;
      didMouseDragRef.current = true;
      if (deltaX > 0) {
        handlePrev(e, 'swipe');
      } else {
        handleNext(e, 'swipe');
      }
      setTimeout(() => {
        isSwipingRef.current = false;
        didMouseDragRef.current = false;
      }, 150);
    } else {
      setTimeout(() => {
        isSwipingRef.current = false;
        didMouseDragRef.current = false;
      }, 50);
    }
  };

  const handleMouseLeave = () => {
    if (isMouseDownRef.current) {
      isMouseDownRef.current = false;
      mouseStartXRef.current = null;
      mouseStartYRef.current = null;
      setTimeout(() => {
        isSwipingRef.current = false;
        didMouseDragRef.current = false;
      }, 50);
    }
  };

  const handleMainPhotoClick = () => {
    if (isSwipingRef.current || didMouseDragRef.current) {
      isSwipingRef.current = false;
      didMouseDragRef.current = false;
      return;
    }
    if (activePhoto) {
      setIsLightboxOpen(true);
    }
  };

  const mobileContainerRef = useRef(null);
  const thumbnailRefs = useRef([]);

  useEffect(() => {
    const container = mobileContainerRef.current;
    const targetThumb = thumbnailRefs.current[selectedImage];
    if (container && targetThumb) {
      const targetLeft =
        targetThumb.offsetLeft -
        (container.clientWidth - targetThumb.clientWidth) / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }
  }, [selectedImage]);

  const handleThumbnailClick = (index, e) => {
    e?.preventDefault();
    if (selectedImage === index) {
      setIsLightboxOpen(true);
      return;
    }
    const dir = index > selectedImage ? 1 : -1;
    navigateTo(index, dir, 'thumbnail');
  };

  return (
    <>
      <div className="flex h-full flex-col gap-2.5 sm:gap-4">
        {/* Imagen principal con swipe táctil, arrastre con ratón en desktop y clic directo para abrir pantalla completa */}
        <div
          ref={mainImageRef}
          role="button"
          tabIndex={0}
          onClick={handleMainPhotoClick}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && activePhoto) {
              e.preventDefault();
              setIsLightboxOpen(true);
            }
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className={`group relative cursor-pointer overflow-hidden rounded-xl sm:rounded-2xl lg:rounded-[2rem] border border-slate-200/80 dark:border-dm-800 bg-white dark:bg-dm-950 shadow-md select-none scroll-mt-24 touch-pan-y aspect-[4/3] w-full ${
            hasMultiplePhotos ? 'md:cursor-grab md:active:cursor-grabbing' : ''
          }`}
          style={{ touchAction: 'pan-y' }}
        >
          <AnimatePresence initial={false} custom={slideDirection}>
            <motion.img
              key={activePhoto}
              custom={slideDirection}
              initial={{ opacity: 0.88, x: slideDirection > 0 ? 32 : slideDirection < 0 ? -32 : 0 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, position: 'absolute', inset: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              src={activePhoto}
              alt={`${marca} ${modelo}`}
              className="aspect-[4/3] w-full h-full object-cover transition-transform duration-500 ease-out md:group-hover:scale-105"
            />
          </AnimatePresence>

          {/* Badge contador de fotos */}
          {hasMultiplePhotos && (
            <div className="absolute right-2.5 top-2.5 sm:right-3 sm:top-3 inline-flex items-center gap-1 rounded-full bg-black/40 backdrop-blur-md border border-white/15 px-2 py-0.5 text-[11px] font-medium text-white/90 shadow-sm pointer-events-none z-10">
              <ImageIcon className="h-3 w-3" />
              {selectedImage + 1}/{effectiveTotalPhotos}
            </div>
          )}

          {/* Flechas de navegación */}
          {hasMultiplePhotos && (
            <>
              <button
                type="button"
                onClick={(e) => handlePrev(e, 'arrow')}
                aria-label="Foto anterior"
                className="gallery-control left-1.5 sm:left-2.5 !z-20 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 pointer-events-none" />
              </button>
              <button
                type="button"
                onClick={(e) => handleNext(e, 'arrow')}
                aria-label="Foto siguiente"
                className="gallery-control right-1.5 sm:right-2.5 !z-20 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 pointer-events-none" />
              </button>
            </>
          )}
        </div>

        {/* Una única tira de miniaturas, siempre debajo de la imagen principal. */}
        {hasMultiplePhotos && (
          <div>
            <div
              ref={mobileContainerRef}
              role="region"
              aria-label="Miniaturas de fotos"
              className={
                isScrollable
                  ? 'relative flex gap-1.5 sm:gap-3 overflow-x-auto scroll-smooth py-0.5 no-scrollbar touch-pan-x'
                  : `grid gap-1.5 sm:gap-3 ${
                      effectiveTotalPhotos === 2
                        ? 'grid-cols-2'
                        : effectiveTotalPhotos === 3
                        ? 'grid-cols-3'
                        : 'grid-cols-4'
                    }`
              }
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {displayPhotos.map((photo, index) => {
                const isSelected = selectedImage === index;

                return (
                  <button
                    key={`${carId}-detail-photo-${index}`}
                    ref={(el) => (thumbnailRefs.current[index] = el)}
                    type="button"
                    onClick={(e) => handleThumbnailClick(index, e)}
                    aria-label={`Ver foto ${index + 1} de ${effectiveTotalPhotos}`}
                    className={`group/thumb relative overflow-hidden rounded-lg sm:rounded-xl border bg-white dark:bg-dm-950 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${
                      isScrollable
                        ? 'shrink-0 w-[calc((100%-1.125rem)/4)] sm:w-[calc((100%-2.25rem)/4)]'
                        : 'w-full'
                    } ${
                      isSelected
                        ? 'border-accent-500 ring-2 sm:ring-4 ring-accent-500/20 dark:border-accent-400 opacity-100'
                        : 'border-slate-200 dark:border-dm-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={photo}
                      alt={`${marca} ${modelo} foto ${index + 1}`}
                      className="aspect-[4/3] w-full object-cover transition duration-300 group-hover/thumb:scale-105"
                      loading="lazy"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Lightbox / Visor de pantalla completa (carga diferida bajo demanda) */}
      {isLightboxOpen && (
        <Suspense fallback={null}>
          <CarLightbox
            isOpen={isLightboxOpen}
            onClose={() => setIsLightboxOpen(false)}
            photos={displayPhotos}
            currentIndex={selectedImage}
            onNavigate={(nextIndex) => setSelectedImage(nextIndex)}
            autoTitle={`${marca} ${modelo}`}
            totalCount={displayPhotos.length}
            carId={carId}
          />
        </Suspense>
      )}
    </>
  );
});

export default CarDetailGallery;
