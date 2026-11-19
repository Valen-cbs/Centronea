import type { AutoCatalogItem } from '../../types/domain.js';
import { Layers } from 'lucide-react';
import { formatPrice } from '../../lib/carNormalizer.js';

export default function CarouselScheduleTab({
  previewCycles = [],
  activeCycleInfo = { activeCycleIndex: null },
}: {
  previewCycles?: { cycleIndex: number; name: string; isCustom: boolean; cars: AutoCatalogItem[] }[];
  activeCycleInfo?: { activeCycleIndex: number | null };
}) {
  return (
    <div className="space-y-4 admin-panel-body overflow-y-auto max-h-[75dvh] sm:max-h-[620px]">
      {/* Visualización de las 4 Tuplas */}
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-2 sm:gap-2.5">
        <h4 className="text-[10px] sm:text-xs font-bold text-slate-400 dark:text-dm-400 uppercase tracking-wider flex items-center gap-1.5 px-0.5 2xl:col-span-2">
          <Layers className="w-3.5 h-3.5 text-accent-500" />
          Desglose de los 4 Ciclos:
        </h4>

        {previewCycles.map((cycle) => {
          const isActive = activeCycleInfo.activeCycleIndex === cycle.cycleIndex;
          return (
            <div
              key={cycle.cycleIndex}
              className={`p-2.5 sm:p-4 rounded-xl sm:rounded-2xl border transition-all ${
                isActive
                  ? 'bg-slate-50 border-slate-300 dark:bg-dm-800/50 dark:border-dm-600'
                  : 'bg-white border-slate-200 dark:bg-dm-900 dark:border-dm-800'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 mb-1.5 sm:mb-2">
                <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                  <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                    {cycle.name}
                  </span>
                  {cycle.cycleIndex === 0 ? (
                    <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-400/30">
                      Selección Principal
                    </span>
                  ) : cycle.isCustom ? (
                    <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-400/30">
                      Personalizada
                    </span>
                  ) : (
                    <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-dm-800 dark:text-dm-300 border border-slate-200 dark:border-dm-700">
                      Automática por precio
                    </span>
                  )}
                  {isActive && (
                    <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full bg-accent-500/10 text-accent-700 dark:text-accent-400">
                      En Pantalla Ahora
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 sm:gap-1.5 mt-1 sm:mt-2">
                {cycle.cars.map((car, cIdx) => (
                  <div
                    key={car.id}
                    className="flex items-center justify-between text-[10px] sm:text-xs bg-slate-50 dark:bg-dm-800/60 rounded-lg sm:rounded-xl px-2 sm:px-2.5 py-1 sm:py-1.5 border border-slate-200/60 dark:border-dm-700/60"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-100 truncate mr-2 leading-tight">
                      {cIdx + 1}. {car.marca} {car.modelo}
                    </span>
                    <span className="text-[11px] sm:text-xs text-slate-500 dark:text-dm-400 shrink-0 font-medium">
                      {car.precio_ars
                        ? `$ ${formatPrice(car.precio_ars)} ARS`
                        : car.precio
                        ? `US$ ${formatPrice(car.precio)}`
                        : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
