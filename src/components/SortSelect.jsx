import { ArrowUpDown, ChevronDown } from 'lucide-react';

export default function SortSelect({
  value,
  onChange,
  options = [],
  ariaLabel = 'Ordenar resultados',
  className = '',
  size = 'default', // 'default' | 'admin'
}) {
  const isDefault = size === 'default';

  return (
    <div className={`group relative flex items-center ${className}`}>
      {/* Icono de orden */}
      <ArrowUpDown className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 dark:text-dm-400 group-hover:text-accent-600 dark:group-hover:text-accent-400 transition-colors z-10 shrink-0" />

      {/* Select con estilo unificado glassmorphic */}
      <select
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        aria-label={ariaLabel}
        className={`w-full appearance-none pl-9 sm:pl-10 pr-9 sm:pr-9.5 text-xs sm:text-sm font-semibold bg-slate-100/90 dark:bg-dm-800/90 border border-slate-200/80 dark:border-dm-700/80 hover:border-slate-300 dark:hover:border-dm-600 focus:border-accent-500 dark:focus:border-accent-400 focus:bg-white dark:focus:bg-dm-900 focus:outline-none focus:ring-4 focus:ring-accent-500/15 text-slate-800 dark:text-dm-100 transition-all cursor-pointer shadow-sm truncate ${
          isDefault
            ? 'h-10 rounded-2xl py-2'
            : 'h-10 sm:h-12 rounded-xl sm:rounded-2xl py-2'
        }`}
      >
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            className="bg-white dark:bg-dm-900 text-slate-800 dark:text-dm-100 font-medium py-2"
          >
            {option.label}
          </option>
        ))}
      </select>

      {/* Indicador flecha desplegable */}
      <ChevronDown className="pointer-events-none absolute right-3 sm:right-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 dark:text-dm-400 group-hover:text-slate-600 dark:group-hover:text-dm-200 transition-colors z-10 shrink-0" />
    </div>
  );
}
