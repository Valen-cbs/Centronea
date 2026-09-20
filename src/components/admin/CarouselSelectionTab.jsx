import React from 'react';
import { Search, CheckCircle2 } from 'lucide-react';
import { formatPrice } from '../../lib/carNormalizer.js';

export default function CarouselSelectionTab({
  searchQuery,
  onSearchChange,
  loading,
  filteredAutos,
  selectedCars,
  onToggleCar,
}) {
  return (
    <>
      {/* Buscador */}
      <div className="px-6 pt-3 pb-2">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-dm-500 pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por marca, modelo o año..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 pl-10 pr-4 py-2 text-sm text-slate-800 dark:text-dm-100 placeholder:text-slate-400 dark:placeholder:text-dm-500 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
          />
        </div>
      </div>

      {/* Lista de Autos */}
      <div className="flex-1 overflow-y-auto px-6 pb-4 space-y-2">
        {loading ? (
          <p className="text-center text-sm py-8 text-slate-500 dark:text-dm-400">
            Cargando catálogo ordenado por precio...
          </p>
        ) : filteredAutos.length === 0 ? (
          <p className="text-center text-sm py-8 text-slate-500 dark:text-dm-400">
            No se encontraron vehículos.
          </p>
        ) : (
          filteredAutos.map((car, index) => {
            const isSelected = selectedCars.some((p) => p.id === car.id);
            const isDisabled = !isSelected && selectedCars.length >= 5;
            return (
              <label
                key={car.id}
                className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-accent-50 border-accent-400 dark:bg-accent-500/10 dark:border-accent-500/50 shadow-xs'
                    : isDisabled
                    ? 'opacity-40 cursor-not-allowed bg-slate-50/50 border-slate-200 dark:bg-dm-900/40 dark:border-dm-800'
                    : 'bg-white border-slate-200 dark:bg-dm-900 dark:border-dm-800 hover:bg-slate-50 dark:hover:bg-dm-800'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  disabled={isDisabled}
                  onChange={() => !isDisabled && onToggleCar(car)}
                  className="w-4 h-4 rounded accent-accent-500 dark:bg-dm-800"
                />
                <span className="text-[11px] font-mono text-slate-400 dark:text-dm-500 w-6">
                  #{index + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                    {car.marca} {car.modelo}{' '}
                    <span className="font-normal text-slate-500 dark:text-dm-400">({car.anio})</span>
                  </p>
                  <p className="text-xs text-slate-500 dark:text-dm-400 mt-0.5">
                    {car.precio_ars
                      ? `$ ${formatPrice(car.precio_ars)} ARS`
                      : car.precio
                      ? `US$ ${formatPrice(car.precio)}`
                      : 'Sin precio'}
                  </p>
                </div>
                {isSelected && (
                  <CheckCircle2 className="w-4 h-4 text-accent-500 shrink-0" />
                )}
              </label>
            );
          })
        )}
      </div>
    </>
  );
}
