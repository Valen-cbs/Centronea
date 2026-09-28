import { Gauge } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useState, memo } from 'react';
import { Link } from 'react-router-dom';
import { getCachedPhotos, fetchAndCachePhotos } from '../services/catalogService.js';

import MileageDisplay from './MileageDisplay.jsx';
import PriceDisplay from './PriceDisplay.jsx';
import CarCardSlider from './CarCardSlider.jsx';
import { useTiltSpotlight } from '../hooks/useTiltSpotlight.js';
import { trackCarPhotoNavigation } from '../lib/analytics.js';

const CarLightbox = lazy(() => import('./CarLightbox.jsx'));

const preloadCarDetail = (id) => {
  import('../pages/CarDetail.jsx');
  if (id) {
    fetchAndCachePhotos(id).catch(() => {});
  }
};

/**
 * Componente de tarjeta de vehículo.
 * Principio DIP & SRP: Depende de la abstracción normalizada de auto
 * y delega el slider y lightbox a componentes especializados.
 */
function CarCard({ auto, priority = false }) {
  const detailPath = `/auto/${auto.id}`;
  const [photos, setPhotos] = useState(auto.fotos);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hasOpenedGallery, setHasOpenedGallery] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const cardRef = useTiltSpotlight({ maxTilt: 3.5 });

  // Solo reiniciar estado cuando cambia de vehículo
  useEffect(() => {
    setActiveIndex(0);
    setCurrentImageIndex(0);
    setIsModalOpen(false);
  }, [auto.id]);

  // Actualizar fotos si llegan datos actualizados del catálogo o Neon
  useEffect(() => {
    if (Array.isArray(auto.fotos) && auto.fotos.length > 0) {
      setPhotos((prev) => (auto.fotos.length >= prev.length ? auto.fotos : prev));
    }
  }, [auto.fotos]);

  const hasMultiplePhotos = auto.fotos_total > 1;
  const activePhoto = photos[activeIndex] ?? auto.primaryPhoto;

  // Precarga bidireccional de fotos contiguas cuando el usuario interactúa o navega entre fotos
  useEffect(() => {
    if (photos.length <= 1) return;
    // Evitar saturar el ancho de banda descargando fotos secundarias de tarjetas inactivas en frío
    if (activeIndex === 0 && !priority) return;
    const nextIndex = activeIndex === photos.length - 1 ? 0 : activeIndex + 1;
    const prevIndex = activeIndex === 0 ? photos.length - 1 : activeIndex - 1;
    const targets = [photos[nextIndex], photos[prevIndex]].filter(Boolean);
    targets.forEach((url) => {
      const img = new Image();
      img.src = url;
    });
  }, [photos, activeIndex, priority]);

  // Prefetch silencioso: busca las fotos restantes y las guarda en cache.
  // Se llama al hacer hover o interactuar, antes de que el usuario clickee la flecha.
  // Con 3 fotos ya incluidas en el catálogo, solo se activa si hay más fotos que las recibidas.
  const prefetchPhotos = useCallback(() => {
    if (!hasMultiplePhotos || photos.length >= auto.fotos_total) return;
    // Si ya están en cache in-memory, aplicarlas directamente
    const cached = getCachedPhotos(auto.id);
    if (cached && cached.length > 0) {
      setPhotos(cached);
      return;
    }
    fetchAndCachePhotos(auto.id)
      .then((loaded) => { if (loaded && loaded.length > 0) setPhotos(loaded); })
      .catch(() => {});
  }, [auto.id, auto.fotos_total, hasMultiplePhotos, photos.length]);

  const ensureGalleryPhotos = useCallback(async () => {
    if (!hasMultiplePhotos || photos.length >= auto.fotos_total) return photos;
    // Revisar cache in-memory primero (0ms)
    const cached = getCachedPhotos(auto.id);
    if (cached && cached.length > 0) {
      setPhotos(cached);
      return cached;
    }
    try {
      const loaded = await fetchAndCachePhotos(auto.id);
      if (loaded && loaded.length > 0) {
        setPhotos(loaded);
        return loaded;
      }
      return photos;
    } catch {
      return photos;
    }
  }, [auto.id, auto.fotos_total, hasMultiplePhotos, photos]);

  const openModal = async (initialIndex = activeIndex) => {
    setHasOpenedGallery(true);
    setCurrentImageIndex(initialIndex);
    setIsModalOpen(true);
    if (photos.length < auto.fotos_total && hasMultiplePhotos) {
      const fullPhotos = await ensureGalleryPhotos();
      if (fullPhotos && fullPhotos.length > 0) {
        setPhotos(fullPhotos);
      }
    }
  };

  const closeModal = () => setIsModalOpen(false);

  const goToPrevious = (event, method = 'arrow') => {
    if (event?.stopPropagation) event.stopPropagation();
    if (photos.length < auto.fotos_total && hasMultiplePhotos) {
      ensureGalleryPhotos();
    }
    const available = photos;
    const nextIndex = activeIndex === 0 ? (auto.fotos_total || available.length) - 1 : activeIndex - 1;
    if (nextIndex >= available.length && photos.length < auto.fotos_total) {
      ensureGalleryPhotos().then((loaded) => {
        if (loaded && loaded.length > 0) {
          setActiveIndex(loaded.length - 1);
        } else {
          setActiveIndex(available.length - 1);
        }
      });
    } else {
      setActiveIndex(nextIndex);
    }
    trackCarPhotoNavigation({
      carId: auto.id,
      carTitle: `${auto.marca} ${auto.modelo}`.trim(),
      photoIndex: Math.min(nextIndex + 1, auto.fotos_total || available.length),
      totalPhotos: auto.fotos_total || available.length,
      method,
    });
  };

  const goToNext = (event, method = 'arrow') => {
    if (event?.stopPropagation) event.stopPropagation();
    const available = photos;
    const isAtLast = activeIndex === available.length - 1;
    const hasMore = available.length < auto.fotos_total && hasMultiplePhotos;

    if (hasMore) {
      ensureGalleryPhotos().then((loaded) => {
        if (!loaded || loaded.length <= available.length) {
          setActiveIndex((curr) => (curr >= available.length ? available.length - 1 : curr));
        }
      });
    }

    const nextIndex = isAtLast && hasMore
      ? available.length
      : isAtLast
        ? 0
        : activeIndex + 1;

    setActiveIndex(nextIndex);
    trackCarPhotoNavigation({
      carId: auto.id,
      carTitle: `${auto.marca} ${auto.modelo}`.trim(),
      photoIndex: Math.min(nextIndex + 1, auto.fotos_total || available.length),
      totalPhotos: auto.fotos_total || available.length,
      method,
    });
  };

  const handleLightboxNavigate = (index) => {
    setCurrentImageIndex(index);
    setActiveIndex(index);
  };

  return (
    <>
      <article
        ref={cardRef}
        onMouseEnter={prefetchPhotos}
        style={{
          transform: 'rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg))',
          transition: 'transform 0.18s cubic-bezier(0.2, 0, 0, 1), box-shadow 0.3s ease',
          contain: 'layout style paint',
          contentVisibility: priority ? 'visible' : 'auto',
          containIntrinsicSize: 'auto 440px',
        }}
        className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-dm-900 shadow-md shadow-slate-900/5 dark:shadow-black/50 transition-[transform,box-shadow,border-color] duration-300 ease-out hover:-translate-y-1.5 hover:shadow-2xl dark:hover:shadow-accent-500/10"
      >

        {/* Spotlight especular que sigue al puntero */}
        <div
          className="pointer-events-none absolute -inset-px rounded-[inherit] z-20 transition-opacity duration-300 opacity-[var(--spotlight-opacity,0)]"
          style={{
            background:
              'radial-gradient(500px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(245, 158, 11, 0.14), transparent 75%)',
          }}
        />

        <CarCardSlider
          photos={photos}
          photo={activePhoto}
          marca={auto.marca}
          modelo={auto.modelo}
          estado={auto.estado}
          activeIndex={activeIndex}
          totalPhotos={auto.fotos_total}
          onOpenModal={openModal}
          onPrev={goToPrevious}
          onNext={goToNext}
          onPrefetch={prefetchPhotos}
          priority={priority}
        />

        {/* Content */}
        <div className="flex flex-1 flex-col gap-3 sm:gap-4 p-3.5 sm:p-5 lg:p-6">
          <div className="flex items-start justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-dm-400">
                {auto.marca}
              </p>
              <Link
                to={detailPath}
                viewTransition
                state={{ auto: { ...auto, fotos: photos && photos.length > (auto.fotos?.length || 0) ? photos : auto.fotos } }}
                onMouseEnter={() => preloadCarDetail(auto.id)}
                onTouchStart={() => preloadCarDetail(auto.id)}
                className="mt-0.5 sm:mt-1 inline-flex text-lg xs:text-xl sm:text-xl lg:text-2xl font-bold text-slate-900 dark:text-white transition hover:text-accent-600 dark:hover:text-accent-400 leading-snug"
              >
                {auto.modelo}
              </Link>
            </div>
            <div className="rounded-xl sm:rounded-2xl bg-slate-100 dark:bg-dm-800 border border-slate-200/80 dark:border-dm-700 px-2.5 py-1 sm:px-3 sm:py-1.5 text-center flex-shrink-0">
              <p className="text-[9px] sm:text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-dm-400">Año</p>
              <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">{auto.anio}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-slate-200/80 dark:border-dm-700 bg-slate-100 dark:bg-dm-800 px-2.5 py-0.5 sm:py-1 text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-dm-200">
              {auto.estado}
            </span>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800/60 px-2.5 sm:px-3 py-0.5 sm:py-1 text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-dm-300">
              <Gauge className="h-3.5 w-3.5 text-slate-500 dark:text-dm-400" />
              <MileageDisplay value={auto.kilometros} estado={auto.estado} />
            </div>
          </div>

          <div className="space-y-0.5 sm:space-y-1">
            <p className={`text-xs sm:text-sm leading-relaxed text-slate-500 dark:text-dm-400 transition-all ${isDescriptionExpanded ? '' : 'line-clamp-2'}`}>
              {auto.descripcion || 'Sin descripción detallada.'}
            </p>
            {auto.descripcion && auto.descripcion.length > 90 && (
              <button
                type="button"
                onClick={() => setIsDescriptionExpanded(!isDescriptionExpanded)}
                className="text-xs font-semibold text-accent-600 dark:text-accent-400 hover:underline focus:outline-none"
              >
                {isDescriptionExpanded ? 'Ver menos' : 'Leer más...'}
              </button>
            )}
          </div>

          <div className="mt-auto border-t border-slate-100 dark:border-dm-800 pt-3 sm:pt-4">
            <div className="flex items-center justify-between gap-2.5 sm:gap-3 xl:flex-col xl:items-stretch">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-dm-500">
                  Precio
                </p>
                <PriceDisplay
                  precioUSD={auto.precio}
                  precioARS={auto.precio_ars}
                  primaryClassName="text-base sm:text-lg lg:text-xl font-extrabold text-accent-600 dark:text-accent-400 truncate"
                  secondaryClassName="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-dm-400 truncate"
                />
              </div>

              <Link
                to={detailPath}
                viewTransition
                state={{ auto: { ...auto, fotos: photos && photos.length > (auto.fotos?.length || 0) ? photos : auto.fotos } }}
                onMouseEnter={() => preloadCarDetail(auto.id)}
                onTouchStart={() => preloadCarDetail(auto.id)}
                className="btn-secondary shrink-0 text-center px-3.5 sm:px-4 xl:w-full"
              >
                Ver detalle
              </Link>
            </div>
          </div>
        </div>
      </article>

      {hasOpenedGallery && (
        <Suspense fallback={null}>
          <CarLightbox
            isOpen={isModalOpen}
            onClose={closeModal}
            photos={photos}
            currentIndex={currentImageIndex}
            onNavigate={handleLightboxNavigate}
            autoTitle={`${auto.marca} ${auto.modelo}`}
            totalCount={auto.fotos_total}
            carId={auto.id}
          />
        </Suspense>
      )}
    </>
  );
}

export default memo(CarCard, (prevProps, nextProps) => {
  return (
    prevProps.priority === nextProps.priority &&
    prevProps.auto?.id === nextProps.auto?.id &&
    prevProps.auto?.precio === nextProps.auto?.precio &&
    prevProps.auto?.precio_ars === nextProps.auto?.precio_ars &&
    prevProps.auto?.fotos_total === nextProps.auto?.fotos_total &&
    prevProps.auto?.fotos === nextProps.auto?.fotos &&
    prevProps.auto?.descripcion === nextProps.auto?.descripcion &&
    prevProps.auto?.estado === nextProps.auto?.estado &&
    prevProps.auto?.kilometros === nextProps.auto?.kilometros &&
    prevProps.auto?.primaryPhoto === nextProps.auto?.primaryPhoto
  );
});
