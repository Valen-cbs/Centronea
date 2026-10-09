/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), config: { catalogVersion: '1', configReady: true, carouselConfig: { cycleOverride: 0 } } }));
vi.mock('../../src/services/catalogService.js', () => ({ fetchAutosRows: mocks.fetch }));
vi.mock('../../src/contexts/ConfigContext.jsx', () => ({ useConfig: () => mocks.config }));
import { useHeroCarousel } from '../../src/hooks/useHeroCarousel.js';
import { saveCatalogSnapshot } from '../../src/lib/catalogCache.js';
import { DEFAULT_CAROUSEL_CONFIG } from '../../src/lib/carouselRotation.js';

const cars = Array.from({ length: 25 }, (_, index) => ({ id: `car-${index}`, precio: 25000 - index * 100 }));

beforeEach(() => {
  vi.useFakeTimers();
  mocks.fetch.mockReset();
  mocks.config.catalogVersion = '1';
  mocks.config.carouselConfig = { ...DEFAULT_CAROUSEL_CONFIG, cycleOverride: 0 };
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

it('revalidates the secondary catalog after a sale version and removes the sold vehicle even when the new list is shorter', async () => {
  saveCatalogSnapshot(cars, cars.length);
  const { result, rerender } = renderHook(() => useHeroCarousel());
  expect(result.current.cycles[0].cars.map(car => car.id)).toContain('car-0');
  expect(mocks.fetch).not.toHaveBeenCalled();
  const remaining = cars.slice(1);
  mocks.fetch.mockResolvedValue({ data: remaining, total: remaining.length });
  mocks.config.catalogVersion = '2';
  rerender();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(mocks.fetch).toHaveBeenCalledWith({ pageSize: 30, sortBy: 'price_desc' });
  expect(result.current.cycles.flatMap(cycle => cycle.cars.map(car => car.id))).not.toContain('car-0');
  expect(result.current.cycles).toHaveLength(4);
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});

it('clears secondary cycles when all remaining vehicles are sold instead of retaining the previous catalog', async () => {
  saveCatalogSnapshot(cars, cars.length);
  const { result, rerender } = renderHook(() => useHeroCarousel());
  mocks.fetch.mockResolvedValue({ data: [], total: 0 });
  mocks.config.catalogVersion = '2';
  rerender();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(result.current.cycles.every(cycle => cycle.cars.length === 0)).toBe(true);
  expect(result.current.heroCars).toEqual([]);
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});
