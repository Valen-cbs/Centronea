import type { CarouselSlots, CarouselVehicle } from '../../lib/carouselRotation.js';
import { useEffect, useId, useMemo, useState } from 'react';
import { Search, CheckCircle2, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatPrice } from '../../lib/carNormalizer.js';
import FilterMenu from '../FilterMenu.jsx';
import Pagination from '../Pagination.jsx';
import { ownerPresentation } from './carOwnerPresentation.js';
import './car-owner.css';

const CARS_PER_PAGE = 16;

const SLOTS = [
  { id: 0, name: 'Ciclo 0', label: 'Ciclo 0 (Principal)', isRequired: true },
  { id: 1, name: 'Ciclo 1', label: 'Ciclo 1', isRequired: false },
  { id: 2, name: 'Ciclo 2', label: 'Ciclo 2', isRequired: false },
  { id: 3, name: 'Ciclo 3', label: 'Ciclo 3', isRequired: false },
];

const ORDER_OPTIONS = [
  { value: 'price_desc', label: 'Mayor precio' },
  { value: 'price_asc', label: 'Menor precio' },
  { value: 'year_desc', label: 'Año más reciente' },
  { value: 'year_asc', label: 'Año más antiguo' },
];

export default function CarouselSelectionTab({
  activeSlot = 0,
  onSlotChange = (_slot) => {},
  cyclesCars = {},
  searchQuery,
  onSearchChange,
  onlySelected = false,
  onOnlySelectedChange = (_selected) => {},
  sortBy = 'price_desc',
  onSortChange,
  onResetFilters,
  hasActiveFilters,
  loading,
  filteredAutos = [],
  selectedCars = [],
  onToggleCar,
}: {
  activeSlot?: number; onSlotChange?: (slot: number) => void; cyclesCars?: CarouselSlots;
  searchQuery?: string; onSearchChange: (query: string) => void; onlySelected?: boolean;
  onOnlySelectedChange?: (selected: boolean) => void; sortBy?: string; onSortChange: (sort: string) => void;
  onResetFilters: () => void; hasActiveFilters?: boolean; loading?: boolean;
  filteredAutos?: CarouselVehicle[]; selectedCars?: CarouselVehicle[]; onToggleCar: (car: CarouselVehicle) => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [activeSlot, searchQuery, onlySelected, sortBy]);
  const filtersId = useId();
  // Mapa de autos asignados a otros ciclos para exclusión mutua
  const otherCycleMap = useMemo(() => {
    const map: Record<string, number | undefined> = {};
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
  const totalPages = Math.max(1, Math.ceil(filteredAutos.length / CARS_PER_PAGE));
  const visibleAutos = useMemo(() => {
    const ordered = [...filteredAutos].sort((a, b) => Number(otherCycleMap[a.id] !== undefined) - Number(otherCycleMap[b.id] !== undefined));
    return ordered.slice((page - 1) * CARS_PER_PAGE, page * CARS_PER_PAGE);
  }, [filteredAutos, otherCycleMap, page]);

  return (
    <div className="space-y-3 admin-panel-body admin-carousel-selection">
      {/* Selector de los 4 Ciclos */}
      <div className="admin-carousel-cycles">
        <div className="grid grid-cols-4 gap-1 w-full">
          {SLOTS.map((slot) => {
            const count = (cyclesCars[slot.id] || []).length;
            const isSelected = activeSlot === slot.id;
            return (
              <button
                key={slot.id}
                title={slot.label}
                type="button"
                onClick={() => onSlotChange(slot.id)}
                aria-pressed={isSelected}
                className={`min-h-10 inline-flex items-center justify-between gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-semibold transition cursor-pointer min-w-0 ${
                  isSelected
                    ? 'bg-slate-200 text-slate-900 dark:bg-dm-700 dark:text-white'
                    : 'bg-white text-slate-700 dark:bg-dm-800 dark:text-dm-200 hover:bg-slate-100 dark:hover:bg-dm-700 border border-slate-200/60 dark:border-dm-700/60'
                }`}
              >
                <span className="truncate">
                  <span className="sm:hidden">{slot.id === 0 ? 'Ciclo 0' : slot.name}</span>
                  <span className="hidden sm:inline">{slot.name}</span>
                </span>
                <span
                  className={`px-1 sm:px-1.5 py-0.2 sm:py-0.5 rounded-full text-[10px] sm:text-xs font-bold shrink-0 ${
                    isSelected
                      ? 'bg-slate-100 text-slate-700 dark:bg-dm-800 dark:text-dm-200'
                      : count > 0
                      ? 'bg-slate-100 text-slate-600 dark:bg-dm-700 dark:text-dm-300'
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
      <div className="admin-carousel-filters">
        {/* Fila 1: Buscador de Texto (Sin ejemplos en el placeholder según Regla 1) */}
        <div className="relative admin-carousel-search">
          <Search className="absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 sm:h-4 sm:w-4 text-slate-400 dark:text-dm-500 pointer-events-none" />
          <input
            aria-label="Buscar vehículos para el carrusel"
            type="text"
            placeholder="Buscar vehículos"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="admin-input w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 pl-8 sm:pl-10 pr-4 text-slate-800 dark:text-dm-100 placeholder:text-slate-400 dark:placeholder:text-dm-500 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 text-xs sm:text-sm"
          />
        </div>

        <button type="button" className="admin-mobile-filter-toggle admin-carousel-filter-toggle" aria-expanded={filtersOpen} aria-controls={filtersId} aria-label={filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'} onClick={() => setFiltersOpen(open => !open)}><SlidersHorizontal aria-hidden="true" /><span>Filtros</span>{hasActiveFilters && <span className="admin-filter-active" aria-label="Filtros activos" />}</button>

        {/* Fila 2: Ordenamiento por precio, filtro de marcados y restablecer filtros */}
        <div id={filtersId} hidden={!filtersOpen} className={'admin-carousel-filter-row' + (filtersOpen ? ' is-open' : '')}>
          {/* Desplegable de Ordenamiento (por defecto Mayor a menor precio) */}
          <div className="min-w-0">
            <FilterMenu
              value={sortBy}
              onChange={onSortChange}
              options={ORDER_OPTIONS}
              label="Ordenar vehículos"
            />
          </div>

          {/* Botón Marcados y Botón Redondo de Limpiar Filtros */}
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => onOnlySelectedChange(!onlySelected)}
              aria-pressed={onlySelected}
              className={`min-h-10 flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 rounded-xl sm:rounded-2xl text-xs sm:text-sm font-semibold border transition cursor-pointer shadow-xs min-w-0 ${
                onlySelected
                  ? 'bg-slate-100 text-slate-900 border-slate-300 dark:bg-dm-800 dark:text-white dark:border-dm-600'
                  : 'bg-white dark:bg-dm-950 border-slate-200 dark:border-dm-700 text-slate-700 dark:text-dm-200 '
              }`}
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                  onlySelected ? 'text-slate-700 dark:text-dm-200' : 'text-slate-400'
                }`}
              />
              <span className="truncate">
                <span className="sm:hidden">Marcados ({selectedCars.length})</span>
                <span className="hidden sm:inline">Solo marcados ({selectedCars.length})</span>
              </span>
            </button>


          </div>
        </div>

        {/* Restablecer los filtros activos */}
        {hasActiveFilters && <div className="admin-carousel-filter-summary flex justify-end">

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                aria-label="Limpiar filtros"
                title="Limpiar filtros"
                className="h-10 w-10 rounded-xl flex items-center justify-center border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-950 text-slate-500 dark:text-dm-400 hover:bg-slate-50 dark:hover:bg-dm-800 transition cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.25]" />
              </button>
            )}
        </div>}
      </div>

      {/* Lista de Autos */}
      <div className="admin-carousel-car-list grid grid-cols-1 2xl:grid-cols-2 gap-1.5 sm:gap-2">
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
          visibleAutos.map((car, index) => {
            const isSelected = selectedCars.some((p) => p.id === car.id);
            const otherCycleId = otherCycleMap[car.id];
            const isAssignedElsewhere = otherCycleId !== undefined;
            const isMaxReached = !isSelected && selectedCars.length >= 5;
            const isDisabled = isMaxReached || isAssignedElsewhere;
            const photoUrl = Array.isArray(car.fotos) && car.fotos.length > 0 ? car.fotos[0] : null;
            const owner = ownerPresentation(car.propietario);
            const ownerLabel = car.propietario === 'Otra entidad' && car.propietario_entidad
              ? `Otra entidad: ${car.propietario_entidad}`
              : owner.label;

            return (
              <label
                key={car.id}
                className={`admin-carousel-car flex items-center gap-2 sm:gap-3 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl border transition-all ${
                  isSelected
                    ? 'bg-slate-50 border-slate-300 dark:bg-dm-800/50 dark:border-dm-600 cursor-pointer'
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

                <span className="admin-carousel-car-rank text-[10px] sm:text-xs font-mono text-slate-400 dark:text-dm-500 w-4 sm:w-6 shrink-0 text-center">
                  #{(page - 1) * CARS_PER_PAGE + index + 1}
                </span>

                {photoUrl && (
                  <div
                    className={`admin-carousel-car-photo h-8 w-11 sm:h-11 sm:w-14 shrink-0 rounded-lg overflow-hidden bg-slate-100 dark:bg-dm-800 border border-slate-200/60 dark:border-dm-700/60 ${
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

                <div className="admin-carousel-car-info flex-1 min-w-0">
                  <p className="admin-vehicle-name font-semibold text-slate-900 dark:text-white break-words leading-snug">
                    {car.marca} {car.modelo}{' '}
                    <span className="font-normal text-slate-500 dark:text-dm-400 text-[10px] sm:text-xs">
                      ({car.anio})
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1">
                    <span className="admin-owner-badge" style={{ '--owner-color': owner.color }} aria-label={`Propietario: ${ownerLabel}`}>{ownerLabel}</span>
                    <span className="admin-price font-medium text-slate-600 dark:text-dm-300">
                      {car.precio_ars
                        ? `$ ${formatPrice(car.precio_ars)} ARS`
                        : car.precio
                        ? `US$ ${formatPrice(car.precio)}`
                        : 'Sin precio'}
                    </span>
                    {car.unavailable && <span className="text-[10px] text-amber-700 dark:text-amber-300">Fuera de catálogo</span>}
                    {car.estado && (
                      <span className="text-[8px] sm:text-[9px] uppercase font-semibold px-1 sm:px-1.5 py-0.2 rounded bg-slate-100 dark:bg-dm-800 text-slate-500 dark:text-dm-400 border border-slate-200 dark:border-dm-700">
                        {car.estado}
                      </span>
                    )}
                    {isAssignedElsewhere && (
                      <span className="text-[10px] sm:text-xs font-medium px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-dm-800 text-slate-600 dark:text-dm-300">
                        Ciclo {otherCycleId}
                      </span>
                    )}
                  </div>
                </div>

                {isSelected && (
                  <CheckCircle2 className="admin-carousel-car-check w-3.5 h-3.5 sm:w-4 sm:h-4 text-accent-500 shrink-0" />
                )}
              </label>
            );
          })
        )}
      </div>
      {!loading && filteredAutos.length > 0 && <Pagination page={page} totalPages={totalPages} hasMore={page < totalPages} onPageChange={setPage} variant="table" className="admin-carousel-pagination" />}
    </div>
  );
}
