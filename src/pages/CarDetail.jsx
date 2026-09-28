import { ArrowLeft, CalendarDays, Gauge, Fuel, Cog, Palette, MapPin } from 'lucide-react';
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

export default function CarDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { auto, loading, error } = useAutoDetail(id);
  const galleryRef = useRef(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const asideContainerRef = useRef(null);
  const asideThumbRefs = useRef([]);

  useEffect(() => {
    const container = asideContainerRef.current;
    const targetThumb = asideThumbRefs.current[galleryIndex];
    if (container && targetThumb) {
      const targetLeft =
        targetThumb.offsetLeft -
        (container.clientWidth - targetThumb.clientWidth) / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: 'smooth',
      });
    }
  }, [galleryIndex]);

  const handleBackToCatalog = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1, { viewTransition: true });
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
      <div className="section-shell !px-2.5 xs:!px-3 sm:!px-6 lg:!px-8 space-y-3.5 sm:space-y-4">
        <Link
          to="/"
          viewTransition
          onClick={handleBackToCatalog}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-dm-700 bg-white/90 dark:bg-dm-900/80 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-dm-200 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-dm-800 shadow-xs backdrop-blur transition active:scale-95 touch-manipulation w-fit"
        >
          <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-500 dark:text-dm-400" />
          <span>Volver</span>
        </Link>

        <div className="rounded-2xl sm:rounded-3xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10 px-4 py-3 sm:px-5 sm:py-4 text-xs sm:text-sm text-rose-700 dark:text-rose-400 shadow-xs">
          {error}
        </div>
      </div>
    );
  }

  if (!auto) {
    return (
      <div className="section-shell !px-2.5 xs:!px-3 sm:!px-6 lg:!px-8 space-y-3.5 sm:space-y-4">
        <Link
          to="/"
          viewTransition
          onClick={handleBackToCatalog}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-dm-700 bg-white/90 dark:bg-dm-900/80 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-dm-200 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-dm-800 shadow-xs backdrop-blur transition active:scale-95 touch-manipulation w-fit"
        >
          <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-500 dark:text-dm-400" />
          <span>Volver</span>
        </Link>

        <EmptyState
          title="No encontramos este vehículo"
          description="Puede que haya sido removido o que el enlace ya no esté disponible."
        />
      </div>
    );
  }

  // Fotos para la tira de miniaturas del aside (desktop)
  const displayPhotos = auto.fotos?.length > 0 ? auto.fotos : auto.primaryPhoto ? [auto.primaryPhoto] : [];
  const effectiveTotalPhotos = auto.fotos_total || displayPhotos.length;
  const hasMultiplePhotos = effectiveTotalPhotos > 1;
  const isAsideScrollable = effectiveTotalPhotos > 4;

  const handleAsideThumbnailClick = (index) => {
    galleryRef.current?.navigateTo(index);
  };

  return (
    <div className="section-shell !px-2.5 xs:!px-3 sm:!px-6 lg:!px-8 space-y-3.5 sm:space-y-4">
      <Link
        to="/"
        viewTransition
        onClick={handleBackToCatalog}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-dm-700 bg-white/90 dark:bg-dm-900/80 px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-dm-200 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-dm-800 shadow-xs backdrop-blur transition active:scale-95 touch-manipulation w-fit"
      >
        <ArrowLeft className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-500 dark:text-dm-400" />
        <span>Volver</span>
      </Link>

      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl lg:rounded-[2rem] border border-slate-200/70 sm:border-slate-200/80 dark:border-dm-800 bg-slate-50/50 sm:bg-slate-50/60 dark:bg-dm-900/40 shadow-sm sm:shadow-panel backdrop-blur">
        <div className="absolute left-[-4rem] top-[-3rem] h-64 w-64 rounded-full bg-accent-200/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-4rem] right-[-3rem] h-64 w-64 rounded-full bg-slate-400/10 blur-3xl pointer-events-none" />

        <div className="relative grid gap-3.5 sm:gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-start p-2 xs:p-2.5 sm:p-6 lg:p-8">
          {/* Gallery */}
          <CarDetailGallery
            ref={galleryRef}
            photos={auto.fotos}
            totalPhotos={effectiveTotalPhotos}
            marca={auto.marca}
            modelo={auto.modelo}
            carId={auto.id}
            primaryPhoto={auto.primaryPhoto}
            hideThumbnailsOnDesktop={hasMultiplePhotos}
            onIndexChange={setGalleryIndex}
          />

          {/* Details Sidebar */}
          <aside className="flex flex-col">
            <div className="glass-panel flex flex-col rounded-xl sm:rounded-2xl lg:rounded-[2rem] p-3.5 xs:p-4 sm:p-6 shadow-sm sm:shadow-md h-full gap-3 sm:gap-4">
              {/* Encabezado: Marca, Modelo y Atributos */}
              <div className="space-y-2.5 sm:space-y-3">
                <div className="space-y-0.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent-600 dark:text-accent-400">
                    {auto.marca}
                  </p>
                  <h1 className="text-xl xs:text-2xl sm:text-3xl font-bold leading-tight text-slate-900 dark:text-white">
                    {auto.modelo}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="inline-flex items-center rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800/60 px-2.5 py-0.5 sm:px-3 sm:py-1 text-xs font-medium text-slate-600 dark:text-dm-300">
                    {auto.estado}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800/60 px-2.5 py-0.5 sm:px-3 sm:py-1 text-xs font-medium text-slate-600 dark:text-dm-300">
                    <CalendarDays className="h-3 w-3 text-accent-500" />
                    {auto.anio}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800/60 px-2.5 py-0.5 sm:px-3 sm:py-1 text-xs font-medium text-slate-600 dark:text-dm-300">
                    <Gauge className="h-3 w-3 text-accent-500" />
                    <MileageDisplay value={auto.kilometros} estado={auto.estado} />
                  </span>
                </div>
              </div>

              {/* Precio publicado */}
              <div className="rounded-xl sm:rounded-2xl border border-accent-200 dark:border-accent-500/30 bg-accent-50/70 dark:bg-accent-500/10 px-3.5 py-2.5 sm:px-4 sm:py-3.5 shadow-xs">
                <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-accent-700 dark:text-accent-400">
                  Precio publicado
                </p>
                <PriceDisplay
                  precioUSD={auto.precio}
                  precioARS={auto.precio_ars}
                  className="mt-1"
                  primaryClassName="text-lg xs:text-xl sm:text-2xl font-extrabold text-accent-700 dark:text-accent-400"
                  secondaryClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                  emptyClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                />
              </div>

              {/* Acciones principales */}
              <div className="space-y-2">
                <WhatsAppButton auto={auto} />
                <ShareCarButton auto={auto} />
              </div>

              {/* Detalles del vehículo (Grilla 2x2) */}
              <div className="space-y-2 pt-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-slate-400 dark:text-dm-400">
                  Detalles del vehículo
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {/* Combustible */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-dm-800 bg-slate-50/80 dark:bg-dm-950/60 p-2.5 flex items-center gap-2.5 shadow-2xs">
                    <div className="rounded-lg p-1.5 bg-slate-200/60 dark:bg-dm-900 text-slate-600 dark:text-dm-300 shrink-0">
                      <Fuel className="h-4 w-4 text-accent-500" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium text-slate-400 dark:text-dm-400 truncate">
                        Combustible
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate capitalize">
                        {auto.combustible || 'A consultar'}
                      </p>
                    </div>
                  </div>

                  {/* Transmisión */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-dm-800 bg-slate-50/80 dark:bg-dm-950/60 p-2.5 flex items-center gap-2.5 shadow-2xs">
                    <div className="rounded-lg p-1.5 bg-slate-200/60 dark:bg-dm-900 text-slate-600 dark:text-dm-300 shrink-0">
                      <Cog className="h-4 w-4 text-accent-500" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium text-slate-400 dark:text-dm-400 truncate">
                        Transmisión
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate capitalize">
                        {auto.transmision || 'A consultar'}
                      </p>
                    </div>
                  </div>

                  {/* Color */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-dm-800 bg-slate-50/80 dark:bg-dm-950/60 p-2.5 flex items-center gap-2.5 shadow-2xs">
                    <div className="rounded-lg p-1.5 bg-slate-200/60 dark:bg-dm-900 text-slate-600 dark:text-dm-300 shrink-0">
                      <Palette className="h-4 w-4 text-accent-500" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium text-slate-400 dark:text-dm-400 truncate">
                        Color
                      </p>
                      <p className={`text-xs font-bold text-slate-900 dark:text-white truncate ${auto.color ? 'capitalize' : ''}`}>
                        {auto.color || '-'}
                      </p>
                    </div>
                  </div>

                  {/* Ubicación */}
                  <div className="rounded-xl border border-slate-200/80 dark:border-dm-800 bg-slate-50/80 dark:bg-dm-950/60 p-2.5 flex items-center gap-2.5 shadow-2xs">
                    <div className="rounded-lg p-1.5 bg-slate-200/60 dark:bg-dm-900 text-slate-600 dark:text-dm-300 shrink-0">
                      <MapPin className="h-4 w-4 text-accent-500" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium text-slate-400 dark:text-dm-400 truncate">
                        Ubicación
                      </p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {auto.ubicacion || 'Resistencia, Chaco'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Thumbnails en desktop: se ubican en el aside para aprovechar el espacio */}
              {hasMultiplePhotos && (
                <div className="hidden lg:block space-y-1.5 pt-2 border-t border-slate-100 dark:border-dm-800/60 mt-auto">
                  <div className="flex items-center justify-between px-0.5">
                    <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-slate-400 dark:text-dm-400">
                      Galería
                    </p>
                    <span className="text-[11px] font-medium text-slate-400 dark:text-dm-400">
                      {galleryIndex + 1} de {effectiveTotalPhotos}
                    </span>
                  </div>
                  <div
                    ref={asideContainerRef}
                    role="region"
                    aria-label="Fotos del vehículo"
                    className={
                      isAsideScrollable
                        ? 'relative flex gap-2 overflow-x-auto scroll-smooth py-0.5 no-scrollbar touch-pan-x'
                        : `grid gap-2 ${
                            effectiveTotalPhotos === 2
                              ? 'grid-cols-2'
                              : effectiveTotalPhotos === 3
                              ? 'grid-cols-3'
                              : 'grid-cols-4'
                          }`
                    }
                    style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                  >
                    {displayPhotos.map((photo, index) => {
                      const isSelected = galleryIndex === index;

                      return (
                        <button
                          key={`aside-thumb-${index}`}
                          ref={(el) => (asideThumbRefs.current[index] = el)}
                          type="button"
                          onClick={() => handleAsideThumbnailClick(index)}
                          aria-label={`Ver foto ${index + 1} de ${effectiveTotalPhotos}`}
                          className={`group/thumb relative overflow-hidden rounded-xl border bg-white dark:bg-dm-950 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${
                            isAsideScrollable ? 'shrink-0 w-[calc((100%-1.5rem)/4)]' : 'w-full'
                          } ${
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

      {/* Description Section - Desacoplado */}
      <section className="glass-panel rounded-2xl sm:rounded-3xl lg:rounded-[2rem] p-3.5 xs:p-4 sm:p-6 lg:p-8 shadow-sm sm:shadow-md">
        <div className="max-w-4xl space-y-2.5 sm:space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-slate-400 dark:text-dm-400">
            Descripción
          </p>
          <p className="text-sm sm:text-base leading-relaxed text-slate-600 dark:text-dm-200 whitespace-pre-line">
            {auto.descripcion?.trim() || 'Este vehículo no tiene una descripción cargada por el momento.'}
          </p>
        </div>
      </section>
    </div>
  );
}
