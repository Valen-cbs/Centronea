import { forwardRef, useMemo } from 'react';
import { RotateCcw } from 'lucide-react';
import CarCard from './CarCard.jsx';
import EmptyState from './EmptyState.jsx';
import FiltersBar from './FiltersBar.jsx';
import LoadingGrid from './LoadingGrid.jsx';
import Pagination from './Pagination.jsx';
import type { AutoCatalogItem } from '../types/domain.js';
import type { CatalogFilters } from '../types/catalog.js';
import { hasActiveCatalogFilters } from '../lib/catalogFilters.js';

interface CatalogSectionProps {
  filters?: CatalogFilters;
  onEstadoChange?: (value: string) => void;
  onSortChange?: (value: string) => void;
  onResetFilters?: () => void;
  autos?: AutoCatalogItem[];
  loading?: boolean;
  isNavigating?: boolean;
  error?: string | null;
  pagination?: { page: number; totalPages: number; total: number; hasMore: boolean };
  onPageChange?: (page: number) => void;
  onRetry?: () => void;
}

const CatalogSection = forwardRef<HTMLElement, CatalogSectionProps>(function CatalogSection(
  {
    filters = { query: '', estado: 'Todos', sortBy: 'price_desc' },
    onEstadoChange,
    onSortChange,
    onResetFilters,
    autos = [],
    loading = false,
    isNavigating = false,
    error = null,
    pagination = { page: 1, totalPages: 1, total: 0, hasMore: false },
    onPageChange,
    onRetry,
  },
  ref,
) {
  const headlineText = useMemo(
    () => (filters.query ? `Resultados para "${filters.query}"` : 'Vehículos disponibles'),
    [filters.query],
  );

  const hasActiveFilters = useMemo(
    () => hasActiveCatalogFilters(filters),
    [filters],
  );

  return (
    <section id="catalogo" ref={ref} style={{ overflowAnchor: 'none' }} aria-label={headlineText} className="scroll-mt-28 space-y-6 xl:space-y-7 2xl:space-y-8">
      <FiltersBar
        filters={filters}
        onEstadoChange={onEstadoChange}
        onSortChange={onSortChange}
        total={pagination.total}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={onResetFilters}
      />

      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {loading ? 'Cargando vehículos…' : isNavigating ? 'Actualizando vehículos…' : error ? 'No se pudo actualizar el catálogo.' : `${pagination.total} vehículos. Página ${pagination.page} de ${pagination.totalPages}.`}
      </p>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400">
          {error}
          {onRetry && <button type="button" onClick={onRetry} disabled={loading} className="btn-secondary ml-3">Reintentar</button>}
        </div>
      )}

      {loading ? (
        <LoadingGrid catalog />
      ) : autos.length ? (
        <div
          key={`catalog-grid-${pagination.page}`}
          aria-busy={isNavigating}
          className={`grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:gap-6 transition-opacity duration-200 ${isNavigating ? 'opacity-75' : 'opacity-100'}`}
        >
          {autos.map((auto, index) => (
            <CarCard key={auto.id} auto={auto} priority={index === 0} />
          ))}
        </div>
      ) : !error ? (
        <EmptyState
          title="No se encontraron vehículos"
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={onResetFilters}
                className="btn-secondary inline-flex items-center gap-2 text-xs sm:text-sm"
              >
                <RotateCcw className="h-4 w-4" />
                Limpiar filtros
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
