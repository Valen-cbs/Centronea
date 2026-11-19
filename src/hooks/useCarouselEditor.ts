import type { CarouselConfig, CarouselEntry } from '../contexts/ConfigContext.jsx';
import type { CarouselSlots, CarouselVehicle } from '../lib/carouselRotation.js';
import type { PublicVehicleRow, VehicleId } from '../types/catalog.js';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useToast } from '../contexts/ToastContext.jsx';
import { DEFAULT_CAROUSEL_CONFIG } from '../lib/carouselRotation.js';

const serializeSlotCars = (cars: CarouselVehicle[] = []) => (cars || []).map((c) => c.id).sort().join(',');

const parseCycleCars = (source: CarouselConfig = {}): CarouselSlots => {
  const assigned = new Set();
  const clean = (arr?: CarouselEntry[]) => {
    if (!Array.isArray(arr)) return [];
    const result = [];
    for (const car of arr) {
      if (car && typeof car === 'object' && car.id && !assigned.has(car.id)) {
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

const createCarouselSnapshot = (cycles: Partial<CarouselSlots> = {}, override: number | null = null) => ({
  0: serializeSlotCars(cycles[0]),
  1: serializeSlotCars(cycles[1]),
  2: serializeSlotCars(cycles[2]),
  3: serializeSlotCars(cycles[3]),
  override: override === null || override === undefined ? null : Number(override),
});

type SelectionSnapshot = ReturnType<typeof createCarouselSnapshot>;
const isCarouselDirty = (snapA: SelectionSnapshot | null, snapB: SelectionSnapshot) => {
  if (!snapA || !snapB) return false;
  return (
    snapA[0] !== snapB[0] ||
    snapA[1] !== snapB[1] ||
    snapA[2] !== snapB[2] ||
    snapA[3] !== snapB[3] ||
    snapA.override !== snapB.override
  );
};

/** Borrador, baseline remoto y guardado de los cuatro ciclos. */
export function useCarouselEditor({ carouselConfig, updateCarouselConfig, autos }: {
  carouselConfig: CarouselConfig | null;
  updateCarouselConfig?: (config: CarouselConfig) => Promise<void>;
  autos: PublicVehicleRow[];
}) {
  const [cyclesCars, setCyclesCars] = useState<CarouselSlots>({
    0: [],
    1: [],
    2: [],
    3: [],
  });
  const [loadedSelectionIds, setLoadedSelectionIds] = useState<Record<number, VehicleId[]>>({ 0: [], 1: [], 2: [], 3: [] });
  const selectionBaselineLoaded = useRef(false);
  const [testOverride, setTestOverride] = useState<number | null>(null);

  // Estado de Guardado y Detección de Cambios
  const { success, error } = useToast();
  const [isSaving, setIsSaving] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<SelectionSnapshot | null>(null);
  const saveInFlightRef = useRef(false);
  const currentSnapshots = useMemo(() => createCarouselSnapshot(cyclesCars, testOverride), [cyclesCars, testOverride]);
  const isDirty = isCarouselDirty(savedSnapshot, currentSnapshots);
  const editorStateRef = useRef({ dirty: false, saving: false });
  editorStateRef.current = { dirty: isDirty, saving: isSaving };

  // Inicializar estado desde la configuración en la nube o localStorage
  useEffect(() => {
    // Sólo rehidratar por cambios remotos cuando no hay un borrador propio.
    if (editorStateRef.current.dirty || editorStateRef.current.saving) return;
    try {
      const source =
        carouselConfig || JSON.parse(localStorage.getItem('centronea_carousel_config') || 'null');
      if (source) {
        const nextCycles = parseCycleCars(source);
        const override = source.cycleOverride !== undefined && source.cycleOverride !== null ? Number(source.cycleOverride) : null;
        setCyclesCars(nextCycles);
        if (!selectionBaselineLoaded.current) {
          setLoadedSelectionIds(Object.fromEntries(
            Object.entries(nextCycles).map(([slot, cars]) => [slot, cars.map((car) => car.id)]),
          ));
          if (carouselConfig) selectionBaselineLoaded.current = true;
        }
        setTestOverride(override);
        setSavedSnapshot(createCarouselSnapshot(nextCycles, override));
      } else {
        // La clave antigua sólo guardaba el ciclo activo, sin identificar su selección.
        setCyclesCars({ 0: [], 1: [], 2: [], 3: [] });
        setTestOverride(null);
        setSavedSnapshot(createCarouselSnapshot({}, null));
      }
    } catch {
      setCyclesCars({ 0: [], 1: [], 2: [], 3: [] });
      setTestOverride(null);
      setSavedSnapshot(createCarouselSnapshot({}, null));
    }
  }, [carouselConfig]);

  const toggleCar = useCallback((activeSlot: number, car: CarouselVehicle) => {
    if (saveInFlightRef.current) return;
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
  }, []);

  const save = async () => {
    if (saveInFlightRef.current) return false;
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

    const availableIds = new Set(autos.map(car => car.id));
    if (Object.values(cyclesCars).some(cars => cars.some(car => !availableIds.has(car.id)))) {
      error('Retirá de los ciclos los vehículos que ya no están en el catálogo.');
      return false;
    }

    saveInFlightRef.current = true;
    setIsSaving(true);
    // A successful save takes effect on the next entry, not by moving rows now.
    selectionBaselineLoaded.current = true;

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
      setSavedSnapshot({ ...currentSnapshots });

      success('Carrusel actualizado correctamente');
      return true;
    } catch {
      error('Ocurrió un error al guardar la configuración del carrusel.');
      return false;
    } finally {
      saveInFlightRef.current = false;
      setIsSaving(false);
    }
  };

  return {
    cyclesCars, loadedSelectionIds, testOverride, isDirty, isSaving, toggleCar, save,
    setTestOverride: (value: number | null) => { if (!saveInFlightRef.current) setTestOverride(value); },
  };
}
