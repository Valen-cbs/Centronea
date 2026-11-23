import { photoDisplayUrl } from '../lib/photoDisplayUrl.js';
import type { SyntheticEvent } from 'react';
import type { AutoCatalogItem } from '../types/domain.js';
import type { VehicleId, VehicleRevision } from '../types/catalog.js';
import type { PhotoNavigationMethod } from '../lib/analytics.js';
import { CalendarDays, ChevronRight, Gauge } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, memo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { catalogReturnFromLocation } from '../lib/catalogNavigation.js';
import { getCachedPhotos, fetchAndCachePhotos } from '../services/catalogService.js';

import MileageDisplay from './MileageDisplay.jsx';
import PriceDisplay from './PriceDisplay.jsx';
import CarCardSlider from './CarCardSlider.jsx';
import { trackCarPhotoNavigation } from '../lib/analytics.js';
import { getPhotoSrcSet } from '../../shared/photoVariants.js';

const CarLightbox = lazy(() => import('./CarLightbox.jsx'));
const EMPTY_PHOTOS: string[] = [];

const preloadCarDetail = (id: VehicleId, revision?: VehicleRevision | null) => {
  import('../pages/CarDetail.jsx');
  if (id) {
    const args: Parameters<typeof fetchAndCachePhotos> = revision == null ? [id] : [id, revision];
    fetchAndCachePhotos(...args).catch(() => {});
  }
};

// El catálogo incluye un preview, mientras que el detalle contiene la galería completa.
// Una galería de otra revisión no puede completar ese preview aunque tenga más fotos.
const matchesPhotoPreview = (candidate: string[] | null | undefined, preview: string[], total: number): candidate is string[] => (
  Array.isArray(candidate) && candidate.length === total &&
  preview.every((url, index) => candidate[index] === url)
);

/**
 * Componente de tarjeta de vehículo.
 * Principio DIP & SRP: Depende de la abstracción normalizada de auto
 * y delega el slider y lightbox a componentes especializados.
 */
function CarCard({ auto, priority = false }: { auto: AutoCatalogItem; priority?: boolean }) {
  const catalogReturn = catalogReturnFromLocation(useLocation());
  const detailPath = `/auto/${auto.id}`;
  const catalogPhotos = Array.isArray(auto.fotos) ? auto.fotos : EMPTY_PHOTOS;
  const totalPhotos = auto.fotos_total ?? catalogPhotos.length;
  const photoSource = JSON.stringify([auto.id, auto.revision ?? null, totalPhotos, catalogPhotos]);
  const [photoState, setPhotoState] = useState(() => ({ source: photoSource, photos: catalogPhotos }));
  const photos = photoState.source === photoSource ? photoState.photos : catalogPhotos;
  const [activeIndex, setActiveIndex] = useState(0);
  const [hasOpenedGallery, setHasOpenedGallery] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isLoadingPhotos, setIsLoadingPhotos] = useState(false);
  const [galleryUnavailable, setGalleryUnavailable] = useState(false);
  const navigationRequestRef = useRef(0);
  const photoContextRef = useRef({ source: photoSource });

  // Una revalidación con el mismo preview conserva las fotos ya cargadas. Cambios de
  // revisión, orden, cantidad o vehículo descartan la galería y sus respuestas pendientes.
  useLayoutEffect(() => {
    if (photoContextRef.current.source === photoSource) return;
    photoContextRef.current = { source: photoSource };
    navigationRequestRef.current += 1;
    setPhotoState({ source: photoSource, photos: catalogPhotos });
    setActiveIndex(0);
    setCurrentImageIndex(0);
    setIsModalOpen(false);
    setIsLoadingPhotos(false);
    setGalleryUnavailable(false);
  }, [photoSource, catalogPhotos]);

  useEffect(() => () => {
    navigationRequestRef.current += 1;
    photoContextRef.current = { source: photoContextRef.current.source };
  }, []);

  const hasMultiplePhotos = totalPhotos > 1;
  const activePhoto = photos[activeIndex] ?? auto.primaryPhoto;

  // Precarga bidireccional de fotos contiguas cuando el usuario interactúa o navega entre fotos
  useEffect(() => {
    if (photos.length <= 1) return;
    // Evitar saturar el ancho de banda descargando fotos secundarias de tarjetas inactivas en frío
    if (activeIndex === 0 && !priority) return;
    const nextIndex = activeIndex === photos.length - 1 ? 0 : activeIndex + 1;
    const prevIndex = activeIndex === 0 ? photos.length - 1 : activeIndex - 1;
    const targets = [photos[nextIndex], photos[prevIndex]].filter(Boolean);
    targets.forEach((source) => {
      const url = photoDisplayUrl(source);
      const img = new Image();
      const srcSet = getPhotoSrcSet(url);
      if (srcSet) {
        img.srcset = srcSet;
        img.sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw';
      }
      img.src = url;
    });
  }, [photos, activeIndex, priority]);

  const loadGalleryPhotos = useCallback(async (showLoading = false) => {
    if (!hasMultiplePhotos || photos.length >= totalPhotos) return photos;
    const context = photoContextRef.current;
    if (context.source !== photoSource) return photos;
    const isCurrent = () => photoContextRef.current === context;
    const applyPhotos = (loaded: string[] | null | undefined) => {
      if (!isCurrent()) return photos;
      if (!matchesPhotoPreview(loaded, catalogPhotos, totalPhotos)) {
        if (showLoading) setGalleryUnavailable(true);
        return photos;
      }
      setPhotoState({ source: photoSource, photos: loaded });
      setGalleryUnavailable(false);
      return loaded;
    };
    const args: Parameters<typeof fetchAndCachePhotos> = auto.revision == null ? [auto.id] : [auto.id, auto.revision];
    const cached = getCachedPhotos(...args);
    if (matchesPhotoPreview(cached, catalogPhotos, totalPhotos)) return applyPhotos(cached);
    if (showLoading) setIsLoadingPhotos(true);
    try {
      return applyPhotos(await fetchAndCachePhotos(...args));
    } catch {
      return applyPhotos(null);
    } finally {
      if (showLoading && isCurrent()) setIsLoadingPhotos(false);
    }
  }, [auto.id, auto.revision, catalogPhotos, hasMultiplePhotos, photoSource, photos, totalPhotos]);

  // Solo las interacciones solicitan la galería restante; el catálogo trae el preview.
  const prefetchPhotos = useCallback(() => { void loadGalleryPhotos(); }, [loadGalleryPhotos]);
  const ensureGalleryPhotos = () => loadGalleryPhotos(true);

  const openModal = async (initialIndex = activeIndex) => {
    navigationRequestRef.current += 1;
    setHasOpenedGallery(true);
    setCurrentImageIndex(initialIndex);
    setIsModalOpen(true);
    if (photos.length < totalPhotos && hasMultiplePhotos) {
      await ensureGalleryPhotos();
    }
  };

  const closeModal = () => setIsModalOpen(false);

  /** @param {number} direction @param {import('react').SyntheticEvent} event @param {'arrow'|'keyboard'|'swipe'|'thumbnail'} method */
  const navigatePhoto = async (direction: number, event?: SyntheticEvent, method: PhotoNavigationMethod = 'arrow') => {
    if (event?.stopPropagation) event.stopPropagation();
    const request = ++navigationRequestRef.current;
    let available = photos;
    const needsMore = photos.length < totalPhotos &&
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

  const goToPrevious = (event?: SyntheticEvent, method?: PhotoNavigationMethod) => navigatePhoto(-1, event, method);
  const goToNext = (event?: SyntheticEvent, method?: PhotoNavigationMethod) => navigatePhoto(1, event, method);

  const handleLightboxNavigate = (index: number) => {
    navigationRequestRef.current += 1;
    setCurrentImageIndex(index);
    setActiveIndex(index);
  };

  const galleryFeedback = galleryUnavailable && (
    <div className="flex flex-wrap items-center gap-x-2 text-xs">
      <span role="status">La galería completa todavía no está disponible.</span>
      <button type="button" className="min-h-[38px] touch-manipulation font-medium underline"
        disabled={isLoadingPhotos} onClick={ensureGalleryPhotos}>Reintentar</button>
    </div>
  );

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
          totalPhotos={totalPhotos}
          onOpenModal={openModal}
          onPrev={goToPrevious}
          onNext={goToNext}
          onPrefetch={prefetchPhotos}
          priority={priority}
          isLoadingPhotos={isLoadingPhotos}
        />
        {!isModalOpen && galleryUnavailable && <div className="px-3.5">{galleryFeedback}</div>}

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
                state={{ auto: { ...auto, fotos: photos }, catalogReturn }}
                onMouseEnter={() => preloadCarDetail(auto.id, auto.revision)}
                onTouchStart={() => preloadCarDetail(auto.id, auto.revision)}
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
                state={{ auto: { ...auto, fotos: photos }, catalogReturn }}
                onMouseEnter={() => preloadCarDetail(auto.id, auto.revision)}
                onTouchStart={() => preloadCarDetail(auto.id, auto.revision)}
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
            totalCount={totalPhotos}
            carId={auto.id}
            feedback={galleryFeedback}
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
    prevProps.auto?.revision === nextProps.auto?.revision &&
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
