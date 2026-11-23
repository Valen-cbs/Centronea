import { useState, useMemo, useCallback } from 'react';
import { useUnsavedNavigation } from '../hooks/useUnsavedNavigation.js';
import { useLocation } from 'react-router-dom';
import { SlidersHorizontal, Clock, Save, Loader2, Eye, Shuffle } from 'lucide-react';
import { useAdminInventoryRows } from '../hooks/useAdminAutos.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  getEffectiveCarPrice,
} from '../lib/carouselRotation.js';
import AdminWorkspace from '../components/admin/AdminWorkspace.jsx';
import CarouselSelectionTab from '../components/admin/CarouselSelectionTab.jsx';
import CarouselScheduleTab from '../components/admin/CarouselScheduleTab.jsx';
import CarouselHelpTab from '../components/admin/CarouselHelpTab.jsx';
import CatalogRotationTab from '../components/admin/CatalogRotationTab.jsx';
import { useCatalogRotationEditor } from '../hooks/useCatalogRotationEditor.js';
import UnsavedChangesModal from '../components/admin/UnsavedChangesModal.jsx';
import { useCarouselEditor } from '../hooks/useCarouselEditor.js';

export default function AdminCarousel() {
  const { autos, loading, error, refetch } = useAdminInventoryRows({ pageSize: 100, sortBy: 'price_desc' });
  const { carouselConfig, updateCarouselConfig, usdToArsRate } = useConfig();
  const { cyclesCars, loadedSelectionIds, testOverride, setTestOverride, isDirty: carouselDirty, isSaving: carouselSaving, toggleCar, save: saveCarousel } = useCarouselEditor({ carouselConfig, updateCarouselConfig, autos });
  const catalog = useCatalogRotationEditor();

  const { search } = useLocation();
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(search).get('tab') === 'catalogo' ? 'catalog' : 'selection');
  const [activeSlot, setActiveSlot] = useState(0);
  // Estados de Filtros
  const [searchQuery, setSearchQuery] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [sortBy, setSortBy] = useState('price_desc');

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
    const availableIds = new Set(autos.map(car => car.id));
    // Conservar los seleccionados fuera de stock para que el usuario pueda retirarlos.
    let list = [...autos, ...selectedCars.filter(car => !availableIds.has(car.id)).map(car => ({ ...car, unavailable: true }))];

    if (onlySelected) {
      list = list.filter((a) => selectedCars.some((p) => p.id === a.id));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (a) =>
          a.marca?.toLowerCase().includes(q) ||
          a.modelo?.toLowerCase().includes(q) ||
          String(a.version ?? '').toLowerCase().includes(q) ||
          String(a.anio)?.includes(q),
      );
    }

    // Keep the saved selection at the top until this page is re-entered.
    // Live checkbox changes must not reorder the list while the user is selecting.
    const loadedIds = new Set(loadedSelectionIds[activeSlot] || []);
    const sorted = [...list].sort((a, b) => {
      const aLoadedSelected = loadedIds.has(a.id);
      const bLoadedSelected = loadedIds.has(b.id);
      if (aLoadedSelected !== bLoadedSelected) return aLoadedSelected ? -1 : 1;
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
  }, [autos, onlySelected, selectedCars, searchQuery, sortBy, usdToArsRate, loadedSelectionIds, activeSlot]);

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
      catalogComplete: !loading,
    });
  }, [autos, cyclesCars, usdToArsRate, loading]);

  // Ciclo activo según horario o test override
  const activeCycleInfo = useMemo(() => {
    return getActiveCycleInfo({
      savedAt: carouselConfig?.savedAt,
      cycleOverride: testOverride,
      now: Date.now(),
    });
  }, [carouselConfig, testOverride]);

  const isSaving = carouselSaving || catalog.saving;
  const isDirty = carouselDirty || catalog.isDirty;
  const saveCarouselChanges = carouselDirty || (!catalog.isDirty && activeTab !== 'catalog');
  const canSave = !isSaving && !(saveCarouselChanges && loading) && !(catalog.isDirty && !catalog.ready)
    && (saveCarouselChanges || catalog.isDirty);

  const handleSave = async () => {
    if (!canSave) return false;
    if (saveCarouselChanges && !(await saveCarousel())) return false;
    return catalog.isDirty ? catalog.save() : true;
  };

  const navigation = useUnsavedNavigation({ isDirty, isSaving });
  const { requestNavigation } = navigation;
  const handleBack = () => requestNavigation('/admin');

  const handleSaveAndExit = async () => {
    const isSuccess = await handleSave();
    if (isSuccess) {
      navigation.proceed();
    }
  };

  return (
    <AdminWorkspace title="Carrusel de portada" mobileTitle="Carrusel" description={activeTab === 'catalog' ? 'Orden automático de los vehículos publicados.' : 'Vehículos destacados y rotación por ciclos.'} activeTool="carousel" onNavigate={requestNavigation} onBack={handleBack} onRequestAction={navigation.requestAction} onDiscardChanges={navigation.allowNextUnload} isDirty={isDirty} showDirtyIndicator={false} saving={isSaving} actions={
      <button type="button" onClick={handleSave} disabled={!canSave} className="btn-secondary admin-tool-action admin-tool-primary gap-2">
        {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        <span>{isSaving ? 'Guardando...' : 'Guardar'}</span>
      </button>
    }>
      {/* Panel Principal */}
      <fieldset disabled={isSaving} className="admin-tool-panel admin-carousel-panel min-w-0" aria-label="Configuración del carrusel">
        {/* Pestañas de Navegación */}
        <div role="group" aria-label="Secciones del carrusel" className="admin-tabs grid grid-cols-2 items-center gap-1 border-b border-slate-100 dark:border-dm-800 sm:flex sm:gap-2">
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
            <span className="hidden sm:inline font-semibold">Selección de autos</span>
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
            <span className="hidden sm:inline font-semibold">Cronograma</span>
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
            <span className="hidden sm:inline font-semibold">Vista previa</span>
            <span className="sm:hidden font-semibold">Vista previa</span>
            {testOverride !== null && (
              <span className="hidden sm:inline-flex px-1 py-0.2 sm:px-1.5 sm:py-0.5 rounded-full text-[9px] sm:text-[10px] bg-amber-500 text-slate-950 font-bold shrink-0">
                C{testOverride}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            aria-pressed={activeTab === 'catalog'}
            className="inline-flex min-w-0 items-center justify-center gap-1 rounded-lg font-semibold text-slate-600 transition hover:bg-slate-200/60 dark:text-dm-300 dark:hover:bg-dm-800 sm:gap-1.5 sm:rounded-xl"
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Rotación del catálogo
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
            onToggleCar={car => toggleCar(activeSlot, car)}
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

        {activeTab === 'catalog' && (
          <CatalogRotationTab settings={catalog.settings} onChange={catalog.setDraft} ready={catalog.ready} />
        )}
      </fieldset>

      {/* Modal de confirmación para cambios sin guardar */}
      {error && activeTab !== 'catalog' && <div className="flex flex-wrap items-center gap-2" role="alert">
        <p className="text-sm">{error}</p>
        <button type="button" className="btn-secondary" onClick={() => void refetch()}>Reintentar consulta</button>
      </div>}
      <UnsavedChangesModal
        isOpen={navigation.isOpen}
        isSaving={isSaving}
        onClose={navigation.cancel}
        onDiscard={navigation.discard}
        onSaveAndExit={handleSaveAndExit}
      />
    </AdminWorkspace>
  );
}
