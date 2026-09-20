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
} from '../../src/lib/carouselRotation.js';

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
  const makeCars = (count) =>
    Array.from({ length: count }, (_, i) => ({
      id: `car-${i + 1}`,
      marca: 'Test',
      modelo: `Model ${i + 1}`,
      precio: null,
      precio_ars: (100 - i) * 1000000,
    }));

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

  it('ensures every cycle has at least 3 cars when catalog has between 3 and 19 cars', () => {
    const catalog = makeCars(8);
    const cycles = buildCarouselCycles({
      catalogCars: catalog,
      initialCars: catalog.slice(0, 3),
      maxCycles: 4,
      carsPerCycle: 5,
      rate: 1500,
    });

    for (const cycle of cycles) {
      expect(cycle.cars.length).toBeGreaterThanOrEqual(3);
      // En un mismo ciclo no debe haber autos duplicados
      const ids = cycle.cars.map((c) => c.id);
      expect(ids.length).toBe(new Set(ids).size);
    }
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
});

describe('carouselRotation - getActiveCycleInfo & Schedule', () => {
  it('ALWAYS returns cycle 0 as peak hour between 12:00 and 17:59', () => {
    // Probar 12:00, 14:30 y 17:59
    const testHours = [12, 14, 17];
    for (const h of testHours) {
      const date = new Date(2026, 8, 19, h, 30, 0);
      const info = getActiveCycleInfo({ now: date.getTime() });
      expect(info.activeCycleIndex).toBe(0);
      expect(info.isPeakHour).toBe(true);
    }
  });

  it('returns valid cycle 1, 2, or 3 outside peak hours', () => {
    const morningDate = new Date(2026, 8, 19, 8, 0, 0); // 08:00
    const morningInfo = getActiveCycleInfo({ now: morningDate.getTime() });
    expect([1, 2, 3]).toContain(morningInfo.activeCycleIndex);
    expect(morningInfo.isPeakHour).toBe(false);

    const nightDate = new Date(2026, 8, 19, 21, 0, 0); // 21:00
    const nightInfo = getActiveCycleInfo({ now: nightDate.getTime() });
    expect([1, 2, 3]).toContain(nightInfo.activeCycleIndex);
    expect(nightInfo.isPeakHour).toBe(false);

    const dawnDate = new Date(2026, 8, 19, 3, 0, 0); // 03:00
    const dawnInfo = getActiveCycleInfo({ now: dawnDate.getTime() });
    expect([1, 2, 3]).toContain(dawnInfo.activeCycleIndex);
    expect(dawnInfo.isPeakHour).toBe(false);
  });

  it('respects cycleOverride when provided', () => {
    const date = new Date(2026, 8, 19, 14, 0, 0); // En plena hora pico (sería ciclo 0)
    const info = getActiveCycleInfo({ now: date.getTime(), cycleOverride: 2 });
    expect(info.activeCycleIndex).toBe(2);
    expect(info.isOverridden).toBe(true);
    expect(info.isPeakHour).toBe(false);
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

  it('provides complete schedule with 4 slots and peak hour fixed', () => {
    const schedule = getDaySchedule(0);
    expect(schedule).toHaveLength(4);
    const peakSlot = schedule.find((s) => s.isPeak);
    expect(peakSlot).toBeDefined();
    expect(peakSlot.cycleIndex).toBe(0);
    expect(peakSlot.slotId).toBe('tarde_pico');
  });

  it('has consistent default carousel config parameters', () => {
    expect(DEFAULT_CAROUSEL_CONFIG.carsPerCycle).toBe(5);
    expect(DEFAULT_CAROUSEL_CONFIG.maxCycles).toBe(4);
    expect(DEFAULT_CAROUSEL_CONFIG.peakHourStart).toBe(12);
    expect(DEFAULT_CAROUSEL_CONFIG.peakHourEnd).toBe(18);
    expect(DEFAULT_CAROUSEL_CONFIG.cycleOverride).toBeNull();
  });
});
