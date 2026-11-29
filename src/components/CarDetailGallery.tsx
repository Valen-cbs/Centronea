import { catalogPhotoUrl, photoDisplayUrl } from '../lib/photoDisplayUrl.js';
import type { PointerEvent, SyntheticEvent } from 'react';
import type { VehicleId } from '../types/catalog.js';
import type { PhotoNavigationMethod } from '../lib/analytics.js';
import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import { ChevronLeft, ChevronRight, ImageIcon } from 'lucide-react';
import { motion, useMotionValue, animate } from 'framer-motion';
import { trackCarPhotoNavigation } from '../lib/analytics.js';
import LazyCarLightbox from './LazyCarLightbox.jsx';
import { loadCarLightbox, warmCarLightbox } from '../lib/loadCarLightbox.js';
import { getPhotoSrcSet } from '../../shared/photoVariants.js';

export interface CarGalleryHandle { navigateTo(index: number): void; openLightbox(): void; getSelectedIndex(): number }
interface CarGalleryProps {
  photos?: string[];
  totalPhotos?: number | null;
  marca?: string;
  modelo?: string;
  carId?: VehicleId;
  primaryPhoto?: string;
  onIndexChange?: (index: number) => void;
}
type GalleryPointer = { id: number; x: number; y: number; axis: 'x' | 'y' | null };

const CarDetailGallery = forwardRef<CarGalleryHandle, CarGalleryProps>(function CarDetailGallery(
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
  const [selection, setSelection] = useState({ carId, index: 0, photo: '' });
  const dragX = useMotionValue(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const mainImageRef = useRef<HTMLDivElement>(null);

  const pointerRef = useRef<GalleryPointer | null>(null);
  const didDragRef = useRef(false);

  const displayPhotos = photos.length > 0 ? photos : [primaryPhoto].filter(Boolean);
  const matchingIndex = selection.photo ? displayPhotos.indexOf(selection.photo) : -1;
  const selectedImage = selection.carId !== carId ? 0 : matchingIndex >= 0
    ? matchingIndex : Math.min(selection.index, Math.max(0, displayPhotos.length - 1));
  const activePhoto = displayPhotos[selectedImage] || primaryPhoto || '';
  useEffect(() => {
    setSelection(current => current.carId === carId && current.index === selectedImage && current.photo === activePhoto
      ? current : { carId, index: selectedImage, photo: activePhoto });
  }, [carId, selectedImage, activePhoto]);
  const effectiveTotalPhotos = (typeof totalPhotos === 'number' && totalPhotos > 0)
    ? totalPhotos
    : displayPhotos.length;
  const hasMultiplePhotos = effectiveTotalPhotos > 1;

  // Precarga silenciosa en tiempo ocioso del visor Lightbox para apertura instantánea (0ms)
  useEffect(() => {
    const preload = () => { void loadCarLightbox().catch(() => {}); };
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(preload);
      return () => window.cancelIdleCallback(handle);
    }
    const handle = window.setTimeout(preload, 400);
    return () => window.clearTimeout(handle);
  }, []);

  useEffect(() => {
    if (displayPhotos.length < 2) return;
    const timer = window.setTimeout(() => warmCarLightbox(displayPhotos), 300);
    return () => window.clearTimeout(timer);
  // La lista puede reconstruirse al renderizar con los mismos elementos.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(displayPhotos)]);

  /** @param {number} index @param {number} _direction @param {'arrow'|'keyboard'|'swipe'|'thumbnail'} method */
  const navigateTo = (index: number, _direction = 0, method: PhotoNavigationMethod = 'arrow') => {
    if (index < 0 || index >= displayPhotos.length || index === selectedImage) return;
    dragX.stop();
    dragX.set(0);
    setSelection({ carId, index, photo: displayPhotos[index] });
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

  /** @param {import('react').SyntheticEvent} e @param {'arrow'|'keyboard'|'swipe'|'thumbnail'} method */
  const handlePrev = (e: SyntheticEvent, method: PhotoNavigationMethod = 'arrow') => {
    e?.stopPropagation();
    e?.preventDefault();
    const prevIndex = selectedImage === 0 ? displayPhotos.length - 1 : selectedImage - 1;
    navigateTo(prevIndex, -1, method);
  };

  /** @param {import('react').SyntheticEvent} e @param {'arrow'|'keyboard'|'swipe'|'thumbnail'} method */
  const handleNext = (e: SyntheticEvent, method: PhotoNavigationMethod = 'arrow') => {
    e?.stopPropagation();
    e?.preventDefault();
    const nextIndex = selectedImage === displayPhotos.length - 1 ? 0 : selectedImage + 1;
    navigateTo(nextIndex, 1, method);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.isPrimary === false || (event.target instanceof Element && event.target.closest('button'))) return;
    warmCarLightbox(displayPhotos);
    dragX.stop();
    didDragRef.current = false;
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.id !== event.pointerId || !hasMultiplePhotos) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
      pointer.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      didDragRef.current = true;
    }
    if (pointer.axis === 'x') dragX.set(dx);
  };

  const handlePointerEnd = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    const pointer = pointerRef.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    pointerRef.current = null;
    const dx = event.clientX - pointer.x;
    if (!cancelled && pointer.axis === 'x' && Math.abs(dx) >= 35) {
      if (dx > 0) handlePrev(event, 'swipe');
      else handleNext(event, 'swipe');
    } else animate(dragX, 0, { duration: 0.16 });
  };

  const handleMainPhotoClick = () => {
    if (didDragRef.current) { didDragRef.current = false; return; }
    if (activePhoto) setIsLightboxOpen(true);
  };

  const mobileContainerRef = useRef<HTMLDivElement>(null);
  const thumbnailRefs = useRef<(HTMLButtonElement | null)[]>([]);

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

  const handleThumbnailClick = (index: number, e: SyntheticEvent) => {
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
      <div className="flex min-w-0 flex-col gap-2.5 sm:gap-4">
        {/* Imagen principal con swipe táctil, arrastre con ratón en desktop y clic directo para abrir pantalla completa */}
        <div
          ref={mainImageRef}
          role="button"
          tabIndex={0}
          onClick={handleMainPhotoClick}
          onPointerEnter={() => warmCarLightbox(displayPhotos)}
          onFocus={() => warmCarLightbox(displayPhotos)}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && activePhoto) {
              e.preventDefault();
              setIsLightboxOpen(true);
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={(event) => handlePointerEnd(event, true)}
          onLostPointerCapture={(event) => handlePointerEnd(event, true)}
          className={`group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-200/80 dark:border-dm-800 car-detail-photo bg-slate-100 dark:bg-dm-950 select-none scroll-mt-24 touch-pan-y w-full ${
            hasMultiplePhotos ? 'md:cursor-grab md:active:cursor-grabbing' : ''
          }`}
          style={{ touchAction: 'pan-y' }}
        >
          <motion.div style={{ x: dragX }} className="absolute inset-0">
            {(displayPhotos.length > 1 ? [0, -1, 1] : [0]).map((offset) => {
              const source = photoDisplayUrl(displayPhotos[(selectedImage + offset + displayPhotos.length) % displayPhotos.length] || activePhoto);
              return (
                <div key={offset} className="absolute inset-0" aria-hidden={offset !== 0}
                  style={{ left: `${offset * 100}%`, right: `${-offset * 100}%` }}>
                  <img
                    src={source}
                    srcSet={getPhotoSrcSet(source)}
                    sizes="(min-width: 1220px) 583px, (min-width: 1024px) calc(52vw - 52px), (min-width: 640px) calc(100vw - 48px), (min-width: 475px) calc(100vw - 24px), calc(100vw - 20px)"
                    fetchPriority={offset === 0 ? 'high' : 'low'}
                    alt={offset === 0 ? `${marca} ${modelo}` : ''}
                    draggable={false}
                    className="w-full h-full object-contain select-none"
                    decoding="async"
                  />
                </div>
              );
            })}
          </motion.div>

          {/* Badge contador de fotos */}
          {hasMultiplePhotos && (
            <div className="absolute right-2.5 top-2.5 sm:right-3 sm:top-3 inline-flex items-center gap-1 rounded-full bg-black/25 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md [text-shadow:0_1px_2px_#0008] pointer-events-none z-10">
              <ImageIcon aria-hidden="true" className="size-2.5" />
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
                className="car-detail-arrow left-0.5 sm:left-1.5 transition-opacity duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 cursor-pointer"
              >
                <ChevronLeft className="pointer-events-none relative size-3.5 drop-shadow-sm" />
              </button>
              <button
                type="button"
                onClick={(e) => handleNext(e, 'arrow')}
                aria-label="Foto siguiente"
                className="car-detail-arrow right-0.5 sm:right-1.5 transition-opacity duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 cursor-pointer"
              >
                <ChevronRight className="pointer-events-none relative size-3.5 drop-shadow-sm" />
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
              className="relative flex gap-2 overflow-x-auto overscroll-x-contain px-0.5 py-1 scroll-smooth no-scrollbar"
            >
              {displayPhotos.map((photo, index) => {
                const isSelected = selectedImage === index;

                return (
                  <button
                    key={`${carId}-detail-photo-${index}`}
                    ref={(el) => { thumbnailRefs.current[index] = el; }}
                    type="button"
                    onClick={(e) => handleThumbnailClick(index, e)}
                    aria-label={`Ver foto ${index + 1} de ${effectiveTotalPhotos}`}
                    aria-current={isSelected ? true : undefined}
                    className={`group/thumb relative overflow-hidden car-detail-thumbnail rounded-lg border bg-white dark:bg-dm-950 shadow-sm transition-opacity cursor-pointer ${
                      isSelected
                        ? 'border-accent-500 ring-2 ring-accent-500/20 dark:border-accent-400 opacity-100'
                        : 'border-slate-200 dark:border-dm-800 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={catalogPhotoUrl(photo)}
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
        <LazyCarLightbox
          isOpen={isLightboxOpen}
          onClose={() => setIsLightboxOpen(false)}
          photos={displayPhotos}
          currentIndex={selectedImage}
          onNavigate={(nextIndex) => {
            setSelection({ carId, index: nextIndex, photo: displayPhotos[nextIndex] });
            onIndexChange?.(nextIndex);
          }}
          autoTitle={`${marca} ${modelo}`}
          totalCount={effectiveTotalPhotos}
          carId={String(carId)}
        />
      )}
    </>
  );
});

export default CarDetailGallery;
