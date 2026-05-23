import { ChevronLeft, ChevronRight, Gauge, ImageIcon, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { fetchAutoPhotosById } from '../hooks/useAutos.js';
import MileageDisplay from './MileageDisplay.jsx';
import PriceDisplay from './PriceDisplay.jsx';

const FALLBACK_PHOTO =
  'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80';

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
    if (!isModalOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsModalOpen(false);
      }

      if (event.key === 'ArrowLeft' && photos.length > 1) {
        setCurrentImageIndex((previous) => {
          const nextIndex = previous === 0 ? photos.length - 1 : previous - 1;
          setActiveIndex(nextIndex);
          return nextIndex;
        });
      }

      if (event.key === 'ArrowRight' && photos.length > 1) {
        setCurrentImageIndex((previous) => {
          const nextIndex = previous === photos.length - 1 ? 0 : previous + 1;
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

  const selectImage = (index) => {
    setActiveIndex(index);
    setCurrentImageIndex(index);
  };

  const openModal = async (index = activeIndex) => {
    setCurrentImageIndex(index);
    setIsModalOpen(true);
    await ensureGalleryPhotos();
  };

  const closeModal = () => {
    swipeStartXRef.current = null;
    setIsModalOpen(false);
  };

  const goToPrevious = async () => {
    const availablePhotos = await ensureGalleryPhotos();

    if (availablePhotos.length <= 1) {
      return;
    }

    const currentIndex = Math.min(activeIndex, availablePhotos.length - 1);
    const nextIndex = currentIndex === 0 ? availablePhotos.length - 1 : currentIndex - 1;

    selectImage(nextIndex);
  };

  const goToNext = async () => {
    const availablePhotos = await ensureGalleryPhotos();

    if (availablePhotos.length <= 1) {
      return;
    }

    const currentIndex = Math.min(activeIndex, availablePhotos.length - 1);
    const nextIndex = currentIndex === availablePhotos.length - 1 ? 0 : currentIndex + 1;

    selectImage(nextIndex);
  };

  const goToPreviousInModal = async () => {
    const availablePhotos = await ensureGalleryPhotos();

    if (availablePhotos.length <= 1) {
      return;
    }

    const currentIndex = Math.min(currentImageIndex, availablePhotos.length - 1);
    const nextIndex = currentIndex === 0 ? availablePhotos.length - 1 : currentIndex - 1;

    selectImage(nextIndex);
  };

  const goToNextInModal = async () => {
    const availablePhotos = await ensureGalleryPhotos();

    if (availablePhotos.length <= 1) {
      return;
    }

    const currentIndex = Math.min(currentImageIndex, availablePhotos.length - 1);
    const nextIndex = currentIndex === availablePhotos.length - 1 ? 0 : currentIndex + 1;

    selectImage(nextIndex);
  };

  const handleModalTouchStart = (event) => {
    swipeStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleModalTouchEnd = (event) => {
    if (!hasMultiplePhotos || swipeStartXRef.current === null) {
      return;
    }

    const endX = event.changedTouches[0]?.clientX ?? swipeStartXRef.current;
    const deltaX = swipeStartXRef.current - endX;
    swipeStartXRef.current = null;

    if (Math.abs(deltaX) < 48) {
      return;
    }

    if (deltaX > 0) {
      goToNextInModal();
      return;
    }

    goToPreviousInModal();
  };

  return (
    <>
      <article className="glass-panel group flex h-full flex-col overflow-hidden shadow-md transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/10">
        <div className="relative overflow-hidden">
          <button
            type="button"
            onClick={() => openModal(activeIndex)}
            aria-label={`Abrir galeria de ${auto.marca} ${auto.modelo}`}
            aria-haspopup="dialog"
            className="block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-400 focus-visible:ring-offset-2"
          >
            <img
              src={activePhoto}
              alt={`${auto.marca} ${auto.modelo}`}
              className="h-60 w-full object-cover transition duration-500 group-hover:scale-105"
              loading="lazy"
              decoding="async"
            />
            <div className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-brand-900 shadow">
              {auto.estado}
            </div>
            <div className="absolute right-4 top-4 inline-flex items-center gap-2 rounded-full bg-slate-950/80 px-3 py-1 text-xs font-semibold text-white shadow-lg backdrop-blur">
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

        <div className="flex flex-1 flex-col gap-4 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">
                {auto.marca}
              </p>
              <Link
                to={detailPath}
                className="mt-1 inline-flex text-2xl font-semibold text-slate-900 transition hover:text-brand-700"
              >
                {auto.modelo}
              </Link>
            </div>
            <div className="rounded-2xl bg-brand-50 px-3 py-2 text-center ring-1 ring-brand-100">
              <p className="text-xs font-medium text-slate-500">Año</p>
              <p className="text-lg font-semibold text-brand-900">{auto.anio}</p>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
            <Gauge className="h-4 w-4 text-brand-600" />
            <MileageDisplay value={auto.kilometros} />
          </div>

          <div className="space-y-1.5">
            <p
              className={`text-sm leading-6 text-slate-600 transition-all ${
                isDescriptionExpanded ? '' : 'line-clamp-3'
              }`}
            >
              {auto.descripcion}
            </p>
            <button
              type="button"
              onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
              className="text-xs font-semibold text-brand-600 hover:text-brand-800 focus:outline-none focus:underline"
            >
              {isDescriptionExpanded ? 'Ocultar detalles' : 'Leer descripción completa...'}
            </button>
          </div>

          <div className="mt-auto border-t border-slate-100 pt-4">
            <div className="flex min-h-36 flex-col gap-4">
              <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Precio</p>
              <PriceDisplay precioUSD={auto.precio} precioARS={auto.precio_ars} />

              <Link to={detailPath} className="btn-secondary mt-auto w-full">
                Ver detalle
              </Link>
            </div>
          </div>
        </div>
      </article>

      {/* MODAL CON PORTAL PARA EVITAR CONFLICTOS DE Z-INDEX */}
      {isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex flex-col items-center bg-slate-950/95 px-4 py-5 backdrop-blur-sm sm:px-6"
            role="dialog"
            aria-modal="true"
            aria-label={`Galeria de ${auto.marca} ${auto.modelo}`}
            onClick={closeModal}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-slate-950 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-slate-950 to-transparent" />

            <div
              className="relative z-20 flex w-full max-w-6xl items-center justify-between gap-4"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur">
                <ImageIcon className="h-4 w-4" />
                {currentImageIndex + 1}/{listedPhotoCount}
              </div>

              <button
                type="button"
                onClick={closeModal}
                aria-label="Cerrar galeria"
                className="rounded-full border border-white/10 bg-white/10 p-3 text-white shadow-lg backdrop-blur transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              className="relative z-10 flex min-h-0 w-full flex-1 items-center justify-center py-4"
              onClick={(event) => event.stopPropagation()}
              onTouchStart={handleModalTouchStart}
              onTouchEnd={handleModalTouchEnd}
            >
              {hasMultiplePhotos && (
                <button
                  type="button"
                  onClick={goToPreviousInModal}
                  aria-label="Imagen anterior"
                  className="absolute left-0 z-10 rounded-full border border-white/10 bg-white/10 p-3 text-white shadow-lg backdrop-blur transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:left-4"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
              )}

              <img
                src={currentPhoto}
                alt={`${auto.marca} ${auto.modelo} - Foto ${currentImageIndex + 1}`}
                className="max-h-[calc(100vh-13rem)] w-full max-w-[min(92vw,1100px)] touch-pan-y select-none rounded-3xl object-contain shadow-2xl"
                draggable="false"
                decoding="async"
              />

              {(isLoadingPhotos || galleryError) && (
                <div className="absolute bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/10 bg-slate-950/70 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur">
                  {isLoadingPhotos ? 'Cargando fotos...' : galleryError}
                </div>
              )}

              {hasMultiplePhotos && (
                <button
                  type="button"
                  onClick={goToNextInModal}
                  aria-label="Imagen siguiente"
                  className="absolute right-0 z-10 rounded-full border border-white/10 bg-white/10 p-3 text-white shadow-lg backdrop-blur transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:right-4"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              )}
            </div>

            {hasMultiplePhotos && (
              <div
                className="relative z-20 flex w-full max-w-4xl gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-white/10 p-2 shadow-2xl backdrop-blur"
                onClick={(event) => event.stopPropagation()}
              >
                {photos.map((photo, index) => (
                  <button
                    key={`${auto.id}-modal-photo-${index}`}
                    type="button"
                    onClick={() => selectImage(index)}
                    aria-label={`Ver foto ${index + 1}`}
                    aria-current={currentImageIndex === index ? 'true' : undefined}
                    className={`h-16 w-24 shrink-0 overflow-hidden rounded-xl border transition hover:border-white/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70 ${
                      currentImageIndex === index
                        ? 'border-white ring-2 ring-white/40'
                        : 'border-white/10'
                    }`}
                  >
                    <img
                      src={photo}
                      alt={`${auto.marca} ${auto.modelo} - Foto ${index + 1}`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      decoding="async"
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
