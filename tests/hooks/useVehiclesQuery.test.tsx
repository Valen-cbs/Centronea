/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useVehiclesQuery } from '../../src/hooks/useVehiclesQuery.js';

describe('useVehiclesQuery Hook', () => {
  it('calls fetcher and populates autos and pagination', async () => {
    const mockFetcher = vi.fn().mockResolvedValue({
      data: [{ id: '1', marca: 'Toyota', modelo: 'Corolla', anio: 2020, precio: 15000, fotos: [] }],
      total: 1,
    });

    const { result } = renderHook(() =>
      useVehiclesQuery({
        filters: { query: 'Toyota' },
        fetcher: mockFetcher,
      })
    );

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.autos).toHaveLength(1);
    expect(result.current.autos[0].marca).toBe('Toyota');
    expect(result.current.pagination.total).toBe(1);
  });

  it('uses initialSnapshot immediately without initial skeleton loading', async () => {
    const mockFetcher = vi.fn().mockResolvedValue({
      data: [{ id: '1', marca: 'Ford', modelo: 'Ranger', anio: 2022, precio: 25000, fotos: [] }],
      total: 1,
    });

    const initialSnapshot = {
      data: [{ id: '1', marca: 'Ford', modelo: 'Ranger', anio: 2022, precio: 25000, fotos: [] }],
      total: 1,
    };

    const { result } = renderHook(() =>
      useVehiclesQuery({
        filters: {},
        fetcher: mockFetcher,
        initialSnapshot,
        isDefaultView: true,
      })
    );

    expect(result.current.loading).toBe(false);
    expect(result.current.autos).toHaveLength(1);
    expect(result.current.autos[0].marca).toBe('Ford');

    await waitFor(() => {
      expect(mockFetcher).toHaveBeenCalled();
    });
  });

  it('discards stale responses if filters change before earlier request completes', async () => {
    let resolveFirst!: (page: import('../../src/types/catalog.js').CatalogPage) => void;
    const firstPromise = new Promise<import('../../src/types/catalog.js').CatalogPage>((resolve) => {
      resolveFirst = resolve;
    });

    const mockFetcher = vi
      .fn()
      .mockImplementationOnce(() => firstPromise)
      .mockResolvedValueOnce({
        data: [{ id: '2', marca: 'Peugeot', modelo: '208', anio: 2021, precio: 12000, fotos: [] }],
        total: 1,
      });

    const { result, rerender } = renderHook(
      ({ filters }) =>
        useVehiclesQuery({
          filters,
          fetcher: mockFetcher,
        }),
      { initialProps: { filters: { query: 'slow' } } }
    );

    // Fast change
    rerender({ filters: { query: 'fast' } });

    await waitFor(() => {
      expect(result.current.autos).toHaveLength(1);
      expect(result.current.autos[0].marca).toBe('Peugeot');
    });

    // Now resolve the slow first request
    act(() => {
      resolveFirst({
        data: [{ id: '1', marca: 'OldCar', modelo: 'Old', anio: 2000, precio: 1000, fotos: [] }],
        total: 1,
      });
    });

    // The data should NOT be overwritten by the resolved first request
    expect(result.current.autos[0].marca).toBe('Peugeot');
  });

  it('captures fetch errors gracefully', async () => {
    const mockFetcher = vi.fn().mockRejectedValue(new Error('Network error'));

    const { result } = renderHook(() =>
      useVehiclesQuery({
        filters: { query: 'fail' },
        fetcher: mockFetcher,
      })
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.error).toBe('Network error');
    });
  });

  it('forwards trash filter to fetcher and resets autos when trash mode changes', async () => {
    const mockFetcher = vi.fn().mockImplementation((filters) => {
      if (filters.trash === 'only') {
        return Promise.resolve({ data: [], total: 0 });
      }
      return Promise.resolve({
        data: [{ id: '1', marca: 'Toyota', modelo: 'Corolla', anio: 2020, precio: 15000, fotos: [] }],
        total: 1,
      });
    });

    const { result, rerender } = renderHook(
      ({ filters }) =>
        useVehiclesQuery({
          filters,
          fetcher: mockFetcher,
        }),
      { initialProps: { filters: { trash: 'exclude' } } }
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
      expect(result.current.autos).toHaveLength(1);
    });

    // Switch to trash view
    rerender({ filters: { trash: 'only' } });

    await waitFor(() => {
      expect(mockFetcher).toHaveBeenLastCalledWith(expect.objectContaining({ trash: 'only' }));
      expect(result.current.autos).toHaveLength(0);
      expect(result.current.pagination.total).toBe(0);
    });
  });

  it('preserva los vehículos cargados en pantalla si la revalidación posterior en segundo plano falla por error de red', async () => {
    const existingCars = [
      { id: '1', marca: 'Toyota', modelo: 'Corolla', anio: 2021, precio: 18000, fotos: [] },
      { id: '2', marca: 'Ford', modelo: 'Ranger', anio: 2023, precio: 32000, fotos: [] },
    ];

    const mockFetcher = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    const { result } = renderHook(() =>
      useVehiclesQuery({
        filters: {},
        fetcher: mockFetcher,
        initialSnapshot: { data: existingCars, total: 2 },
        isDefaultView: true,
      })
    );

    // Debe mostrar los autos del snapshot de inmediato
    expect(result.current.autos).toHaveLength(2);

    await waitFor(() => {
      expect(result.current.error).toBe('Failed to fetch');
    });

    // Ante el fallo de red, los vehículos deben seguir en pantalla (resiliencia offline)
    expect(result.current.autos).toHaveLength(2);
  });

  it('ejecuta onDataFetched tras una carga exitosa y permite invocar refetch() manualmente', async () => {
    const onDataFetchedMock = vi.fn();
    const mockFetcher = vi.fn().mockResolvedValue({
      data: [{ id: '10', marca: 'Volkswagen', modelo: 'Taos', anio: 2024, precio: 28000, fotos: [] }],
      total: 1,
    });

    const { result } = renderHook(() =>
      useVehiclesQuery({
        filters: { query: 'Taos' },
        fetcher: mockFetcher,
        onDataFetched: onDataFetchedMock,
      })
    );

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(onDataFetchedMock).toHaveBeenCalledWith(
      expect.objectContaining({ total: 1 })
    );

    // Ejecutar refetch manual
    await act(async () => {
      await result.current.refetch();
    });

    expect(mockFetcher).toHaveBeenCalledTimes(2);
  });
});

