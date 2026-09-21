/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
    expect(screen.getByRole('link', { name: /volver/i })).toBeDefined();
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

  it('renders photo navigation arrows, counter badge (1/N) and capped thumbnail list with indicator', async () => {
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
      fotos: [
        'https://r2.centronea.com/foto1.webp',
        'https://r2.centronea.com/foto2.webp',
        'https://r2.centronea.com/foto3.webp',
        'https://r2.centronea.com/foto4.webp',
        'https://r2.centronea.com/foto5.webp',
        'https://r2.centronea.com/foto6.webp',
      ],
      fotos_total: 6,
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

    // Foto counter badge format: 1/6 (catalog style)
    expect(screen.getByText('1/6')).toBeDefined();

    // Las miniaturas aparecen en una sola fila limitada (grid-cols-4)
    const thumbnailRegion = screen.getByRole('region', { name: /miniaturas de fotos/i });
    expect(thumbnailRegion).toBeDefined();
    expect(thumbnailRegion.className).toContain('grid-cols-4');

    // La 4ta miniatura muestra '+3 más' (6 - 3 = 3 fotos restantes)
    expect(screen.getByText('+3')).toBeDefined();
    expect(screen.getByText('más')).toBeDefined();

    // Navigation buttons
    const nextButton = screen.getByRole('button', { name: /foto siguiente/i });
    const prevButton = screen.getByRole('button', { name: /foto anterior/i });
    expect(nextButton).toBeDefined();
    expect(prevButton).toBeDefined();

    // Navigate to next photo and counter updates to 2/6
    fireEvent.click(nextButton);
    expect(screen.getByText('2/6')).toBeDefined();
  });

  it('does NOT render any "Ver en pantalla completa" badges or buttons', () => {
    const singlePhotoCar = {
      id: '00000000-0000-4000-8000-000000000003',
      marca: 'Toyota',
      modelo: 'Yaris',
      anio: 2022,
      kilometros: 30000,
      precio: 18000,
      precio_ars: null,
      estado: 'Usado',
      descripcion: 'Excelente auto.',
      fotos: ['https://r2.centronea.com/foto1.webp'],
      fotos_total: 1,
    };

    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: singlePhotoCar,
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000003']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByText(/pantalla completa/i)).toBeNull();
  });
});
