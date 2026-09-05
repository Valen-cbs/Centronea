import { forwardRef, useMemo } from 'react';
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
    autos = [],
    loading = false,
    error = null,
    pagination = { page: 1, totalPages: 1, total: 0, hasMore: false },
    onPageChange,
  },
  ref,
) {
  const headlineText = useMemo(
    () => (filters.query ? `Resultados para "${filters.query}"` : 'Vehículos disponibles'),
    [filters.query],
  );

  return (
    <section id="catalogo" ref={ref} className="scroll-mt-28 space-y-6">
      <FiltersBar
        filters={filters}
        onEstadoChange={onEstadoChange}
        onSortChange={onSortChange}
        total={pagination.total}
      />

      <div className="flex items-center justify-between">
        <h2 className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
          {headlineText}
        </h2>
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
