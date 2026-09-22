import React from 'react';
import { Sparkles, RotateCw, Layers } from 'lucide-react';
import { formatPrice } from '../../lib/carNormalizer.js';

export default function CarouselScheduleTab({
  testOverride,
  onTestOverrideChange,
  previewCycles = [],
  activeCycleInfo = {},
}) {
  return (
    <div className="space-y-3.5 p-3 sm:p-6 overflow-y-auto max-h-[75vh] sm:max-h-[620px]">
      {/* Banner Informativo de Hora Pico */}
      <div className="p-3 sm:p-4 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-start gap-2.5 sm:gap-3">
        <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-sky-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
            Regla de Hora Pico: 12:00 a 18:00 hs (Fija todos los días)
          </p>
          <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            En la franja de mayor afluencia comercial (12 a 18h) se muestra <strong>siempre la selección exclusiva de Miguel</strong>.
            Las otras 3 franjas de 6h (00-06h, 06-12h y 18-24h) rotan día tras día entre los 3 grupos restantes más caros para que los visitantes habituales de la mañana o la noche descubran siempre autos nuevos.
          </p>
        </div>
      </div>

      {/* Caja de Modo Prueba / Switcher de Tuplas */}
      <div className="p-3 sm:p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 mb-2">
          <span className="text-[10px] sm:text-xs font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wide flex items-center gap-1.5">
            <RotateCw className="w-3.5 h-3.5 text-amber-500" />
            Modo de Prueba (Forzar Tupla en Pantalla):
          </span>
          <span className="text-[10px] sm:text-[11px] text-amber-700 dark:text-amber-300 font-medium">
            {testOverride === null ? 'Modo Automático (Reloj en vivo)' : `Forzando Ciclo ${testOverride}`}
          </span>
        </div>
        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 mb-2.5">
          Seleccioná una tupla específica para verla de inmediato en la página principal sin esperar al cambio horario:
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          <button
            type="button"
            onClick={() => onTestOverrideChange(null)}
            className={`px-2 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition cursor-pointer ${
              testOverride === null
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs'
                : 'bg-white dark:bg-dm-900 border border-slate-200 dark:border-dm-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-dm-800'
            }`}
          >
            Automático
          </button>
          {[0, 1, 2, 3].map((cIdx) => (
            <button
              key={cIdx}
              type="button"
              onClick={() => onTestOverrideChange(cIdx)}
              className={`px-2 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition flex items-center justify-center gap-1 cursor-pointer ${
                testOverride === cIdx
                  ? 'bg-accent-500 text-white shadow-xs ring-2 ring-accent-400/40'
                  : 'bg-white dark:bg-dm-900 border border-slate-200 dark:border-dm-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-dm-800'
              }`}
            >
              <span>Ciclo {cIdx}</span>
              <span className="opacity-80 text-[10px]">{cIdx === 0 ? '(Miguel)' : cIdx === 1 ? '(Prox 5)' : ''}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Visualización de las 4 Tuplas */}
      <div className="space-y-2.5">
        <h4 className="text-[10px] sm:text-xs font-bold text-slate-400 dark:text-dm-400 uppercase tracking-wider flex items-center gap-1.5 px-0.5">
          <Layers className="w-3.5 h-3.5 text-accent-500" />
          Desglose Dinámico de las 4 Tuplas (Calculado sobre Inventario):
        </h4>

        {previewCycles.map((cycle) => {
          const isActive = (testOverride !== null ? testOverride : activeCycleInfo.activeCycleIndex) === cycle.cycleIndex;
          return (
            <div
              key={cycle.cycleIndex}
              className={`p-3 sm:p-4 rounded-2xl border transition-all ${
                isActive
                  ? 'bg-accent-50/70 border-accent-400 dark:bg-accent-500/10 dark:border-accent-500/60 ring-1 ring-accent-400/20'
                  : 'bg-white border-slate-200 dark:bg-dm-900 dark:border-dm-800'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2 mb-2">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                    {cycle.name}
                  </span>
                  {cycle.cycleIndex === 0 && (
                    <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-400/30">
                      12:00 a 18:00 hs (Pico)
                    </span>
                  )}
                  {isActive && (
                    <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500 text-white animate-pulse">
                      En Pantalla Ahora
                    </span>
                  )}
                </div>
                <span className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-dm-400">
                  {cycle.timeWindow}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2">
                {cycle.cars.map((car, cIdx) => (
                  <div
                    key={car.id}
                    className="flex items-center justify-between text-[11px] sm:text-xs bg-slate-50 dark:bg-dm-800/60 rounded-xl px-2.5 py-1.5 border border-slate-200/60 dark:border-dm-700/60"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-100 truncate mr-2 leading-tight">
                      {cIdx + 1}. {car.marca} {car.modelo}
                    </span>
                    <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-dm-400 shrink-0 font-medium">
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
