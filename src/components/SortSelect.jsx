import { ArrowUpDown, ChevronDown } from 'lucide-react';

export default function SortSelect({
  value,
  onChange,
  options = [],
  ariaLabel = 'Ordenar resultados',
  className = '',
  size = 'default', // 'default' | 'admin'
  icon: Icon = ArrowUpDown,
}) {
  const isDefault = size === 'default';
  const selectedLabel = options.find(option => option.value === value)?.label ?? options[0]?.label ?? '';

  return (
    <div className={`group relative flex items-center ${isDefault ? '' : 'admin-sort-select'} ${className}`}>
      {!isDefault && <span aria-hidden="true" className={`admin-sort-display ${Icon ? 'pl-8 sm:pl-10' : 'pl-3 sm:pl-3.5'} pr-7 sm:pr-9`}>{selectedLabel}</span>}
      {/* Icono a la izquierda */}
      {Icon && (
        <Icon className="pointer-events-none absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 dark:text-dm-400 transition-colors z-10 shrink-0" />
      )}

      {/* Select con clase filter-select/admin-input, fondo blanco nítido y separación perfecta respecto al icono */}
      <select
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        aria-label={ariaLabel}
        className={`filter-select w-full appearance-none ${Icon ? 'pl-8 sm:pl-10' : 'pl-3 sm:pl-3.5'} pr-7 sm:pr-9 font-medium bg-white dark:bg-dm-950 border border-slate-200 dark:border-dm-700 hover:border-slate-300 dark:hover:border-dm-600 focus:border-accent-500 dark:focus:border-accent-400 focus:outline-none focus:ring-2 focus:ring-accent-500/20 text-slate-800 dark:text-dm-100 rounded-xl transition-all cursor-pointer shadow-xs truncate text-xs sm:text-sm ${
          isDefault
            ? 'h-9 sm:h-10 py-1.5 sm:py-2 sm:rounded-2xl'
            : 'admin-input admin-sort-native'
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
      <ChevronDown className="pointer-events-none absolute right-2 sm:right-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 dark:text-dm-400 transition-colors z-10 shrink-0" />
    </div>
  );
}
