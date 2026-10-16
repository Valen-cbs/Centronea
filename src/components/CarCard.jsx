import { CalendarDays, ChevronRight, Gauge } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, memo } from 'react';
import { Link } from 'react-router-dom';
import { getCachedPhotos, fetchAndCachePhotos } from '../services/catalogService.js';

import MileageDisplay from './MileageDisplay.jsx';
import PriceDisplay from './PriceDisplay.jsx';
import CarCardSlider from './CarCardSlider.jsx';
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
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false);
  const navigationRequestRef = useRef(0);

  // Solo reiniciar estado cuando cambia de vehículo
  useEffect(() => {
    navigationRequestRef.current += 1;
    setActiveIndex(0);
    setCurrentImageIndex(0);
    setIsModalOpen(false);
    return () => { navigationRequestRef.current += 1; };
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
    setIsLoadingPhotos(true);
    try {
      const loaded = await fetchAndCachePhotos(auto.id);
      if (loaded && loaded.length > 0) {
        setPhotos(loaded);
        return loaded;
      }
      return photos;
    } catch {
      return photos;
    } finally {
      setIsLoadingPhotos(false);
    }
  }, [auto.id, auto.fotos_total, hasMultiplePhotos, photos]);

  const openModal = async (initialIndex = activeIndex) => {
    navigationRequestRef.current += 1;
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

  const navigatePhoto = async (direction, event, method = 'arrow') => {
    if (event?.stopPropagation) event.stopPropagation();
    const request = ++navigationRequestRef.current;
    let available = photos;
    const needsMore = photos.length < auto.fotos_total &&
      (direction < 0 ? activeIndex === 0 : activeIndex === photos.length - 1);
    if (needsMore) {
      available = await ensureGalleryPhotos();
      // Una respuesta pendiente nunca debe reemplazar una interacción posterior.
      if (request !== navigationRequestRef.current) return;
      if (available.length <= photos.length) return;
    }
    if (!available.length) return;
    const nextIndex = (activeIndex + direction + available.length) % available.length;
    setActiveIndex(nextIndex);
    trackCarPhotoNavigation({
      carId: auto.id,
      carTitle: `${auto.marca} ${auto.modelo}`.trim(),
      photoIndex: Math.min(nextIndex + 1, auto.fotos_total || available.length),
      totalPhotos: auto.fotos_total || available.length,
      method,
    });
  };

  const goToPrevious = (event, method) => navigatePhoto(-1, event, method);
  const goToNext = (event, method) => navigatePhoto(1, event, method);

  const handleLightboxNavigate = (index) => {
    navigationRequestRef.current += 1;
    setCurrentImageIndex(index);
    setActiveIndex(index);
  };

  return (
    <>
      <article
        onMouseEnter={prefetchPhotos}
        style={{
          contain: 'layout style paint',
          contentVisibility: priority ? 'visible' : 'auto',
          containIntrinsicSize: 'auto 400px',
        }}
        className="group relative flex h-full min-w-0 flex-col rounded-[20px] border border-slate-200 bg-white shadow-sm transition-[box-shadow,border-color] duration-200 hover:border-slate-300 hover:shadow-md dark:border-white/10 dark:bg-[#101214] dark:hover:border-white/20"
      >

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
          isLoadingPhotos={isLoadingPhotos}
        />

        <div className="flex flex-1 flex-col p-3.5">
          <div className="flex min-w-0 items-center justify-between gap-3">
            <p className="min-w-0 break-words text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-dm-400">
              {auto.marca}
            </p>
            <span className="shrink-0 rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 dark:bg-white/[0.06] dark:text-dm-300">
              {auto.estado}
            </span>
          </div>
          <div className="mt-1.5">
            <h3 className="min-w-0 flex-1 break-words text-base font-semibold leading-5 tracking-tight text-slate-900 dark:text-white">
              <Link
                to={detailPath}
                viewTransition
                state={{ auto: { ...auto, fotos: photos && photos.length > (auto.fotos?.length || 0) ? photos : auto.fotos } }}
                onMouseEnter={() => preloadCarDetail(auto.id)}
                onTouchStart={() => preloadCarDetail(auto.id)}
                className="rounded-sm transition-colors hover:text-accent-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 dark:hover:text-accent-400"
              >
                {auto.modelo}
              </Link>
            </h3>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {auto.anio && (
                <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-accent-600/20 bg-accent-500/[0.06] px-2.5 text-xs font-semibold tabular-nums text-slate-700 dark:border-accent-400/20 dark:bg-accent-400/[0.08] dark:text-dm-100">
                  <CalendarDays className="h-3 w-3 text-orange-700 dark:text-orange-400" aria-hidden="true" />
                  {auto.anio}
                </span>
              )}
              <span className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-accent-600/20 bg-accent-500/[0.06] px-2.5 text-xs font-semibold tabular-nums text-slate-700 dark:border-accent-400/20 dark:bg-accent-400/[0.08] dark:text-dm-100">
                <Gauge className="h-3 w-3 text-orange-700 dark:text-orange-400" aria-hidden="true" />
                <MileageDisplay value={auto.kilometros} estado={auto.estado} />
              </span>
            </div>
          </div>

          <div className="mt-auto pt-3">
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-white/[0.08]">
              <PriceDisplay
                className="min-w-0 flex-1"
                precioUSD={auto.precio}
                precioARS={auto.precio_ars}
                primaryClassName="text-[17px] font-bold leading-6 tracking-tight text-orange-700 dark:text-orange-400 break-words sm:text-lg"
                secondaryClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                emptyClassName="text-base font-semibold text-orange-700 dark:text-orange-400"
              />
              <Link
                to={detailPath}
                viewTransition
                state={{ auto: { ...auto, fotos: photos && photos.length > (auto.fotos?.length || 0) ? photos : auto.fotos } }}
                onMouseEnter={() => preloadCarDetail(auto.id)}
                onTouchStart={() => preloadCarDetail(auto.id)}
                aria-label={`Ver detalle de ${auto.marca} ${auto.modelo}`}
                className="inline-flex min-h-10 shrink-0 touch-manipulation items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold text-accent-800 transition-colors hover:text-accent-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 dark:text-accent-400 dark:hover:text-accent-300"
              >
                Ver detalle
                <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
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
    prevProps.auto?.marca === nextProps.auto?.marca &&
    prevProps.auto?.modelo === nextProps.auto?.modelo &&
    prevProps.auto?.anio === nextProps.auto?.anio &&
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
