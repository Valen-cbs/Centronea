import { RotateCcw } from 'lucide-react';
import SegmentedTabs from './SegmentedTabs.jsx';
import SortSelect from './SortSelect.jsx';

const ORDER_OPTIONS = [
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
  { value: 'year_desc', label: 'Más recientes' },
  { value: 'year_asc', label: 'Más antiguos' },
];

const ESTADO_TABS = [
  { value: 'Todos', label: 'Todos' },
  { value: 'Nuevo', label: '0km' },
  { value: 'Usado', label: 'Usados' },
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
    <div className="glass-panel flex flex-col gap-3 sm:gap-4 p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
      {/* Título y Badge de Vehículos en la misma fila */}
      <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:gap-3 min-w-0">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate min-w-0">
          {filters.query?.trim() ? `Resultados para "${filters.query.trim()}"` : 'Catálogo de vehículos'}
        </h2>
        <span className="inline-flex items-center rounded-full bg-accent-500/10 px-2.5 py-0.5 sm:px-3 sm:py-1 text-xs font-semibold text-accent-700 dark:bg-accent-500/20 dark:text-accent-300 shrink-0">
          {total} {total === 1 ? 'vehículo' : 'vehículos'}
        </span>
      </div>

      {/* Controles de Filtros: Píldora de Estado + Ordenamiento + Limpiar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
        {/* Segmented Control iOS */}
        <SegmentedTabs
          tabs={ESTADO_TABS}
          activeTab={filters.estado}
          onChange={onEstadoChange}
          layoutId="catalogEstadoFilter"
          className="h-[38px] sm:h-10"
        />

        {/* Fila Ordenamiento + Limpiar */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <SortSelect
            value={filters.sortBy}
            onChange={onSortChange}
            options={ORDER_OPTIONS}
            ariaLabel="Ordenar catálogo"
            className="flex-1 sm:w-48"
          />

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              title="Restablecer filtros"
              className="group flex items-center justify-center gap-1.5 h-[38px] sm:h-10 px-3 sm:px-3.5 rounded-xl sm:rounded-2xl border border-rose-200/70 bg-rose-50/60 text-xs sm:text-sm font-semibold text-rose-600 transition-all hover:bg-rose-100 hover:border-rose-300 hover:text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-400 dark:hover:bg-rose-900/40 shrink-0 shadow-xs touch-manipulation"
            >
              <RotateCcw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-180" />
              <span className="hidden sm:inline">Limpiar</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

