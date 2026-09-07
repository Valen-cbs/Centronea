import { RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';

const ORDER_OPTIONS = [
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
  { value: 'year_desc', label: 'Más recientes' },
  { value: 'year_asc', label: 'Más antiguos' },
];

const ESTADO_TABS = [
  { value: 'Todos', label: 'Todos' },
  { value: 'Nuevo', label: '0km / Nuevos' },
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
    <div className="glass-panel flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
      {/* Título y Contador */}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {filters.query?.trim() ? `Resultados para "${filters.query.trim()}"` : 'Catálogo de vehículos'}
        </h2>
        <span className="inline-flex items-center justify-center rounded-full bg-accent-500/10 px-2.5 py-1 text-xs font-bold text-accent-700 dark:bg-accent-500/20 dark:text-accent-300">
          {total} {total === 1 ? 'resultado' : 'resultados'}
        </span>
      </div>

      {/* Controles de Filtro Segmentado iOS + Orden */}
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
        {/* Segmented Control con Píldora Deslizante (layoutId spring) */}
        <div className="relative inline-flex items-center p-1 rounded-2xl bg-slate-100/90 dark:bg-dm-800/90 border border-slate-200/80 dark:border-dm-700/80">
          {ESTADO_TABS.map((tab) => {
            const isSelected = filters.estado === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => onEstadoChange(tab.value)}
                className={`relative px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold transition-colors duration-200 z-10 select-none ${
                  isSelected
                    ? 'text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-dm-400 dark:hover:text-white'
                }`}
              >
                {isSelected && (
                  <motion.div
                    layoutId="activeFilterPill"
                    transition={{ type: 'spring', damping: 22, stiffness: 280 }}
                    className="absolute inset-0 rounded-xl bg-white dark:bg-dm-950 shadow-md border border-slate-200/60 dark:border-dm-700/80 -z-10"
                  />
                )}
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          {/* Selector de Orden */}
          <select
            value={filters.sortBy}
            onChange={(event) => onSortChange(event.target.value)}
            aria-label="Ordenar resultados"
            className="field-base flex-1 sm:w-auto rounded-xl py-2 pl-3 pr-7 text-xs sm:text-sm cursor-pointer hover:border-slate-300 dark:hover:border-dm-600 font-medium"
          >
            {ORDER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          {/* Botón Limpiar */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              title="Restablecer filtros"
              className="group flex items-center justify-center gap-1.5 rounded-xl border border-rose-200/60 bg-rose-50/50 px-3 py-2 text-xs sm:text-sm font-medium text-rose-600 transition-all hover:bg-rose-100 hover:text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-400 dark:hover:bg-rose-900/40"
            >
              <RotateCcw className="h-3.5 w-3.5 transition-transform group-hover:-rotate-180" />
              <span className="hidden sm:inline">Limpiar</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
