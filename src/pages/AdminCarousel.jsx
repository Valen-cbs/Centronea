import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { SlidersHorizontal, Clock, Save, Loader2, Eye } from 'lucide-react';
import { fetchAdminAutosRows } from '../services/catalogService.js';
import { useVehiclesQuery } from '../hooks/useVehiclesQuery.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  getEffectiveCarPrice,
  DEFAULT_CAROUSEL_CONFIG,
} from '../lib/carouselRotation.js';
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';
import CarouselSelectionTab from '../components/admin/CarouselSelectionTab.jsx';
import CarouselScheduleTab from '../components/admin/CarouselScheduleTab.jsx';
import CarouselHelpTab from '../components/admin/CarouselHelpTab.jsx';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import { useToast } from '../contexts/ToastContext.jsx';

const serializeSlotCars = (cars = []) => (cars || []).map((c) => c.id).sort().join(',');

const parseCycleCars = (source = {}) => {
  const assigned = new Set();
  const clean = (arr) => {
    if (!Array.isArray(arr)) return [];
    const result = [];
    for (const car of arr) {
      if (car && car.id && !assigned.has(car.id)) {
        assigned.add(car.id);
        result.push(car);
      }
    }
    return result;
  };
  return {
    0: clean(source.initialCars),
    1: clean(source.cycle1Cars),
    2: clean(source.cycle2Cars),
    3: clean(source.cycle3Cars),
  };
};

const createCarouselSnapshot = (cycles = {}, override = null) => ({
  0: serializeSlotCars(cycles[0]),
  1: serializeSlotCars(cycles[1]),
  2: serializeSlotCars(cycles[2]),
  3: serializeSlotCars(cycles[3]),
  override: override === null || override === undefined ? null : Number(override),
});

const isCarouselDirty = (snapA, snapB) => {
  if (!snapA || !snapB) return false;
  return (
    snapA[0] !== snapB[0] ||
    snapA[1] !== snapB[1] ||
    snapA[2] !== snapB[2] ||
    snapA[3] !== snapB[3] ||
    snapA.override !== snapB.override
  );
};

export default function AdminCarousel() {
  const navigate = useNavigate();
  const { autos, loading } = useVehiclesQuery({
    filters: { pageSize: 100, sortBy: 'price_desc', photos: 'all' },
    fetcher: fetchAdminAutosRows,
    defaultSortBy: 'price_desc',
  });
  const { carouselConfig, updateCarouselConfig, usdToArsRate } = useConfig();

  const [activeTab, setActiveTab] = useState('selection'); // 'selection' | 'schedule'
  const [activeSlot, setActiveSlot] = useState(0); // 0 = Pico, 1 = Noche, 2 = Madrugada, 3 = Mañana
  const [cyclesCars, setCyclesCars] = useState({
    0: [],
    1: [],
    2: [],
    3: [],
  });
  const [testOverride, setTestOverride] = useState(null);

  // Estados de Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [sortBy, setSortBy] = useState('price_desc');

  // Estado de Guardado y Detección de Cambios
  const { success, error } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);

  // Inicializar estado desde la configuración en la nube o localStorage
  useEffect(() => {
    try {
      const source =
        carouselConfig || JSON.parse(localStorage.getItem('centronea_carousel_config') || 'null');
      if (source) {
        const nextCycles = parseCycleCars(source);
        const override = source.cycleOverride !== undefined && source.cycleOverride !== null ? Number(source.cycleOverride) : null;
        setCyclesCars(nextCycles);
        if (override !== null) {
          setTestOverride(override);
        }
        setSavedSnapshot(createCarouselSnapshot(nextCycles, override));
      } else {
        const legacy = JSON.parse(localStorage.getItem('centronea_hero_cars') || 'null');
        if (Array.isArray(legacy) && legacy.length > 0) {
          const legacyCycles = { 0: legacy, 1: [], 2: [], 3: [] };
          setCyclesCars(legacyCycles);
          setSavedSnapshot(createCarouselSnapshot(legacyCycles, null));
        } else {
          setCyclesCars({ 0: [], 1: [], 2: [], 3: [] });
          setSavedSnapshot(createCarouselSnapshot({}, null));
        }
      }
    } catch {
      setCyclesCars({ 0: [], 1: [], 2: [], 3: [] });
      setSavedSnapshot(createCarouselSnapshot({}, null));
    }
  }, [carouselConfig]);

  // Indicador de filtros activos
  const hasActiveFilters = useMemo(() => {
    return (
      Boolean(searchQuery.trim()) ||
      onlySelected ||
      sortBy !== 'price_desc'
    );
  }, [searchQuery, onlySelected, sortBy]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setOnlySelected(false);
    setSortBy('price_desc');
  }, []);

  const selectedCars = useMemo(() => cyclesCars[activeSlot] || [], [cyclesCars, activeSlot]);

  // Filtrado y ordenamiento de vehículos (por defecto: mayor a menor precio)
  const filteredAutos = useMemo(() => {
    let list = autos;

    if (onlySelected) {
      list = list.filter((a) => selectedCars.some((p) => p.id === a.id));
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
      if (sortBy === 'selected_first') {
        const aSelected = selectedCars.some((p) => p.id === a.id) ? 1 : 0;
        const bSelected = selectedCars.some((p) => p.id === b.id) ? 1 : 0;
        if (aSelected !== bSelected) return bSelected - aSelected;
        return getEffectiveCarPrice(b, usdToArsRate) - getEffectiveCarPrice(a, usdToArsRate);
      }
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
  }, [autos, onlySelected, selectedCars, searchQuery, sortBy, usdToArsRate]);

  const toggleCar = useCallback((car) => {
    setCyclesCars((prev) => {
      const list = prev[activeSlot] || [];
      const isSelected = list.some((p) => p.id === car.id);
      if (isSelected) return { ...prev, [activeSlot]: list.filter((p) => p.id !== car.id) };

      // Mutuamente excluyente: no permitir marcar si ya está en otro ciclo
      const isAssignedElsewhere = Object.entries(prev).some(
        ([slot, cars]) => Number(slot) !== activeSlot && Array.isArray(cars) && cars.some((c) => c.id === car.id)
      );
      if (isAssignedElsewhere) return prev;

      if (list.length >= 5) return prev;
      return { ...prev, [activeSlot]: [...list, car] };
    });
  }, [activeSlot]);

  // Previsualización de los 4 ciclos calculados
  const previewCycles = useMemo(() => {
    return buildCarouselCycles({
      catalogCars: autos,
      initialCars: cyclesCars[0] || [],
      cycle1Cars: cyclesCars[1] || [],
      cycle2Cars: cyclesCars[2] || [],
      cycle3Cars: cyclesCars[3] || [],
      maxCycles: 4,
      carsPerCycle: 5,
      rate: usdToArsRate,
    });
  }, [autos, cyclesCars, usdToArsRate]);

  // Ciclo activo según horario o test override
  const activeCycleInfo = useMemo(() => {
    return getActiveCycleInfo({
      savedAt: carouselConfig?.savedAt,
      intervalHours: carouselConfig?.intervalHours || 6,
      resetHours: carouselConfig?.resetHours || 24,
      maxCycles: 4,
      cycleOverride: testOverride,
      cycle1Cars: cyclesCars[1] || [],
      cycle2Cars: cyclesCars[2] || [],
      cycle3Cars: cyclesCars[3] || [],
      now: Date.now(),
    });
  }, [carouselConfig, testOverride, cyclesCars]);

  // Identificador de estado actual para detectar cambios sin guardar en las 4 franjas
  const currentSnapshots = useMemo(() =>
    createCarouselSnapshot(cyclesCars, testOverride),
  [cyclesCars, testOverride]);

  const isDirty = useMemo(() => isCarouselDirty(savedSnapshot, currentSnapshots), [savedSnapshot, currentSnapshots]);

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

  const [pendingNavigation, setPendingNavigation] = useState({ path: '/admin', options: null });
  const requestNavigation = (path, options = null) => {
    if (isDirty) {
      setPendingNavigation({ path, options });
      setShowUnsavedModal(true);
    } else if (options) navigate(path, options);
    else navigate(path);
  };
  const handleBack = () => requestNavigation('/admin');
  const navigatePending = () => pendingNavigation.options
    ? navigate(pendingNavigation.path, pendingNavigation.options)
    : navigate(pendingNavigation.path);
  const handleDiscardAndExit = () => {
    setShowUnsavedModal(false);
    navigatePending();
  };

  const handleSave = async () => {
    const picoCars = cyclesCars[0] || [];
    if (picoCars.length < 3) {
      error('Debes seleccionar al menos 3 vehículos (entre 3 y 5) para el Ciclo 0 (Selección Principal).');
      return false;
    }

    if (picoCars.length > 5) {
      error('El Ciclo 0 admite un máximo de 5 vehículos base.');
      return false;
    }

    for (let i = 1; i <= 3; i++) {
      if ((cyclesCars[i] || []).length > 5) {
        error(`La franja ${i} admite un máximo de 5 vehículos.`);
        return false;
      }
    }

    setIsSaving(true);

    const newConfig = {
      ...DEFAULT_CAROUSEL_CONFIG,
      ...(carouselConfig || {}),
      initialCars: picoCars,
      cycle1Cars: cyclesCars[1] || [],
      cycle2Cars: cyclesCars[2] || [],
      cycle3Cars: cyclesCars[3] || [],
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
      const activeCars = previewCycles[activeIdx]?.cars || picoCars;
      if (Array.isArray(activeCars) && activeCars.length >= 3) {
        localStorage.setItem('centronea_hero_cars', JSON.stringify(activeCars));
      }

      setSavedSnapshot({ ...currentSnapshots });

      success('Carrusel actualizado correctamente');
      return true;
    } catch {
      error('Ocurrió un error al guardar la configuración del carrusel.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAndExit = async () => {
    const isSuccess = await handleSave();
    if (isSuccess) {
      setShowUnsavedModal(false);
      navigatePending();
    }
  };

  return (
    <AdminWorkspace title="Configurar Carrusel" mobileTitle="Carrusel" description="Seleccioná los vehículos de cada ciclo y revisá su rotación." activeTool="carousel" onNavigate={requestNavigation} onBack={handleBack} isDirty={isDirty} saving={isSaving} actions={
      <button type="button" onClick={handleSave} disabled={isSaving} className="btn-secondary admin-tool-action gap-2">
        {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        <span>{isSaving ? 'Guardando...' : 'Guardar'}</span>
      </button>
    }>
      {/* Panel Principal */}
      <section className="glass-panel overflow-hidden">
        {/* Pestañas de Navegación */}
        <div className="admin-tabs flex items-center gap-1 sm:gap-2 px-1.5 sm:px-6 pt-2 sm:pt-3 pb-2 border-b border-slate-100 dark:border-dm-800 bg-slate-50/50 dark:bg-dm-900/40 w-full">
          <button
            type="button"
            onClick={() => setActiveTab('selection')}
            aria-pressed={activeTab === 'selection'}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-medium transition cursor-pointer min-w-0 ${
              activeTab === 'selection'
                ? 'bg-white text-slate-900 dark:bg-dm-950 dark:text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-dm-300 hover:bg-slate-200/60 dark:hover:bg-dm-800'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="hidden sm:inline font-semibold">1. Selección de Autos</span>
            <span className="sm:hidden font-semibold truncate">Selección</span>
            <span className="hidden sm:inline-flex px-1 py-0.2 sm:px-1.5 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] bg-slate-100 text-slate-600 dark:bg-dm-800 dark:text-dm-300 font-medium shrink-0">
              {(cyclesCars[0] || []).length}/5
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('schedule')}
            aria-pressed={activeTab === 'schedule'}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-medium transition cursor-pointer min-w-0 ${
              activeTab === 'schedule'
                ? 'bg-white text-slate-900 dark:bg-dm-950 dark:text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-dm-300 hover:bg-slate-200/60 dark:hover:bg-dm-800'
            }`}
          >
            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="hidden sm:inline font-semibold">2. Cronograma (24hs)</span>
            <span className="sm:hidden font-semibold truncate">Cronograma</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('help')}
            aria-pressed={activeTab === 'help'}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-4 py-1.5 sm:py-2 rounded-lg sm:rounded-xl text-[11px] sm:text-sm font-medium transition cursor-pointer min-w-0 ${
              activeTab === 'help'
                ? 'bg-white text-slate-900 dark:bg-dm-950 dark:text-white shadow-xs font-semibold'
                : 'text-slate-600 dark:text-dm-300 hover:bg-slate-200/60 dark:hover:bg-dm-800'
            }`}
          >
            <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="hidden sm:inline font-semibold">3. Vista previa</span>
            <span className="sm:hidden font-semibold">Vista previa</span>
            {testOverride !== null && (
              <span className="hidden sm:inline-flex px-1 py-0.2 sm:px-1.5 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] bg-amber-500 text-slate-950 font-bold shrink-0">
                C{testOverride}
              </span>
            )}
          </button>
        </div>

        {/* Tab 1: Selección con Filtros */}
        {activeTab === 'selection' && (
          <CarouselSelectionTab
            activeSlot={activeSlot}
            onSlotChange={setActiveSlot}
            cyclesCars={cyclesCars}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onlySelected={onlySelected}
            onOnlySelectedChange={setOnlySelected}
            sortBy={sortBy}
            onSortChange={setSortBy}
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
            previewCycles={previewCycles}
            activeCycleInfo={activeCycleInfo}
          />
        )}

        {/* Tab 3: Ayuda y Modo de Prueba */}
        {activeTab === 'help' && (
          <CarouselHelpTab
            testOverride={testOverride}
            onTestOverrideChange={setTestOverride}
          />
        )}

        {/* Barra Inferior (Desktop y Móvil) */}
        <div className="admin-save-bar flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 border-t border-slate-100 dark:border-dm-800 px-3 py-2.5 sm:px-6 sm:py-3.5 bg-slate-50/50 dark:bg-dm-900/40">
          <p className="text-[11px] sm:text-xs text-center sm:text-left text-slate-500 dark:text-dm-400">
            {(cyclesCars[0] || []).length < 3 && (
              <span className="text-amber-600 dark:text-amber-400 font-medium">
                Seleccioná entre 3 y 5 vehículos en Ciclo 0 para poder guardar ({(cyclesCars[0] || []).length}/5).
              </span>
            )}
          </p>

          <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="btn-secondary admin-tool-action w-full sm:w-auto gap-1.5"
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
    </AdminWorkspace>
  );
}
