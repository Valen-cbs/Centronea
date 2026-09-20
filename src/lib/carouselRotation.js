/**
 * Servicio y utilidades de rotación dinámica del carrusel Hero.
 *
 * Reglas de negocio:
 * 1. Miguel puede elegir de 3 a 5 autos iniciales (Ciclo 0).
 * 2. Hora pico (12:00 a 18:00): SIEMPRE se muestra la selección exclusiva de Miguel (Ciclo 0).
 * 3. Los otros 3 bloques horarios de 6 horas (00-06h, 06-12h, 18-24h) rotan dinámicamente
 *    día a día entre los 3 grupos restantes más caros (Ciclos 1, 2 y 3), evitando que
 *    un usuario que entra siempre en la misma franja (ej. 06-12h) vea siempre el mismo grupo.
 * 4. Los rankings y tuplas son 100% DINÁMICOS: se calculan en vivo sobre el inventario de la base de datos
 *    ordenado por precio (COALESCE(precio_ars, precio * cotización)). Si Miguel sube un auto caro nuevo,
 *    se posiciona automáticamente en el ranking correspondiente sin necesidad de hardcodeo.
 */

export const DEFAULT_CAROUSEL_CONFIG = {
  initialCars: [], // Autos seleccionados por Miguel (3 a 5)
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
export function getEffectiveCarPrice(car, rate = null) {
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
 * Ordena un arreglo de autos de mayor a menor precio.
 */
export function sortCarsByPriceDesc(cars = [], rate = null) {
  return [...cars].sort((a, b) => getEffectiveCarPrice(b, rate) - getEffectiveCarPrice(a, rate));
}

/**
 * Construye los 4 ciclos dinámicos del carrusel a partir del inventario completo de la base de datos
 * y la selección inicial de Miguel.
 *
 * CÁLCULO 100% DINÁMICO: NO HAY DATOS HARDCODEADOS.
 * Si se agrega un nuevo auto a la base de datos, el cálculo lo clasifica automáticamente por su precio.
 */
export function buildCarouselCycles({
  catalogCars = [],
  initialCars = [],
  maxCycles = 4,
  carsPerCycle = 5,
  rate = null,
}) {
  // 1. Ordenamos todo el catálogo dinámicamente por precio descendente
  const sortedCatalog = sortCarsByPriceDesc(catalogCars, rate);

  // 2. Ciclo 0: Selección de Miguel (o los 5 más caros si aún no seleccionó)
  let cycle0Cars = [];
  if (Array.isArray(initialCars) && initialCars.length >= 3) {
    const seen = new Set();
    const uniqueInitial = initialCars.filter((c) => {
      if (!c?.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
    cycle0Cars = sortCarsByPriceDesc(uniqueInitial.slice(0, 5), rate);
  } else {
    cycle0Cars = sortedCatalog.slice(0, Math.min(sortedCatalog.length, carsPerCycle));
  }

  // 3. Identificadores de los autos del Ciclo 0 para no duplicarlos en los demás ciclos
  const cycle0Ids = new Set(cycle0Cars.map((c) => c.id));

  // 4. Grupo remanente: los autos más caros restantes de la base de datos
  const remainingCars = sortedCatalog.filter((c) => !cycle0Ids.has(c.id));

  const cycles = [];

  // Ciclo 0: Selección de Miguel
  cycles.push({
    cycleIndex: 0,
    name: 'Ciclo 0: Selección de Miguel',
    timeWindow: '12:00 a 18:00 (Hora Pico fija todos los días)',
    cars: cycle0Cars,
    isInitial: true,
  });

  // Ciclos 1, 2, 3: Siguientes lotes de 5 autos más caros restantes
  for (let i = 1; i < maxCycles; i++) {
    const startIdx = (i - 1) * carsPerCycle;
    const endIdx = startIdx + carsPerCycle;
    let batch = remainingCars.slice(startIdx, endIdx);

    // Salvaguarda: si el inventario total es menor a 20 autos y un lote tiene menos de 3 autos,
    // completamos con autos del catálogo general sin duplicar en este ciclo para que el carrusel nunca quede roto
    if (batch.length < 3 && sortedCatalog.length >= 3) {
      const existingIds = new Set(batch.map((b) => b.id));
      const fillers = sortedCatalog.filter((c) => !existingIds.has(c.id));
      batch = [...batch, ...fillers.slice(0, 3 - batch.length)];
    }

    cycles.push({
      cycleIndex: i,
      name: `Ciclo ${i}: Grupo ${i} de más caros`,
      timeWindow: `Rotación interdiaria (${i === 1 ? 'autos 2, 4, 8, 9, 10' : i === 2 ? 'autos 11 a 15' : 'autos 16 a 20'})`,
      cars: batch,
      isInitial: false,
    });
  }

  return cycles;
}

/**
 * Calcula el índice de día relativo para rotar los 3 bloques fuera de hora pico día tras día.
 */
export function getDayIndex(now = Date.now(), savedAt = null) {
  const dNow = new Date(now);
  const dBase = savedAt ? new Date(savedAt) : new Date(0);
  const nowMidnight = new Date(dNow.getFullYear(), dNow.getMonth(), dNow.getDate()).getTime();
  const baseMidnight = new Date(dBase.getFullYear(), dBase.getMonth(), dBase.getDate()).getTime();
  return Math.max(0, Math.floor((nowMidnight - baseMidnight) / (24 * 60 * 60 * 1000)));
}

/**
 * Retorna el cronograma de los 4 bloques horarios para un día determinado.
 */
export function getDaySchedule(dayIndex = 0) {
  return [
    {
      slotId: 'madrugada',
      slotName: 'Madrugada (00:00 a 06:00)',
      cycleIndex: 1 + ((dayIndex + 1) % 3),
      isPeak: false,
    },
    {
      slotId: 'manana',
      slotName: 'Mañana (06:00 a 12:00)',
      cycleIndex: 1 + ((dayIndex + 2) % 3),
      isPeak: false,
    },
    {
      slotId: 'tarde_pico',
      slotName: 'Hora Pico (12:00 a 18:00)',
      cycleIndex: 0,
      isPeak: true,
      description: 'Selección exclusiva de Miguel (Fija todos los días)',
    },
    {
      slotId: 'noche',
      slotName: 'Noche (18:00 a 24:00)',
      cycleIndex: 1 + (dayIndex % 3),
      isPeak: false,
    },
  ];
}

/**
 * Determina el ciclo activo en tiempo real respetando la Hora Pico (12 a 18h)
 * y la rotación interdiaria de las franjas restantes.
 */
export function getActiveCycleInfo({
  savedAt,
  cycleOverride = null,
  now = Date.now(),
  peakHourStart = 12,
  peakHourEnd = 18,
}) {
  const isOverridden =
    cycleOverride !== null &&
    cycleOverride !== undefined &&
    cycleOverride !== '' &&
    Number(cycleOverride) >= 0 &&
    Number(cycleOverride) < 4;

  if (isOverridden) {
    const overrideIndex = Number(cycleOverride);
    return {
      activeCycleIndex: overrideIndex,
      isOverridden: true,
      isPeakHour: overrideIndex === 0,
      slotName: 'Modo Prueba Manual',
      dayIndex: 0,
      timeRemainingMs: 0,
      formattedTimeRemaining: 'Fijo (Modo prueba)',
      label: `Ciclo ${overrideIndex} (Prueba activa)`,
    };
  }

  const dNow = new Date(now);
  const hour = dNow.getHours();
  const minute = dNow.getMinutes();
  const second = dNow.getSeconds();
  const dayIndex = getDayIndex(now, savedAt);

  let activeCycleIndex = 0;
  let isPeakHour = false;
  let slotName = '';
  let nextBoundaryHour = 18;

  if (hour >= peakHourStart && hour < peakHourEnd) {
    // 12:00 a 18:00 -> HORA PICO: SIEMPRE selección de Miguel (Ciclo 0)
    activeCycleIndex = 0;
    isPeakHour = true;
    slotName = 'Hora Pico (12:00 a 18:00)';
    nextBoundaryHour = peakHourEnd;
  } else if (hour >= 18 && hour < 24) {
    // 18:00 a 24:00 (Noche): Día 0 -> Ciclo 1, Día 1 -> Ciclo 2, Día 2 -> Ciclo 3
    activeCycleIndex = 1 + (dayIndex % 3);
    slotName = 'Noche (18:00 a 24:00)';
    nextBoundaryHour = 24;
  } else if (hour >= 0 && hour < 6) {
    // 00:00 a 06:00 (Madrugada): Día 0 -> Ciclo 2, Día 1 -> Ciclo 3, Día 2 -> Ciclo 1
    activeCycleIndex = 1 + ((dayIndex + 1) % 3);
    slotName = 'Madrugada (00:00 a 06:00)';
    nextBoundaryHour = 6;
  } else {
    // 06:00 a 12:00 (Mañana): Día 0 -> Ciclo 3, Día 1 -> Ciclo 1, Día 2 -> Ciclo 2
    activeCycleIndex = 1 + ((dayIndex + 2) % 3);
    slotName = 'Mañana (06:00 a 12:00)';
    nextBoundaryHour = 12;
  }

  // Cálculo del tiempo restante hasta la próxima transición de bloque
  let diffSeconds = 0;
  if (nextBoundaryHour === 24) {
    diffSeconds = (23 - hour) * 3600 + (59 - minute) * 60 + (60 - second);
  } else {
    diffSeconds = (nextBoundaryHour - hour - 1) * 3600 + (59 - minute) * 60 + (60 - second);
  }
  const timeRemainingMs = Math.max(0, diffSeconds * 1000);

  return {
    activeCycleIndex,
    isOverridden: false,
    isPeakHour,
    slotName,
    dayIndex,
    timeRemainingMs,
    formattedTimeRemaining: formatTimeRemaining(timeRemainingMs),
    label: isPeakHour
      ? 'Hora Pico: Selección de Miguel (12 a 18h)'
      : `Ciclo ${activeCycleIndex} (${slotName})`,
  };
}

/**
 * Formatea milisegundos a una cadena legible: ej. "2h 45m" o "38m"
 */
export function formatTimeRemaining(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0m';
  const totalMinutes = Math.floor(ms / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${minutes}m`;
}
