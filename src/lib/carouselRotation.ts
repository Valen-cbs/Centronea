import type { AdminVehicleRow, NumericInput, PublicVehicleRow, VehicleId } from '../types/catalog.js';
import type { CarouselConfig, CarouselEntry } from '../contexts/ConfigContext.jsx';
/**
 * Servicio y utilidades de rotación dinámica del carrusel Hero.
 *
 * Reglas de negocio:
 * 1. Miguel puede elegir de 3 a 5 autos principales (Ciclo 0).
 * 2. El Ciclo 0 (Selección Principal) rota equitativamente entre las franjas de Mañana (06-12h),
 *    Tarde (12-18h) y Noche (18-24h). Nunca se muestra en la Madrugada (00-06h).
 * 3. Los 4 bloques horarios de 6 horas rotan dinámicamente día a día en una matriz balanceada,
 *    evitando que un usuario que entra siempre en la misma franja vea siempre el mismo grupo.
 * 4. Los rankings y tuplas son 100% DINÁMICOS: se calculan en vivo sobre el inventario de la base de datos
 *    ordenado por precio (COALESCE(precio_ars, precio * cotización)). Si Miguel sube un auto caro nuevo,
 *    se posiciona automáticamente en el ranking correspondiente sin necesidad de hardcodeo.
 */

export type CarouselVehicle = AdminVehicleRow & { unavailable?: boolean };
export type CarouselSlots = Record<number, CarouselVehicle[]>;
export type CarouselCycle = { cycleIndex: number; name: string; timeWindow: string; cars: CarouselVehicle[]; isInitial: boolean; isCustom: boolean };

export const DEFAULT_CAROUSEL_CONFIG: CarouselConfig = {
  initialCars: [], // Autos seleccionados por Miguel (Ciclo 0 / Selección Principal, 3 a 5)
  cycle1Cars: [], // Autos seleccionados para Ciclo 1 (0 a 5)
  cycle2Cars: [], // Autos seleccionados para Ciclo 2 (0 a 5)
  cycle3Cars: [], // Autos seleccionados para Ciclo 3 (0 a 5)
  savedAt: null, // Timestamp en ms del momento en que se guardó
  intervalHours: 6, // Horas por ciclo
  resetHours: 24, // Horas para reiniciar el ciclo diario
  maxCycles: 4, // 4 ciclos como máximo (hasta 20 autos)
  carsPerCycle: 5,
  peakHourStart: 12,
  peakHourEnd: 18,
  cycleOverride: null, // null = automático por horario | 0, 1, 2, 3 = override para pruebas
};

/**
 * Obtiene el precio efectivo normalizado para ordenamiento de mayor a menor.
 * Prioriza precio_ars; si está en USD, usa la cotización provista.
 */
export function getEffectiveCarPrice(car: Pick<PublicVehicleRow, 'precio' | 'precio_ars'> | null | undefined, rate: NumericInput = null) {
  if (!car) return 0;
  const precioArs = Number(car.precio_ars);
  if (Number.isFinite(precioArs) && precioArs > 0) return precioArs;

  const precioUsd = Number(car.precio);
  if (Number.isFinite(precioUsd) && precioUsd > 0) {
    const numRate = Number(rate);
    return Number.isFinite(numRate) && numRate > 0 ? precioUsd * numRate : precioUsd;
  }

  return 0;
}

/**
 * Sanitiza una lista de autos garantizando unicidad estricta por ID.
 */
export function dedupeCarsById<Car extends { id: VehicleId }>(cars: readonly (Car | VehicleId | null | undefined)[] = []): Car[] {
  if (!Array.isArray(cars)) return [];
  const seen = new Set<VehicleId>();
  return cars.filter((c): c is Car => {
    if (!c || typeof c !== 'object' || !c.id || seen.has(c.id)) return false;
    seen.add(c.id);
    return true;
  });
}

/**
 * Ordena un arreglo de autos de mayor a menor precio.
 */
export function sortCarsByPriceDesc<Car extends Pick<PublicVehicleRow, 'precio' | 'precio_ars'>>(cars: readonly Car[] = [], rate: NumericInput = null) {
  return [...cars].sort((a, b) => getEffectiveCarPrice(b, rate) - getEffectiveCarPrice(a, rate));
}

/**
 * Construye los 4 ciclos dinámicos del carrusel a partir del inventario completo de la base de datos
 * y las selecciones de Miguel (Ciclo 0 obligatorio 3-5, Ciclos 1-3 opcionales 0-5).
 *
 * CÁLCULO DINÁMICO CON AUTONOMÍA Y FLEXIBILIDAD:
 * Si una franja no tiene autos definidos, se calculan automáticamente por precio.
 */
export function buildCarouselCycles({
  catalogCars = [],
  initialCars = [],
  cycle1Cars = [],
  cycle2Cars = [],
  cycle3Cars = [],
  maxCycles = 4,
  carsPerCycle = 5,
  rate = null,
  catalogComplete = false,
}: {
  catalogCars?: CarouselVehicle[];
  initialCars?: CarouselEntry[];
  cycle1Cars?: CarouselEntry[];
  cycle2Cars?: CarouselEntry[];
  cycle3Cars?: CarouselEntry[];
  maxCycles?: number;
  carsPerCycle?: number;
  rate?: NumericInput;
  catalogComplete?: boolean;
}) {
  const published = (cars: CarouselEntry[]) => dedupeCarsById<CarouselVehicle>(cars).filter((car) => !car.deleted_at && !car.sold_at && car.estado !== 'Vendido');
  const currentCars = new Map(dedupeCarsById(catalogCars).map(car => [String(car.id), car]));
  const resolveSelection = (cars: CarouselEntry[]) => published(cars).flatMap(car => {
    const current = currentCars.get(String(car.id));
    return current ? published([current]) : catalogComplete ? [] : [car];
  });
  initialCars = resolveSelection(initialCars);
  cycle1Cars = resolveSelection(cycle1Cars);
  cycle2Cars = resolveSelection(cycle2Cars);
  cycle3Cars = resolveSelection(cycle3Cars);
  // 1. Ordenamos todo el catálogo dinámicamente por precio descendente
  const sortedCatalog = sortCarsByPriceDesc(published(catalogCars), rate);

  // Registro global de IDs usados para garantizar que UN AUTO NO PUEDE ESTAR EN MÁS DE UN CICLO
  const usedCarIds = new Set();

  // 2. Ciclo 0: Selección de Miguel (o los 5 más caros si aún no seleccionó)
  let cycle0Cars: CarouselVehicle[] = [];
  if (Array.isArray(initialCars) && initialCars.length >= 3) {
    const uniqueInitial = dedupeCarsById<CarouselVehicle>(initialCars);
    cycle0Cars = sortCarsByPriceDesc(uniqueInitial.slice(0, carsPerCycle), rate);
  } else {
    cycle0Cars = sortedCatalog.slice(0, Math.min(sortedCatalog.length, carsPerCycle));
  }

  // Registrar todos los autos del Ciclo 0 como usados
  cycle0Cars.forEach((c) => {
    if (c?.id) usedCarIds.add(c.id);
  });

  const cycles: CarouselCycle[] = [];

  // Ciclo 0: Selección Principal (rota entre Mañana, Tarde y Noche, nunca Madrugada)
  cycles.push({
    cycleIndex: 0,
    name: 'Ciclo 0',
    timeWindow: 'Mañana, Tarde y Noche',
    cars: cycle0Cars,
    isInitial: true,
    isCustom: Array.isArray(initialCars) && initialCars.length >= 3,
  });

  const customCycleMap: Record<number, CarouselEntry[]> = {
    1: cycle1Cars,
    2: cycle2Cars,
    3: cycle3Cars,
  };

  const slotMeta: Record<number, { name: string; timeWindow: string } | undefined> = {
    1: { name: 'Ciclo 1', timeWindow: '' },
    2: { name: 'Ciclo 2', timeWindow: '' },
    3: { name: 'Ciclo 3', timeWindow: '' },
  };

  // Ciclos 1, 2, 3: Pueden tener autos definidos por el usuario o ser 100% automáticos por precio
  // Regla estricta: NINGÚN auto puede repetirse en más de un ciclo
  for (let i = 1; i < maxCycles; i++) {
    const customList = customCycleMap[i];
    const isCustom = Array.isArray(customList) && customList.length > 0;
    const batch: CarouselVehicle[] = [];

    if (isCustom) {
      // Tomamos los autos definidos por el usuario que no hayan sido utilizados en ningún ciclo previo
      const validCustom = dedupeCarsById<CarouselVehicle>(customList).filter((c) => c?.id && !usedCarIds.has(c.id));
      for (const car of validCustom.slice(0, carsPerCycle)) {
        batch.push(car);
        usedCarIds.add(car.id);
      }

      // Si definió menos de carsPerCycle autos, completamos con los más caros restantes NO USADOS
      if (batch.length < carsPerCycle) {
        const needed = carsPerCycle - batch.length;
        const availableCars = sortedCatalog.filter((c) => !usedCarIds.has(c.id));
        for (const car of availableCars.slice(0, needed)) {
          batch.push(car);
          usedCarIds.add(car.id);
        }
      }
    } else {
      // Modo 100% automático por precio: tomar el siguiente lote de autos NO USADOS
      const needed = carsPerCycle;
      const availableCars = sortedCatalog.filter((c) => !usedCarIds.has(c.id));
      for (const car of availableCars.slice(0, needed)) {
        batch.push(car);
        usedCarIds.add(car.id);
      }
    }

    // Al reducirse el stock por ventas, conservar los 4 ciclos sin reutilizar autos.

    const meta = slotMeta[i] || { name: `Ciclo ${i}`, timeWindow: `Franja ${i}` };

    cycles.push({
      cycleIndex: i,
      name: meta.name,
      timeWindow: meta.timeWindow,
      cars: batch,
      isInitial: false,
      isCustom,
    });
  }

  return cycles;
}

/**
 * Calcula el índice de día relativo para rotar los 3 bloques fuera de hora pico día tras día.
 */
export function getDayIndex(now: number | Date = Date.now(), savedAt: number | string | null = null) {
  const dNow = new Date(now);
  const dBase = savedAt ? new Date(savedAt) : new Date(0);
  const nowMidnight = new Date(dNow.getFullYear(), dNow.getMonth(), dNow.getDate()).getTime();
  const baseMidnight = new Date(dBase.getFullYear(), dBase.getMonth(), dBase.getDate()).getTime();
  return Math.max(0, Math.floor((nowMidnight - baseMidnight) / (24 * 60 * 60 * 1000)));
}

/**
 * Matriz de rotación balanceada de 24 horas (4 franjas x 3 días de ciclo):
 * - Madrugada (00-06h): Rotan equitativamente los Ciclos 1, 2 y 3. El Ciclo 0 NUNCA aparece en madrugada.
 * - Mañana (06-12h), Tarde (12-18h) y Noche (18-24h): El Ciclo 0 (Selección Principal) rota día tras día
 *   entre estas 3 franjas de mayor concurrencia comercial, acompañado por los dos ciclos restantes sin colisión.
 */
const ROTATION_PATTERNS = [
  { madrugada: 1, manana: 0, tarde: 2, noche: 3 },
  { madrugada: 2, manana: 3, tarde: 0, noche: 1 },
  { madrugada: 3, manana: 2, tarde: 1, noche: 0 },
];

/**
 * Retorna el cronograma de los 4 bloques horarios para un día determinado.
 */
export function getDaySchedule(dayIndex = 0) {
  const pattern = ROTATION_PATTERNS[Math.abs(dayIndex) % 3];
  return [
    {
      slotId: 'madrugada',
      slotName: 'Madrugada (00:00 a 06:00)',
      cycleIndex: pattern.madrugada,
      isPrincipal: false,
      isPeak: false,
    },
    {
      slotId: 'manana',
      slotName: 'Mañana (06:00 a 12:00)',
      cycleIndex: pattern.manana,
      isPrincipal: pattern.manana === 0,
      isPeak: pattern.manana === 0,
    },
    {
      slotId: 'tarde',
      slotName: 'Tarde (12:00 a 18:00)',
      cycleIndex: pattern.tarde,
      isPrincipal: pattern.tarde === 0,
      isPeak: pattern.tarde === 0,
    },
    {
      slotId: 'noche',
      slotName: 'Noche (18:00 a 24:00)',
      cycleIndex: pattern.noche,
      isPrincipal: pattern.noche === 0,
      isPeak: pattern.noche === 0,
    },
  ];
}

/**
 * Determina el ciclo activo en tiempo real respetando la rotación interdiaria:
 * El Ciclo 0 rota entre Mañana (06-12), Tarde (12-18) y Noche (18-24), descansando en Madrugada (00-06).
 */
export function getActiveCycleInfo({
  savedAt,
  cycleOverride = null,
  now = Date.now(),
}: { savedAt?: number | string | null; cycleOverride?: NumericInput; now?: number | Date }) {
  const isOverridden =
    cycleOverride !== null &&
    cycleOverride !== undefined &&
    cycleOverride !== '' &&
    Number(cycleOverride) >= 0 &&
    Number(cycleOverride) < 4;

  if (isOverridden) {
    const overrideIndex = Number(cycleOverride);
    const isPrincipal = overrideIndex === 0;
    return {
      activeCycleIndex: overrideIndex,
      isOverridden: true,
      isPeakHour: isPrincipal,
      isPrincipal,
      slotName: 'Modo Prueba Manual',
      dayIndex: 0,
      timeRemainingMs: 0,
      formattedTimeRemaining: 'Fijo (Modo prueba)',
      label: isPrincipal ? 'Ciclo 0 (Selección Principal)' : `Ciclo ${overrideIndex} (Prueba activa)`,
    };
  }

  const dNow = new Date(now);
  const hour = dNow.getHours();
  const minute = dNow.getMinutes();
  const second = dNow.getSeconds();
  const dayIndex = getDayIndex(now, savedAt);
  const pattern = ROTATION_PATTERNS[Math.abs(dayIndex) % 3];

  let activeCycleIndex = 0;
  let slotName = '';
  let nextBoundaryHour = 24;

  if (hour >= 0 && hour < 6) {
    activeCycleIndex = pattern.madrugada;
    slotName = 'Madrugada (00:00 a 06:00)';
    nextBoundaryHour = 6;
  } else if (hour >= 6 && hour < 12) {
    activeCycleIndex = pattern.manana;
    slotName = 'Mañana (06:00 a 12:00)';
    nextBoundaryHour = 12;
  } else if (hour >= 12 && hour < 18) {
    activeCycleIndex = pattern.tarde;
    slotName = 'Tarde (12:00 a 18:00)';
    nextBoundaryHour = 18;
  } else {
    activeCycleIndex = pattern.noche;
    slotName = 'Noche (18:00 a 24:00)';
    nextBoundaryHour = 24;
  }

  // Cálculo del tiempo restante hasta la próxima transición de bloque
  let diffSeconds = 0;
  if (nextBoundaryHour === 24) {
    diffSeconds = (23 - hour) * 3600 + (59 - minute) * 60 + (60 - second);
  } else {
    diffSeconds = (nextBoundaryHour - hour - 1) * 3600 + (59 - minute) * 60 + (60 - second);
  }
  const timeRemainingMs = Math.max(0, diffSeconds * 1000);
  const isPrincipal = activeCycleIndex === 0;

  return {
    activeCycleIndex,
    isOverridden: false,
    isPeakHour: isPrincipal,
    isPrincipal,
    slotName,
    dayIndex,
    timeRemainingMs,
    formattedTimeRemaining: formatTimeRemaining(timeRemainingMs),
    label: isPrincipal
      ? 'Ciclo 0 (Selección Principal)'
      : `Ciclo ${activeCycleIndex}`,
  };
}

/**
 * Formatea milisegundos a una cadena legible: ej. "2h 45m" o "38m"
 */
export function formatTimeRemaining(ms: number) {
  if (!Number.isFinite(ms) || ms <= 0) return '0m';
  const totalMinutes = Math.floor(ms / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}

/**
 * Mezcla pseudo-aleatoria determinista de autos basada en la hora actual (Unix hour).
 * Garantiza que dentro de la misma hora el orden es 100% estable y reproducible,
 * pero al cambiar de hora (ej. 14:00 -> 15:00) el orden de los autos se recombina.
 * Operación 100% en memoria del cliente (0 serverless, 0 consultas a BD).
 *
 * @param {Array} cars - Lista de vehículos del ciclo activo
 * @param {number} [timestamp=Date.now()] - Marca de tiempo actual en milisegundos
 * @returns {Array} Lista de vehículos con orden rotado por hora
 */
export function shuffleCarsByHour<Car>(cars: readonly Car[] = [], timestamp = Date.now()) {
  if (!Array.isArray(cars) || cars.length <= 1) return cars || [];

  return shuffleWithSeed(cars, Math.floor(timestamp / (3600 * 1000)));
}

export function shuffleWithSeed<Car>(cars: readonly Car[], seedValue: number) {

  // Generador pseudo-aleatorio lineal (LCG) determinista con semilla horaria
  let seed = (seedValue ^ 0x9e3779b9) >>> 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const shuffled = [...cars];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
