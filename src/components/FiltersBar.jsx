import { RotateCcw } from 'lucide-react';

const ORDER_OPTIONS = [
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
  { value: 'year_desc', label: 'Más recientes' },
  { value: 'year_asc', label: 'Más antiguos' },
];

export default function FiltersBar({
  filters,
  onEstadoChange,
  onSortChange,
  total = 0,
  hasActiveFilters,
  onResetFilters,
}) {
  return (
    <div className="glass-panel flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
      {/* Título y Badge */}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {filters.query?.trim() ? `Resultados para "${filters.query.trim()}"` : 'Catálogo de vehículos'}
        </h2>
        <span className="inline-flex items-center justify-center rounded-full bg-accent-500/10 px-2.5 py-1 text-xs font-bold text-accent-700 dark:bg-accent-500/20 dark:text-accent-300">
          {total} {total === 1 ? 'resultado' : 'resultados'}
        </span>
      </div>

      {/* Controles */}
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="group flex flex-1 sm:flex-none items-center justify-center gap-2 rounded-xl border border-rose-200/60 bg-rose-50/50 px-4 py-2.5 text-sm font-medium text-rose-600 transition-all hover:bg-rose-100 hover:text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-400 dark:hover:bg-rose-900/40 dark:hover:text-rose-300"
          >
            <RotateCcw className="h-4 w-4 transition-transform group-hover:-rotate-180" />
            Limpiar filtros
          </button>
        )}

        <div className="flex w-full sm:w-auto flex-1 sm:flex-none gap-2.5">
          <select
            value={filters.estado}
            onChange={(event) => onEstadoChange(event.target.value)}
            aria-label="Filtrar por estado"
            className="field-base flex-1 sm:w-auto rounded-xl py-2.5 pl-3 pr-7 text-xs sm:text-sm cursor-pointer hover:border-slate-300 dark:hover:border-dm-600"
          >
            <option value="Todos">Estado</option>
            <option value="Nuevo">Nuevos</option>
            <option value="Usado">Usados</option>
          </select>

          <select
            value={filters.sortBy}
            onChange={(event) => onSortChange(event.target.value)}
            aria-label="Ordenar resultados"
            className="field-base flex-1 sm:w-auto rounded-xl py-2.5 pl-3 pr-7 text-xs sm:text-sm cursor-pointer hover:border-slate-300 dark:hover:border-dm-600"
          >
            {ORDER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
