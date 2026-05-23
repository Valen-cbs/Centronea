import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import CarCard from '../components/CarCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import FiltersBar from '../components/FiltersBar.jsx';
import LoadingGrid from '../components/LoadingGrid.jsx';
import SearchBar from '../components/SearchBar.jsx';
import { useAutos } from '../hooks/useAutos.js';
import { useCatalogFilters } from '../hooks/useCatalogFilters.js';
import heroImage from '../assets/hero-car.png';

export default function Home() {
  const location = useLocation();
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
    () => ({
      ...filters,
      page,
      pageSize: 12,
    }),
    [filters, page],
  );

  const { autos, loading, error, pagination } = useAutos(databaseFilters);
  const { filteredAutos } = useCatalogFilters(autos, databaseFilters, { mode: 'server' });

  const scrollToCatalog = useCallback(() => {
    const catalogSection = catalogSectionRef.current;

    if (!catalogSection) return;

    const headerOffset = 132;
    const catalogTop = catalogSection.getBoundingClientRect().top + window.scrollY - headerOffset;

    window.scrollTo({ top: Math.max(0, catalogTop), left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = Math.max(0, catalogTop);
    document.body.scrollTop = Math.max(0, catalogTop);
  }, []);

  const pageNumbers = useMemo(
    () => Array.from({ length: pagination.totalPages }, (_, index) => index + 1),
    [pagination.totalPages],
  );

  const headlineText = useMemo(
    () => (submittedQuery ? `Resultados para "${submittedQuery}"` : 'Vehículos destacados'),
    [submittedQuery],
  );

  useEffect(() => {
    if (!location.hash) return;
    const sectionId = location.hash.replace('#', '');
    const timeoutId = window.setTimeout(() => {
      const target = document.getElementById(sectionId);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timeoutId);
  }, [location.hash, loading]);

  useEffect(() => {
    setPage(1);
  }, [submittedQuery, filters.estado, filters.sortBy]);

  useEffect(() => {
    if (!shouldScrollToCatalogRef.current || loading || pagination.page !== page) return;

    const timeoutId = window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        scrollToCatalog();
        shouldScrollToCatalogRef.current = false;
      });
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [loading, page, pagination.page, scrollToCatalog]);

  const handlePageChange = useCallback(
    (nextPage) => {
      const targetPage = Math.min(Math.max(nextPage, 1), pagination.totalPages);

      if (loading || targetPage === page) return;

      shouldScrollToCatalogRef.current = true;
      setPage(targetPage);
      scrollToCatalog();
    },
    [loading, page, pagination.totalPages, scrollToCatalog],
  );

  const handleSearch = useCallback(
    (query) => {
      const nextQuery = query.trim();

      if (nextQuery === filters.query) {
        shouldScrollToCatalogRef.current = false;
        window.requestAnimationFrame(scrollToCatalog);
        return;
      }

      shouldScrollToCatalogRef.current = true;

      startTransition(() => {
        setPage(1);
        setFilters((prev) => ({ ...prev, query: nextQuery }));
      });
    },
    [filters.query, scrollToCatalog],
  );

  return (
    <div className="section-shell space-y-12">
      
      {/* SECCIÓN HERO */}
      <section>
        <div className="glass-panel relative overflow-hidden px-6 py-10 shadow-md sm:px-8 lg:px-12">
          <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-accent-200/30 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-48 w-48 rounded-full bg-brand-200/40 blur-3xl" />

          <div className="relative z-10 grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-center">
            <div className="space-y-6">
              <h1 className="max-w-3xl font-['Fraunces'] text-4xl font-semibold leading-tight text-slate-950 sm:text-5xl">
                CATÁLOGO DE AUTOS
              </h1>
              <SearchBar
                value={filters.query}
                onSearch={handleSearch}
              />
            </div>

            <div className="relative mx-auto flex max-w-md justify-center">
              <div className="absolute inset-0 rounded-[2.5rem] bg-gradient-to-br from-brand-900 to-slate-900 blur-2xl opacity-15" />
              <div className="relative animate-float rounded-[2.5rem] border border-white/60 bg-white/70 p-4 shadow-panel backdrop-blur flex items-center justify-center">
                <img
                  src={heroImage}
                  alt="Logo Centronea"
                  className="h-auto w-full max-h-[200px] rounded-[2rem] object-contain"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECCIÓN CATÁLOGO */}
      <section id="catalogo" ref={catalogSectionRef} className="scroll-mt-32 space-y-6">
        <FiltersBar
          filters={filters}
          onEstadoChange={(estado) => setFilters((prev) => ({ ...prev, estado }))}
          onSortChange={(sortBy) => setFilters((prev) => ({ ...prev, sortBy }))}
          total={pagination.total}
        />

        <h2 className="text-2xl font-semibold text-slate-950">{headlineText}</h2>

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {loading ? (
          <LoadingGrid />
        ) : filteredAutos.length ? (
          <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredAutos.map((auto) => (
              <CarCard key={auto.id} auto={auto} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No encontramos vehículos"
            description="Probá ajustando los filtros para obtener más resultados."
          />
        )}

        {pagination.totalPages > 1 && (
          <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 shadow-sm lg:flex-row">
            <p className="text-sm font-semibold text-slate-600">
              Pagina {pagination.page} de {pagination.totalPages}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={loading || pagination.page <= 1}
                onClick={() => handlePageChange(pagination.page - 1)}
                className="inline-flex h-10 items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:text-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Anterior
              </button>
              {pageNumbers.map((pageNumber) => {
                const isActive = pageNumber === pagination.page;

                return (
                  <button
                    key={pageNumber}
                    type="button"
                    disabled={loading || isActive}
                    onClick={() => handlePageChange(pageNumber)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex h-10 min-w-10 items-center justify-center rounded-2xl px-3 text-sm font-semibold transition focus:outline-none focus:ring-4 ${
                      isActive
                        ? 'bg-slate-950 text-white shadow-md shadow-slate-950/20 focus:ring-slate-200'
                        : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:-translate-y-0.5 hover:border-brand-300 hover:text-brand-700 focus:ring-brand-100 disabled:cursor-not-allowed disabled:opacity-50'
                    }`}
                  >
                    {pageNumber}
                  </button>
                );
              })}
              <button
                type="button"
                disabled={loading || !pagination.hasMore}
                onClick={() => handlePageChange(pagination.page + 1)}
                className="inline-flex h-10 items-center justify-center rounded-2xl bg-accent-500 px-4 text-sm font-semibold text-white shadow-md shadow-accent-500/20 transition hover:-translate-y-0.5 hover:bg-accent-600 focus:outline-none focus:ring-4 focus:ring-accent-200 disabled:cursor-not-allowed disabled:opacity-50"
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
