import { describe, it, expect } from 'vitest';
import {
  getEffectiveCarPrice,
  sortCarsByPriceDesc,
  buildCarouselCycles,
  getDayIndex,
  getDaySchedule,
  getActiveCycleInfo,
  formatTimeRemaining,
  DEFAULT_CAROUSEL_CONFIG,
  shuffleCarsByHour,
} from '../../src/lib/carouselRotation.js';

it('actualiza selecciones con la ficha vigente y retira autos ausentes sólo con un catálogo completo', () => {
  const cars = Array.from({ length: 20 }, (_, index) => ({ id: String(index), marca: 'Toyota', modelo: `Auto ${index}`, precio: 30000 - index }));
  const retired = { id: 'retired', precio: 99999 };
  const current = { ...cars[0], precio: 22000, fotos: ['current-photo'] };
  const selection = [{ ...cars[0], precio: 1 }, ...cars.slice(1, 5)];
  const cycles = buildCarouselCycles({ catalogCars: [current, ...cars.slice(1)], initialCars: selection, cycle1Cars: [retired], catalogComplete: true });
  const all = cycles.flatMap(cycle => cycle.cars);
  expect(all).toHaveLength(20);
  expect(new Set(all.map(car => car.id)).size).toBe(20);
  expect(all.some(car => car.id === 'retired')).toBe(false);
  expect(all.find(car => car.id === current.id)).toEqual(current);
  const partial = buildCarouselCycles({ catalogCars: cars.slice(0, 5), cycle1Cars: [retired] });
  expect(partial.flatMap(cycle => cycle.cars).some(car => car.id === 'retired')).toBe(true);
});

describe('carouselRotation - getEffectiveCarPrice & sortCarsByPriceDesc', () => {
  it('prioritizes precio_ars over precio in USD', () => {
    const car = { precio: 20000, precio_ars: 30000000 };
    expect(getEffectiveCarPrice(car, 1500)).toBe(30000000);
  });

  it('converts USD price using rate when precio_ars is missing or zero', () => {
    const car = { precio: 25000, precio_ars: null };
    expect(getEffectiveCarPrice(car, 1500)).toBe(25000 * 1500);

    const carWithZeroArs = { precio: 10000, precio_ars: 0 };
    expect(getEffectiveCarPrice(carWithZeroArs, 1400)).toBe(10000 * 1400);
  });

  it('handles null, undefined, or missing prices safely returning 0', () => {
    expect(getEffectiveCarPrice(null, 1500)).toBe(0);
    expect(getEffectiveCarPrice({}, 1500)).toBe(0);
    expect(getEffectiveCarPrice({ precio: null, precio_ars: null }, 1500)).toBe(0);
  });

  it('sorts cars by effective price descending without mutating original array', () => {
    const cars = [
      { id: '1', precio: 10000, precio_ars: null }, // 15M
      { id: '2', precio: null, precio_ars: 40000000 }, // 40M
      { id: '3', precio: 25000, precio_ars: null }, // 37.5M
    ];
    const sorted = sortCarsByPriceDesc(cars, 1500);
    expect(sorted.map((c) => c.id)).toEqual(['2', '3', '1']);
    // Inmutabilidad
    expect(cars[0].id).toBe('1');
  });
});

describe('carouselRotation - buildCarouselCycles', () => {
  const makeCars = (count: number) =>
    Array.from({ length: count }, (_, i): { id: string; marca: string; modelo: string; precio: null; precio_ars: number; sold_at?: string; deleted_at?: string; estado?: string } => ({
      id: `car-${i + 1}`,
      marca: 'Test',
      modelo: `Model ${i + 1}`,
      precio: null,
      precio_ars: (100 - i) * 1000000,
    }));

  it('excludes archived cars from cached catalog and custom selections', () => {
    const catalog = makeCars(25);
    catalog[0].sold_at = '2026-10-09T12:00:00Z';
    catalog[1].deleted_at = '2026-10-09T12:00:00Z';
    catalog[2].estado = 'Vendido';
    const cycles = buildCarouselCycles({ catalogCars: catalog, initialCars: catalog.slice(0, 5), cycle1Cars: catalog.slice(0, 4) });
    const ids = cycles.flatMap(cycle => cycle.cars.map(car => car.id));
    expect(ids).not.toContain('car-1');
    expect(ids).not.toContain('car-2');
    expect(ids).not.toContain('car-3');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('builds 4 cycles without duplicate cars between cycle 0 and others', () => {
    const catalog = makeCars(25);
    const initialCars = catalog.slice(0, 5);

    const cycles = buildCarouselCycles({
      catalogCars: catalog,
      initialCars,
      maxCycles: 4,
      carsPerCycle: 5,
      rate: 1500,
    });

    expect(cycles).toHaveLength(4);
    expect(cycles[0].cars).toHaveLength(5);
    expect(cycles[0].isInitial).toBe(true);

    const cycle0Ids = new Set(cycles[0].cars.map((c) => c.id));
    for (let i = 1; i < 4; i++) {
      expect(cycles[i].cars).toHaveLength(5);
      // Ningún auto de Ciclo 0 debe estar en los otros ciclos
      for (const car of cycles[i].cars) {
        expect(cycle0Ids.has(car.id)).toBe(false);
      }
    }
  });

  it('defensively filters duplicate IDs in initialCars', () => {
    const catalog = makeCars(10);
    const initialCarsWithDuplicates = [
      catalog[0],
      catalog[0], // Duplicado accidental
      catalog[1],
      catalog[2],
      catalog[2], // Duplicado accidental
    ];

    const cycles = buildCarouselCycles({
      catalogCars: catalog,
      initialCars: initialCarsWithDuplicates,
      maxCycles: 4,
      carsPerCycle: 5,
      rate: 1500,
    });

    const cycle0Ids = cycles[0].cars.map((c) => c.id);
    const uniqueIds = new Set(cycle0Ids);
    expect(cycle0Ids.length).toBe(uniqueIds.size);
  });

  it('preserves four cycles without reusing vehicles when sales reduce the stock below 20', () => {
    const catalog = makeCars(8);
    const cycles = buildCarouselCycles({
      catalogCars: catalog,
      initialCars: catalog.slice(0, 3),
      maxCycles: 4,
      carsPerCycle: 5,
      rate: 1500,
    });

    expect(cycles).toHaveLength(4);
    const ids = cycles.flatMap(cycle => cycle.cars.map(car => car.id));
    expect(ids).toHaveLength(catalog.length);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('handles empty catalog and empty initialCars safely', () => {
    const cycles = buildCarouselCycles({
      catalogCars: [],
      initialCars: [],
      maxCycles: 4,
      carsPerCycle: 5,
    });

    expect(cycles).toHaveLength(4);
    expect(cycles[0].cars).toEqual([]);
  });

  it('allows defining default cars in cycle 1, 2, or 3 and fills remaining slots with highest priced cars', () => {
    const catalog = makeCars(25);
    const customCycle1 = [catalog[15], catalog[16]]; // 2 autos definidos por el usuario

    const cycles = buildCarouselCycles({
      catalogCars: catalog,
      initialCars: catalog.slice(0, 5),
      cycle1Cars: customCycle1,
      cycle2Cars: [], // Dejado en automático
      maxCycles: 4,
      carsPerCycle: 5,
    });

    expect(cycles[1].cars).toHaveLength(5);
    expect(cycles[1].isCustom).toBe(true);
    // Los primeros 2 autos de Ciclo 1 deben ser exactamente los definidos por el usuario
    expect(cycles[1].cars[0].id).toBe(catalog[15].id);
    expect(cycles[1].cars[1].id).toBe(catalog[16].id);
    // El resto se completa con los autos de mayor precio restantes
    const cycle1Ids = cycles[1].cars.map((c) => c.id);
    expect(new Set(cycle1Ids).size).toBe(5);

    // Ciclo 2 se calcula automáticamente
    expect(cycles[2].isCustom).toBe(false);
    expect(cycles[2].cars).toHaveLength(5);
  });

  it('guarantees that NO car is in more than one cycle across all 4 cycles (strictly mutually exclusive)', () => {
    const catalog = makeCars(30);
    // Simular el caso real donde Ciclo 0 tiene 5 autos y Ciclos 1, 2, 3 tienen 1 auto personalizado cada uno
    const initialCars = catalog.slice(0, 5);
    const cycle1Cars = [catalog[20]];
    const cycle2Cars = [catalog[21]];
    const cycle3Cars = [catalog[22]];

    const cycles = buildCarouselCycles({
      catalogCars: catalog,
      initialCars,
      cycle1Cars,
      cycle2Cars,
      cycle3Cars,
      maxCycles: 4,
      carsPerCycle: 5,
      rate: 1500,
    });

    expect(cycles).toHaveLength(4);

    const allCarIds = [];
    for (const cycle of cycles) {
      expect(cycle.cars).toHaveLength(5);
      for (const car of cycle.cars) {
        expect(allCarIds).not.toContain(car.id);
        allCarIds.push(car.id);
      }
    }

    // 4 ciclos x 5 autos = exactamente 20 autos únicos sin duplicados
    expect(allCarIds).toHaveLength(20);
    expect(new Set(allCarIds).size).toBe(20);
  });
});

describe('carouselRotation - getActiveCycleInfo & Schedule', () => {
  it('NEVER returns cycle 0 during Madrugada (00:00 to 05:59) on any day', () => {
    const dawnHours = [0, 2, 4, 5];
    // Probar a lo largo de 7 días distintos
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      for (const h of dawnHours) {
        const date = new Date(2026, 8, 19 + dayOffset, h, 30, 0);
        const info = getActiveCycleInfo({ now: date.getTime() });
        expect(info.activeCycleIndex).not.toBe(0);
        expect([1, 2, 3]).toContain(info.activeCycleIndex);
      }
    }
  });

  it('rotates cycle 0 across Mañana, Tarde, and Noche day by day', () => {
    // Definimos una fecha base de guardado a medianoche
    const baseDate = new Date(2026, 8, 1, 0, 0, 0).getTime();

    // Día 0 (d % 3 === 0): Ciclo 0 en Mañana (06:00 a 12:00)
    const day0Morning = new Date(2026, 8, 1, 9, 0, 0).getTime();
    const infoDay0 = getActiveCycleInfo({ now: day0Morning, savedAt: baseDate });
    expect(infoDay0.activeCycleIndex).toBe(0);
    expect(infoDay0.isPrincipal).toBe(true);

    // Día 1 (d % 3 === 1): Ciclo 0 en Tarde (12:00 a 18:00)
    const day1Afternoon = new Date(2026, 8, 2, 15, 0, 0).getTime();
    const infoDay1 = getActiveCycleInfo({ now: day1Afternoon, savedAt: baseDate });
    expect(infoDay1.activeCycleIndex).toBe(0);
    expect(infoDay1.isPrincipal).toBe(true);

    // Día 2 (d % 3 === 2): Ciclo 0 en Noche (18:00 a 24:00)
    const day2Night = new Date(2026, 8, 3, 21, 0, 0).getTime();
    const infoDay2 = getActiveCycleInfo({ now: day2Night, savedAt: baseDate });
    expect(infoDay2.activeCycleIndex).toBe(0);
    expect(infoDay2.isPrincipal).toBe(true);
  });

  it('respects cycleOverride when provided', () => {
    const date = new Date(2026, 8, 19, 14, 0, 0);
    const info = getActiveCycleInfo({ now: date.getTime(), cycleOverride: 2 });
    expect(info.activeCycleIndex).toBe(2);
    expect(info.isOverridden).toBe(true);
    expect(info.isPrincipal).toBe(false);
  });

  it('calculates non-negative dayIndex', () => {
    const index = getDayIndex(Date.now(), Date.now() - 86400000 * 5);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(index)).toBe(true);
  });

  it('formats remaining time correctly', () => {
    expect(formatTimeRemaining(0)).toBe('0m');
    expect(formatTimeRemaining(45 * 60 * 1000)).toBe('45m');
    expect(formatTimeRemaining((2 * 60 + 35) * 60 * 1000)).toBe('2h 35m');
  });

  it('provides complete schedule with 4 distinct slots and no duplicates for any day', () => {
    for (let day = 0; day < 6; day++) {
      const schedule = getDaySchedule(day);
      expect(schedule).toHaveLength(4);

      // Los 4 ciclos (0, 1, 2, 3) deben estar presentes sin duplicados
      const cyclesInDay = schedule.map((s) => s.cycleIndex);
      expect(new Set(cyclesInDay).size).toBe(4);
      expect(cyclesInDay.sort()).toEqual([0, 1, 2, 3]);

      // Madrugada NUNCA debe tener el ciclo 0
      const madrugada = schedule.find((s) => s.slotId === 'madrugada');
      expect(madrugada).toBeDefined();
      expect(madrugada?.cycleIndex).not.toBe(0);
    }
  });

  it('has consistent default carousel config parameters', () => {
    expect(DEFAULT_CAROUSEL_CONFIG.carsPerCycle).toBe(5);
    expect(DEFAULT_CAROUSEL_CONFIG.maxCycles).toBe(4);
    expect(DEFAULT_CAROUSEL_CONFIG.peakHourStart).toBe(12);
    expect(DEFAULT_CAROUSEL_CONFIG.peakHourEnd).toBe(18);
    expect(DEFAULT_CAROUSEL_CONFIG.cycleOverride).toBeNull();
  });
});

describe('carouselRotation - shuffleCarsByHour (Deterministic Hourly Rotation)', () => {
  const sampleCars = [
    { id: 'car-1', marca: 'Toyota', modelo: 'Corolla' },
    { id: 'car-2', marca: 'Ford', modelo: 'Ranger' },
    { id: 'car-3', marca: 'Volkswagen', modelo: 'Golf' },
    { id: 'car-4', marca: 'Fiat', modelo: 'Cronos' },
    { id: 'car-5', marca: 'Chevrolet', modelo: 'Cruze' },
  ];

  it('returns exactly identical order when called within the same hour (determinism)', () => {
    // 2026-09-25 14:10:00 vs 14:50:00 (misma hora)
    const t1 = new Date('2026-09-25T14:10:00Z').getTime();
    const t2 = new Date('2026-09-25T14:50:00Z').getTime();

    const order1 = shuffleCarsByHour(sampleCars, t1);
    const order2 = shuffleCarsByHour(sampleCars, t2);

    expect(order1.map((c) => c.id)).toEqual(order2.map((c) => c.id));
  });

  it('produces a different permutation across different hours without losing items', () => {
    const tHour14 = new Date('2026-09-25T14:00:00Z').getTime();
    const tHour15 = new Date('2026-09-25T15:00:00Z').getTime();
    const tHour16 = new Date('2026-09-25T16:00:00Z').getTime();

    const order14 = shuffleCarsByHour(sampleCars, tHour14);
    const order15 = shuffleCarsByHour(sampleCars, tHour15);
    const order16 = shuffleCarsByHour(sampleCars, tHour16);

    // Debe conservar todos los elementos (mismo conjunto de IDs)
    const idsOriginal = new Set(sampleCars.map((c) => c.id));
    expect(new Set(order14.map((c) => c.id))).toEqual(idsOriginal);
    expect(new Set(order15.map((c) => c.id))).toEqual(idsOriginal);
    expect(new Set(order16.map((c) => c.id))).toEqual(idsOriginal);

    // Al menos una de las horas adyacentes debe diferir en el orden
    const str14 = order14.map((c) => c.id).join(',');
    const str15 = order15.map((c) => c.id).join(',');
    const str16 = order16.map((c) => c.id).join(',');

    expect(str14 !== str15 || str15 !== str16).toBe(true);
  });

  it('is immutable and does not modify the input array', () => {
    const clone = [...sampleCars];
    const timestamp = new Date('2026-09-25T14:30:00Z').getTime();
    shuffleCarsByHour(sampleCars, timestamp);

    expect(sampleCars.map((c) => c.id)).toEqual(clone.map((c) => c.id));
  });

  it('handles edge cases safely (empty, single item, null, undefined)', () => {
    expect(shuffleCarsByHour([], 12345)).toEqual([]);
    expect(Reflect.apply(shuffleCarsByHour, undefined, [null, 12345])).toEqual([]);
    expect(shuffleCarsByHour(undefined, 12345)).toEqual([]);

    const singleCar = [{ id: 'single-1' }];
    expect(shuffleCarsByHour(singleCar, 12345)).toEqual(singleCar);
  });
});
