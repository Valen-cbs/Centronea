import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';

import CarCard from '../components/CarCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import FiltersBar from '../components/FiltersBar.jsx';
import LoadingGrid from '../components/LoadingGrid.jsx';
import SearchBar from '../components/SearchBar.jsx';
import { useAutosCatalog } from '../hooks/useAutosCatalog.js';
import heroImage from '../assets/hero-car.png';

export default function Home() {
  const location = useLocation();
  const navigate = useNavigate();
  const catalogSectionRef = useRef(null);
  const shouldScrollToCatalogRef = useRef(false);
  const [filters, setFilters] = useState({
    query: '',
    estado: 'Todos',
    sortBy: 'price_desc',
  });
  const [page, setPage] = useState(1);
  const submittedQuery = filters.query;
  const databaseFilters = useMemo(
    () => ({ ...filters, page, pageSize: 12 }),
    [filters, page],
  );

  const { autos, loading, error, pagination } = useAutosCatalog(databaseFilters);

  // Featured cars: from admin config (localStorage) or top 3-5 most expensive autos
  const heroCars = useMemo(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('centronea_hero_cars'));
      if (Array.isArray(stored) && stored.length >= 3) {
        const valid = stored.filter((c) => c && c.id && c.marca);
        if (valid.length >= 3) return valid;
      }
    } catch {}
    if (Array.isArray(autos) && autos.length > 0) {
      return autos.slice(0, 5);
    }
    return [];
  }, [autos]);

  const scrollToCatalog = useCallback(() => {
    const el = catalogSectionRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 132;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = Math.max(0, top);
    document.body.scrollTop = Math.max(0, top);
  }, []);

  const pageNumbers = useMemo(
    () => Array.from({ length: pagination.totalPages }, (_, i) => i + 1),
    [pagination.totalPages],
  );

  const headlineText = useMemo(
    () => (submittedQuery ? `Resultados para "${submittedQuery}"` : 'Vehículos disponibles'),
    [submittedQuery],
  );

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    const tid = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(tid);
  }, [location.hash, loading]);

  useEffect(() => {
    setPage(1);
  }, [submittedQuery, filters.estado, filters.sortBy]);

  useEffect(() => {
    if (!shouldScrollToCatalogRef.current || loading || pagination.page !== page) return;
    const tid = window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        scrollToCatalog();
        shouldScrollToCatalogRef.current = false;
      });
    }, 0);
    return () => window.clearTimeout(tid);
  }, [loading, page, pagination.page, scrollToCatalog]);

  const handlePageChange = useCallback(
    (nextPage) => {
      const target = Math.min(Math.max(nextPage, 1), pagination.totalPages);
      if (loading || target === page) return;
      shouldScrollToCatalogRef.current = true;
      setPage(target);
      scrollToCatalog();
    },
    [loading, page, pagination.totalPages, scrollToCatalog],
  );

  const handleSearch = useCallback(
    (query) => {
      const next = query.trim();
      if (next === filters.query) {
        shouldScrollToCatalogRef.current = false;
        window.requestAnimationFrame(scrollToCatalog);
        return;
      }
      shouldScrollToCatalogRef.current = true;
      startTransition(() => {
        setPage(1);
        setFilters((p) => ({ ...p, query: next }));
      });
    },
    [filters.query, scrollToCatalog],
  );

  const hasHeroCars = heroCars.length >= 3;

  return (
    <div className="section-shell space-y-8 sm:space-y-12 pb-16">

      {/* ===== HERO / CARRUSEL LIMPIO Y MINIMALISTA ===== */}
      <section>
        {hasHeroCars ? (
          <div>
            {/* Carrusel de ancho completo, cinematográfico y full responsive */}
            <div className="relative w-full h-[280px] xs:h-[320px] sm:h-[400px] md:h-[460px] lg:h-[500px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-slate-200/80 dark:border-white/10 bg-slate-950">
              <Swiper
                modules={[Autoplay, Pagination]}
                pagination={{ clickable: true, dynamicBullets: true }}
                autoplay={{ delay: 6000, disableOnInteraction: false }}
                speed={800}
                loop={true}
                className="w-full h-full"
              >
                {heroCars.map((car) => {
                  const imageUrl = car.fotos?.[0] || heroImage;
                  return (
                    <SwiperSlide
                      key={car.id}
                      onClick={() => navigate(`/auto/${car.id}`)}
                      className="relative h-full w-full cursor-pointer group select-none"
                    >
                      {/* Imagen principal de fondo */}
                      <img
                        src={imageUrl}
                        alt={`${car.marca} ${car.modelo}`}
                        className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                      />

                      {/* Degradado oscuro para máxima legibilidad sin mezclar colores */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 sm:from-black/80 sm:via-black/20 sm:to-transparent" />

                      {/* Solo nombre del vehículo y foto, limpio y elegante */}
                      <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 md:p-12 z-10">
                        <div className="max-w-2xl transform transition-transform duration-300 group-hover:translate-x-1">
                          <h2 className="font-['Fraunces'] text-2xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white drop-shadow-md leading-tight">
                            {car.marca}{' '}
                            <span className="text-accent-400 font-semibold">
                              {car.modelo}
                            </span>
                          </h2>
                          <p className="mt-1 sm:mt-1.5 text-xs sm:text-sm md:text-base font-medium text-slate-300 drop-shadow">
                            Año {car.anio}
                          </p>
                        </div>
                      </div>
                    </SwiperSlide>
                  );
                })}
              </Swiper>
            </div>

            {/* Barra de búsqueda debajo del carrusel */}
            <div className="mt-4 sm:mt-6 max-w-2xl mx-auto">
              <div className="glass-panel p-2.5 sm:p-4">
                <SearchBar value={filters.query} onSearch={handleSearch} />
              </div>
            </div>
          </div>
        ) : (
          /* Fallback Hero Card (cuando aún está cargando o no hay destacados) */
          <div className="glass-panel relative overflow-hidden p-6 sm:p-10 shadow-md">
            <div className="relative z-10 flex flex-col items-center text-center max-w-xl mx-auto space-y-4">
              <div className="h-16 w-36 sm:h-20 sm:w-44 flex items-center justify-center">
                <img
                  src={heroImage}
                  alt="Centronea Automotores"
                  className="h-full w-full object-contain"
                />
              </div>
              <h1 className="font-['Fraunces'] text-2xl sm:text-4xl font-bold text-slate-950 dark:text-white">
                Catálogo de Autos
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-dm-300">
                Encontrá tu próximo vehículo con la mayor confianza y respaldo institucional.
              </p>
              <div className="w-full pt-2">
                <SearchBar value={filters.query} onSearch={handleSearch} />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ===== CATALOG SECTION ===== */}
      <section id="catalogo" ref={catalogSectionRef} className="scroll-mt-28 space-y-6">
        <FiltersBar
          filters={filters}
          onEstadoChange={(estado) => setFilters((p) => ({ ...p, estado }))}
          onSortChange={(sortBy) => setFilters((p) => ({ ...p, sortBy }))}
          total={pagination.total}
        />

        <div className="flex items-center justify-between">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">{headlineText}</h2>
          <span className="text-xs uppercase tracking-[0.2em] text-slate-400 dark:text-dm-500">
            {pagination.total} vehículo{pagination.total === 1 ? '' : 's'}
          </span>
        </div>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400">
            {error}
          </div>
        )}

        {loading ? (
          <LoadingGrid />
        ) : autos.length ? (
          <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {autos.map((auto) => (
              <CarCard key={auto.id} auto={auto} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No encontramos vehículos"
            description="Probá ajustando los filtros o realizando otra búsqueda para obtener resultados."
          />
        )}

        {pagination.totalPages > 1 && (
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/80 dark:border-dm-800 dark:bg-dm-900/60 px-4 py-3 shadow-sm lg:flex-row">
            <p className="text-sm font-medium text-slate-600 dark:text-dm-300">
              Página <span className="font-semibold text-slate-900 dark:text-white">{pagination.page}</span> de{' '}
              <span className="font-semibold text-slate-900 dark:text-white">{pagination.totalPages}</span>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={loading || pagination.page <= 1}
                onClick={() => handlePageChange(pagination.page - 1)}
                className="btn-secondary h-10 px-4 text-sm"
              >
                Anterior
              </button>
              {pageNumbers.map((n) => {
                const isActive = n === pagination.page;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={loading || isActive}
                    onClick={() => handlePageChange(n)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex h-10 min-w-10 items-center justify-center rounded-2xl px-3 text-sm font-semibold transition focus:outline-none focus:ring-4 ${
                      isActive
                        ? 'bg-slate-950 text-white shadow-md shadow-slate-950/20 dark:bg-accent-500 dark:text-dm-950'
                        : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 dark:border-dm-700 dark:bg-dm-800 dark:text-dm-200 dark:hover:border-dm-600'
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={loading || !pagination.hasMore}
                onClick={() => handlePageChange(pagination.page + 1)}
                className="btn-primary h-10 px-4 text-sm"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </section>

    </div>
  );
}
