import { useState, useEffect, useMemo } from 'react';
import { Search, X, Clock, RotateCw, CheckCircle2, SlidersHorizontal, Sparkles, Layers } from 'lucide-react';
import { useAutosCatalog } from '../../hooks/useAutosCatalog.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  DEFAULT_CAROUSEL_CONFIG,
} from '../../lib/carouselRotation.js';

export default function CarouselConfigModal({ onClose }) {
  const { autos, loading } = useAutosCatalog({ pageSize: 100, sortBy: 'price_desc' });
  const { carouselConfig, updateCarouselConfig, usdToArsRate } = useConfig();

  const [activeTab, setActiveTab] = useState('selection'); // 'selection' | 'schedule'
  const [selectedCars, setSelectedCars] = useState([]);
  const [testOverride, setTestOverride] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [saveStatus, setSaveStatus] = useState(null); // null | 'success' | 'error' | 'default'

  // Inicializar estado desde la configuración en la nube o localStorage
  useEffect(() => {
    try {
      const source = carouselConfig || JSON.parse(localStorage.getItem('centronea_carousel_config') || 'null');
      if (source) {
        if (Array.isArray(source.initialCars) && source.initialCars.length > 0) {
          setSelectedCars(source.initialCars);
        }
        if (source.cycleOverride !== undefined && source.cycleOverride !== null) {
          setTestOverride(Number(source.cycleOverride));
        }
      } else {
        const legacy = JSON.parse(localStorage.getItem('centronea_hero_cars') || 'null');
        if (Array.isArray(legacy) && legacy.length > 0) {
          setSelectedCars(legacy);
        }
      }
    } catch {}
  }, [carouselConfig]);

  const filteredAutos = useMemo(() => {
    if (!searchQuery.trim()) return autos;
    const q = searchQuery.toLowerCase().trim();
    return autos.filter(
      (a) =>
        a.marca?.toLowerCase().includes(q) ||
        a.modelo?.toLowerCase().includes(q) ||
        String(a.anio)?.includes(q),
    );
  }, [autos, searchQuery]);

  const toggleCar = (car) => {
    setSelectedCars((prev) => {
      const isSelected = prev.some((p) => p.id === car.id);
      if (isSelected) return prev.filter((p) => p.id !== car.id);
      if (prev.length >= 5) return prev; // Límite máximo de 5 autos
      return [...prev, car];
    });
  };

  // Calcular en tiempo real los 4 ciclos generados según la selección actual
  const previewCycles = useMemo(() => {
    return buildCarouselCycles({
      catalogCars: autos,
      initialCars: selectedCars,
      maxCycles: 4,
      carsPerCycle: 5,
      rate: usdToArsRate || 1450,
    });
  }, [autos, selectedCars, usdToArsRate]);

  // Información del ciclo actualmente activo
  const activeCycleInfo = useMemo(() => {
    return getActiveCycleInfo({
      savedAt: carouselConfig?.savedAt,
      intervalHours: carouselConfig?.intervalHours || 6,
      resetHours: carouselConfig?.resetHours || 24,
      maxCycles: 4,
      cycleOverride: testOverride,
      now: Date.now(),
    });
  }, [carouselConfig, testOverride]);

  const handleSave = async () => {
    if (selectedCars.length > 0 && selectedCars.length < 3) {
      setSaveStatus('error');
      return;
    }

    const newConfig = {
      ...DEFAULT_CAROUSEL_CONFIG,
      ...(carouselConfig || {}),
      initialCars: selectedCars,
      savedAt: carouselConfig?.savedAt || Date.now(),
      intervalHours: 6,
      resetHours: 24,
      maxCycles: 4,
      carsPerCycle: 5,
      cycleOverride: testOverride === null ? null : Number(testOverride),
    };

    try {
      if (typeof updateCarouselConfig === 'function') {
        await updateCarouselConfig(newConfig);
      }
      localStorage.setItem('centronea_carousel_config', JSON.stringify(newConfig));

      // Guardar tupla activa en la clave legacy
      const activeIdx = testOverride !== null ? Number(testOverride) : activeCycleInfo.activeCycleIndex;
      const activeCars = previewCycles[activeIdx]?.cars || selectedCars;
      if (Array.isArray(activeCars) && activeCars.length >= 3) {
        localStorage.setItem('centronea_hero_cars', JSON.stringify(activeCars));
      }

      setSaveStatus('success');
      setTimeout(onClose, 900);
    } catch {
      setSaveStatus('error');
    }
  };

  const handleClear = async () => {
    const defaultConfig = {
      ...DEFAULT_CAROUSEL_CONFIG,
      initialCars: [],
      savedAt: Date.now(),
      cycleOverride: null,
    };
    setSelectedCars([]);
    setTestOverride(null);
    try {
      if (typeof updateCarouselConfig === 'function') {
        await updateCarouselConfig(defaultConfig);
      }
      localStorage.removeItem('centronea_carousel_config');
      localStorage.removeItem('centronea_hero_cars');
      setSaveStatus('default');
    } catch {
      setSaveStatus('error');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl flex flex-col rounded-3xl bg-white dark:bg-dm-950 shadow-2xl border border-slate-200 dark:border-dm-800 max-h-[90vh] overflow-hidden">
        
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-3 border-b border-slate-100 dark:border-dm-800">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-accent-500" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Carrusel Dinámico de Inicio</h3>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent-500/10 text-accent-600 dark:text-accent-400 border border-accent-500/30">
                Rotación 6h / 24h
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-dm-400 mt-1">
              Elegí entre 3 y 5 autos base. El sistema rotará automáticamente cada 6 horas con los próximos más caros y reiniciará cada 24 horas.
            </p>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-dm-800 dark:text-dm-400 dark:hover:text-white transition">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Pestañas de Navegación */}
        <div className="flex items-center gap-2 px-6 pt-3 pb-2 border-b border-slate-100 dark:border-dm-800 bg-slate-50/50 dark:bg-dm-900/40 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('selection')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-medium transition ${
              activeTab === 'selection'
                ? 'bg-accent-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-dm-300 hover:bg-slate-200/60 dark:hover:bg-dm-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>1. Selección de Miguel (Ciclo 0)</span>
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-black/20 text-white">
              {selectedCars.length}/5
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-medium transition ${
              activeTab === 'schedule'
                ? 'bg-accent-500 text-white shadow-sm'
                : 'text-slate-600 dark:text-dm-300 hover:bg-slate-200/60 dark:hover:bg-dm-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>2. Cronograma de 4 Ciclos (24hs)</span>
            {testOverride !== null && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-slate-950 font-bold">
                Prueba: C{testOverride}
              </span>
            )}
          </button>
        </div>

        {/* Contenido Pestaña 1: Selección de Autos */}
        {activeTab === 'selection' && (
          <>
            {/* Buscador */}
            <div className="px-6 pt-3 pb-2">
              <div className="relative">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-dm-500 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar por marca, modelo o año..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-dm-700 bg-white dark:bg-dm-900 pl-10 pr-4 py-2 text-sm text-slate-800 dark:text-dm-100 placeholder:text-slate-400 dark:placeholder:text-dm-500 outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
                />
              </div>
            </div>

            {/* Lista de Autos */}
            <div className="flex-1 overflow-y-auto px-6 pb-4 space-y-2">
              {loading ? (
                <p className="text-center text-sm py-8 text-slate-500 dark:text-dm-400">Cargando catálogo ordenado por precio...</p>
              ) : filteredAutos.length === 0 ? (
                <p className="text-center text-sm py-8 text-slate-500 dark:text-dm-400">No se encontraron vehículos.</p>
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
                        onChange={() => !isDisabled && toggleCar(car)}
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
                            ? `$${Number(car.precio_ars).toLocaleString('es-AR')} ARS`
                            : car.precio
                            ? `US$ ${Number(car.precio).toLocaleString('es-AR')}`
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
        )}

        {/* Contenido Pestaña 2: Cronograma de 4 Ciclos y Modo Prueba */}
        {activeTab === 'schedule' && (
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            
            {/* Banner Informativo de Hora Pico */}
            <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">
                  Regla de Hora Pico: 12:00 a 18:00 hs (Fija todos los días)
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  En la franja de mayor afluencia comercial (12 a 18h) se muestra <strong>siempre la selección exclusiva de Miguel</strong>.
                  Las otras 3 franjas de 6h (00-06h, 06-12h y 18-24h) rotan día tras día entre los 3 grupos restantes más caros para que los visitantes habituales de la mañana o la noche descubran siempre autos nuevos.
                </p>
              </div>
            </div>

            {/* Caja de Modo Prueba / Switcher de Tuplas */}
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wide flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5 text-amber-500" />
                  Modo de Prueba (Forzar Tupla en Pantalla):
                </span>
                <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                  {testOverride === null ? 'Modo Automático (Reloj en vivo)' : `Forzando Ciclo ${testOverride}`}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">
                Seleccioná una tupla específica para verla de inmediato en la página principal sin esperar al cambio horario:
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={() => setTestOverride(null)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                    testOverride === null
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                      : 'bg-white dark:bg-dm-900 border border-slate-200 dark:border-dm-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-dm-800'
                  }`}
                >
                  Automático
                </button>
                {[0, 1, 2, 3].map((cIdx) => (
                  <button
                    key={cIdx}
                    type="button"
                    onClick={() => setTestOverride(cIdx)}
                    className={`px-2 py-1.5 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1 ${
                      testOverride === cIdx
                        ? 'bg-accent-500 text-white shadow-sm ring-2 ring-accent-400/40'
                        : 'bg-white dark:bg-dm-900 border border-slate-200 dark:border-dm-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-dm-800'
                    }`}
                  >
                    <span>Ciclo {cIdx}</span>
                    {cIdx === 0 ? ' (Miguel)' : cIdx === 1 ? ' (Prox 5)' : ''}
                  </button>
                ))}
              </div>
            </div>

            {/* Visualización de las 4 Tuplas */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-accent-500" />
                Desglose Dinámico de las 4 Tuplas (Calculado sobre Inventario):
              </h4>

              {previewCycles.map((cycle) => {
                const isActive = (testOverride !== null ? testOverride : activeCycleInfo.activeCycleIndex) === cycle.cycleIndex;
                return (
                  <div
                    key={cycle.cycleIndex}
                    className={`p-3.5 rounded-2xl border transition-all ${
                      isActive
                        ? 'bg-accent-50/70 border-accent-400 dark:bg-accent-500/10 dark:border-accent-500/60 ring-2 ring-accent-400/20'
                        : 'bg-white border-slate-200 dark:bg-dm-900 dark:border-dm-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {cycle.name}
                        </span>
                        {cycle.cycleIndex === 0 && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-400/30">
                            12:00 a 18:00 hs (Pico)
                          </span>
                        )}
                        {isActive && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500 text-white animate-pulse">
                            En Pantalla Ahora
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-medium text-slate-500 dark:text-dm-400">
                        {cycle.timeWindow}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2">
                      {cycle.cars.map((car, cIdx) => (
                        <div
                          key={car.id}
                          className="flex items-center justify-between text-xs bg-slate-50 dark:bg-dm-800/60 rounded-xl px-2.5 py-1.5 border border-slate-200/60 dark:border-dm-700/60"
                        >
                          <span className="font-semibold text-slate-800 dark:text-slate-100 truncate mr-2">
                            {cIdx + 1}. {car.marca} {car.modelo}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-dm-400 shrink-0 font-medium">
                            {car.precio_ars
                              ? `$${(Number(car.precio_ars) / 1000000).toFixed(1)}M`
                              : car.precio
                              ? `US$${car.precio}`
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
        )}

        {/* Mensajes de Estado */}
        {saveStatus === 'error' && (
          <p className="px-6 pb-2 text-xs font-medium text-rose-600 dark:text-rose-400">
            Debes seleccionar entre 3 y 5 autos iniciales, o restablecer por defecto.
          </p>
        )}
        {saveStatus === 'success' && (
          <p className="px-6 pb-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            ¡Carrusel dinámico guardado con éxito! Se aplicó la rotación de 4 ciclos cada 6 horas.
          </p>
        )}
        {saveStatus === 'default' && (
          <p className="px-6 pb-2 text-xs font-medium text-slate-500 dark:text-dm-400">
            Configuración restablecida: se utilizarán los autos más caros en rotación automática.
          </p>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 dark:border-dm-800 px-6 py-4 bg-slate-50/50 dark:bg-dm-900/40">
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-medium text-slate-500 dark:text-dm-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
          >
            Restablecer por defecto
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-medium text-slate-700 dark:text-dm-300 hover:bg-slate-100 dark:hover:bg-dm-800 transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-xl bg-accent-500 hover:bg-accent-600 px-5 py-2 text-xs font-semibold text-white dark:text-dm-950 shadow-md shadow-accent-500/20 transition"
            >
              Guardar Configuración
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

