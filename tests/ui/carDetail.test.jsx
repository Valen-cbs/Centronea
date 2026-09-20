/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import CarDetail from '../../src/pages/CarDetail.jsx';
import * as autoDetailHook from '../../src/hooks/useAutoDetail.js';

vi.mock('../../src/hooks/usePageSeo.js', () => ({
  usePageSeo: vi.fn(),
}));

describe('CarDetail Page Component', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
  });

  it('renders skeleton loader when data is loading', () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: null,
      loading: true,
      error: '',
    });

    const { container } = render(
      <MemoryRouter initialEntries={['/auto/1']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    // Skeleton has skeleton elements
    expect(container.querySelector('.skeleton')).not.toBeNull();
  });

  it('renders error message and back link when fetch fails', () => {
    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: null,
      loading: false,
      error: 'Vehículo no encontrado.',
    });

    render(
      <MemoryRouter initialEntries={['/auto/404']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Vehículo no encontrado.')).toBeDefined();
    expect(screen.getByText('Volver al catálogo')).toBeDefined();
  });

  it('renders car detail title, price and mileage when auto is loaded', () => {
    const fakeCar = {
      id: '00000000-0000-4000-8000-000000000001',
      marca: 'Toyota',
      modelo: 'Hilux SRV',
      anio: 2023,
      kilometros: 18000,
      precio: 42000,
      precio_ars: null,
      estado: 'Usado',
      descripcion: 'Camioneta en excelente estado.',
      fotos: ['https://r2.centronea.com/foto1.webp'],
      fotos_total: 1,
    };

    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: fakeCar,
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000001']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Toyota')).toBeDefined();
    expect(screen.getByText('Hilux SRV')).toBeDefined();
    expect(screen.getByText(/18\.000\s*km/)).toBeDefined();
    expect(screen.getByText(/42\.000/)).toBeDefined();
  });

  it('renders photo navigation arrows and thumbnails when vehicle has multiple photos', () => {
    const multiPhotoCar = {
      id: '00000000-0000-4000-8000-000000000002',
      marca: 'Toyota',
      modelo: 'Corolla GR',
      anio: 2024,
      kilometros: 5000,
      precio: 45000,
      precio_ars: null,
      estado: 'Usado',
      descripcion: 'Deportivo.',
      fotos: ['https://r2.centronea.com/foto1.webp', 'https://r2.centronea.com/foto2.webp'],
      fotos_total: 2,
    };

    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: multiPhotoCar,
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000002']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /foto siguiente/i })).toBeDefined();
    expect(screen.getByRole('button', { name: /foto anterior/i })).toBeDefined();
  });
});
