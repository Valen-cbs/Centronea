import { ChevronDown, RotateCcw } from 'lucide-react';

const PRICE_OPTIONS = [
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
];

const CONDITION_OPTIONS = [
  { value: 'Todos', label: 'Todos' },
  { value: 'Nuevo', label: '0km' },
  { value: 'Usado', label: 'Usados' },
];

function CatalogSelect({ label, value, onChange, options }) {
  const selectedLabel = options.find((option) => option.value === value)?.label ?? options[0].label;

  return (
    <label className="min-w-0 flex-1">
      <span className="mb-0.5 block text-[10px] font-semibold leading-none text-slate-500 dark:text-dm-400">{label}</span>
      <span className="relative flex h-[38px] items-center rounded-xl border border-slate-200 bg-white shadow-xs transition-colors hover:border-accent-400 focus-within:border-accent-500 focus-within:ring-2 focus-within:ring-accent-500/20 sm:h-10 dark:border-dm-700 dark:bg-dm-950 dark:hover:border-accent-500">
        <span aria-hidden="true" className="min-w-0 truncate pl-2 pr-5 text-[13.5px] font-medium text-slate-900 sm:text-sm dark:text-dm-100">
          {selectedLabel}
        </span>
        <select
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          aria-label={label}
          className="catalog-filter-select absolute inset-0 h-full w-full cursor-pointer appearance-none rounded-xl opacity-0"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-dm-400" aria-hidden="true" />
      </span>
    </label>
  );
}

export default function FiltersBar({
  filters,
  onEstadoChange,
  onSortChange,
  total = 0,
  hasActiveFilters,
  onResetFilters,
}) {
  return (
    <div className="glass-panel flex flex-col gap-2 px-3 py-2.5 sm:px-4 sm:py-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 items-center justify-between gap-2 lg:justify-start">
        <h2 className="min-w-0 truncate text-sm font-bold text-slate-900 sm:text-lg dark:text-white">
          {filters.query?.trim() ? `Resultados para "${filters.query.trim()}"` : 'Catálogo de vehículos'}
        </h2>
        <span className="shrink-0 rounded-full bg-accent-500/10 px-2 py-0.5 text-[10px] font-semibold text-accent-700 dark:bg-accent-500/20 dark:text-accent-300">
          {total} {total === 1 ? 'vehículo' : 'vehículos'}
        </span>
      </div>

      <div className={`grid min-w-0 items-end gap-2 ${hasActiveFilters
        ? 'grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_38px] lg:w-[390px] sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)_auto]'
        : 'grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:w-[270px]'}`}>
        <CatalogSelect label="Estado" value={filters.estado} onChange={onEstadoChange} options={CONDITION_OPTIONS} />
        <CatalogSelect label="Precio" value={filters.sortBy} onChange={onSortChange} options={PRICE_OPTIONS} />
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            title="Restablecer filtros"
            aria-label="Restablecer filtros"
            className="group flex h-[38px] shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-rose-200/70 bg-rose-50/60 px-2.5 text-xs font-semibold text-rose-600 shadow-xs transition-all hover:border-rose-300 hover:bg-rose-100 hover:text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-400 dark:hover:bg-rose-900/40 sm:h-10 sm:px-3.5 sm:text-sm"
          >
            <RotateCcw className="h-3.5 w-3.5 transition-transform duration-300 group-hover:-rotate-180" aria-hidden="true" />
            <span className="hidden sm:inline">Limpiar</span>
          </button>
        )}
      </div>
    </div>
  );
}
