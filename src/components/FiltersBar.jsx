import { RotateCcw } from 'lucide-react';

const ORDER_OPTIONS = [
  { value: 'price_desc', label: 'Más caro a más barato' },
  { value: 'price_asc', label: 'Más barato a más caro' },
  { value: 'year_desc', label: 'Año más nuevo' },
  { value: 'year_asc', label: 'Año más antiguo' },
];

export default function FiltersBar({
  filters,
  onEstadoChange,
  onSortChange,
  stockText,
  hasActiveFilters,
  onResetFilters,
}) {
  return (
    <div className="glass-panel flex flex-col gap-4 p-4 md:flex-row md:items-center md:justify-between">
      <div className="space-y-0.5">
        <p className="text-sm font-semibold text-slate-900 dark:text-white">
          {filters.query?.trim()
            ? `Búsqueda: "${filters.query.trim()}"`
            : hasActiveFilters
              ? 'Filtros aplicados'
              : 'Resultados disponibles'}
        </p>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-dm-400">
          {stockText}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-dm-200 shadow-sm transition hover:border-accent-500 hover:text-accent-600 dark:hover:border-accent-400 dark:hover:text-accent-400 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpiar filtros
          </button>
        )}

        <select
          value={filters.estado}
          onChange={(event) => onEstadoChange(event.target.value)}
          aria-label="Filtrar por estado"
          className="field-base !w-auto min-w-36 py-2.5 text-xs sm:text-sm"
        >
          <option value="Todos">Todos los estados</option>
          <option value="Nuevo">Nuevo</option>
          <option value="Usado">Usado</option>
        </select>

        <select
          value={filters.sortBy}
          onChange={(event) => onSortChange(event.target.value)}
          aria-label="Ordenar resultados"
          className="field-base !w-auto min-w-44 py-2.5 text-xs sm:text-sm"
        >
          {ORDER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
