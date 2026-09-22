import { useState, useEffect, useMemo } from 'react';
import { X, Clock, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useAutosCatalog } from '../../hooks/useAutosCatalog.js';
import { useConfig } from '../../contexts/ConfigContext.jsx';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  DEFAULT_CAROUSEL_CONFIG,
} from '../../lib/carouselRotation.js';
import CarouselSelectionTab from './CarouselSelectionTab.jsx';
import CarouselScheduleTab from './CarouselScheduleTab.jsx';

export default function CarouselConfigModal({ onClose }) {
  const { autos, loading } = useAutosCatalog({ pageSize: 100, sortBy: 'price_desc' });
  const { carouselConfig, updateCarouselConfig, usdToArsRate } = useConfig();

  const [activeTab, setActiveTab] = useState('selection'); // 'selection' | 'schedule'
  const [selectedCars, setSelectedCars] = useState([]);
  const [testOverride, setTestOverride] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [saveStatus, setSaveStatus] = useState(null); // null | 'success' | 'error' | 'default'

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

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
      rate: usdToArsRate,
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
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="carousel-config-title"
    >
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl flex flex-col rounded-3xl bg-white dark:bg-dm-950 shadow-2xl border border-slate-200 dark:border-dm-800 max-h-[90vh] overflow-hidden">
        
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-3 border-b border-slate-100 dark:border-dm-800">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-accent-500" />
              <h3 id="carousel-config-title" className="text-lg font-bold text-slate-900 dark:text-white">
                Carrusel Dinámico de Inicio
              </h3>
              <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent-500/10 text-accent-600 dark:text-accent-400 border border-accent-500/30">
                Rotación 6h / 24h
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-dm-400 mt-1">
              Elegí entre 3 y 5 autos base. El sistema rotará automáticamente cada 6 horas con los próximos más caros y reiniciará cada 24 horas.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-dm-800 dark:text-dm-400 dark:hover:text-white transition"
          >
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
          <CarouselSelectionTab
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            loading={loading}
            filteredAutos={filteredAutos}
            selectedCars={selectedCars}
            onToggleCar={toggleCar}
          />
        )}

        {/* Contenido Pestaña 2: Cronograma de 4 Ciclos y Modo Prueba */}
        {activeTab === 'schedule' && (
          <CarouselScheduleTab
            testOverride={testOverride}
            onTestOverrideChange={setTestOverride}
            previewCycles={previewCycles}
            activeCycleInfo={activeCycleInfo}
          />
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

