import React from 'react';
import { Search, CheckCircle2, RotateCcw, ChevronDown } from 'lucide-react';
import { formatPrice } from '../../lib/carNormalizer.js';

export default function CarouselSelectionTab({
  searchQuery,
  onSearchChange,
  estadoFilter,
  onEstadoChange,
  marcaFilter,
  onMarcaChange,
  availableBrands = [],
  sortBy,
  onSortChange,
  onlySelected,
  onOnlySelectedChange,
  onResetFilters,
  hasActiveFilters,
  loading,
  filteredAutos = [],
  selectedCars = [],
  onToggleCar,
}) {
  return (
    <div className="space-y-3 p-3 sm:p-6">
      {/* Controles y Barra de Filtros */}
      <div className="flex flex-col gap-2.5 rounded-2xl bg-slate-50/70 dark:bg-dm-900/60 p-2.5 sm:p-4 border border-slate-200/80 dark:border-dm-800">
        {/* Fila 1: Buscador de Texto (Sin ejemplos en el placeholder según Regla 1) */}
        <div className="relative">
          <Search className="absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-dm-500 pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por marca, modelo o año..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="admin-input w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 pl-9 sm:pl-10 pr-4 text-slate-800 dark:text-dm-100 placeholder:text-slate-400 dark:placeholder:text-dm-500 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
          />
        </div>

        {/* Fila 2: Filtros de Estado, Marca, Orden y Acciones Rápidas */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          {/* Selector de Estado Segmentado (ancho completo balanceado en móvil) */}
          <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex rounded-xl bg-white dark:bg-dm-950 p-0.5 border border-slate-200 dark:border-dm-700 text-xs font-medium shadow-xs">
            {['Todos', 'Nuevo', 'Usado'].map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => onEstadoChange(opt)}
                className={`py-1.5 px-2 rounded-lg text-xs transition flex items-center justify-center text-center cursor-pointer ${
                  estadoFilter === opt
                    ? 'bg-accent-500 text-white font-semibold shadow-xs'
                    : 'text-slate-600 dark:text-dm-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt === 'Todos' ? 'Todos' : opt === 'Nuevo' ? '0km / Nuevos' : 'Usados'}
              </button>
            ))}
          </div>

          {/* Cuadrícula de Selects en Móvil (Marca y Orden alineados a 2 columnas iguales) */}
          <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:items-center sm:w-auto">
            {availableBrands.length > 0 && (
              <div className="relative w-full sm:w-auto">
                <select
                  value={marcaFilter}
                  onChange={(e) => onMarcaChange(e.target.value)}
                  className="admin-input filter-select w-full sm:w-auto appearance-none rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 pl-3 pr-8 font-medium text-slate-700 dark:text-dm-200 outline-none focus:border-accent-500 cursor-pointer shadow-xs truncate"
                >
                  <option value="">Todas las marcas</option>
                  {availableBrands.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 dark:text-dm-400 transition-colors z-10 shrink-0" />
              </div>
            )}

            <div className="relative w-full sm:w-auto">
              <select
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value)}
                className="admin-input filter-select w-full sm:w-auto appearance-none rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 pl-3 pr-8 font-medium text-slate-700 dark:text-dm-200 outline-none focus:border-accent-500 cursor-pointer shadow-xs truncate"
              >
                <option value="price_desc">Mayor precio</option>
                <option value="price_asc">Menor precio</option>
                <option value="year_desc">Más recientes</option>
                <option value="year_asc">Más antiguos</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 dark:text-dm-400 transition-colors z-10 shrink-0" />
            </div>
          </div>

          {/* Acciones Rápidas (Toggle Solo Seleccionados y Limpiar Filtros) */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => onOnlySelectedChange(!onlySelected)}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer shadow-xs ${
                onlySelected
                  ? 'bg-accent-500/10 border-accent-500/40 text-accent-700 dark:text-accent-300'
                  : 'bg-white dark:bg-dm-950 border-slate-200 dark:border-dm-700 text-slate-600 dark:text-dm-300 hover:border-slate-300'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-accent-500 shrink-0" />
              <span>Solo seleccionados ({selectedCars.length})</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                title="Restablecer filtros de búsqueda"
                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-rose-200/80 bg-rose-50/70 dark:border-rose-900/40 dark:bg-rose-900/20 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition shrink-0 cursor-pointer shadow-xs"
              >
                <RotateCcw className="h-3 w-3 shrink-0" />
                <span className="hidden xs:inline">Limpiar filtros</span>
                <span className="xs:hidden">Limpiar</span>
              </button>
            )}
          </div>
        </div>

        {/* Resumen de conteo */}
        <div className="flex items-center justify-between text-[10px] sm:text-xs text-slate-500 dark:text-dm-400 px-1 pt-1 border-t border-slate-200/60 dark:border-dm-800">
          <span>
            {filteredAutos.length} {filteredAutos.length === 1 ? 'vehículo encontrado' : 'vehículos encontrados'}
          </span>
          <span className="font-semibold text-slate-700 dark:text-dm-200">
            {selectedCars.length} de 5 seleccionados (mínimo 3)
          </span>
        </div>
      </div>

      {/* Lista de Autos */}
      <div className="space-y-2 max-h-[60vh] sm:max-h-[520px] overflow-y-auto pr-1">
        {loading ? (
          <p className="text-center text-xs sm:text-sm py-8 text-slate-500 dark:text-dm-400">
            Cargando catálogo ordenado por precio...
          </p>
        ) : filteredAutos.length === 0 ? (
          <div className="text-center py-8 text-slate-500 dark:text-dm-400 space-y-1">
            <p className="text-xs sm:text-sm font-medium">No se encontraron vehículos con los filtros aplicados.</p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="text-xs text-accent-600 dark:text-accent-400 underline font-medium cursor-pointer"
              >
                Limpiar filtros de búsqueda
              </button>
            )}
          </div>
        ) : (
          filteredAutos.map((car, index) => {
            const isSelected = selectedCars.some((p) => p.id === car.id);
            const isDisabled = !isSelected && selectedCars.length >= 5;
            const photoUrl = Array.isArray(car.fotos) && car.fotos.length > 0 ? car.fotos[0] : null;

            return (
              <label
                key={car.id}
                className={`flex items-center gap-2.5 sm:gap-3 p-2.5 sm:p-3 rounded-2xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-accent-50/80 border-accent-400 dark:bg-accent-500/10 dark:border-accent-500/50 shadow-xs ring-1 ring-accent-400/20'
                    : isDisabled
                    ? 'opacity-40 cursor-not-allowed bg-slate-50/50 border-slate-200 dark:bg-dm-900/40 dark:border-dm-800'
                    : 'bg-white border-slate-200 dark:bg-dm-900 dark:border-dm-800 hover:bg-slate-50/80 dark:hover:bg-dm-800/80'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={isDisabled}
                  onChange={() => !isDisabled && onToggleCar(car)}
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded accent-accent-500 dark:bg-dm-800 shrink-0 cursor-pointer"
                />

                <span className="text-[10px] sm:text-xs font-mono text-slate-400 dark:text-dm-500 w-5 sm:w-6 shrink-0">
                  #{index + 1}
                </span>

                {photoUrl && (
                  <div className="h-9 w-12 sm:h-11 sm:w-14 shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-dm-800 border border-slate-200/60 dark:border-dm-700/60">
                    <img
                      src={photoUrl}
                      alt={`${car.marca} ${car.modelo}`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white truncate leading-tight">
                    {car.marca} {car.modelo}{' '}
                    <span className="font-normal text-slate-500 dark:text-dm-400 text-[11px] sm:text-xs">
                      ({car.anio})
                    </span>
                  </p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-dm-300">
                      {car.precio_ars
                        ? `$ ${formatPrice(car.precio_ars)} ARS`
                        : car.precio
                        ? `US$ ${formatPrice(car.precio)}`
                        : 'Sin precio'}
                    </span>
                    {car.estado && (
                      <span className="text-[9px] sm:text-[10px] uppercase font-semibold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-dm-800 text-slate-500 dark:text-dm-400 border border-slate-200 dark:border-dm-700">
                        {car.estado}
                      </span>
                    )}
                  </div>
                </div>

                {isSelected && (
                  <CheckCircle2 className="w-4 h-4 text-accent-500 shrink-0" />
                )}
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
