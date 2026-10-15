import { CalendarDays, ChevronRight, Gauge, Tag } from 'lucide-react';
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
          containIntrinsicSize: 'auto 480px',
        }}
        className="group relative flex h-full min-w-0 flex-col rounded-[24px] border border-slate-200/80 bg-white dark:border-white/[0.08] dark:bg-[#101214] p-3 shadow-xl shadow-slate-900/5 dark:shadow-black/20 transition-[box-shadow,border-color] duration-300 hover:border-slate-300 dark:hover:border-white/15 hover:shadow-2xl sm:rounded-[28px] sm:p-3.5"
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
        <div className="flex flex-1 flex-col px-1 pb-1 pt-4 sm:px-1.5 sm:pb-1.5 sm:pt-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-zinc-400 sm:text-[11px]">
            {auto.marca}
          </p>
          <Link
            to={detailPath}
            viewTransition
            state={{ auto: { ...auto, fotos: photos && photos.length > (auto.fotos?.length || 0) ? photos : auto.fotos } }}
            onMouseEnter={() => preloadCarDetail(auto.id)}
            onTouchStart={() => preloadCarDetail(auto.id)}
            className="mt-1 text-lg font-bold leading-tight tracking-tight text-slate-900 dark:text-white transition-colors hover:text-accent-700 dark:hover:text-accent-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500 sm:text-xl"
          >
            {auto.modelo}
          </Link>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-zinc-100 sm:text-xs">
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 dark:border-white/20 dark:bg-white/[0.025] px-2.5 py-1">
              <Tag aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              {auto.estado}
            </span>
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 dark:border-white/20 dark:bg-white/[0.025] px-2.5 py-1">
              <Gauge aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <MileageDisplay value={auto.kilometros} estado={auto.estado} />
            </span>
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 dark:border-white/20 dark:bg-white/[0.025] px-2.5 py-1">
              <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              {auto.anio}
            </span>
          </div>

          <div className="mt-auto pt-3 sm:pt-4">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2 border-t border-slate-200 pt-3 dark:border-white/15 sm:pt-4">
              <PriceDisplay
                className="min-w-0"
                precioUSD={auto.precio}
                precioARS={auto.precio_ars}
                primaryClassName="text-lg sm:text-xl font-extrabold leading-tight tracking-tight text-accent-700 dark:text-accent-500 break-words"
                secondaryClassName="text-xs font-medium text-slate-500 dark:text-zinc-400"
                emptyClassName="text-lg sm:text-xl font-bold text-accent-700 dark:text-accent-500"
              />
              <Link
                to={detailPath}
                viewTransition
                state={{ auto: { ...auto, fotos: photos && photos.length > (auto.fotos?.length || 0) ? photos : auto.fotos } }}
                onMouseEnter={() => preloadCarDetail(auto.id)}
                onTouchStart={() => preloadCarDetail(auto.id)}
                className="ml-auto inline-flex min-h-10 shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-accent-500 bg-accent-500 px-3 py-2 text-sm font-semibold leading-5 text-slate-950 transition-colors hover:border-accent-600 hover:bg-accent-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500"
              >
                Ver detalle
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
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
