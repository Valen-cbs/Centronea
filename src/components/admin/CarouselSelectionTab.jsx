import React, { useMemo } from 'react';
import { Search, CheckCircle2, RotateCcw } from 'lucide-react';
import { formatPrice } from '../../lib/carNormalizer.js';
import SortSelect from '../SortSelect.jsx';

const SLOTS = [
  { id: 0, name: 'Ciclo 0', label: 'Ciclo 0 (Principal)', isRequired: true },
  { id: 1, name: 'Ciclo 1', label: 'Ciclo 1', isRequired: false },
  { id: 2, name: 'Ciclo 2', label: 'Ciclo 2', isRequired: false },
  { id: 3, name: 'Ciclo 3', label: 'Ciclo 3', isRequired: false },
];

const ORDER_OPTIONS = [
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
  { value: 'selected_first', label: 'Marcados primero' },
  { value: 'year_desc', label: 'Más recientes' },
  { value: 'year_asc', label: 'Más antiguos' },
];

export default function CarouselSelectionTab({
  activeSlot = 0,
  onSlotChange = () => {},
  cyclesCars = {},
  searchQuery,
  onSearchChange,
  onlySelected = false,
  onOnlySelectedChange = () => {},
  sortBy = 'price_desc',
  onSortChange,
  onResetFilters,
  hasActiveFilters,
  loading,
  filteredAutos = [],
  selectedCars = [],
  onToggleCar,
}) {
  // Mapa de autos asignados a otros ciclos para exclusión mutua
  const otherCycleMap = useMemo(() => {
    const map = {};
    Object.entries(cyclesCars || {}).forEach(([slotStr, cars]) => {
      const slotId = Number(slotStr);
      if (slotId !== activeSlot && Array.isArray(cars)) {
        cars.forEach((c) => {
          if (c && c.id) {
            map[c.id] = slotId;
          }
        });
      }
    });
    return map;
  }, [cyclesCars, activeSlot]);

  return (
    <div className="space-y-2.5 sm:space-y-4 p-2 sm:p-5 sm:p-6">
      {/* Selector de los 4 Ciclos */}
      <div className="flex flex-col gap-1.5 sm:gap-2 rounded-xl sm:rounded-2xl bg-slate-50/70 dark:bg-dm-900/60 p-1.5 sm:p-2.5 border border-slate-200/80 dark:border-dm-800 shadow-xs">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1 sm:gap-1.5 w-full">
          {SLOTS.map((slot) => {
            const count = (cyclesCars[slot.id] || []).length;
            const isSelected = activeSlot === slot.id;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => onSlotChange(slot.id)}
                className={`inline-flex items-center justify-between gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold transition cursor-pointer min-w-0 ${
                  isSelected
                    ? 'bg-accent-500 text-white shadow-xs'
                    : 'bg-white text-slate-700 dark:bg-dm-800 dark:text-dm-200 hover:bg-slate-100 dark:hover:bg-dm-700 border border-slate-200/60 dark:border-dm-700/60'
                }`}
              >
                <span className="truncate">
                  <span className="sm:hidden">{slot.id === 0 ? 'Ciclo 0' : slot.name}</span>
                  <span className="hidden sm:inline">{slot.label}</span>
                </span>
                <span
                  className={`px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold shrink-0 ${
                    isSelected
                      ? 'bg-black/20 text-white'
                      : count > 0
                      ? 'bg-accent-500/15 text-accent-700 dark:text-accent-300'
                      : 'bg-slate-200/80 dark:bg-dm-700 text-slate-500 dark:text-dm-400'
                  }`}
                >
                  {`${count}/5`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Controles y Barra de Filtros */}
      <div className="flex flex-col gap-2 sm:gap-2.5 xl:grid xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center rounded-xl sm:rounded-2xl bg-slate-50/70 dark:bg-dm-900/60 p-2 sm:p-3.5 border border-slate-200/80 dark:border-dm-800">
        {/* Fila 1: Buscador de Texto (Sin ejemplos en el placeholder según Regla 1) */}
        <div className="relative">
          <Search className="absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 dark:text-dm-500 pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por marca, modelo o año..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="admin-input w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 pl-8 sm:pl-10 pr-4 text-slate-800 dark:text-dm-100 placeholder:text-slate-400 dark:placeholder:text-dm-500 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 text-xs sm:text-sm"
          />
        </div>

        {/* Fila 2: Ordenamiento por precio, filtro de marcados y restablecer filtros */}
        <div className="flex flex-row items-center gap-1.5 sm:gap-2 w-full">
          {/* Desplegable de Ordenamiento (por defecto Mayor a menor precio) */}
          <div className="w-1/2 sm:w-48 shrink-0">
            <SortSelect
              value={sortBy}
              onChange={onSortChange}
              options={ORDER_OPTIONS}
              ariaLabel="Ordenar vehículos"
              size="default"
              className="w-full"
            />
          </div>

          {/* Botón Marcados y Botón Redondo de Limpiar Filtros */}
          <div className="w-1/2 sm:w-auto flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onOnlySelectedChange(!onlySelected)}
              className={`h-9 sm:h-10 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-semibold border transition cursor-pointer shadow-xs min-w-0 ${
                onlySelected
                  ? 'bg-accent-500 text-white border-accent-500 shadow-sm'
                  : 'bg-white dark:bg-dm-950 border-slate-200 dark:border-dm-700 text-slate-700 dark:text-dm-200 hover:border-slate-300 dark:hover:border-dm-600'
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  onlySelected ? 'text-white' : 'text-accent-500'
                }`}
              />
              <span className="truncate">
                <span className="sm:hidden">Marcados ({selectedCars.length})</span>
                <span className="hidden sm:inline">Solo marcados ({selectedCars.length})</span>
              </span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                aria-label="Limpiar filtros"
                title="Limpiar filtros"
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-full flex items-center justify-center border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/60 active:scale-95 transition cursor-pointer shrink-0 shadow-xs"
              >
                <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.25]" />
              </button>
            )}
          </div>
        </div>

        {/* Resumen de conteo */}
        <div className="text-[10px] sm:text-xs text-slate-500 dark:text-dm-400 px-1 pt-0.5 border-t border-slate-200/60 dark:border-dm-800 xl:col-span-full">
          {filteredAutos.length} {filteredAutos.length === 1 ? 'resultado' : 'resultados'}
        </div>
      </div>

      {/* Lista de Autos */}
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-1.5 sm:gap-2 max-h-[60vh] sm:max-h-[520px] xl:max-h-[calc(100dvh-25rem)] xl:min-h-[320px] overflow-y-auto pr-0.5 sm:pr-1">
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
            const otherCycleId = otherCycleMap[car.id];
            const isAssignedElsewhere = otherCycleId !== undefined;
            const isMaxReached = !isSelected && selectedCars.length >= 5;
            const isDisabled = isMaxReached || isAssignedElsewhere;
            const photoUrl = Array.isArray(car.fotos) && car.fotos.length > 0 ? car.fotos[0] : null;

            return (
              <label
                key={car.id}
                className={`flex items-center gap-2 sm:gap-3 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border transition-all ${
                  isSelected
                    ? 'bg-accent-50/80 border-accent-400 dark:bg-accent-500/10 dark:border-accent-500/50 shadow-xs ring-1 ring-accent-400/20 cursor-pointer'
                    : isAssignedElsewhere
                    ? 'bg-slate-200/70 border-slate-300 dark:bg-dm-950 dark:border-dm-800/80 opacity-60 cursor-not-allowed select-none'
                    : isDisabled
                    ? 'opacity-40 cursor-not-allowed bg-slate-50/50 border-slate-200 dark:bg-dm-900/40 dark:border-dm-800'
                    : 'bg-white border-slate-200 dark:bg-dm-900 dark:border-dm-800 hover:bg-slate-50/80 dark:hover:bg-dm-800/80 cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={isDisabled}
                  onChange={() => !isDisabled && onToggleCar(car)}
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded accent-accent-500 dark:bg-dm-800 shrink-0 ${
                    isDisabled ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                />

                <span className="text-[10px] sm:text-xs font-mono text-slate-400 dark:text-dm-500 w-4 sm:w-6 shrink-0 text-center">
                  #{index + 1}
                </span>

                {photoUrl && (
                  <div
                    className={`h-8 w-11 sm:h-11 sm:w-14 shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-dm-800 border border-slate-200/60 dark:border-dm-700/60 ${
                      isAssignedElsewhere ? 'opacity-70 contrast-90' : ''
                    }`}
                  >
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
                    <span className="font-normal text-slate-500 dark:text-dm-400 text-[10px] sm:text-xs">
                      ({car.anio})
                    </span>
                  </p>
                  <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5">
                    <span className="text-[10px] sm:text-xs font-medium text-slate-600 dark:text-dm-300">
                      {car.precio_ars
                        ? `$ ${formatPrice(car.precio_ars)} ARS`
                        : car.precio
                        ? `US$ ${formatPrice(car.precio)}`
                        : 'Sin precio'}
                    </span>
                    {car.estado && (
                      <span className="text-[8px] sm:text-[9px] uppercase font-semibold px-1 sm:px-1.5 py-0.2 rounded bg-slate-100 dark:bg-dm-800 text-slate-500 dark:text-dm-400 border border-slate-200 dark:border-dm-700">
                        {car.estado}
                      </span>
                    )}
                  </div>
                </div>

                {isAssignedElsewhere && (
                  <span className="text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-300/80 dark:bg-dm-800 text-slate-700 dark:text-dm-300 border border-slate-300/90 dark:border-dm-700 shrink-0">
                    Ciclo {otherCycleId}
                  </span>
                )}

                {isSelected && (
                  <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-accent-500 shrink-0" />
                )}
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
