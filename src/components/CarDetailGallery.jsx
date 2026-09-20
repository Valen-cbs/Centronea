import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import CarLightbox from './CarLightbox.jsx';
import { trackCarPhotoNavigation } from '../lib/analytics.js';

export default function CarDetailGallery({
  photos = [],
  marca = '',
  modelo = '',
  carId = '',
  primaryPhoto = '',
}) {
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

  // Desplaza la vista suavemente hacia la foto principal (ideal para móviles)
  const scrollToMainPhoto = () => {
    if (!mainImageRef.current) return;
    const rect = mainImageRef.current.getBoundingClientRect();
    const navOffset = 90;
    const targetY = window.scrollY + rect.top - navOffset;

    window.scrollTo({
      top: Math.max(0, targetY),
      behavior: 'smooth',
    });
  };

  const navigateTo = (index, direction, method = 'arrow') => {
    if (index < 0 || index >= displayPhotos.length || index === selectedImage) return;
    setSlideDirection(direction);
    setSelectedImage(index);
    trackCarPhotoNavigation({
      carId,
      carTitle: `${marca} ${modelo}`.trim(),
      photoIndex: index + 1,
      totalPhotos: displayPhotos.length,
      method,
    });
  };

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

  const handleThumbnailClick = (index, e) => {
    e?.preventDefault();
    if (selectedImage === index) {
      setIsLightboxOpen(true);
      return;
    }
    const dir = index > selectedImage ? 1 : -1;
    navigateTo(index, dir, 'thumbnail');
    scrollToMainPhoto();
  };

  const handleDirectZoom = (index, e) => {
    e?.stopPropagation();
    setSelectedImage(index);
    trackCarPhotoNavigation({
      carId,
      carTitle: `${marca} ${modelo}`.trim(),
      photoIndex: index + 1,
      totalPhotos: displayPhotos.length,
      method: 'thumbnail',
    });
    setIsLightboxOpen(true);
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

  return (
    <>
      <div className="space-y-4">
        {/* Imagen principal con swipe táctil y click para abrir pantalla completa */}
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
          className="group relative cursor-zoom-in overflow-hidden rounded-[2rem] border border-slate-200/80 dark:border-dm-800 bg-white dark:bg-dm-950 shadow-md select-none scroll-mt-24 touch-pan-y"
          style={{ touchAction: 'pan-y' }}
          title="Deslizá o hacé clic para ver en pantalla completa"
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

          {/* Flechas de navegación en la foto principal */}
          {hasMultiplePhotos && (
            <>
              <button
                type="button"
                onClick={(e) => handlePrev(e, 'arrow')}
                aria-label="Foto anterior"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-20 rounded-full bg-slate-950/80 p-2 text-white transition-all hover:bg-slate-950/90 active:scale-95 md:opacity-0 md:group-hover:opacity-100"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => handleNext(e, 'arrow')}
                aria-label="Foto siguiente"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-20 rounded-full bg-slate-950/80 p-2 text-white transition-all hover:bg-slate-950/90 active:scale-95 md:opacity-0 md:group-hover:opacity-100"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          {/* Badge flotante de zoom en la foto principal */}
          {activePhoto && (
            <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-3 py-1.5 text-xs font-semibold text-white shadow-lg transition-all group-hover:bg-slate-950/95 group-hover:scale-105 pointer-events-none">
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Ver en pantalla completa</span>
            </div>
          )}
        </div>

        {/* Miniaturas de fotos */}
        {displayPhotos.length > 1 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {displayPhotos.map((photo, index) => {
              const isSelected = index === selectedImage;
              return (
                <div
                  key={`${carId}-detail-photo-${index}`}
                  className="relative group/thumb"
                >
                  <button
                    type="button"
                    onClick={(e) => handleThumbnailClick(index, e)}
                    className={`w-full overflow-hidden rounded-2xl border bg-white dark:bg-dm-950 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
                      isSelected
                        ? 'border-accent-500 ring-4 ring-accent-500/20 dark:border-accent-400'
                        : 'border-slate-200 dark:border-dm-800 opacity-70 hover:opacity-100'
                    }`}
                    title={
                      isSelected
                        ? 'Toca de nuevo para pantalla completa'
                        : 'Ver esta foto arriba'
                    }
                  >
                    <img
                      src={photo}
                      alt={`${marca} ${modelo} foto ${index + 1}`}
                      className="aspect-[4/3] w-full object-cover"
                      loading="lazy"
                    />
                  </button>

                  {/* Botón de acceso directo a pantalla completa en la miniatura */}
                  <button
                    type="button"
                    onClick={(e) => handleDirectZoom(index, e)}
                    aria-label={`Ampliar foto ${index + 1}`}
                    className="absolute top-2 right-2 p-1.5 rounded-xl bg-slate-950/80 text-white opacity-80 sm:opacity-0 sm:group-hover/thumb:opacity-100 transition-opacity hover:bg-slate-950/95 shadow-md"
                    title="Ampliar a pantalla completa"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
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
}
