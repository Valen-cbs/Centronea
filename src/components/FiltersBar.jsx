import { ArrowDownUp, ChevronDown, RotateCcw } from 'lucide-react';

const PRICE_OPTIONS = [
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
];

const CONDITION_OPTIONS = [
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
  const selectedPrice = PRICE_OPTIONS.find((option) => option.value === filters.sortBy)?.label ?? PRICE_OPTIONS[0].label;

  return (
    <div className="space-y-4 border-b border-slate-200 pb-4 pt-3 dark:border-white/10 sm:pt-5">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="min-w-0 break-words text-xl font-semibold leading-snug tracking-tight text-slate-900 sm:text-2xl dark:text-white">
          {filters.query?.trim() ? `Resultados para “${filters.query.trim()}”` : 'Catálogo de vehículos'}
        </h2>
        <span className="shrink-0 text-xs tabular-nums text-slate-500 sm:text-sm dark:text-dm-400">
          {total} {total === 1 ? 'vehículo' : 'vehículos'}
        </span>
      </div>

      <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        <div role="group" aria-label="Estado" className="grid w-full grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-white/[0.03] sm:inline-flex sm:w-auto">
          {CONDITION_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filters.estado === option.value}
              onClick={() => onEstadoChange?.(option.value)}
              className={`min-h-10 min-w-0 touch-manipulation rounded-lg px-4 text-[13px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 sm:text-sm ${filters.estado === option.value
                ? 'bg-accent-500/15 text-amber-900 dark:bg-accent-400/15 dark:text-accent-300'
                : 'text-slate-600 hover:text-slate-950 dark:text-dm-400 dark:hover:text-white'}`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
          <label className="relative inline-flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 text-[13px] text-slate-700 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-dm-200 sm:flex-none">
            <span className="inline-flex items-center gap-2 text-slate-500 dark:text-dm-400">
              <ArrowDownUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={hasActiveFilters ? 'hidden whitespace-nowrap sm:inline' : 'whitespace-nowrap'}>Ordenar por</span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-2">
              <span aria-hidden="true" className="whitespace-nowrap font-medium">{selectedPrice}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 dark:text-dm-400" aria-hidden="true" />
            </span>
            <select
              value={filters.sortBy}
              onChange={(event) => onSortChange?.(event.target.value)}
              aria-label="Precio"
              className="catalog-filter-select absolute inset-0 h-full w-full cursor-pointer touch-manipulation appearance-none rounded-lg opacity-0"
            >
              {PRICE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              aria-label="Restablecer filtros"
              className="inline-flex min-h-11 shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-dm-400 dark:hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Limpiar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
