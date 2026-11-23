import type { CatalogFilters } from '../types/catalog.js';
import { RotateCcw } from 'lucide-react';
import FilterMenu from './FilterMenu.jsx';
import { CATALOG_ROTATION_SORT, DEFAULT_CATALOG_FILTERS, hasActiveCatalogFilters } from '../lib/catalogFilters.js';

const PRICE_SORT_LABEL = 'Ordenar por precio';

const PRICE_OPTIONS = [
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
  {
    value: CATALOG_ROTATION_SORT,
    label: 'Rotación por precio',
    shortLabel: PRICE_SORT_LABEL,
    description: 'Mezcla rotativa que da más lugar a los vehículos de mayor precio.',
  },
];

const CONDITION_OPTIONS = [
  { value: DEFAULT_CATALOG_FILTERS.estado, label: 'Todos' },
  { value: 'Nuevo', label: '0km' },
  { value: 'Usado', label: 'Usados' },
];

const GROUP_CLASS = 'gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5 dark:border-white/10 dark:bg-white/[0.03] sm:gap-1 sm:p-1';
const OPTION_CLASS = 'min-h-[38px] min-w-0 touch-manipulation whitespace-nowrap rounded-lg px-0.5 text-xs font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 min-[390px]:text-[13px] sm:px-3 sm:font-semibold';
const selectedClass = (selected: boolean) => selected
  ? 'bg-accent-500/10 text-amber-900 dark:bg-accent-400/10 dark:text-accent-300 sm:bg-accent-500/15 dark:sm:bg-accent-400/15'
  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950 dark:text-dm-400 dark:hover:bg-white/5 dark:hover:text-white';

export default function FiltersBar({
  filters,
  onEstadoChange,
  onSortChange,
  total = 0,
  onResetFilters,
}: {
  filters: CatalogFilters;
  onEstadoChange?: (value: string) => void;
  onSortChange?: (value: string) => void;
  total?: number;
  onResetFilters?: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-slate-200 pb-3 pt-2 dark:border-white/10 sm:gap-y-3 sm:pb-4 sm:pt-4 lg:flex-nowrap">
      <div className="flex min-w-0 w-full items-baseline justify-between gap-3 lg:w-auto lg:flex-1 lg:justify-start">
        <h2 className="min-w-0 break-words text-lg font-semibold leading-snug tracking-tight text-slate-900 sm:text-xl dark:text-white">
          {filters.query?.trim() ? `Resultados para “${filters.query.trim()}”` : 'Catálogo de vehículos'}
        </h2>
        <span className="shrink-0 text-xs tabular-nums text-slate-500 sm:text-sm dark:text-dm-400">
          {total} {total === 1 ? 'vehículo' : 'vehículos'}
        </span>
      </div>

      <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:flex sm:w-auto lg:shrink-0">
        <div role="group" aria-label="Estado" className={`col-span-2 flex min-w-0 flex-1 items-center sm:grid sm:flex-none sm:grid-cols-3 ${GROUP_CLASS}`}>
          {CONDITION_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={filters.estado === option.value}
              onClick={() => onEstadoChange?.(option.value)}
              className={`flex-1 ${OPTION_CLASS} ${selectedClass(filters.estado === option.value)}`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="catalog-price-sort min-w-0 sm:w-[180px] lg:w-auto">
          <FilterMenu value={filters.sortBy || DEFAULT_CATALOG_FILTERS.sortBy} options={PRICE_OPTIONS} onChange={onSortChange} label={PRICE_SORT_LABEL} />
        </div>
          <button
            type="button"
            onClick={onResetFilters}
            aria-label="Restablecer filtros"
            title="Limpiar filtros"
            disabled={!hasActiveCatalogFilters(filters)}
            className="inline-flex min-h-[38px] min-w-[38px] shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-600 disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-slate-600 dark:text-dm-400 dark:hover:bg-white/5 dark:hover:text-white dark:disabled:hover:text-dm-400 sm:min-h-[46px] sm:px-2.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Limpiar</span>
          </button>
      </div>
    </div>
  );
}
