import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Sparkles,
  SlidersHorizontal,
  Clock,
  Save,
  CheckCircle,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useAutosCatalog } from '../hooks/useAutosCatalog.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  getEffectiveCarPrice,
  DEFAULT_CAROUSEL_CONFIG,
} from '../lib/carouselRotation.js';
import CarouselSelectionTab from '../components/admin/CarouselSelectionTab.jsx';
import CarouselScheduleTab from '../components/admin/CarouselScheduleTab.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';

export default function AdminCarousel() {
  const navigate = useNavigate();
  const { autos, loading } = useAutosCatalog({ pageSize: 100, sortBy: 'price_desc' });
  const { carouselConfig, updateCarouselConfig, usdToArsRate } = useConfig();

  const [activeTab, setActiveTab] = useState('selection'); // 'selection' | 'schedule'
  const [selectedCars, setSelectedCars] = useState([]);
  const [testOverride, setTestOverride] = useState(null);

  // Estados de Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('Todos');
  const [marcaFilter, setMarcaFilter] = useState('');
  const [sortBy, setSortBy] = useState('price_desc');
  const [onlySelected, setOnlySelected] = useState(false);

  // Estado de Guardado y Detección de Cambios
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null); // null | 'success' | 'error'
  const [statusMessage, setStatusMessage] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);

  // Inicializar estado desde la configuración en la nube o localStorage
  useEffect(() => {
    try {
      const source =
        carouselConfig || JSON.parse(localStorage.getItem('centronea_carousel_config') || 'null');
      if (source) {
        const initial = Array.isArray(source.initialCars) && source.initialCars.length > 0 ? source.initialCars : [];
        const override = source.cycleOverride !== undefined && source.cycleOverride !== null ? Number(source.cycleOverride) : null;
        if (initial.length > 0) {
          setSelectedCars(initial);
        }
        if (override !== null) {
          setTestOverride(override);
        }
        setSavedSnapshot({
          ids: initial.map((c) => c.id).sort().join(','),
          override,
        });
      } else {
        const legacy = JSON.parse(localStorage.getItem('centronea_hero_cars') || 'null');
        if (Array.isArray(legacy) && legacy.length > 0) {
          setSelectedCars(legacy);
          setSavedSnapshot({
            ids: legacy.map((c) => c.id).sort().join(','),
            override: null,
          });
        } else {
          setSavedSnapshot({ ids: '', override: null });
        }
      }
    } catch {
      setSavedSnapshot({ ids: '', override: null });
    }
  }, [carouselConfig]);

  // Lista dinámica de marcas disponibles
  const availableBrands = useMemo(() => {
    const brands = new Set();
    autos.forEach((a) => {
      if (a.marca?.trim()) brands.add(a.marca.trim());
    });
    return Array.from(brands).sort((a, b) => a.localeCompare(b));
  }, [autos]);

  // Indicador de filtros activos
  const hasActiveFilters = useMemo(() => {
    return (
      Boolean(searchQuery.trim()) ||
      estadoFilter !== 'Todos' ||
      Boolean(marcaFilter) ||
      sortBy !== 'price_desc' ||
      onlySelected
    );
  }, [searchQuery, estadoFilter, marcaFilter, sortBy, onlySelected]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setEstadoFilter('Todos');
    setMarcaFilter('');
    setSortBy('price_desc');
    setOnlySelected(false);
  }, []);

  // Filtrado y ordenamiento de vehículos
  const filteredAutos = useMemo(() => {
    let list = autos;

    if (onlySelected) {
      const selectedIds = new Set(selectedCars.map((c) => c.id));
      list = list.filter((a) => selectedIds.has(a.id));
    }

    if (estadoFilter && estadoFilter !== 'Todos') {
      list = list.filter((a) => a.estado?.toLowerCase() === estadoFilter.toLowerCase());
    }

    if (marcaFilter) {
      list = list.filter((a) => a.marca?.toLowerCase() === marcaFilter.toLowerCase());
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (a) =>
          a.marca?.toLowerCase().includes(q) ||
          a.modelo?.toLowerCase().includes(q) ||
          a.version?.toLowerCase().includes(q) ||
          String(a.anio)?.includes(q),
      );
    }

    const sorted = [...list].sort((a, b) => {
      if (sortBy === 'price_desc') {
        return getEffectiveCarPrice(b, usdToArsRate) - getEffectiveCarPrice(a, usdToArsRate);
      }
      if (sortBy === 'price_asc') {
        return getEffectiveCarPrice(a, usdToArsRate) - getEffectiveCarPrice(b, usdToArsRate);
      }
      if (sortBy === 'year_desc') {
        return (Number(b.anio) || 0) - (Number(a.anio) || 0);
      }
      if (sortBy === 'year_asc') {
        return (Number(a.anio) || 0) - (Number(b.anio) || 0);
      }
      return 0;
    });

    return sorted;
  }, [autos, onlySelected, selectedCars, estadoFilter, marcaFilter, searchQuery, sortBy, usdToArsRate]);

  const toggleCar = useCallback((car) => {
    setSelectedCars((prev) => {
      const isSelected = prev.some((p) => p.id === car.id);
      if (isSelected) return prev.filter((p) => p.id !== car.id);
      if (prev.length >= 5) return prev;
      return [...prev, car];
    });
  }, []);

  // Previsualización de los 4 ciclos calculados
  const previewCycles = useMemo(() => {
    return buildCarouselCycles({
      catalogCars: autos,
      initialCars: selectedCars,
      maxCycles: 4,
      carsPerCycle: 5,
      rate: usdToArsRate,
    });
  }, [autos, selectedCars, usdToArsRate]);

  // Ciclo activo según horario o test override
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

  // Identificador de estado actual para detectar cambios sin guardar
  const currentSnapshotIds = useMemo(() => {
    return selectedCars.map((c) => c.id).sort().join(',');
  }, [selectedCars]);

  const isDirty = useMemo(() => {
    if (!savedSnapshot) return false;
    const currentOverride = testOverride === null ? null : Number(testOverride);
    return (
      savedSnapshot.ids !== currentSnapshotIds ||
      savedSnapshot.override !== currentOverride
    );
  }, [savedSnapshot, currentSnapshotIds, testOverride]);

  // Alerta nativa del navegador al recargar o cerrar pestaña con cambios pendientes
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const handleBack = () => {
    if (isDirty) {
      setShowUnsavedModal(true);
    } else {
      navigate('/admin');
    }
  };

  const handleDiscardAndExit = () => {
    setShowUnsavedModal(false);
    navigate('/admin');
  };

  const handleSave = async () => {
    if (selectedCars.length < 3) {
      setSaveStatus('error');
      setStatusMessage('Debes seleccionar al menos 3 vehículos (entre 3 y 5) para el carrusel de inicio.');
      return false;
    }

    if (selectedCars.length > 5) {
      setSaveStatus('error');
      setStatusMessage('El carrusel admite un máximo de 5 vehículos base.');
      return false;
    }

    setIsSaving(true);
    setSaveStatus(null);
    setStatusMessage('');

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

      const activeIdx = testOverride !== null ? Number(testOverride) : activeCycleInfo.activeCycleIndex;
      const activeCars = previewCycles[activeIdx]?.cars || selectedCars;
      if (Array.isArray(activeCars) && activeCars.length >= 3) {
        localStorage.setItem('centronea_hero_cars', JSON.stringify(activeCars));
      }

      setSavedSnapshot({
        ids: currentSnapshotIds,
        override: testOverride === null ? null : Number(testOverride),
      });

      setSaveStatus('success');
      setStatusMessage('¡Configuración de carrusel guardada con éxito!');
      setTimeout(() => {
        setSaveStatus(null);
      }, 4000);
      return true;
    } catch {
      setSaveStatus('error');
      setStatusMessage('Ocurrió un error al guardar la configuración del carrusel.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndExit = async () => {
    const success = await handleSave();
    if (success) {
      setShowUnsavedModal(false);
      navigate('/admin');
    }
  };

  return (
    <main className="mx-auto w-full max-w-7xl px-2 sm:px-6 lg:px-8 py-2.5 sm:py-8 space-y-3 sm:space-y-6">
      {/* 
        ============================================================
        CABECERA MÓVIL (sm:hidden)
        Directa, compacta, con botón Volver y Guardar.
        ============================================================
      */}
      <header className="sm:hidden sticky top-2 z-20 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/95 dark:bg-dm-900/90 border border-slate-200/80 dark:border-white/10 shadow-sm backdrop-blur">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-dm-700 bg-slate-50 dark:bg-dm-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-dm-200 shadow-xs hover:bg-slate-100 dark:hover:bg-dm-700 active:scale-95 transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-dm-400" />
          <span>Volver</span>
        </button>

        <div className="flex items-center gap-1.5 min-w-0">
          <h1 className="text-xs font-bold text-slate-900 dark:text-white truncate">
            Configurar Carrusel
          </h1>
          {isDirty && (
            <span
              title="Tenés cambios sin guardar"
              className="inline-flex h-2 w-2 rounded-full bg-amber-500 animate-pulse shrink-0"
            />
          )}
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-1 rounded-lg bg-accent-500 px-3 py-1 text-xs font-semibold text-white dark:text-dm-950 shadow-xs hover:bg-accent-600 active:scale-95 transition disabled:opacity-50 cursor-pointer"
        >
          {isSaving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span>{isSaving ? 'Guardando' : 'Guardar'}</span>
        </button>
      </header>

      {/* 
        ============================================================
        CABECERA DESKTOP (PC / Tablet)
        Elegante, espaciosa, con tipografía editorial.
        ============================================================
      */}
      <section className="hidden sm:flex glass-panel flex-col gap-4 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-accent-500/10 text-accent-600 dark:text-accent-400">
              <Sparkles className="w-5 h-5" />
            </span>
            <h1 className="font-['Fraunces'] text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
              Configurar Carrusel
            </h1>
            {isDirty && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                Cambios sin guardar
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-dm-400">
            Elegí entre 3 y 5 vehículos para la selección principal (Ciclo 0) y supervisá la rotación horaria de 24 horas del carrusel de inicio.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="btn-secondary cursor-pointer"
          >
            Volver
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-500 hover:bg-accent-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white dark:text-dm-950 shadow-md shadow-accent-500/20 active:scale-95 transition disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{isSaving ? 'Guardando...' : 'Guardar'}</span>
          </button>
        </div>
      </section>

      {/* Avisos de Estado / Feedback */}
      {saveStatus === 'error' && (
        <div className="flex items-center gap-2 p-3 sm:p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/40 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
          <span>{statusMessage}</span>
        </div>
      )}

      {saveStatus === 'success' && (
        <div className="flex items-center gap-2 p-3 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/40 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle className="w-4 h-4 shrink-0 text-emerald-500" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Panel Principal */}
      <section className="glass-panel overflow-hidden">
        {/* Pestañas de Navegación */}
        <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-6 pt-2.5 sm:pt-3 pb-2 border-b border-slate-100 dark:border-dm-800 bg-slate-50/50 dark:bg-dm-900/40">
          <button
            type="button"
            onClick={() => setActiveTab('selection')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition cursor-pointer ${
              activeTab === 'selection'
                ? 'bg-accent-500 text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-dm-300 hover:bg-slate-200/60 dark:hover:bg-dm-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">1. Selección de Autos (Ciclo 0)</span>
            <span className="sm:hidden font-semibold">1. Selección</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/20 text-white font-bold shrink-0">
              {selectedCars.length}/5
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition cursor-pointer ${
              activeTab === 'schedule'
                ? 'bg-accent-500 text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-dm-300 hover:bg-slate-200/60 dark:hover:bg-dm-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">2. Cronograma de 4 Ciclos (24hs)</span>
            <span className="sm:hidden font-semibold">2. Cronograma</span>
            {testOverride !== null && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-amber-500 text-slate-950 font-bold shrink-0">
                C{testOverride}
              </span>
            )}
          </button>
        </div>

        {/* Tab 1: Selección con Filtros */}
        {activeTab === 'selection' && (
          <CarouselSelectionTab
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            estadoFilter={estadoFilter}
            onEstadoChange={setEstadoFilter}
            marcaFilter={marcaFilter}
            onMarcaChange={setMarcaFilter}
            availableBrands={availableBrands}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onlySelected={onlySelected}
            onOnlySelectedChange={setOnlySelected}
            onResetFilters={handleResetFilters}
            hasActiveFilters={hasActiveFilters}
            loading={loading}
            filteredAutos={filteredAutos}
            selectedCars={selectedCars}
            onToggleCar={toggleCar}
          />
        )}

        {/* Tab 2: Cronograma */}
        {activeTab === 'schedule' && (
          <CarouselScheduleTab
            testOverride={testOverride}
            onTestOverrideChange={setTestOverride}
            previewCycles={previewCycles}
            activeCycleInfo={activeCycleInfo}
          />
        )}

        {/* Barra Inferior (Desktop y Móvil) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-slate-100 dark:border-dm-800 px-4 py-3 sm:px-6 sm:py-3.5 bg-slate-50/50 dark:bg-dm-900/40">
          <p className="text-xs text-center sm:text-left text-slate-500 dark:text-dm-400">
            {selectedCars.length >= 3 && selectedCars.length <= 5 ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                ✓ Selección válida ({selectedCars.length} vehículos).
              </span>
            ) : (
              <span className="text-amber-600 dark:text-amber-400">
                Seleccioná entre 3 y 5 vehículos para poder guardar ({selectedCars.length}/5).
              </span>
            )}
          </p>

          <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-accent-500 hover:bg-accent-600 px-5 py-2 text-xs font-semibold text-white dark:text-dm-950 shadow-md shadow-accent-500/20 transition disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Guardando...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar Configuración</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Modal de confirmación para cambios sin guardar */}
      <UnsavedChangesModal
        isOpen={showUnsavedModal}
        isSaving={isSaving}
        onClose={() => setShowUnsavedModal(false)}
        onDiscard={handleDiscardAndExit}
        onSaveAndExit={handleSaveAndExit}
      />
    </main>
  );
}
