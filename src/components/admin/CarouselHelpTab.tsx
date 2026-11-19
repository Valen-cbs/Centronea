import { RotateCw, Clock, Sparkles, Layers, SlidersHorizontal, Info } from 'lucide-react';

export default function CarouselHelpTab({
  testOverride,
  onTestOverrideChange,
}: { testOverride: number | null; onTestOverrideChange: (cycle: number | null) => void }) {
  return (
    <div className="space-y-4 sm:space-y-5 admin-panel-body overflow-y-auto max-h-[75dvh] sm:max-h-[620px]">
      {/* 
        ============================================================
        SECCIÓN 1: MODO DE PRUEBA (TRASLADADO DESDE CRONOGRAMA)
        ============================================================
      */}
      <div className="p-2.5 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-dm-900/40 border border-slate-200 dark:border-dm-800 space-y-2 sm:space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
          <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-dm-200 uppercase tracking-wide flex items-center gap-1.5">
            <RotateCw className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>Modo de Prueba (Forzar Ciclo en Pantalla):</span>
          </span>
          <span className="text-[10px] sm:text-xs text-amber-700 dark:text-amber-300 font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 self-start sm:self-auto">
            {testOverride === null ? 'Modo Automático (Reloj en vivo)' : `Forzando Ciclo ${testOverride}`}
          </span>
        </div>

        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-snug">
          Seleccioná un ciclo específico para previsualizarlo de inmediato en la portada de la web sin esperar el cambio horario:
        </p>

        <div className="admin-cycle-test-controls">
          <button
            type="button"
            onClick={() => onTestOverrideChange(null)}
            className={`px-1 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-semibold transition text-center cursor-pointer min-w-0 ${
              testOverride === null
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs ring-2 ring-slate-900/20'
                : 'bg-white dark:bg-dm-900 border border-slate-200 dark:border-dm-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-dm-800'
            }`}
          >
            <span className="sm:hidden">Auto</span>
            <span className="hidden sm:inline">Automático</span>
          </button>
          {[0, 1, 2, 3].map((cIdx) => (
            <button
              key={cIdx}
              type="button"
              onClick={() => onTestOverrideChange(cIdx)}
              className={`px-1 sm:px-3 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-semibold transition flex items-center justify-center gap-0.5 cursor-pointer min-w-0 ${
                testOverride === cIdx
                  ? 'bg-slate-900 text-white dark:bg-dm-100 dark:text-dm-950 shadow-xs'
                  : 'bg-white dark:bg-dm-900 border border-slate-200 dark:border-dm-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-dm-800'
              }`}
            >
              <span>Ciclo {cIdx}</span>
              {cIdx === 0 && (
                <span className="hidden lg:inline opacity-80 text-[10px]">&nbsp;(Principal)</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* 
        ============================================================
        SECCIÓN 2: EXPLICACIÓN COMPLETA DEL MECANISMO
        ============================================================
      */}
      <div className="space-y-2 sm:space-y-3">
        <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5 px-0.5">
          <Info className="w-3.5 h-3.5 text-accent-500 shrink-0" />
          <span>¿Cómo funciona el carrusel?</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-2 sm:gap-3">
          {/* Card 1: 4 Franjas Horarias */}
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-dm-900 border border-slate-200 dark:border-dm-800 space-y-1.5 shadow-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
              <Clock className="w-3.5 h-3.5 text-accent-500 shrink-0" />
              <span>Rotación de 24 Horas (4 Franjas)</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-dm-300 leading-relaxed">
              El día se divide en 4 bloques de 6 horas cada uno:
            </p>
            <ul className="text-[11px] sm:text-xs text-slate-600 dark:text-dm-300 space-y-0.5 list-disc list-inside">
              <li><strong>Madrugada:</strong> 00:00 a 06:00 hs</li>
              <li><strong>Mañana:</strong> 06:00 a 12:00 hs</li>
              <li><strong>Tarde:</strong> 12:00 a 18:00 hs</li>
              <li><strong>Noche:</strong> 18:00 a 24:00 hs</li>
            </ul>
          </div>

          {/* Card 2: Ciclo 0 (Selección Principal) */}
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-sky-500/10 border border-sky-500/20 space-y-1.5 shadow-xs">
            <div className="flex items-center gap-1.5 font-bold text-sky-950 dark:text-sky-200 text-xs sm:text-sm">
              <Sparkles className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>Ciclo 0: Selección Principal</span>
            </div>
            <p className="text-[11px] sm:text-xs text-sky-900/80 dark:text-sky-300 leading-relaxed">
              Es la selección obligatoria (de 3 a 5 vehículos). Rota día a día con prioridad comercial entre <strong>Mañana</strong>, <strong>Tarde</strong> y <strong>Noche</strong>.
            </p>
            <p className="text-[11px] sm:text-xs text-sky-900/80 dark:text-sky-300 leading-relaxed font-semibold">
              Nunca aparece a la madrugada, asegurando que tus autos destacados se exhiban en los horarios de mayor afluencia.
            </p>
          </div>

          {/* Card 3: Ciclos 1, 2 y 3 (Automáticos o Personalizables) */}
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-white dark:bg-dm-900 border border-slate-200 dark:border-dm-800 space-y-1.5 shadow-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
              <Layers className="w-3.5 h-3.5 text-accent-500 shrink-0" />
              <span>Ciclos 1, 2 y 3: Opcionales o Automáticos</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-dm-300 leading-relaxed">
              Podés asignar vehículos específicos en cada ciclo (hasta 5). Si no definís ninguno, el sistema los completa automáticamente con los autos más caros del catálogo sin duplicados.
            </p>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-dm-300 leading-relaxed">
              Rotan día a día para que los visitantes habituales siempre descubran novedades en el carrusel.
            </p>
          </div>

          {/* Card 4: Modo de Prueba */}
          <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-dm-900/40 border border-slate-200 dark:border-dm-800 space-y-1.5 shadow-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-dm-200 text-xs sm:text-sm">
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>Modo de Prueba</span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-600 dark:text-dm-300 leading-relaxed">
              Utilizá el panel de prueba superior para fijar cualquier ciclo. El carrusel de inicio mostrará inmediatamente los autos seleccionados sin necesidad de esperar al cambio de horario real.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
