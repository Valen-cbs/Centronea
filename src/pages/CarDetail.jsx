import { ArrowLeft, CalendarDays, Gauge } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import CarDetailGallery from '../components/CarDetailGallery.jsx';
import CarDetailSkeleton from '../components/CarDetailSkeleton.jsx';
import EmptyState from '../components/EmptyState.jsx';
import MileageDisplay from '../components/MileageDisplay.jsx';
import PriceDisplay from '../components/PriceDisplay.jsx';
import WhatsAppButton from '../components/WhatsAppButton.jsx';
import ShareCarButton from '../components/ShareCarButton.jsx';
import { useAutoDetail } from '../hooks/useAutoDetail.js';
import { usePageSeo } from '../hooks/usePageSeo.js';

import { formatPrice, formatKilometers } from '../lib/carNormalizer.js';

const MAX_ASIDE_THUMBNAILS = 4;

export default function CarDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { auto, loading, error } = useAutoDetail(id);
  const galleryRef = useRef(null);
  const [galleryIndex, setGalleryIndex] = useState(0);

  const handleBackToCatalog = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1);
    }
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setGalleryIndex(0);
  }, [id]);

  const seoData = useMemo(() => {
    if (!auto) return null;
    const title = `${auto.marca} ${auto.modelo} (${auto.anio})`;
    const priceText = auto.precio
      ? `US$ ${formatPrice(auto.precio)}`
      : auto.precio_ars
      ? `$ ${formatPrice(auto.precio_ars)} ARS`
      : '';
    const kmText =
      auto.kilometros !== null && auto.kilometros !== undefined
        ? `${formatKilometers(auto.kilometros)} km`
        : '';
    const description = [title, priceText, kmText, 'Centronea Automotores en Resistencia, Chaco']
      .filter(Boolean)
      .join(' • ');
    const ogImage = auto.fotos?.[0] || 'https://centronea.com/og-image.webp';
    const canonicalUrl = `https://centronea.com/auto/${auto.id}`;

    const schemaData = {
      '@context': 'https://schema.org',
      '@type': 'Car',
      name: title,
      brand: { '@type': 'Brand', name: auto.marca },
      model: auto.modelo,
      modelDate: auto.anio ? String(auto.anio) : undefined,
      mileageFromOdometer:
        auto.kilometros !== null && auto.kilometros !== undefined
          ? {
              '@type': 'QuantitativeValue',
              value: Number(auto.kilometros),
              unitCode: 'KMT',
            }
          : undefined,
      offers: {
        '@type': 'Offer',
        priceCurrency: auto.precio ? 'USD' : 'ARS',
        price: auto.precio || auto.precio_ars,
        availability: 'https://schema.org/InStock',
        itemCondition:
          auto.estado === 'Nuevo'
            ? 'https://schema.org/NewCondition'
            : 'https://schema.org/UsedCondition',
      },
      image: auto.fotos || [],
      description: auto.descripcion || description,
    };

    return { title, description, canonicalUrl, ogImage, schemaData };
  }, [auto]);

  usePageSeo(seoData || {});

  if (loading) {
    return <CarDetailSkeleton />;
  }

  if (error) {
    return (
      <div className="section-shell space-y-6">
        <Link
          to="/"
          onClick={handleBackToCatalog}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-dm-300 dark:hover:text-white transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </Link>

        <div className="rounded-[2rem] border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 px-5 py-4 text-sm text-rose-700 dark:text-rose-400 shadow-sm">
          {error}
        </div>
      </div>
    );
  }

  if (!auto) {
    return (
      <div className="section-shell space-y-6">
        <Link
          to="/"
          onClick={handleBackToCatalog}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-dm-300 dark:hover:text-white transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </Link>

        <EmptyState
          title="No encontramos este vehículo"
          description="Puede que haya sido removido o que el enlace ya no esté disponible."
        />
      </div>
    );
  }

  // Fotos para el grid de miniaturas del aside (desktop)
  const displayPhotos = auto.fotos?.length > 0 ? auto.fotos : auto.primaryPhoto ? [auto.primaryPhoto] : [];
  const hasMultiplePhotos = displayPhotos.length > 1;
  const showMoreOverlay = displayPhotos.length > MAX_ASIDE_THUMBNAILS;
  const asideThumbnails = showMoreOverlay
    ? displayPhotos.slice(0, MAX_ASIDE_THUMBNAILS)
    : displayPhotos;
  const remainingCount = displayPhotos.length - (MAX_ASIDE_THUMBNAILS - 1);

  const handleAsideThumbnailClick = (index) => {
    const isLastWithMore = showMoreOverlay && index === MAX_ASIDE_THUMBNAILS - 1;
    if (isLastWithMore) {
      galleryRef.current?.navigateTo(index);
      galleryRef.current?.openLightbox();
      return;
    }
    galleryRef.current?.navigateTo(index);
  };

  return (
    <div className="section-shell space-y-4">
      <Link
        to="/"
        onClick={handleBackToCatalog}
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-dm-300 dark:hover:text-white transition"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver
      </Link>

      <section className="relative overflow-hidden rounded-[2rem] border border-slate-200/80 dark:border-dm-800 bg-slate-50/60 dark:bg-dm-900/40 shadow-panel backdrop-blur">
        <div className="absolute left-[-4rem] top-[-3rem] h-64 w-64 rounded-full bg-accent-200/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-4rem] right-[-3rem] h-64 w-64 rounded-full bg-slate-400/10 blur-3xl pointer-events-none" />

        <div className="relative grid gap-8 p-4 sm:p-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-stretch lg:p-8">
          {/* Gallery */}
          <CarDetailGallery
            ref={galleryRef}
            photos={auto.fotos}
            marca={auto.marca}
            modelo={auto.modelo}
            carId={auto.id}
            primaryPhoto={auto.primaryPhoto}
            hideThumbnailsOnDesktop={hasMultiplePhotos}
            onIndexChange={setGalleryIndex}
          />

          {/* Details Sidebar */}
          <aside className="flex flex-col">
            <div className="glass-panel flex flex-col rounded-[2rem] p-5 sm:p-6 shadow-md h-full gap-4">
              {/* Encabezado: Marca, Modelo y Atributos */}
              <div className="space-y-3">
                <div className="space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.36em] text-accent-600 dark:text-accent-400">
                    {auto.marca}
                  </p>
                  <h1 className="text-xl lg:text-2xl font-semibold leading-snug text-slate-900 dark:text-white">
                    {auto.modelo}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800/60 px-3 py-1 text-xs font-medium text-slate-600 dark:text-dm-300">
                    {auto.estado}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800/60 px-3 py-1 text-xs font-medium text-slate-600 dark:text-dm-300">
                    <CalendarDays className="h-3 w-3 text-accent-500" />
                    {auto.anio}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800/60 px-3 py-1 text-xs font-medium text-slate-600 dark:text-dm-300">
                    <Gauge className="h-3 w-3 text-accent-500" />
                    <MileageDisplay value={auto.kilometros} estado={auto.estado} />
                  </span>
                </div>
              </div>

              {/* Precio publicado */}
              <div className="rounded-2xl border border-accent-200 dark:border-accent-500/30 bg-accent-50/70 dark:bg-accent-500/10 px-4 py-3 sm:py-3.5 shadow-sm">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-accent-700 dark:text-accent-400">
                  Precio publicado
                </p>
                <PriceDisplay
                  precioUSD={auto.precio}
                  precioARS={auto.precio_ars}
                  className="mt-1"
                  primaryClassName="text-base sm:text-lg font-extrabold text-accent-700 dark:text-accent-400"
                  secondaryClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                  emptyClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                />
              </div>

              {/* Acciones principales */}
              <div className="space-y-2">
                <WhatsAppButton auto={auto} />
                <ShareCarButton auto={auto} />
              </div>

              {/* Thumbnails en desktop: se ubican en el aside para aprovechar el espacio */}
              {hasMultiplePhotos && (
                <div className="hidden lg:block space-y-1.5 pt-2 border-t border-slate-100 dark:border-dm-800/60 mt-auto">
                  <div className="flex items-center justify-between px-0.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400 dark:text-dm-400">
                      Galería
                    </p>
                    <span className="text-[11px] font-medium text-slate-400 dark:text-dm-400">
                      {galleryIndex + 1} de {displayPhotos.length}
                    </span>
                  </div>
                  <div
                    role="region"
                    aria-label="Fotos del vehículo"
                    className={`grid gap-2 ${
                      asideThumbnails.length === 2
                        ? 'grid-cols-2'
                        : asideThumbnails.length === 3
                        ? 'grid-cols-3'
                        : 'grid-cols-4'
                    }`}
                  >
                    {asideThumbnails.map((photo, index) => {
                      const isLastWithMore = showMoreOverlay && index === MAX_ASIDE_THUMBNAILS - 1;
                      const isSelected = isLastWithMore
                        ? galleryIndex >= index
                        : galleryIndex === index;

                      return (
                        <button
                          key={`aside-thumb-${index}`}
                          type="button"
                          onClick={() => handleAsideThumbnailClick(index)}
                          aria-label={
                            isLastWithMore
                              ? `Ver las ${remainingCount} fotos restantes`
                              : `Ver foto ${index + 1}`
                          }
                          className={`group/thumb relative w-full overflow-hidden rounded-xl border bg-white dark:bg-dm-950 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
                            isSelected
                              ? 'border-accent-500 ring-2 ring-accent-500/20 dark:border-accent-400 opacity-100'
                              : 'border-slate-200 dark:border-dm-800 opacity-60 hover:opacity-100'
                          }`}
                        >
                          <img
                            src={photo}
                            alt={`${auto.marca} ${auto.modelo} foto ${index + 1}`}
                            className="aspect-[4/3] w-full object-cover transition duration-300 group-hover/thumb:scale-105"
                            loading="lazy"
                          />
                          {isLastWithMore && (
                            <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center text-white backdrop-blur-[2px] transition group-hover/thumb:bg-slate-950/75 select-none pointer-events-none">
                              <span className="text-xs font-bold tracking-tight">+{remainingCount} fotos</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </section>

      {/* Description Section */}
      <section className="glass-panel rounded-[2rem] p-6 shadow-md sm:p-8">
        <div className="max-w-4xl space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-slate-400 dark:text-dm-400">
            Descripción
          </p>
          <p className="text-sm leading-6 text-slate-600 dark:text-dm-200 whitespace-pre-line">
            {auto.descripcion?.trim() || 'Este vehículo no tiene una descripción cargada por el momento.'}
          </p>
        </div>
      </section>
    </div>
  );
}
