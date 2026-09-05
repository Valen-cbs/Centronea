import { ChevronLeft, ChevronRight, Gauge, ImageIcon, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { fetchAutoPhotosById } from '../hooks/useAutos.js';
import MileageDisplay from './MileageDisplay.jsx';
import PriceDisplay from './PriceDisplay.jsx';
import { DEFAULT_CAR_IMAGE_URL as FALLBACK_PHOTO } from '../lib/storage.js';

export default function CarCard({ auto }) {
  const listedPhotos = useMemo(
    () => (auto.fotos?.length ? auto.fotos : [FALLBACK_PHOTO]),
    [auto.fotos],
  );
  const listedPhotoCount = Math.max(
    Number(auto.fotos_total) || listedPhotos.length,
    listedPhotos.length,
  );
  const detailPath = `/auto/${auto.id}`;
  const swipeStartXRef = useRef(null);
  const [photos, setPhotos] = useState(listedPhotos);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false);
  const [galleryError, setGalleryError] = useState('');
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);

  useEffect(() => {
    setPhotos(listedPhotos);
    setActiveIndex(0);
    setCurrentImageIndex(0);
    setIsModalOpen(false);
    setIsLoadingPhotos(false);
    setGalleryError('');
  }, [auto.id, listedPhotos]);

  const hasMultiplePhotos = listedPhotoCount > 1;
  const activePhoto = photos[activeIndex] ?? photos[0] ?? FALLBACK_PHOTO;
  const currentPhoto = photos[currentImageIndex] ?? photos[0] ?? FALLBACK_PHOTO;

  const ensureGalleryPhotos = useCallback(async () => {
    if (!hasMultiplePhotos || photos.length > 1 || isLoadingPhotos) {
      return photos;
    }
    setIsLoadingPhotos(true);
    setGalleryError('');
    try {
      const loadedPhotos = await fetchAutoPhotosById(auto.id);
      const nextPhotos = loadedPhotos.length ? loadedPhotos : photos;
      setPhotos(nextPhotos);
      return nextPhotos;
    } catch {
      setGalleryError('No se pudieron cargar las fotos.');
      return photos;
    } finally {
      setIsLoadingPhotos(false);
    }
  }, [auto.id, hasMultiplePhotos, isLoadingPhotos, photos]);

  useEffect(() => {
    if (!isModalOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsModalOpen(false);
      }
      if (event.key === 'ArrowLeft' && photos.length > 1) {
        setCurrentImageIndex((prev) => {
          const nextIndex = prev === 0 ? photos.length - 1 : prev - 1;
          setActiveIndex(nextIndex);
          return nextIndex;
        });
      }
      if (event.key === 'ArrowRight' && photos.length > 1) {
        setCurrentImageIndex((prev) => {
          const nextIndex = prev === photos.length - 1 ? 0 : prev + 1;
          setActiveIndex(nextIndex);
          return nextIndex;
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen, photos.length]);

  const openModal = async (initialIndex = activeIndex) => {
    setCurrentImageIndex(initialIndex);
    setIsModalOpen(true);
    await ensureGalleryPhotos();
  };

  const closeModal = () => setIsModalOpen(false);

  const goToPrevious = async (event) => {
    event.stopPropagation();
    const availablePhotos = await ensureGalleryPhotos();
    setActiveIndex((prev) => (prev === 0 ? availablePhotos.length - 1 : prev - 1));
  };

  const goToNext = async (event) => {
    event.stopPropagation();
    const availablePhotos = await ensureGalleryPhotos();
    setActiveIndex((prev) => (prev === availablePhotos.length - 1 ? 0 : prev + 1));
  };

  const goToPreviousInModal = () => {
    setCurrentImageIndex((prev) => {
      const nextIndex = prev === 0 ? photos.length - 1 : prev - 1;
      setActiveIndex(nextIndex);
      return nextIndex;
    });
  };

  const goToNextInModal = () => {
    setCurrentImageIndex((prev) => {
      const nextIndex = prev === photos.length - 1 ? 0 : prev + 1;
      setActiveIndex(nextIndex);
      return nextIndex;
    });
  };

  const selectImage = (index) => {
    setCurrentImageIndex(index);
    setActiveIndex(index);
  };

  const handleTouchStart = (event) => {
    if (!hasMultiplePhotos) return;
    swipeStartXRef.current = event.touches[0].clientX;
  };

  const handleTouchEnd = async (event) => {
    if (!hasMultiplePhotos || swipeStartXRef.current === null) return;
    const swipeEndX = event.changedTouches[0].clientX;
    const swipeDistance = swipeEndX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (Math.abs(swipeDistance) < 40) return;
    const availablePhotos = await ensureGalleryPhotos();
    if (swipeDistance > 0) {
      setActiveIndex((prev) => (prev === 0 ? availablePhotos.length - 1 : prev - 1));
    } else {
      setActiveIndex((prev) => (prev === availablePhotos.length - 1 ? 0 : prev + 1));
    }
  };

  return (
    <>
      <article className="glass-panel group relative flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-panel dark:hover:border-accent-500/30">
        
        {/* Photo Container */}
        <div
          className="relative overflow-hidden bg-slate-100 dark:bg-dm-800"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <button
            type="button"
            onClick={() => openModal(activeIndex)}
            aria-label={`Abrir galeria de ${auto.marca} ${auto.modelo}`}
            className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2"
          >
            <img
              src={activePhoto}
              alt={`${auto.marca} ${auto.modelo}`}
              className="h-56 sm:h-60 w-full object-cover transition duration-500 group-hover:scale-105"
              loading="lazy"
              decoding="async"
            />
            {/* Estado badge */}
            <div className="absolute left-3 top-3 rounded-full bg-white/90 dark:bg-dm-950/90 px-3 py-1 text-xs font-semibold text-slate-900 dark:text-white shadow backdrop-blur">
              {auto.estado}
            </div>
            {/* Counter badge */}
            <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-2.5 py-1 text-xs font-semibold text-white shadow-lg backdrop-blur">
              <ImageIcon className="h-3.5 w-3.5" />
              {activeIndex + 1}/{listedPhotoCount}
            </div>
          </button>

          {hasMultiplePhotos && (
            <>
              <button
                type="button"
                onClick={goToPrevious}
                aria-label="Ver foto anterior"
                className="gallery-control left-2 sm:left-3 md:pointer-events-none md:opacity-0 md:group-hover:pointer-events-auto md:group-hover:opacity-90 md:focus:pointer-events-auto md:focus:opacity-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={goToNext}
                aria-label="Ver foto siguiente"
                className="gallery-control right-2 sm:right-3 md:pointer-events-none md:opacity-0 md:group-hover:pointer-events-auto md:group-hover:opacity-90 md:focus:pointer-events-auto md:focus:opacity-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col gap-4 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-slate-400 dark:text-dm-400">
                {auto.marca}
              </p>
              <Link
                to={detailPath}
                className="mt-1 inline-flex text-xl sm:text-2xl font-bold text-slate-900 dark:text-white transition hover:text-accent-600 dark:hover:text-accent-400"
              >
                {auto.modelo}
              </Link>
            </div>
            <div className="rounded-2xl bg-slate-100 dark:bg-dm-800 border border-slate-200/80 dark:border-dm-700 px-3 py-1.5 text-center flex-shrink-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-dm-400">Año</p>
              <p className="text-base font-bold text-slate-900 dark:text-white">{auto.anio}</p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800/60 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-dm-300 w-fit">
            <Gauge className="h-3.5 w-3.5 text-slate-500 dark:text-dm-400" />
            <MileageDisplay value={auto.kilometros} />
          </div>

          <div className="space-y-1">
            <p className={`text-sm leading-6 text-slate-600 dark:text-dm-300 transition-all ${isDescriptionExpanded ? '' : 'line-clamp-2'}`}>
              {auto.descripcion?.trim() || 'Sin descripción detallada.'}
            </p>
            {auto.descripcion?.trim().length > 90 && (
              <button
                type="button"
                onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
                className="text-xs font-semibold text-accent-600 dark:text-accent-400 hover:underline focus:outline-none"
              >
                {isDescriptionExpanded ? 'Ver menos' : 'Leer más...'}
              </button>
            )}
          </div>

          <div className="mt-auto border-t border-slate-100 dark:border-dm-800 pt-4">
            <div className="flex flex-col gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-dm-500">
                  Precio
                </p>
                <PriceDisplay
                  precioUSD={auto.precio}
                  precioARS={auto.precio_ars}
                  primaryClassName="text-xl font-extrabold text-accent-600 dark:text-accent-400"
                  secondaryClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                />
              </div>

              <Link to={detailPath} className="btn-secondary w-full text-center text-sm py-2.5">
                Ver detalle
              </Link>
            </div>
          </div>
        </div>
      </article>

      {/* MODAL LIGHTBOX */}
      {isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex flex-col items-center bg-slate-950/95 px-4 py-5 backdrop-blur-sm sm:px-6"
            role="dialog"
            aria-modal="true"
            aria-label={`Galeria de ${auto.marca} ${auto.modelo}`}
            onClick={closeModal}
          >
            <div className="relative z-20 flex w-full max-w-6xl items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur">
                <ImageIcon className="h-4 w-4" />
                {currentImageIndex + 1}/{listedPhotoCount}
              </div>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar galeria"
                className="rounded-full border border-white/10 bg-white/10 p-2.5 text-white shadow-lg backdrop-blur transition hover:bg-white/20 focus:outline-none"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center py-4"
              onClick={(e) => e.stopPropagation()}
            >
              {hasMultiplePhotos && (
                <button
                  type="button"
                  onClick={goToPreviousInModal}
                  aria-label="Imagen anterior"
                  className="absolute left-2 sm:left-4 z-10 rounded-full border border-white/10 bg-white/10 p-3 text-white shadow-lg backdrop-blur transition hover:bg-white/20"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
              )}

              <img
                src={currentPhoto}
                alt={`${auto.marca} ${auto.modelo}`}
                className="max-h-[calc(100vh-14rem)] w-full max-w-[min(92vw,1100px)] select-none rounded-2xl object-contain shadow-2xl"
              />

              {hasMultiplePhotos && (
                <button
                  type="button"
                  onClick={goToNextInModal}
                  aria-label="Imagen siguiente"
                  className="absolute right-2 sm:right-4 z-10 rounded-full border border-white/10 bg-white/10 p-3 text-white shadow-lg backdrop-blur transition hover:bg-white/20"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              )}
            </div>

            {hasMultiplePhotos && (
              <div
                className="relative z-20 flex w-full max-w-4xl gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-white/10 p-2 shadow-2xl backdrop-blur"
                onClick={(e) => e.stopPropagation()}
              >
                {photos.map((photo, index) => (
                  <button
                    key={`${auto.id}-modal-photo-${index}`}
                    type="button"
                    onClick={() => selectImage(index)}
                    className={`h-14 w-20 shrink-0 overflow-hidden rounded-xl border transition ${
                      currentImageIndex === index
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
        )}
    </>
  );
}
