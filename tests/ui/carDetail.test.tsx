/**
 * @vitest-environment happy-dom
 */
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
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
      refetch: vi.fn(),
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
      refetch: vi.fn(),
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
      auto: normalizeAutoRow(fakeCar),
      refetch: vi.fn(),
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

  it('renders photo navigation arrows, counter badge (1/N) and scrollable thumbnail list', async () => {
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
      auto: normalizeAutoRow(multiPhotoCar),
      refetch: vi.fn(),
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

    // Las miniaturas aparecen en la tira deslizable
    const thumbnailRegion = screen.getByRole('region', { name: /miniaturas de fotos/i });
    expect(thumbnailRegion).toBeDefined();
    expect(thumbnailRegion.className).toContain('overflow-x-auto');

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
      auto: normalizeAutoRow(singlePhotoCar),
      refetch: vi.fn(),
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

  it('elimina recálculos y layout shift: cuando fotos_total > 4 pero fotos iniciales <= 4, monta contenedor scrollable desde frame 0', () => {
    // Escenario crítico del catálogo: el payload ligero solo tiene 3 fotos, pero fotos_total es 8
    const partialCar = {
      id: '00000000-0000-4000-8000-000000000004',
      marca: 'Toyota',
      modelo: 'Hilux',
      anio: 2024,
      kilometros: 10000,
      precio: 50000,
      precio_ars: null,
      estado: 'Usado',
      descripcion: '4x4 automática',
      fotos: [
        'https://r2.centronea.com/foto1.webp',
        'https://r2.centronea.com/foto2.webp',
        'https://r2.centronea.com/foto3.webp',
      ],
      fotos_total: 8,
    };

    const mockDetail = vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: normalizeAutoRow(partialCar),
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    const { rerender } = render(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000004']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    // 1. Contador calculado por adelantado desde frame 0: debe decir 1/8 y no 1/3
    expect(screen.getByText('1/8')).toBeDefined();

    // 2. Miniaturas de la Galería principal: debe ser flex overflow-x-auto, NUNCA grid-cols-3
    const galleryRegion = screen.getByRole('region', { name: /miniaturas de fotos/i });
    expect(galleryRegion.className).toContain('overflow-x-auto');
    expect(galleryRegion.className).not.toContain('grid-cols-3');

    // 3. Simulación: ~200ms después, el endpoint completo devuelve las 8 fotos
    const fullCar = {
      ...partialCar,
      fotos: [
        'https://r2.centronea.com/foto1.webp',
        'https://r2.centronea.com/foto2.webp',
        'https://r2.centronea.com/foto3.webp',
        'https://r2.centronea.com/foto4.webp',
        'https://r2.centronea.com/foto5.webp',
        'https://r2.centronea.com/foto6.webp',
        'https://r2.centronea.com/foto7.webp',
        'https://r2.centronea.com/foto8.webp',
      ],
    };
    mockDetail.mockReturnValue({
      auto: normalizeAutoRow(fullCar),
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    rerender(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000004']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    // El layout NO mutó: sigue teniendo exactamente la misma clase scrollable sin saltos de grid a flex
    expect(galleryRegion.className).toContain('overflow-x-auto');
  });

  it('presenta las tres fotos en una tira compacta y señala la seleccionada', () => {
    const threePhotoCar = {
      id: '00000000-0000-4000-8000-000000000005',
      marca: 'Fiat',
      modelo: 'Cronos',
      anio: 2023,
      kilometros: 25000,
      precio: 14000,
      precio_ars: null,
      estado: 'Usado',
      descripcion: 'Sedán',
      fotos: [
        'https://r2.centronea.com/f1.webp',
        'https://r2.centronea.com/f2.webp',
        'https://r2.centronea.com/f3.webp',
      ],
      fotos_total: 3,
    };

    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: normalizeAutoRow(threePhotoCar),
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000005']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    // Debe decir 1/3
    expect(screen.getByText('1/3')).toBeDefined();

    const galleryRegion = screen.getByRole('region', { name: /miniaturas de fotos/i });
    const thumbnails = within(galleryRegion).getAllByRole('button');
    expect(thumbnails).toHaveLength(3);
    expect(thumbnails[0].getAttribute('aria-current')).toBe('true');
    expect(thumbnails[1].hasAttribute('aria-current')).toBe(false);
  });

  it('soporta de forma defensiva vehículos con fotos_total null o indefinido usando displayPhotos.length', () => {
    const legacyCar = {
      id: '00000000-0000-4000-8000-000000000006',
      marca: 'Chevrolet',
      modelo: 'Cruze',
      anio: 2021,
      kilometros: 40000,
      precio: 16000,
      precio_ars: null,
      estado: 'Usado',
      fotos: [
        'https://r2.centronea.com/c1.webp',
        'https://r2.centronea.com/c2.webp',
      ],
      fotos_total: null,
    };

    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: normalizeAutoRow(legacyCar),
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000006']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('1/2')).toBeDefined();
    const galleryRegion = screen.getByRole('region', { name: /miniaturas de fotos/i });
    expect(within(galleryRegion).getAllByRole('button')).toHaveLength(2);
  });

  it('renderiza correctamente las especificaciones técnicas en la grilla 2x2', () => {
    const fullCar = {
      id: '00000000-0000-4000-8000-000000000007',
      marca: 'Toyota',
      modelo: 'Hilux SRV',
      anio: 2022,
      kilometros: 35000,
      precio: 32000,
      precio_ars: null,
      estado: 'Usado',
      color: 'Blanco',
      combustible: 'Diésel',
      transmision: 'Automática',
      ubicacion: 'Resistencia, Chaco',
      descripcion: 'Excelente camioneta.',
      fotos: ['https://r2.centronea.com/hilux.webp'],
      fotos_total: 1,
    };

    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: normalizeAutoRow(fullCar),
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000007']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText(/detalles del vehículo/i)).toBeDefined();
    expect(screen.getByText(/combustible/i)).toBeDefined();
    expect(screen.getByText('Diésel')).toBeDefined();
    expect(screen.getByText(/transmisión/i)).toBeDefined();
    expect(screen.getByText('Automática')).toBeDefined();
    expect(screen.getByText(/color/i)).toBeDefined();
    expect(screen.getByText('Blanco')).toBeDefined();
    expect(screen.getByText(/ubicación/i)).toBeDefined();
    expect(screen.getByText('Resistencia, Chaco')).toBeDefined();

    const overview = screen.getByRole('region', { name: 'Ficha del vehículo' });
    const description = screen.getByRole('region', { name: 'Descripción' });
    expect(overview.nextElementSibling).toBe(description);
    expect(description.textContent).toContain('Excelente camioneta.');
  });

  it('muestra completas las especificaciones largas sin truncarlas', () => {
    const carWithLongDetails = {
      id: '00000000-0000-4000-8000-000000000008',
      marca: 'Renault',
      modelo: 'Alaskan Intens CVT 4x2 AT',
      anio: 2026,
      kilometros: 0,
      precio: null,
      precio_ars: 65000000,
      estado: 'Nuevo',
      color: 'Blanco perlado metalizado',
      combustible: 'Diésel de ultra bajo azufre',
      transmision: 'Automática (CVT) de ocho velocidades',
      ubicacion: 'Resistencia, Provincia del Chaco',
      descripcion: 'Camioneta nueva.',
      fotos: ['https://r2.centronea.com/alaskan.webp'],
      fotos_total: 1,
    };

    vi.spyOn(autoDetailHook, 'useAutoDetail').mockReturnValue({
      auto: normalizeAutoRow(carWithLongDetails),
      refetch: vi.fn(),
      loading: false,
      error: '',
    });

    render(
      <MemoryRouter initialEntries={['/auto/00000000-0000-4000-8000-000000000008']}>
        <Routes>
          <Route path="/auto/:id" element={<CarDetail />} />
        </Routes>
      </MemoryRouter>
    );

    [
      'Diésel de ultra bajo azufre',
      'Automática (CVT) de ocho velocidades',
      'Blanco perlado metalizado',
      'Resistencia, Provincia del Chaco',
    ].forEach((value) => {
      const detail = screen.getByText(value);
      expect(detail.className).not.toContain('truncate');
      expect(detail.className).toContain('[overflow-wrap:anywhere]');
    });
  });
});
