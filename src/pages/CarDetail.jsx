import { ArrowLeft, CalendarDays, Gauge, ImageIcon, Tag } from 'lucide-react';
import { useEffect, useMemo } from 'react';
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

  const handleBackToCatalog = (e) => {
    if (window.history.length > 1) {
      e.preventDefault();
      navigate(-1);
    }
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
          Volver al catálogo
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
          Volver al catálogo
        </Link>

        <EmptyState
          title="No encontramos este vehículo"
          description="Puede que haya sido removido o que el enlace ya no esté disponible."
        />
      </div>
    );
  }

  return (
    <div className="section-shell space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/"
          onClick={handleBackToCatalog}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-900 dark:text-dm-300 dark:hover:text-white transition"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al catálogo
        </Link>

        <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-dm-700 bg-white/80 dark:bg-dm-900/80 px-4 py-2 text-xs font-semibold uppercase tracking-[0.28em] text-slate-500 dark:text-dm-400 shadow-sm backdrop-blur">
          <ImageIcon className="h-3.5 w-3.5 text-accent-500" />
          Detalle del vehículo
        </div>
      </div>

      <section className="relative overflow-hidden rounded-[2rem] border border-slate-200/80 dark:border-dm-800 bg-slate-50/60 dark:bg-dm-900/40 shadow-panel backdrop-blur">
        <div className="absolute left-[-4rem] top-[-3rem] h-64 w-64 rounded-full bg-accent-200/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-4rem] right-[-3rem] h-64 w-64 rounded-full bg-slate-400/10 blur-3xl pointer-events-none" />

        <div className="relative grid gap-8 p-4 sm:p-6 lg:grid-cols-[1.15fr_0.85fr] lg:p-8">
          {/* Gallery */}
          <CarDetailGallery
            photos={auto.fotos}
            marca={auto.marca}
            modelo={auto.modelo}
            carId={auto.id}
            primaryPhoto={auto.primaryPhoto}
          />

          {/* Details Sidebar */}
          <aside className="space-y-6">
            <div className="glass-panel space-y-6 rounded-[2rem] p-6 sm:p-7 shadow-md">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-[0.32em] text-accent-600 dark:text-accent-400">
                  {auto.marca}
                </p>
                <h1 className="font-['Fraunces'] text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-slate-950 dark:text-white">
                  {auto.modelo}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <span className="inline-flex items-center rounded-2xl bg-slate-100 dark:bg-dm-800 border border-slate-200/80 dark:border-dm-700 px-4 py-2 text-sm font-bold text-slate-900 dark:text-white shadow-sm">
                  {auto.estado}
                </span>
                <span className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 dark:bg-dm-800 border border-slate-200/80 dark:border-dm-700 px-4 py-2 text-sm font-bold text-slate-800 dark:text-dm-100 shadow-sm">
                  <CalendarDays className="h-4 w-4 text-accent-500" />
                  Año {auto.anio}
                </span>
                <span className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 dark:bg-dm-800 border border-slate-200/80 dark:border-dm-700 px-4 py-2 text-sm font-bold text-slate-800 dark:text-dm-100 shadow-sm">
                  <Gauge className="h-4 w-4 text-accent-500" />
                  <MileageDisplay value={auto.kilometros} estado={auto.estado} />
                </span>
              </div>

              {/* Precio publicado */}
              <div className="rounded-[2rem] border border-accent-200 dark:border-accent-500/30 bg-accent-50/70 dark:bg-accent-500/10 p-6 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-accent-700 dark:text-accent-400">
                  Precio publicado
                </p>
                <PriceDisplay
                  precioUSD={auto.precio}
                  precioARS={auto.precio_ars}
                  className="mt-2"
                  primaryClassName="text-3xl sm:text-4xl font-extrabold text-accent-700 dark:text-accent-400"
                  secondaryClassName="text-base font-medium text-slate-500 dark:text-dm-400"
                  emptyClassName="text-base font-medium text-slate-500 dark:text-dm-400"
                />
              </div>

              {/* Acciones principales */}
              <div className="space-y-3">
                <WhatsAppButton auto={auto} />
                <ShareCarButton auto={auto} />
              </div>
            </div>

            <div className="glass-panel rounded-[2rem] p-6 shadow-md">
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-slate-100 dark:bg-dm-800 p-3 text-slate-700 dark:text-accent-400">
                  <Tag className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Consulta directa</p>
                  <p className="text-sm text-slate-500 dark:text-dm-400">
                    El mensaje incluye el vehículo y el enlace directo para agilizar tu atención.
                  </p>
                </div>
              </div>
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
          <h2 className="font-['Fraunces'] text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
            Sobre esta unidad:
          </h2>
          <p className="text-base leading-8 text-slate-600 dark:text-dm-200 whitespace-pre-line">
            {auto.descripcion?.trim() || 'Este vehículo no tiene una descripción cargada por el momento.'}
          </p>
        </div>
      </section>
    </div>
  );
}
