import { forwardRef, useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import CarCard from './CarCard.jsx';
import EmptyState from './EmptyState.jsx';
import FiltersBar from './FiltersBar.jsx';
import LoadingGrid from './LoadingGrid.jsx';
import Pagination from './Pagination.jsx';

const CatalogSection = forwardRef(function CatalogSection(
  {
    filters,
    onEstadoChange,
    onSortChange,
    onResetFilters,
    autos = [],
    loading = false,
    error = null,
    pagination = { page: 1, totalPages: 1, total: 0, hasMore: false },
    onPageChange,
    onRetry,
  },
  ref,
) {
  const reduceMotion = useReducedMotion();
  const headlineText = useMemo(
    () => (filters.query ? `Resultados para "${filters.query}"` : 'Vehículos disponibles'),
    [filters.query],
  );

  const hasActiveFilters = useMemo(
    () => Boolean(filters.query?.trim() || filters.estado !== 'Todos' || filters.sortBy !== 'price_desc'),
    [filters.query, filters.estado, filters.sortBy],
  );

  return (
    <section id="catalogo" ref={ref} aria-label={headlineText} className="scroll-mt-28 space-y-6">
      <FiltersBar
        filters={filters}
        onEstadoChange={onEstadoChange}
        onSortChange={onSortChange}
        total={pagination.total}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={onResetFilters}
      />

      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {loading ? 'Cargando vehículos…' : error ? 'No se pudo actualizar el catálogo.' : `${pagination.total} vehículos. Página ${pagination.page} de ${pagination.totalPages}.`}
      </p>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400">
          {error}
          {onRetry && <button type="button" onClick={onRetry} disabled={loading} className="btn-secondary ml-3">Reintentar</button>}
        </div>
      )}

      {loading ? (
        <LoadingGrid />
      ) : autos.length ? (
        <div className="grid grid-cols-1 items-stretch gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {autos.map((auto, index) => (
            <motion.div
              key={auto.id}
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.32,
                delay: Math.min(index * 0.04, 0.28),
                ease: 'easeOut',
              }}
              style={{
                contentVisibility: 'auto',
                containIntrinsicSize: '0 450px',
              }}
              className="h-full transform-gpu"
            >
              <CarCard auto={auto} priority={index < 4} />
            </motion.div>
          ))}
        </div>
      ) : !error ? (
        <EmptyState
          title="No encontramos vehículos"
          description="Probá ajustando los filtros o realizando otra búsqueda para obtener resultados."
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="btn-secondary inline-flex items-center gap-2 text-xs sm:text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                Limpiar filtros y ver catálogo completo
              </button>
            ) : null
          }
        />
      ) : null}

      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        hasMore={pagination.hasMore}
        loading={loading}
        onPageChange={onPageChange}
        variant="catalog"
      />
    </section>
  );
});

export default CatalogSection;
