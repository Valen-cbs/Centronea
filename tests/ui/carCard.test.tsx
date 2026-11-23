/**
 * @vitest-environment happy-dom
 */
import { assertTestValue, requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { normalizeAutoRow } from '../../src/lib/carNormalizer.js';
import type { AutoCatalogItem } from '../../src/types/domain.js';
import CarCard from '../../src/components/CarCard.jsx';
import CarCardSlider from '../../src/components/CarCardSlider.jsx';
import * as catalogService from '../../src/services/catalogService.js';

describe('CarCard Component (Real DOM & UX Interactions)', () => {
  afterEach(() => vi.restoreAllMocks());
  const sampleCar = normalizeAutoRow({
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
  });

  it('renders car brand, model, year and badge in details section, NOT on the photo slider', () => {
    render(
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
    const sliderContainer = screen.getByRole('button', { name: 'Abrir galería de Volkswagen Amarok V6' });
    expect(sliderContainer).not.toBeNull();
    expect(sliderContainer.textContent).not.toContain('Usado');

    // El estado y el kilometraje pertenecen a la misma ficha del vehículo
    const detailsContainer = estadoBadge.closest('article');
    assertTestValue(detailsContainer, "detailsContainer");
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

    render(
      <MemoryRouter>
        <CarCard auto={normalizeAutoRow(newCar)} />
      </MemoryRouter>
    );

    const nuevoBadge = screen.getByText('Nuevo');
    expect(nuevoBadge).toBeDefined();
    expect(screen.getByText('0 km')).toBeDefined();

    // El badge "Nuevo" debe estar en el contenedor de detalles, no en el slider
    const detailsContainer = nuevoBadge.closest('article');
    assertTestValue(detailsContainer, "detailsContainer");
    expect(detailsContainer).not.toBeNull();
    expect(detailsContainer.textContent).toContain('Nuevo');

    const sliderContainer = screen.getByRole('button', { name: 'Abrir galería de Volkswagen Amarok V6' });
    expect(sliderContainer).not.toBeNull();
    expect(sliderContainer.textContent).not.toContain('Nuevo');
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
      onOpenModal={vi.fn()} onNext={vi.fn()} onPrev={vi.fn()} />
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
      onOpenModal={vi.fn()} onNext={vi.fn()} onPrev={vi.fn()} />
    );

    // NO debe contener la palabra Nuevo
    expect(containerNuevo.textContent).not.toContain('Nuevo');
  });


  it('waits for pending photo URLs without replacing the current photo with a blank slide', async () => {
    const { promise: pending, resolve: resolvePhotos } = Promise.withResolvers<string[]>();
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

  it('keeps the preview and lets the visitor retry when the CDN returns another photo revision', async () => {
    vi.spyOn(catalogService, 'getCachedPhotos').mockReturnValue(null);
    const get = vi.spyOn(catalogService, 'fetchAndCachePhotos')
      .mockRejectedValue(Object.assign(new Error('Las fotos se están actualizando.'), { code: 'STALE_PHOTO_REVISION' }));
    render(<MemoryRouter><CarCard auto={{ ...sampleCar, revision: '100', fotos_total: 3 }} /></MemoryRouter>);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' })));
    expect(screen.getByText('1/3')).toBeDefined();
    expect(screen.getByText('La galería completa todavía no está disponible.')).toBeDefined();
    get.mockResolvedValue([...sampleCar.fotos, '/photo3.webp']);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Reintentar' })));
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' }));
    expect(screen.getByText('3/3')).toBeDefined();
    expect(get).toHaveBeenLastCalledWith(sampleCar.id, '100');
  });

  it('does not let an older pending previous-photo request override a later next-photo click', async () => {
    const { promise: pending, resolve: resolvePhotos } = Promise.withResolvers<string[]>();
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

  describe('authoritative photo updates', () => {
    const view = (auto: AutoCatalogItem) => <MemoryRouter><CarCard auto={auto} /></MemoryRouter>;

    it('removes deleted photos when the catalog supplies a smaller gallery', () => {
      const auto = { ...sampleCar, fotos: [...sampleCar.fotos, '/deleted.webp'], fotos_total: 3 };
      const { container, rerender } = render(view(auto));
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' }));
      expect(screen.getByText('3/3')).toBeDefined();

      rerender(view({ ...auto, fotos: [auto.fotos[0]], fotos_total: 1 }));

      expect(screen.getByText('1/1')).toBeDefined();
      expect(container.querySelector('img[src="/deleted.webp"]')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Ver foto siguiente' })).toBeNull();
    });

    it('discards old URLs even when the replacement gallery has the same length', () => {
      const { container, rerender } = render(view(sampleCar));
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto siguiente' }));
      const fotos = ['/replacement-1.webp', '/replacement-2.webp'];
      rerender(view({ ...sampleCar, fotos, primaryPhoto: fotos[0] }));

      expect(screen.getByText('1/2')).toBeDefined();
      expect(container.querySelector(`img[src="${sampleCar.fotos[1]}"]`)).toBeNull();
      expect(container.querySelector('img[src="/replacement-1.webp"]')).not.toBeNull();
    });

    it('clears the displayed image when every photo is removed', () => {
      const { container, rerender } = render(view(sampleCar));
      rerender(view({ ...sampleCar, fotos: [], fotos_total: 0, primaryPhoto: undefined }));
      expect(screen.getByText('0/0')).toBeDefined();
      expect(container.querySelector('img[src]')).toBeNull();
    });

    it('keeps the loaded full gallery when an unchanged three-photo preview is revalidated', async () => {
      const fotos = [...sampleCar.fotos, '/preview-3.webp'];
      const fullPhotos = [...fotos, '/photo-4.webp', '/photo-5.webp'];
      vi.spyOn(catalogService, 'getCachedPhotos').mockReturnValue(null);
      vi.spyOn(catalogService, 'fetchAndCachePhotos').mockResolvedValue(fullPhotos);
      const auto = { ...sampleCar, fotos, fotos_total: 5, revision: 'revision-1' };
      const { container, rerender } = render(view(auto));
      await act(async () => fireEvent.mouseEnter(requireTestValue(container.querySelector('article'), "container.querySelector('article')")));

      rerender(view({ ...auto, fotos: [...fotos], precio: 39000 }));
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' }));

      expect(screen.getByText('5/5')).toBeDefined();
      expect(container.querySelector('img[src="/photo-5.webp"]')).not.toBeNull();
    });

    it('resets a full gallery for a new revision even if its preview and count are unchanged', async () => {
      const fotos = [...sampleCar.fotos, '/preview-3.webp'];
      vi.spyOn(catalogService, 'getCachedPhotos').mockReturnValue(null);
      const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos')
        .mockResolvedValue([...fotos, '/old-interior.webp']);
      const auto = { ...sampleCar, fotos, fotos_total: 4, revision: 'revision-1' };
      const { container, rerender } = render(view(auto));
      await act(async () => fireEvent.mouseEnter(requireTestValue(container.querySelector('article'), "container.querySelector('article')")));
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' }));
      expect(container.querySelector('img[src="/old-interior.webp"]')).not.toBeNull();

      rerender(view({ ...auto, revision: 'revision-2' }));

      expect(screen.getByText('1/4')).toBeDefined();
      expect(container.querySelector('img[src="/old-interior.webp"]')).toBeNull();
      expect(fetchSpy).toHaveBeenCalledWith(auto.id, 'revision-1');
    });

    it('ignores an older async gallery after the current revision has already loaded', async () => {
      const { promise: oldRequest, resolve: resolveOld } = Promise.withResolvers<string[]>();
      const { promise: currentRequest, resolve: resolveCurrent } = Promise.withResolvers<string[]>();
      const fotos = [...sampleCar.fotos, '/preview-3.webp'];
      vi.spyOn(catalogService, 'getCachedPhotos').mockReturnValue(null);
      vi.spyOn(catalogService, 'fetchAndCachePhotos')
        .mockReturnValueOnce(oldRequest).mockReturnValue(currentRequest);
      const auto = { ...sampleCar, fotos, fotos_total: 4, revision: 'revision-1' };
      const { container, rerender } = render(view(auto));
      fireEvent.mouseEnter(requireTestValue(container.querySelector('article'), "container.querySelector('article')"));
      rerender(view({ ...auto, revision: 'revision-2' }));
      fireEvent.mouseEnter(requireTestValue(container.querySelector('article'), "container.querySelector('article')"));
      await act(async () => resolveCurrent([...fotos, '/current-interior.webp']));
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' }));
      expect(screen.getByText('4/4')).toBeDefined();

      await act(async () => resolveOld([...fotos, '/deleted-interior.webp']));

      expect(screen.getByText('4/4')).toBeDefined();
      expect(container.querySelector('img[src="/current-interior.webp"]')).not.toBeNull();
      expect(container.querySelector('img[src="/deleted-interior.webp"]')).toBeNull();
    });

    it('cancels pending photo navigation when the catalog row changes', async () => {
      const { promise: pending, resolve: resolvePhotos } = Promise.withResolvers<string[]>();
      vi.spyOn(catalogService, 'getCachedPhotos').mockReturnValue(null);
      vi.spyOn(catalogService, 'fetchAndCachePhotos').mockReturnValue(pending);
      const auto = { ...sampleCar, fotos_total: 4, revision: 'revision-1' };
      const { container, rerender } = render(view(auto));
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' }));
      const fotos = ['/replacement.webp'];
      rerender(view({ ...auto, fotos, fotos_total: 1, primaryPhoto: fotos[0], revision: 'revision-2' }));
      await act(async () => resolvePhotos([...sampleCar.fotos, '/old-3.webp', '/old-4.webp']));

      expect(screen.getByText('1/1')).toBeDefined();
      expect(container.querySelector('img[src="/replacement.webp"]')).not.toBeNull();
      expect(container.querySelector('img[src="/old-4.webp"]')).toBeNull();
    });

    it('does not display cached full photos that disagree with the current preview', async () => {
      const fotos = ['/new-cover.webp', '/new-preview.webp'];
      vi.spyOn(catalogService, 'getCachedPhotos').mockReturnValue([...sampleCar.fotos, '/old-interior.webp']);
      const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockResolvedValue([...fotos, '/new-interior.webp']);
      const auto = { ...sampleCar, fotos, fotos_total: 3, primaryPhoto: fotos[0], revision: 'revision-2' };
      const { container } = render(view(auto));
      await act(async () => fireEvent.mouseEnter(requireTestValue(container.querySelector('article'), "container.querySelector('article')")));
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto anterior' }));

      expect(fetchSpy).toHaveBeenCalledWith(auto.id, 'revision-2');
      expect(container.querySelector('img[src="/new-interior.webp"]')).not.toBeNull();
      expect(container.querySelector('img[src="/old-interior.webp"]')).toBeNull();
    });
  });

  describe('image loading priority', () => {
    const sliderProps = {
      photos: ['/cover.webp', '/second.webp', '/third.webp'],
      marca: 'Toyota', modelo: 'Corolla', totalPhotos: 3,
      onNext: () => {}, onPrev: () => {}, onOpenModal: () => {},
    };

    it('leaves inactive multi-photo covers lazy instead of eagerly loading every card', () => {
      render(<CarCardSlider {...sliderProps} />);
      expect(screen.getByAltText('Toyota Corolla 1').getAttribute('loading')).toBe('lazy');
      expect(screen.getByAltText('Toyota Corolla 1').getAttribute('fetchpriority')).toBe('auto');
      expect(screen.queryByAltText('Toyota Corolla 2')).toBeNull();
    });

    it('eagerly loads the priority cover with high fetch priority', () => {
      render(<CarCardSlider {...sliderProps} priority />);
      expect(screen.getByAltText('Toyota Corolla 1').getAttribute('loading')).toBe('eager');
      expect(screen.getByAltText('Toyota Corolla 1').getAttribute('fetchpriority')).toBe('high');
      expect(screen.getByAltText('Toyota Corolla 2').getAttribute('fetchpriority')).toBe('auto');
    });

    it('loads adjacent photos eagerly after an explicit arrow interaction', () => {
      render(<CarCardSlider {...sliderProps} />);
      fireEvent.click(screen.getByRole('button', { name: 'Ver foto siguiente' }));
      expect(screen.getByAltText('Toyota Corolla 2').getAttribute('loading')).toBe('eager');
    });

    it('keeps a single-photo cover lazy unless the card is prioritized', () => {
      const { rerender } = render(<CarCardSlider {...sliderProps} photos={['/cover.webp']} totalPhotos={1} />);
      expect(screen.getByAltText('Toyota Corolla').getAttribute('loading')).toBe('lazy');
      rerender(<CarCardSlider {...sliderProps} photos={['/cover.webp']} totalPhotos={1} priority />);
      expect(screen.getByAltText('Toyota Corolla').getAttribute('loading')).toBe('eager');
    });

    it('offers new thumbnails while keeping the original photo URL and old uploads intact', () => {
      const original = 'https://images.centronea.com/autos/uploads/foto-11111111-2222-4333-8444-555555555555-full.webp';
      const thumbnail = original.replace('-full.', '-thumb.');
      const { rerender } = render(<CarCardSlider {...sliderProps} photos={[original]} totalPhotos={1} />);
      const image = screen.getByAltText('Toyota Corolla');
      expect(image.getAttribute('src')).toBe(original);
      expect(image.getAttribute('srcset')).toBe(`${thumbnail} 640w, ${original} 1600w`);

      rerender(<CarCardSlider {...sliderProps} photos={['https://images.centronea.com/autos/old.webp']} totalPhotos={1} />);
      expect(image.getAttribute('src')).toBe('https://images.centronea.com/autos/old.webp');
      expect(image.hasAttribute('srcset')).toBe(false);
    });
  });

  describe('CarCard Photo Prefetch Contract', () => {
    it('dispara fetchAndCachePhotos al hacer hover (mouseEnter) si tiene fotos pendientes (fotos_total > fotos.length)', () => {
      const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockResolvedValue([]);
      const carWithPendingPhotos = normalizeAutoRow({
        ...sampleCar,
        id: 'car-pending-photos',
        fotos: ['https://r2.centronea.com/autos/foto1.webp'],
        fotos_total: 5,
      });

      const { container } = render(
        <MemoryRouter>
          <CarCard auto={carWithPendingPhotos} />
        </MemoryRouter>
      );

      const card = container.querySelector('article') || container.firstChild;
      assertTestValue(card, "card");
      fireEvent.mouseEnter(card);

      expect(fetchSpy).toHaveBeenCalledWith('car-pending-photos');
      fetchSpy.mockRestore();
    });

    it('NO dispara fetchAndCachePhotos si el auto ya tiene todas sus fotos cargadas', () => {
      const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockResolvedValue([]);
      const carComplete = normalizeAutoRow({
        ...sampleCar,
        id: 'car-complete-photos',
        fotos: ['https://r2.centronea.com/autos/foto1.webp', 'https://r2.centronea.com/autos/foto2.webp'],
        fotos_total: 2,
      });

      const { container } = render(
        <MemoryRouter>
          <CarCard auto={carComplete} />
        </MemoryRouter>
      );

      const card = container.querySelector('article') || container.firstChild;
      assertTestValue(card, "card");
      fireEvent.mouseEnter(card);

      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });

    it('NO dispara fetchAndCachePhotos para vehículos con una sola foto (fotos_total <= 1)', () => {
      const fetchSpy = vi.spyOn(catalogService, 'fetchAndCachePhotos').mockResolvedValue([]);
      const singlePhotoCar = normalizeAutoRow({
        ...sampleCar,
        id: 'car-single-photo',
        fotos: ['https://r2.centronea.com/autos/foto1.webp'],
        fotos_total: 1,
      });

      const { container } = render(
        <MemoryRouter>
          <CarCard auto={singlePhotoCar} />
        </MemoryRouter>
      );

      const card = container.querySelector('article') || container.firstChild;
      assertTestValue(card, "card");
      fireEvent.mouseEnter(card);

      expect(fetchSpy).not.toHaveBeenCalled();
      fetchSpy.mockRestore();
    });
  });
});


