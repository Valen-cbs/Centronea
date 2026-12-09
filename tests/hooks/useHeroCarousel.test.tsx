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
  mocks.config.configReady = true;
  mocks.config.carouselConfig = { ...DEFAULT_CAROUSEL_CONFIG, cycleOverride: 0 };
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

it('loads the catalog while public configuration is still pending', async () => {
  mocks.config.configReady = false;
  mocks.fetch.mockResolvedValue({ data: cars, total: cars.length, version: '1' });
  const { result } = renderHook(() => useHeroCarousel());
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(mocks.fetch).toHaveBeenCalledOnce();
  expect(result.current.cycles.map(cycle => cycle.cars.length)).toEqual([5, 5, 5, 5]);
});

it('revalidates the secondary catalog after a sale version and removes the sold vehicle even when the new list is shorter', async () => {
  saveCatalogSnapshot(cars, cars.length);
  const { result, rerender } = renderHook(() => useHeroCarousel());
  expect(result.current.cycles[0].cars.map(car => car.id)).toContain('car-0');
  expect(mocks.fetch).not.toHaveBeenCalled();
  const remaining = cars.slice(1);
  mocks.fetch.mockResolvedValue({ data: remaining, total: remaining.length, version: '2' });
  mocks.config.catalogVersion = '2';
  rerender();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(mocks.fetch).toHaveBeenCalledWith({ pageSize: 100, sortBy: 'price_desc' });
  expect(result.current.cycles.flatMap(cycle => cycle.cars.map(car => car.id))).not.toContain('car-0');
  expect(result.current.cycles).toHaveLength(4);
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});

it('clears secondary cycles when all remaining vehicles are sold instead of retaining the previous catalog', async () => {
  saveCatalogSnapshot(cars, cars.length);
  const { result, rerender } = renderHook(() => useHeroCarousel());
  mocks.fetch.mockResolvedValue({ data: [], total: 0, version: '2' });
  mocks.config.catalogVersion = '2';
  rerender();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(result.current.cycles.every(cycle => cycle.cars.length === 0)).toBe(true);
  expect(result.current.heroCars).toEqual([]);
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});

it('keeps the previous revision while SWR is stale and retries only the known mismatch', async () => {
  saveCatalogSnapshot(cars, cars.length, '1');
  const { result, rerender } = renderHook(() => useHeroCarousel());
  const remaining = cars.slice(1);
  mocks.fetch.mockResolvedValueOnce({ data: cars, total: cars.length, version: '1' })
    .mockResolvedValue({ data: remaining, total: remaining.length, version: '2' });
  mocks.config.catalogVersion = '2';
  rerender();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(240000); });
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
  expect(result.current.cycles.flatMap(cycle => cycle.cars.map(car => car.id))).not.toContain('car-0');
  await act(async () => { await vi.advanceTimersByTimeAsync(600000); });
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
});

it('bounds retries when every response still belongs to an old revision', async () => {
  saveCatalogSnapshot(cars, cars.length, '1');
  const { rerender } = renderHook(() => useHeroCarousel());
  mocks.fetch.mockResolvedValue({ data: cars, total: cars.length, version: '1' });
  mocks.config.catalogVersion = '2';
  rerender();
  for (const delay of [2000, 240000, 2000, 5000, 2000, 600000]) {
    await act(async () => { await vi.advanceTimersByTimeAsync(delay); });
  }
  expect(mocks.fetch).toHaveBeenCalledTimes(3);
});

it('loads the unfiltered stock instead of treating a filtered total as the whole catalog', async () => {
  mocks.fetch.mockResolvedValue({ data: cars, total: cars.length, version: '1' });
  const { result } = renderHook(() => useHeroCarousel({ autos: [], totalAutos: 3, forceUnfiltered: true }));
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(mocks.fetch).toHaveBeenCalledWith({ pageSize: 100, sortBy: 'price_desc' });
  expect(result.current.cycles.map(cycle => cycle.cars.length)).toEqual([5, 5, 5, 5]);
  const ids = result.current.cycles.flatMap(cycle => cycle.cars.map(car => car.id));
  expect(new Set(ids).size).toBe(20);
});

it('keeps the refreshed unfiltered stock when the filters change and a previous snapshot has the same size', async () => {
  saveCatalogSnapshot(cars, cars.length, '1');
  const fresh = cars.map(car => ({ ...car, id: `new-${car.id}` }));
  const { rerender, result } = renderHook(props => useHeroCarousel(props), {
    initialProps: { autos: cars, totalAutos: cars.length, version: '1', forceUnfiltered: false },
  });
  mocks.config.catalogVersion = '2';
  mocks.fetch.mockResolvedValue({ data: fresh, total: fresh.length, version: '2' });
  rerender();
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  rerender({ autos: cars, totalAutos: cars.length, version: '1', forceUnfiltered: true });
  expect(result.current.cycles.flatMap(cycle => cycle.cars).every(car => String(car.id).startsWith('new-'))).toBe(true);
  expect(result.current.cycles.map(cycle => cycle.cars.length)).toEqual([5, 5, 5, 5]);
  expect(mocks.fetch).toHaveBeenCalledOnce();
});
