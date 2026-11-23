/**
 * @vitest-environment happy-dom
 */
import { requireTestValue } from '../helpers/requireTestValue.js';
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Home from '../../src/pages/Home.jsx';
import { useHeroCarousel } from '../../src/hooks/useHeroCarousel.js';

vi.mock('../../src/hooks/useAutosCatalog.js', () => ({
  useAutosCatalog: () => ({
    autos: [],
    loading: false,
    isNavigating: false,
    error: null,
    pagination: { page: 1, totalPages: 1, total: 0, hasMore: false },
    refetch: vi.fn(),
  }),
}));

vi.mock('../../src/hooks/useHeroCarousel.js', () => ({
  useHeroCarousel: vi.fn(() => ({
    heroCars: [],
  })),
}));

vi.mock('../../src/hooks/usePageSeo.js', () => ({
  usePageSeo: vi.fn(),
}));

describe('Home Page - Catalog Filters Section Navigation', () => {
  const scrollToSpy = vi.fn<typeof window.scrollTo>();
  let rafCallbacks: FrameRequestCallback[] = [];

  beforeEach(() => {
    rafCallbacks = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    scrollToSpy.mockClear();
    vi.spyOn(window, 'scrollTo').mockImplementation(scrollToSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(['q=Toyota', 'estado=Nuevo', 'tipo=moto', 'sortBy=price_asc'])('keeps the Hero independent from the filtered view: %s', search => {
    render(<MemoryRouter initialEntries={[`/?${search}`]}><Home /></MemoryRouter>);
    expect(useHeroCarousel).toHaveBeenLastCalledWith(expect.objectContaining({ totalAutos: 0, forceUnfiltered: true }));
  });

  it('navega al catálogo al aplicar búsqueda, tipo, estado, orden y limpiar filtros', async () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    vi.spyOn(requireTestValue(document.getElementById('catalogo'), 'catalog element'), 'getBoundingClientRect')
      .mockReturnValue(new DOMRect(0, 600, 0, 0));

    const motosButton = screen.getByRole('button', { name: 'Mostrar Motos' });
    expect(motosButton).not.toBeNull();

    const expectCatalogNavigation = (action: () => void) => {
      scrollToSpy.mockClear();
      rafCallbacks = [];
      action();
      act(() => rafCallbacks.forEach(callback => callback(0)));
      expect(scrollToSpy).toHaveBeenCalledWith({ top: 504, left: 0, behavior: 'smooth' });
    };
    expectCatalogNavigation(() => fireEvent.click(motosButton));

    expect(screen.getByRole('button', { name: 'Mostrar todos los vehículos; quitar filtro Motos' }).getAttribute('aria-pressed')).toBe('true');
    expectCatalogNavigation(() => fireEvent.click(screen.getByRole('button', { name: '0km' })));
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar por precio: Rotación por precio' }));
    expectCatalogNavigation(() => fireEvent.click(screen.getByRole('menuitemradio', { name: 'Menor precio' })));
    const search = screen.getByRole('textbox', { name: 'Buscar vehículos' });
    fireEvent.change(search, { target: { value: 'Toyota' } });
    expectCatalogNavigation(() => fireEvent.submit(requireTestValue(search.closest('form'), "search.closest('form')")));
    expectCatalogNavigation(() => fireEvent.click(screen.getByRole('button', { name: 'Restablecer filtros' })));

    // Ejecutar los callbacks de requestAnimationFrame encolados
    act(() => {
      rafCallbacks.forEach((cb) => cb(0));
    });

    expect(scrollToSpy).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Ordenar por precio: Rotación por precio' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Mostrar Motos' }).getAttribute('aria-pressed')).toBe('false');
  });
});
