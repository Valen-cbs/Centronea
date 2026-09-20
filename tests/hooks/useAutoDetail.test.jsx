/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { useAutoDetail } from '../../src/hooks/useAutoDetail.js';
import { api } from '../../src/lib/apiClient.js';
import * as catalogCache from '../../src/lib/catalogCache.js';

vi.mock('../../src/lib/apiClient.js', () => ({
  api: {
    get: vi.fn(),
  },
}));

describe('useAutoDetail Hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(catalogCache, 'readCatalogSnapshot').mockReturnValue(null);
  });

  const wrapper = ({ children }) => (
    <MemoryRouter initialEntries={['/auto/123']}>
      {children}
    </MemoryRouter>
  );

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

    api.get.mockResolvedValue(fakeRawCar);

    const { result } = renderHook(() => useAutoDetail('123'), { wrapper });

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.auto).not.toBeNull();
    expect(result.current.auto.marca).toBe('Toyota');
    expect(result.current.error).toBe('');
    expect(api.get).toHaveBeenCalledWith('/api/autos/123');
  });

  it('sets error message when API request rejects with error', async () => {
    api.get.mockRejectedValue(new Error('Vehículo no encontrado'));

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
      data: [cachedCar],
    });

    api.get.mockResolvedValue(cachedCar);

    const { result } = renderHook(() => useAutoDetail('123'), { wrapper });

    // Initial state immediately has the car and loading is false
    expect(result.current.auto).not.toBeNull();
    expect(result.current.auto.marca).toBe('Ford');
    expect(result.current.loading).toBe(false);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
  });
});
