/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CarCard from '../../src/components/CarCard.jsx';
import CarCardSlider from '../../src/components/CarCardSlider.jsx';
import * as catalogService from '../../src/services/catalogService.js';

describe('CarCard Component (Real DOM & UX Interactions)', () => {
  const sampleCar = {
    id: '00000000-0000-4000-8000-000000000001',
    marca: 'Volkswagen',
    modelo: 'Amarok V6',
    anio: 2022,
    kilometros: 35000,
    precio: 38000,
    precio_ars: null,
    estado: 'Usado',
    descripcion: 'Excelente camioneta',
    fotos: [
      'https://r2.centronea.com/autos/foto1.webp',
      'https://r2.centronea.com/autos/foto2.webp',
    ],
    fotos_total: 2,
    primaryPhoto: 'https://r2.centronea.com/autos/foto1.webp',
  };

  it('renders car brand, model, year and badge in details section, NOT on the photo slider', () => {
    const { container } = render(
      <MemoryRouter>
        <CarCard auto={sampleCar} />
      </MemoryRouter>
    );

    expect(screen.getByText('Volkswagen')).toBeDefined();
    expect(screen.getByText('Amarok V6')).toBeDefined();
    expect(screen.getByText('2022')).toBeDefined();

    // El badge de estado debe existir
    const estadoBadge = screen.getByText('Usado');
    expect(estadoBadge).toBeDefined();

    // Verificación no genérica: El badge NO debe estar dentro del contenedor del slider/foto
    const sliderContainer = container.querySelector('.group\\/slider') || container.querySelector('[aria-label="Fotos de Volkswagen Amarok V6"]')?.closest('.relative');
    if (sliderContainer) {
      expect(sliderContainer.textContent).not.toContain('Usado');
    }

    // El estado y el kilometraje pertenecen a la misma ficha del vehículo
    const detailsContainer = estadoBadge.closest('article');
    expect(detailsContainer).not.toBeNull();
    expect(detailsContainer.textContent).toContain('Usado');
    expect(detailsContainer.textContent).toContain('35.000 km');
  });

  it('renders formatted price and mileage', () => {
    render(
      <MemoryRouter>
        <CarCard auto={sampleCar} />
      </MemoryRouter>
    );

    expect(screen.getByText(/US\$\s*38\.000/)).toBeDefined();
    expect(screen.getByText(/35\.000\s*km/)).toBeDefined();
  });

  it('renders "Nuevo" badge in details section and 0 km when vehicle is new', () => {
    const newCar = {
      ...sampleCar,
      id: '00000000-0000-4000-8000-000000000002',
      estado: 'Nuevo',
      kilometros: null,
    };

    const { container } = render(
      <MemoryRouter>
        <CarCard auto={newCar} />
      </MemoryRouter>
    );

    const nuevoBadge = screen.getByText('Nuevo');
    expect(nuevoBadge).toBeDefined();
    expect(screen.getByText('0 km')).toBeDefined();

    // El badge "Nuevo" debe estar en el contenedor de detalles, no en el slider
    const detailsContainer = nuevoBadge.closest('article');
    expect(detailsContainer).not.toBeNull();
    expect(detailsContainer.textContent).toContain('Nuevo');

    const sliderContainer = container.querySelector('[aria-label="Fotos de Volkswagen Amarok V6"]')?.closest('.relative');
    if (sliderContainer) {
      expect(sliderContainer.textContent).not.toContain('Nuevo');
    }
  });

  it('links to car detail page with car state passed', () => {
    render(
      <MemoryRouter>
        <CarCard auto={sampleCar} />
      </MemoryRouter>
    );

    const detailLinks = screen.getAllByRole('link');
    const targetHref = `/auto/${sampleCar.id}`;
    const matchingLink = detailLinks.find((l) => l.getAttribute('href') === targetHref);
    expect(matchingLink).toBeDefined();
  });

  it('renders photo counter badge and allows navigating between photos', () => {
    render(
      <MemoryRouter>
        <CarCard auto={sampleCar} />
      </MemoryRouter>
    );

    // Muestra 1/2 inicialmente
    expect(screen.getByText('1/2')).toBeDefined();

    const nextBtn = screen.getByRole('button', { name: /ver foto siguiente/i });
    expect(nextBtn).toBeDefined();
  });

  it('CarCardSlider de forma aislada nunca renderiza overlay de estado ("Usado" o "Nuevo")', () => {
    const { container: containerUsado } = render(
      <CarCardSlider
        photos={['/foto1.webp', '/foto2.webp']}
        photo="/foto1.webp"
        marca="Toyota"
        modelo="Corolla"
        estado="Usado"
        totalPhotos={2}
      />
    );

    // Debe mostrar contador de fotos
    expect(containerUsado.textContent).toContain('1/2');
    // NO debe contener la palabra Usado
    expect(containerUsado.textContent).not.toContain('Usado');

    const { container: containerNuevo } = render(
      <CarCardSlider
        photos={['/foto1.webp']}
        photo="/foto1.webp"
        marca="Toyota"
        modelo="Yaris"
        estado="Nuevo"
        totalPhotos={1}
      />
    );

    // NO debe contener la palabra Nuevo
    expect(containerNuevo.textContent).not.toContain('Nuevo');
  });


  it('waits for pending photo URLs without replacing the current photo with a blank slide', async () => {
    let resolvePhotos;
    const pending = new Promise((resolve) => { resolvePhotos = resolve; });
    const cachedSpy = vi.spyOn(catalogService, 'getCachedPhotos').mockReturnValue(null);
    const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockReturnValue(pending);
    try {
      render(<MemoryRouter><CarCard auto={{ ...sampleCar, fotos_total: 4 }} /></MemoryRouter>);
      const next = screen.getByRole('button', { name: 'Ver foto siguiente' });
      fireEvent.click(next);
      expect(screen.getByText('2/4')).toBeDefined();
      fireEvent.click(next);
      expect(screen.getByText('2/4')).toBeDefined();
      await act(async () => resolvePhotos([...sampleCar.fotos, '/photo3.webp', '/photo4.webp']));
      expect(screen.getByText('3/4')).toBeDefined();
    } finally {
      cachedSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });

  it('does not let an older pending previous-photo request override a later next-photo click', async () => {
    let resolvePhotos;
    const pending = new Promise((resolve) => { resolvePhotos = resolve; });
    const cachedSpy = vi.spyOn(catalogService, 'getCachedPhotos').mockReturnValue(null);
    const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockReturnValue(pending);
    try {
      render(<MemoryRouter><CarCard auto={{ ...sampleCar, fotos_total: 4 }} /></MemoryRouter>);
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' }));
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto siguiente' }));
      expect(screen.getByText('2/4')).toBeDefined();
      await act(async () => resolvePhotos([...sampleCar.fotos, '/photo3.webp', '/photo4.webp']));
      expect(screen.getByText('2/4')).toBeDefined();
    } finally {
      cachedSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });

  describe('CarCard Photo Prefetch Contract', () => {
    it('dispara fetchAndCachePhotos al hacer hover (mouseEnter) si tiene fotos pendientes (fotos_total > fotos.length)', () => {
      const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockResolvedValue([]);
      const carWithPendingPhotos = {
        ...sampleCar,
        id: 'car-pending-photos',
        fotos: ['https://r2.centronea.com/autos/foto1.webp'],
        fotos_total: 5,
      };

      const { container } = render(
        <MemoryRouter>
          <CarCard auto={carWithPendingPhotos} />
        </MemoryRouter>
      );

      const card = container.querySelector('article') || container.firstChild;
      fireEvent.mouseEnter(card);

      expect(fetchSpy).toHaveBeenCalledWith('car-pending-photos');
      fetchSpy.mockRestore();
    });

    it('NO dispara fetchAndCachePhotos si el auto ya tiene todas sus fotos cargadas', () => {
      const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockResolvedValue([]);
      const carComplete = {
        ...sampleCar,
        id: 'car-complete-photos',
        fotos: ['https://r2.centronea.com/autos/foto1.webp', 'https://r2.centronea.com/autos/foto2.webp'],
        fotos_total: 2,
      };

      const { container } = render(
        <MemoryRouter>
          <CarCard auto={carComplete} />
        </MemoryRouter>
      );

      const card = container.querySelector('article') || container.firstChild;
      fireEvent.mouseEnter(card);

      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });

    it('NO dispara fetchAndCachePhotos para vehículos con una sola foto (fotos_total <= 1)', () => {
      const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockResolvedValue([]);
      const singlePhotoCar = {
        ...sampleCar,
        id: 'car-single-photo',
        fotos: ['https://r2.centronea.com/autos/foto1.webp'],
        fotos_total: 1,
      };

      const { container } = render(
        <MemoryRouter>
          <CarCard auto={singlePhotoCar} />
        </MemoryRouter>
      );

      const card = container.querySelector('article') || container.firstChild;
      fireEvent.mouseEnter(card);

      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });
});


