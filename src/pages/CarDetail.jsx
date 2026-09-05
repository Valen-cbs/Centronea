import { ArrowLeft, CalendarDays, Gauge, ImageIcon, MessageCircle, Tag } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import EmptyState from '../components/EmptyState.jsx';
import MileageDisplay from '../components/MileageDisplay.jsx';
import PriceDisplay from '../components/PriceDisplay.jsx';
import { useAutoDetail } from '../hooks/useAutoDetail.js';
import { DEFAULT_CAR_IMAGE_URL as FALLBACK_PHOTO } from '../lib/storage.js';

function buildWhatsappHref(auto, currentUrl) {
  const message = `Hola Centronea, me interesa consultar por el estado y disponibilidad de este auto: ${auto.marca} ${auto.modelo} ${auto.anio}. URL: ${currentUrl}`;
  return `https://wa.me/543624966677?text=${encodeURIComponent(message)}`;
}

function DetailSkeleton() {
  return (
    <div className="section-shell space-y-8">
      <div className="h-6 w-40 rounded-full skeleton" />

      <section className="glass-panel overflow-hidden p-4 shadow-md sm:p-6 lg:p-8">
        <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-4">
            <div className="aspect-[4/3] rounded-[2rem] skeleton" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="aspect-[4/3] rounded-2xl skeleton" />
              ))}
            </div>
          </div>

          <div className="space-y-5">
            <div className="h-5 w-24 rounded-full skeleton" />
            <div className="h-10 w-4/5 rounded-2xl skeleton" />
            <div className="h-24 rounded-[2rem] skeleton" />
            <div className="h-14 rounded-2xl skeleton" />
            <div className="h-40 rounded-[2rem] skeleton" />
          </div>
        </div>
      </section>
    </div>
  );
}

export default function CarDetail() {
  const { id } = useParams();
  const location = useLocation();
  const { auto, loading, error } = useAutoDetail(id);
  const [selectedImage, setSelectedImage] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [id]);

  useEffect(() => {
    setSelectedImage(0);
  }, [auto?.id]);

  const photos = auto?.fotos?.length ? auto.fotos : [FALLBACK_PHOTO];
  const activePhoto = photos[selectedImage] ?? photos[0];
  const currentUrl =
    typeof window !== 'undefined'
      ? window.location.href
      : `https://centronea.com${location.pathname}`;

  const whatsappHref = useMemo(() => {
    if (!auto) return '#';
    return buildWhatsappHref(auto, currentUrl);
  }, [auto, currentUrl]);

  if (loading) {
    return <DetailSkeleton />;
  }

  if (error) {
    return (
      <div className="section-shell space-y-6">
        <Link
          to="/"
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
          
          {/* Photos */}
          <div className="space-y-4">
            <div className="overflow-hidden rounded-[2rem] border border-slate-200/80 dark:border-dm-800 bg-white dark:bg-dm-950 shadow-md">
              <img
                src={activePhoto}
                alt={`${auto.marca} ${auto.modelo}`}
                className="aspect-[4/3] w-full object-cover"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {photos.map((photo, index) => (
                <button
                  key={`${auto.id}-detail-photo-${index}`}
                  type="button"
                  onClick={() => setSelectedImage(index)}
                  className={`overflow-hidden rounded-2xl border bg-white dark:bg-dm-950 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                    index === selectedImage
                      ? 'border-accent-500 ring-4 ring-accent-500/20 dark:border-accent-400'
                      : 'border-slate-200 dark:border-dm-800 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={photo}
                    alt={`${auto.marca} ${auto.modelo} foto ${index + 1}`}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          {/* Details Sidebar */}
          <aside className="space-y-6">
            <div className="glass-panel space-y-6 rounded-[2rem] p-6 sm:p-7 shadow-md">
              
              {/* Marca arriba de todo y Nombre / Modelo abajo */}
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-[0.32em] text-accent-600 dark:text-accent-400">
                  {auto.marca}
                </p>
                <h1 className="font-['Fraunces'] text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-slate-950 dark:text-white">
                  {auto.modelo}
                </h1>
              </div>

              {/* Badges de Usado, Año y Km más grandes y destacados (sin cuadrados duplicados abajo) */}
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
                  <MileageDisplay value={auto.kilometros} />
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

              {/* Botón WhatsApp */}
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 px-4 py-4 text-base font-semibold text-white shadow-md shadow-emerald-600/20 transition hover:-translate-y-0.5 focus:outline-none focus:ring-4 focus:ring-emerald-200 dark:focus:ring-emerald-900"
              >
                <MessageCircle className="h-5 w-5" />
                Consultar por WhatsApp
              </a>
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
            Todo lo que necesitas saber sobre esta unidad
          </h2>
          <p className="text-base leading-8 text-slate-600 dark:text-dm-200 whitespace-pre-line">
            {auto.descripcion?.trim() || 'Este vehículo no tiene una descripción cargada por el momento.'}
          </p>
        </div>
      </section>
    </div>
  );
}
