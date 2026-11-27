/**
 * @vitest-environment happy-dom
 */
import type { PropsWithChildren } from 'react';
import type { AdminVehicleRow } from '../../src/types/catalog.js';
import { requireTestValue } from '../helpers/requireTestValue.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { useAutoDetail } from '../../src/hooks/useAutoDetail.js';
import { api } from '../../src/lib/apiClient.js';
import * as adminAuth from '../../src/lib/adminAuth.js';
import * as catalogCache from '../../src/lib/catalogCache.js';
import * as catalogService from '../../src/services/catalogService.js';
import { invalidateAdminData } from '../../src/services/adminDataCache.js';
import { notifyAdminInventoryChange } from '../../src/services/adminInventoryEvents.js';

vi.mock('../../src/lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
  },
}));

vi.mock('../../src/services/catalogService.js', () => ({
  getCachedAdminAuto: vi.fn(),
  getCachedPhotos: vi.fn(),
  fetchAndCachePhotos: vi.fn(),
}));

describe('useAutoDetail Hook', () => {
  beforeEach(() => {
    invalidateAdminData();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    catalogCache.clearAutoDetailCache();
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue(null);
    vi.spyOn(catalogCache, 'readCatalogSnapshot').mockReturnValue(null);
    vi.mocked(catalogService.getCachedPhotos).mockReturnValue(null);
  });
  afterEach(() => vi.useRealTimers());

  const wrapper = ({ children }: PropsWithChildren) => (
    <MemoryRouter initialEntries={['/auto/123']}>
      {children}
    </MemoryRouter>
  );

  it('does not show an archived administrator detail from public cache before revalidation', async () => {
    const archived = { id: '123', marca: 'Toyota', modelo: 'Corolla', sold_at: '2026-10-09T12:00:00Z' };
    vi.spyOn(catalogCache, 'getCachedDetail').mockReturnValueOnce(archived).mockReturnValueOnce(archived);
    vi.mocked(api.get).mockRejectedValueOnce(Object.assign(new Error('Vehículo no encontrado.'), { status: 404 }));
    const { result } = renderHook(() => useAutoDetail('123'), { wrapper });
    expect(result.current.auto).toBeNull();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.auto).toBeNull();
  });

  it('fetches car data from API when not available in cache or location state', async () => {
    const fakeRawCar = {
      id: '123',
      marca: 'Toyota',
      modelo: 'Corolla',
      anio: 2021,
      kilometros: 40000,
      precio: 18000,
      precio_ars: null,
      estado: 'Usado',
      fotos: ['https://r2.centronea.com/foto1.webp'],
    };

    vi.mocked(api.get).mockResolvedValue(fakeRawCar);

    const { result } = renderHook(() => useAutoDetail('123'), { wrapper });

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.auto).not.toBeNull();
    expect(requireTestValue(result.current.auto, "result.current.auto").marca).toBe('Toyota');
    expect(result.current.error).toBe('');
    expect(api.get).toHaveBeenCalledWith('/api/autos/123');
  });

  it('sets error message when API request rejects with error', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('Vehículo no encontrado'));

    const { result } = renderHook(() => useAutoDetail('404'), { wrapper });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.auto).toBeNull();
    expect(result.current.error).toBe('Vehículo no encontrado');
  });

  it('resolves immediately (0ms) from local catalog snapshot cache', async () => {
    const cachedCar = {
      id: '123',
      marca: 'Ford',
      modelo: 'Focus',
      anio: 2018,
      precio: 12000,
      fotos: ['https://r2.centronea.com/focus.webp'],
    };

    vi.spyOn(catalogCache, 'readCatalogSnapshot').mockReturnValue({
      timestamp: Date.now(), total: 1, data: [cachedCar],
    });

    vi.mocked(api.get).mockResolvedValue(cachedCar);

    const { result } = renderHook(() => useAutoDetail('123'), { wrapper });

    // Initial state immediately has the car and loading is false
    expect(result.current.auto).not.toBeNull();
    expect(requireTestValue(result.current.auto, "result.current.auto").marca).toBe('Ford');
    expect(result.current.loading).toBe(false);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
  });

  it('sincroniza fotos completas precacheadas (getCachedPhotos) a 0ms cuando stateAuto sólo tiene fotos parciales', async () => {
    const partialStateCar = {
      id: '123',
      marca: 'Toyota',
      modelo: 'Hilux',
      anio: 2024,
      precio: 45000,
      fotos: ['https://r2.centronea.com/foto1.webp', 'https://r2.centronea.com/foto2.webp'],
      fotos_total: 6,
    };

    const fullCachedPhotos = [
      'https://r2.centronea.com/foto1.webp',
      'https://r2.centronea.com/foto2.webp',
      'https://r2.centronea.com/foto3.webp',
      'https://r2.centronea.com/foto4.webp',
      'https://r2.centronea.com/foto5.webp',
      'https://r2.centronea.com/foto6.webp',
    ];

    vi.mocked(catalogService.getCachedPhotos).mockReturnValue(fullCachedPhotos);
    vi.mocked(api.get).mockResolvedValue({ ...partialStateCar, fotos: fullCachedPhotos });

    const stateWrapper = ({ children }: PropsWithChildren) => (
      <MemoryRouter initialEntries={[{ pathname: '/auto/123', state: { auto: partialStateCar } }]}>
        {children}
      </MemoryRouter>
    );

    const { result } = renderHook(() => useAutoDetail('123'), { wrapper: stateWrapper });

    // Desde frame 0, fotos debe tener las 6 fotos precacheadas y no solo las 2 parciales
    expect(result.current.auto).not.toBeNull();
    expect(requireTestValue(result.current.auto, "result.current.auto").fotos.length).toBe(6);
    expect(requireTestValue(result.current.auto, "result.current.auto").fotos).toEqual(fullCachedPhotos);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
  });

  it('preserva las fotos de stateAuto de forma defensiva si getCachedPhotos devuelve null o array menor', async () => {
    const stateCar = {
      id: '123',
      marca: 'Peugeot',
      modelo: '208',
      anio: 2022,
      precio: 19000,
      fotos: ['https://r2.centronea.com/p1.webp', 'https://r2.centronea.com/p2.webp', 'https://r2.centronea.com/p3.webp'],
      fotos_total: 3,
    };

    vi.mocked(catalogService.getCachedPhotos).mockReturnValue(null);
    vi.mocked(api.get).mockResolvedValue(stateCar);

    const stateWrapper = ({ children }: PropsWithChildren) => (
      <MemoryRouter initialEntries={[{ pathname: '/auto/123', state: { auto: stateCar } }]}>
        {children}
      </MemoryRouter>
    );

    const { result } = renderHook(() => useAutoDetail('123'), { wrapper: stateWrapper });

    expect(result.current.auto).not.toBeNull();
    expect(requireTestValue(result.current.auto, "result.current.auto").fotos.length).toBe(3);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
  });

  it('uses explicit admin mode and never seeds a form from the public snapshot', async () => {
    const cachedCar = {
      id: '123',
      marca: 'Ford',
      modelo: 'Focus',
      anio: 2018,
      precio: 12000,
      color: 'Gris',
    };
    const freshDbCar = {
      ...cachedCar,
      color: 'Negro',
      fotos: [], fotos_historial: {}, propietario: null,
    };

    vi.spyOn(catalogCache, 'readCatalogSnapshot').mockReturnValue({ timestamp: Date.now(), total: 1, data: [cachedCar] });
    vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'mock-jwt-token' });
    vi.mocked(api.get).mockResolvedValue(freshDbCar);

    const { result } = renderHook(() => useAutoDetail('123', { admin: true }), { wrapper });

    // La primera ficha administrativa completa se obtiene de su endpoint privado.
    expect(result.current.auto).toBeNull();
    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(requireTestValue(result.current.auto, "result.current.auto").color).toBe('Negro');
    expect(api.get).toHaveBeenCalledWith('/api/autos/123', {}, { admin: true });
  });

  it('keeps public navigation public even while an administrator session is active', async () => {
    vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'admin' });
    const car = { id: '123', marca: 'Toyota', revision: '100', fotos: [] };
    vi.spyOn(catalogCache, 'readCatalogSnapshot').mockReturnValue({ timestamp: Date.now(), total: 1, data: [car] });
    vi.mocked(api.get).mockResolvedValue(car);
    const { result } = renderHook(() => useAutoDetail('123'), { wrapper });
    expect(result.current.auto?.marca).toBe('Toyota');
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(api.get).toHaveBeenCalledExactlyOnceWith('/api/autos/123');
  });

  it('hides a cached vehicle on revisit after a 404 and accepts its newer republication', async () => {
    const car = { id: '123', marca: 'Toyota', revision: '100', version: '100', fotos: [] };
    catalogCache.saveCachedDetail('123', car);
    vi.spyOn(catalogCache, 'readCatalogSnapshot').mockReturnValue({ data: [car], total: 1, version: '100', timestamp: Date.now() });
    vi.mocked(api.get).mockRejectedValueOnce(Object.assign(new Error('Vehículo no encontrado.'), { status: 404 }))
      .mockResolvedValueOnce(car).mockResolvedValueOnce({ ...car, revision: '102', version: '102' });
    const first = renderHook(() => useAutoDetail('123'), { wrapper });
    expect(first.result.current.auto?.marca).toBe('Toyota');
    await waitFor(() => expect(first.result.current.auto).toBeNull());
    first.unmount();

    const second = renderHook(() => useAutoDetail('123'), { wrapper });
    expect(second.result.current.auto).toBeNull();
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(second.result.current.auto).toBeNull();
    await act(async () => second.result.current.refetch());
    expect(second.result.current.auto?.revision).toBe('102');
  });

  it('defers admin refreshes while the editor has a draft and fetches the private detail when it becomes clean', async () => {
    vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'admin' });
    const car = { id: '123', marca: 'Toyota', revision: '100', version: '100', fotos: [], fotos_historial: {}, propietario: null };
    vi.mocked(api.get).mockResolvedValueOnce(car).mockResolvedValueOnce({ ...car, revision: '101', version: '101' });
    let paused = true;
    const shouldRevalidate = () => !paused;
    const { result, rerender } = renderHook(({ paused: revalidationPaused }) =>
      useAutoDetail('123', { admin: true, shouldRevalidate, revalidationPaused }), { wrapper, initialProps: { paused } });
    await waitFor(() => expect(result.current.auto?.revision).toBe('100'));
    act(() => notifyAdminInventoryChange('update', '123'));
    expect(api.get).toHaveBeenCalledOnce();
    paused = false;
    rerender({ paused });
    await waitFor(() => expect(result.current.auto?.revision).toBe('101'));
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('reuses a complete private detail on reopening without persisting it in public storage', async () => {
    vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'admin' });
    vi.mocked(api.get).mockResolvedValue({ id: '123', marca: 'Toyota', propietario: 'Miguel', fotos_historial: {}, fotos: [] });
    const first = renderHook(() => useAutoDetail('123', { admin: true }), { wrapper });
    await waitFor(() => expect(first.result.current.auto?.propietario).toBe('Miguel'));
    first.unmount();
    const second = renderHook(() => useAutoDetail('123', { admin: true }), { wrapper });
    expect(second.result.current.auto?.propietario).toBe('Miguel');
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(api.get).toHaveBeenCalledOnce();
    expect(catalogCache.getCachedDetail('123')).toBeNull();
    expect(localStorage.getItem('centronea_default_catalog_cache_v3')).toBeNull();
  });

  it('uses an admin navigation preview while loading the full editable detail', async () => {
    vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'admin' });
    const { promise, resolve } = Promise.withResolvers<AdminVehicleRow>();
    vi.mocked(api.get).mockReturnValue(promise);
    const seed = { id: '123', marca: 'Toyota', revision: '100', fotos: [] };
    const seeded = ({ children }: PropsWithChildren) => <MemoryRouter initialEntries={[{ pathname: '/admin/editar/123', state: { auto: seed } }]}>{children}</MemoryRouter>;
    const { result } = renderHook(() => useAutoDetail('123', { admin: true }), { wrapper: seeded });
    expect(result.current.auto?.marca).toBe('Toyota');
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(api.get).toHaveBeenCalledOnce());
    await act(async () => resolve({ ...seed, propietario: 'Miguel', fotos_historial: {} }));
    expect(result.current.loading).toBe(false);
    expect(requireTestValue(result.current.auto, "result.current.auto").propietario).toBe('Miguel');
  });

  it('revalida el detalle cuando se dispara el evento centronea:catalog-version-changed', async () => {
    const initialCar = {
      id: '123',
      marca: 'Toyota',
      modelo: 'Corolla',
      color: 'Blanco',
    };
    const updatedCar = {
      ...initialCar,
      color: 'Rojo',
    };

    vi.mocked(api.get).mockResolvedValueOnce(initialCar).mockResolvedValueOnce(updatedCar);

    const { result } = renderHook(() => useAutoDetail('123'), { wrapper });

    await waitFor(() => {
      expect(result.current.auto?.color).toBe('Blanco');
    });

    // Disparar evento global de cambio de catálogo
    window.dispatchEvent(new CustomEvent('centronea:catalog-version-changed', { detail: { version: '1790000000000' } }));

    await waitFor(() => {
      expect(result.current.auto?.color).toBe('Rojo');
    });

    expect(api.get).toHaveBeenCalledTimes(2);
  });

  describe('revision-aware public detail', () => {
    const car = {
      id: '123', marca: 'Toyota', modelo: 'Corolla', estado: 'Usado', precio: 25000,
      fotos: ['/cover.webp', '/preview-2.webp', '/preview-3.webp'], fotos_total: 5,
      revision: '2026-10-26 12:00:00+00', version: '200',
    };
    const fullPhotos = [...car.fotos, '/interior-4.webp', '/interior-5.webp'];
    const withState = (auto: AdminVehicleRow) => ({ children }: PropsWithChildren) => (
      <MemoryRouter initialEntries={[{ pathname: '/auto/123', state: { auto } }]}>
        {children}
      </MemoryRouter>
    );

    it('preserves a full cached detail when the same revision only has a three-photo snapshot', () => {
      catalogCache.saveCachedDetail('123', { ...car, fotos: fullPhotos });
      vi.spyOn(catalogCache, 'readCatalogSnapshot').mockReturnValue({ timestamp: Date.now(), total: 1, data: [car], version: '200' });
      const saveSpy = vi.spyOn(catalogCache, 'saveCachedDetail');
      vi.mocked(api.get).mockReturnValue(new Promise(() => {}));

      const { result } = renderHook(() => useAutoDetail('123'), { wrapper });

      expect(result.current.loading).toBe(false);
      expect(requireTestValue(result.current.auto, "result.current.auto").fotos).toEqual(fullPhotos);
      expect(requireTestValue(catalogCache.getCachedDetail('123', car.revision), "catalogCache.getCachedDetail('123', car.revision)").fotos).toEqual(fullPhotos);
      expect(saveSpy).not.toHaveBeenCalled();
      expect(catalogService.getCachedPhotos).toHaveBeenCalledWith('123', car.revision, undefined);
    });

    it('prefers the newer catalog revision over old navigation state and old full detail', async () => {
      const oldCar = { ...car, revision: '2026-10-25 12:00:00+00', precio: 22000 };
      catalogCache.saveCachedDetail('123', { ...oldCar, fotos: [...car.fotos, '/deleted-interior.webp', '/old-5.webp'] });
      vi.spyOn(catalogCache, 'readCatalogSnapshot').mockReturnValue({ timestamp: Date.now(), total: 1, data: [car], version: '200' });
      vi.mocked(api.get).mockResolvedValue(oldCar);

      const { result } = renderHook(() => useAutoDetail('123'), { wrapper: withState(oldCar) });

      expect(requireTestValue(result.current.auto, "result.current.auto").precio).toBe(25000);
      expect(requireTestValue(result.current.auto, "result.current.auto").fotos).toEqual(car.fotos);
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(requireTestValue(result.current.auto, "result.current.auto").revision).toBe(car.revision);
      expect(requireTestValue(result.current.auto, "result.current.auto").fotos).not.toContain('/deleted-interior.webp');
    });

    it('rejects a cached photo gallery with a different preview even if it is longer', () => {
      vi.mocked(catalogService.getCachedPhotos).mockReturnValue(['/deleted-cover.webp', ...fullPhotos.slice(1)]);
      vi.mocked(api.get).mockReturnValue(new Promise(() => {}));

      const { result } = renderHook(() => useAutoDetail('123'), { wrapper: withState(car) });

      expect(requireTestValue(result.current.auto, "result.current.auto").fotos).toEqual(car.fotos);
      expect(catalogService.getCachedPhotos).toHaveBeenCalledWith('123', car.revision, undefined);
    });

    it('keeps visible data and bounds retries when the detail CDN version stays behind', async () => {
      vi.useFakeTimers();
      vi.spyOn(catalogCache, 'getStoredCatalogVersion').mockReturnValue('200');
      const saveSpy = vi.spyOn(catalogCache, 'saveCachedDetail');
      vi.mocked(api.get).mockResolvedValue({ ...car, version: '100', precio: 22000, fotos: fullPhotos });
      const { result } = renderHook(() => useAutoDetail('123'), { wrapper: withState(car) });
      await act(async () => {});

      expect(requireTestValue(result.current.auto, "result.current.auto").precio).toBe(25000);
      expect(saveSpy).not.toHaveBeenCalled();
      await act(async () => vi.advanceTimersByTimeAsync(239_999));
      expect(api.get).toHaveBeenCalledTimes(1);
      await act(async () => vi.advanceTimersByTimeAsync(1));
      expect(api.get).toHaveBeenCalledTimes(2);
      await act(async () => vi.advanceTimersByTimeAsync(5_000));
      expect(api.get).toHaveBeenCalledTimes(3);
      await act(async () => vi.advanceTimersByTimeAsync(600_000));
      expect(api.get).toHaveBeenCalledTimes(3);
      expect(requireTestValue(result.current.auto, "result.current.auto").precio).toBe(25000);
      expect(vi.mocked(api.get).mock.calls.every(args => args[0] === '/api/autos/123' && args.length === 1)).toBe(true);
    });

    it('stops retrying when the CDN returns the current detail version', async () => {
      vi.useFakeTimers();
      const fresh = { ...car, fotos: fullPhotos };
      vi.mocked(api.get).mockResolvedValueOnce({ ...car, version: '100' }).mockResolvedValue(fresh);
      const { result } = renderHook(() => useAutoDetail('123'), { wrapper: withState(car) });
      await act(async () => {});

      await act(async () => vi.advanceTimersByTimeAsync(240_000));
      expect(api.get).toHaveBeenCalledTimes(2);
      expect(requireTestValue(result.current.auto, "result.current.auto").fotos).toEqual(fullPhotos);
      await act(async () => vi.advanceTimersByTimeAsync(600_000));
      expect(api.get).toHaveBeenCalledTimes(2);
    });

    it('shows a published SWR fallback on a first visit without marking it as current', async () => {
      vi.useFakeTimers();
      vi.spyOn(catalogCache, 'getStoredCatalogVersion').mockReturnValue('200');
      const saveSpy = vi.spyOn(catalogCache, 'saveCachedDetail');
      vi.mocked(api.get).mockResolvedValue({ ...car, version: '100', fotos: fullPhotos });
      const { result } = renderHook(() => useAutoDetail('123'), { wrapper });
      expect(result.current.auto).toBeNull();

      await act(async () => {});

      expect(result.current.loading).toBe(false);
      expect(requireTestValue(result.current.auto, "result.current.auto").modelo).toBe('Corolla');
      expect(requireTestValue(result.current.auto, "result.current.auto").version).toBe('100');
      expect(saveSpy).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(1);
    });

    it('does not use an archived old response as a first-visit SWR fallback', async () => {
      vi.useFakeTimers();
      vi.spyOn(catalogCache, 'getStoredCatalogVersion').mockReturnValue('200');
      vi.mocked(api.get).mockResolvedValue({ ...car, version: '100', sold_at: '2026-10-26T12:00:00Z' });
      const { result } = renderHook(() => useAutoDetail('123'), { wrapper });

      await act(async () => {});

      expect(result.current.auto).toBeNull();
      expect(catalogCache.getCachedDetail('123')).toBeNull();
    });

    it('revalidates explicit invalidation even when no new version was supplied', async () => {
      vi.mocked(api.get).mockResolvedValueOnce(car).mockResolvedValueOnce({ ...car, color: 'Rojo' });
      const { result } = renderHook(() => useAutoDetail('123'), { wrapper });
      await waitFor(() => expect(result.current.auto?.modelo).toBe('Corolla'));
      const clearSpy = vi.spyOn(catalogCache, 'clearAutoDetailCache');

      await act(async () => window.dispatchEvent(new CustomEvent(catalogCache.CATALOG_CHANGED_EVENT, {
        detail: { version: null, invalidated: true },
      })));

      expect(api.get).toHaveBeenCalledTimes(2);
      expect(requireTestValue(result.current.auto, "result.current.auto").color).toBe('Rojo');
      expect(clearSpy).not.toHaveBeenCalled();
    });

    it('ignores a pending detail response after navigating to another vehicle', async () => {
      const { promise, resolve: resolveFirst } = Promise.withResolvers<AdminVehicleRow>();
      vi.mocked(api.get).mockReturnValueOnce(promise)
        .mockResolvedValue({ ...car, id: '456', modelo: 'Hilux' });
      const { result, rerender } = renderHook(({ id }) => useAutoDetail(id), { wrapper, initialProps: { id: '123' } });
      rerender({ id: '456' });
      await waitFor(() => expect(result.current.auto?.modelo).toBe('Hilux'));

      await act(async () => resolveFirst(car));

      expect(requireTestValue(result.current.auto, "result.current.auto").id).toBe('456');
      expect(requireTestValue(result.current.auto, "result.current.auto").modelo).toBe('Hilux');
    });

    it('does not revalidate administrator details in response to public invalidations', async () => {
      vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'admin-token' });
      vi.mocked(api.get).mockResolvedValue({ ...car, fotos: fullPhotos, sold_at: '2026-10-26T12:00:00Z', fotos_historial: {}, propietario: null });
      const { result } = renderHook(() => useAutoDetail('123', { admin: true }), { wrapper });
      await waitFor(() => expect(result.current.loading).toBe(false));

      await act(async () => window.dispatchEvent(new CustomEvent(catalogCache.CATALOG_CHANGED_EVENT, {
        detail: { version: null, invalidated: true },
      })));

      expect(requireTestValue(result.current.auto, "result.current.auto").sold_at).toBe('2026-10-26T12:00:00Z');
      expect(api.get).toHaveBeenCalledTimes(1);
      expect(api.get).toHaveBeenCalledWith('/api/autos/123', {}, { admin: true });
    });
  });
});
