import { photoDisplayUrl } from '../lib/photoDisplayUrl.js';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ArrowLeft, CalendarDays, Gauge, Fuel, Cog, Palette, MapPin } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';

import { safeCatalogReturn } from '../lib/catalogNavigation.js';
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

function VehicleDetail({ icon: Icon, label, value, capitalize = false }: { icon: LucideIcon; label: string; value?: ReactNode; capitalize?: boolean }) {
  return (
    <div className="grid min-w-0 grid-cols-[16px_minmax(0,1fr)] gap-x-2.5">
      <Icon aria-hidden="true" className="row-span-2 mt-0.5 h-4 w-4 text-slate-400 dark:text-dm-400" />
      <dt className="text-[11px] font-medium text-slate-500 dark:text-dm-400">
        {label}
      </dt>
      <dd
        className={`mt-0.5 break-words text-[13px] font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere] dark:text-white sm:text-sm ${
          capitalize ? 'capitalize' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

export default function CarDetail() {
  const { id } = useParams();
  const location = useLocation();
  const catalogReturn = safeCatalogReturn(location.state?.catalogReturn);
  const { auto, loading, error } = useAutoDetail(id);


  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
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
    const ogImage = photoDisplayUrl(auto.fotos?.[0] || 'https://centronea.com/og-image.webp');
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
          to={catalogReturn}
          viewTransition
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
          to={catalogReturn}
          viewTransition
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

  // El total anticipado evita que la galería cambie de estructura cuando llega el detalle completo.
  const displayPhotos = auto.fotos?.length > 0 ? auto.fotos : auto.primaryPhoto ? [auto.primaryPhoto] : [];
  const effectiveTotalPhotos = auto.fotos_total || displayPhotos.length;

  return (
    <div className="section-shell !max-w-[1600px] !px-2.5 xs:!px-3 sm:!px-6 lg:!px-8 space-y-3.5 sm:space-y-4">
      <nav aria-label="Navegación del vehículo">
        <Link
          aria-label="Volver al catálogo"
          to={catalogReturn}
          viewTransition
          className="inline-flex min-h-[38px] max-w-full touch-manipulation items-center gap-1.5 rounded-md px-1 text-[13px] font-medium text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500 dark:text-dm-400 dark:hover:text-white sm:text-sm"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span>Volver al catálogo</span>
        </Link>
      </nav>
      <section aria-label="Ficha del vehículo" className="!mt-1 grid min-w-0 items-start gap-4 sm:!mt-2 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-6">
        {/* Gallery */}
        <div className="min-w-0">
          <CarDetailGallery
            photos={auto.fotos}
            totalPhotos={effectiveTotalPhotos}
            marca={auto.marca}
            modelo={auto.modelo}
            carId={auto.id}
            primaryPhoto={auto.primaryPhoto}
          />
        </div>

        {/* Details Sidebar */}
        <aside aria-label="Información del vehículo" className="min-w-0 space-y-4">
          <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dm-800 dark:bg-dm-900 sm:p-5">
            {/* Encabezado: Marca, Modelo y Atributos */}
            <div className="space-y-2.5 sm:space-y-3">
              <div className="space-y-0.5">
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent-600 dark:text-accent-400">
                  {auto.marca}
                </p>
                <h1 className="break-words text-2xl font-bold leading-tight tracking-tight text-slate-900 dark:text-white xs:text-3xl sm:text-[2rem] xl:text-4xl">
                  {auto.modelo}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600 dark:text-dm-300 sm:text-[13px]">
                <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1.5 dark:bg-dm-800">
                  {auto.estado === 'Nuevo' ? '0km' : auto.estado}
                </span>
                <span className="inline-flex items-center gap-1.5 px-1 py-1.5">
                  <CalendarDays aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-dm-400" />
                  {auto.anio}
                </span>
                <span className="inline-flex items-center gap-1.5 px-1 py-1.5">
                  <Gauge aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-dm-400" />
                  <MileageDisplay value={auto.kilometros} estado={auto.estado} />
                </span>
              </div>
            </div>

            {/* Precio publicado */}
            <div className="rounded-xl border border-accent-200/70 bg-accent-50/70 px-4 py-3 dark:border-accent-500/20 dark:bg-accent-500/10">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-accent-700 dark:text-accent-400">
                Precio publicado
              </p>
              <PriceDisplay
                precioUSD={auto.precio}
                precioARS={auto.precio_ars}
                className="mt-1"
                primaryClassName="break-words text-xl font-bold tracking-tight text-accent-700 dark:text-accent-400 sm:text-2xl"
                secondaryClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
                emptyClassName="text-xs font-medium text-slate-500 dark:text-dm-400"
              />
            </div>

            {/* Acciones principales */}
            <div className="grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <WhatsAppButton auto={auto} className="min-h-11 touch-manipulation" />
              <ShareCarButton auto={auto} className="min-h-11 touch-manipulation" />
            </div>

            {/* Detalles del vehículo (Grilla adaptable) */}
            <section aria-labelledby="vehicle-specs-heading" className="space-y-3 border-t border-slate-100 pt-4 dark:border-dm-800">
              <h2 id="vehicle-specs-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                Detalles del vehículo
              </h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                <VehicleDetail
                  icon={Fuel}
                  label="Combustible"
                  value={auto.combustible || 'A consultar'}
                  capitalize
                />
                <VehicleDetail
                  icon={Cog}
                  label="Transmisión"
                  value={auto.transmision || 'A consultar'}
                  capitalize
                />
                <VehicleDetail
                  icon={Palette}
                  label="Color"
                  value={auto.color || '-'}
                  capitalize={Boolean(auto.color)}
                />
                <VehicleDetail
                  icon={MapPin}
                  label="Ubicación"
                  value={auto.ubicacion || 'Resistencia, Chaco'}
                />
              </dl>
            </section>
            </div>
            <section aria-labelledby="vehicle-description-heading" className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-dm-800 dark:bg-dm-900 sm:p-5">
              <h2 id="vehicle-description-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                Descripción
              </h2>
              <p className="whitespace-pre-line break-words text-sm leading-6 text-slate-600 [overflow-wrap:anywhere] dark:text-dm-200 sm:text-[15px]">
                {auto.descripcion?.trim() || 'Este vehículo no tiene una descripción cargada por el momento.'}
              </p>
            </section>
          </aside>
      </section>
    </div>
  );
}
