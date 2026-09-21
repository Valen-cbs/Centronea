import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import CarLightbox from './CarLightbox.jsx';
import { trackCarPhotoNavigation } from '../lib/analytics.js';

const CarDetailGallery = forwardRef(function CarDetailGallery(
  {
    photos = [],
    marca = '',
    modelo = '',
    carId = '',
    primaryPhoto = '',
    hideThumbnailsOnDesktop = false,
    onIndexChange,
  },
  ref,
) {
  const [selectedImage, setSelectedImage] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [slideDirection, setSlideDirection] = useState(0);
  const mainImageRef = useRef(null);

  const touchStartXRef = useRef(null);
  const touchStartYRef = useRef(null);
  const isSwipingRef = useRef(false);

  useEffect(() => {
    setSelectedImage(0);
  }, [carId]);

  const displayPhotos = photos.length > 0 ? photos : [primaryPhoto].filter(Boolean);
  const activePhoto = displayPhotos[selectedImage] || primaryPhoto || '';
  const hasMultiplePhotos = displayPhotos.length > 1;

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

  const navigateTo = (index, direction, method = 'arrow') => {
    if (index < 0 || index >= displayPhotos.length || index === selectedImage) return;
    setSlideDirection(direction);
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

  const handleMainPhotoClick = () => {
    if (isSwipingRef.current) {
      isSwipingRef.current = false;
      return;
    }
    if (activePhoto) {
      setIsLightboxOpen(true);
    }
  };

  const MAX_THUMBNAILS = 4;
  const showMoreOverlay = displayPhotos.length > MAX_THUMBNAILS;
  const visibleThumbnails = showMoreOverlay
    ? displayPhotos.slice(0, MAX_THUMBNAILS)
    : displayPhotos;
  const remainingCount = displayPhotos.length - (MAX_THUMBNAILS - 1);

  const handleThumbnailClick = (index, e) => {
    e?.preventDefault();
    const isLastWithMore = showMoreOverlay && index === MAX_THUMBNAILS - 1;

    if (isLastWithMore) {
      if (selectedImage < index) {
        setSelectedImage(index);
        onIndexChange?.(index);
      }
      setIsLightboxOpen(true);
      return;
    }

    if (selectedImage === index) {
      setIsLightboxOpen(true);
      return;
    }

    const dir = index > selectedImage ? 1 : -1;
    navigateTo(index, dir, 'thumbnail');
  };

  return (
    <>
      <div className="space-y-4">
        {/* Imagen principal con swipe táctil y clic directo para abrir pantalla completa */}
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
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="group relative cursor-pointer overflow-hidden rounded-[2rem] border border-slate-200/80 dark:border-dm-800 bg-white dark:bg-dm-950 shadow-md select-none scroll-mt-24 touch-pan-y"
          style={{ touchAction: 'pan-y' }}
        >
          <AnimatePresence initial={false} custom={slideDirection}>
            <motion.img
              key={activePhoto}
              custom={slideDirection}
              initial={{ opacity: 0.9, x: slideDirection > 0 ? 24 : slideDirection < 0 ? -24 : 0 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, position: 'absolute', inset: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              src={activePhoto}
              alt={`${marca} ${modelo}`}
              className="aspect-[4/3] w-full object-cover transition-transform duration-500 ease-out md:group-hover:scale-105"
            />
          </AnimatePresence>

          {/* Badge contador de fotos */}
          {hasMultiplePhotos && (
            <div className="absolute right-2.5 top-2.5 sm:right-3 sm:top-3 inline-flex items-center gap-1 rounded-full bg-black/40 backdrop-blur-md border border-white/15 px-2 py-0.5 text-[11px] font-medium text-white/90 shadow-sm pointer-events-none z-10">
              <ImageIcon className="h-3 w-3" />
              {selectedImage + 1}/{displayPhotos.length}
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

        {/* Miniaturas: ocultas en desktop si hideThumbnailsOnDesktop, visibles siempre en mobile */}
        {hasMultiplePhotos && (
          <div className={hideThumbnailsOnDesktop ? 'lg:hidden' : ''}>
            <div
              role="region"
              aria-label="Miniaturas de fotos"
              className={`grid gap-2 sm:gap-3 ${
                visibleThumbnails.length === 2
                  ? 'grid-cols-2'
                  : visibleThumbnails.length === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-4'
              }`}
            >
              {visibleThumbnails.map((photo, index) => {
                const isLastWithMore = showMoreOverlay && index === MAX_THUMBNAILS - 1;
                const isSelected = isLastWithMore ? selectedImage >= index : selectedImage === index;

                return (
                  <button
                    key={`${carId}-detail-photo-${index}`}
                    type="button"
                    onClick={(e) => handleThumbnailClick(index, e)}
                    aria-label={
                      isLastWithMore
                        ? `Ver las ${remainingCount} fotos restantes`
                        : `Ver foto ${index + 1} de ${displayPhotos.length}`
                    }
                    className={`group/thumb relative w-full overflow-hidden rounded-xl sm:rounded-2xl border bg-white dark:bg-dm-950 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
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
                    {isLastWithMore && (
                      <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center text-white backdrop-blur-[2px] transition group-hover/thumb:bg-slate-950/75 select-none pointer-events-none">
                        <span className="text-sm sm:text-base font-bold tracking-tight">+{remainingCount}</span>
                        <span className="text-[10px] sm:text-xs font-semibold text-slate-200">más</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Lightbox / Visor de pantalla completa */}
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
    </>
  );
});

export default CarDetailGallery;
