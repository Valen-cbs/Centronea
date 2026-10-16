/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Home from '../../src/pages/Home.jsx';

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
  useHeroCarousel: () => ({
    heroCars: [],
  }),
}));

vi.mock('../../src/hooks/usePageSeo.js', () => ({
  usePageSeo: vi.fn(),
}));

describe('Home Page - Catalog Filters Section Navigation', () => {
  let scrollToSpy;
  let rafCallbacks = [];

  beforeEach(() => {
    rafCallbacks = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    scrollToSpy = vi.fn();
    window.scrollTo = scrollToSpy;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('aligns every explicit filter with the catalog heading using the header offset', async () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    vi.spyOn(document.getElementById('catalogo'), 'getBoundingClientRect').mockReturnValue({ top: 600 });

    const motosButton = screen.getByRole('button', { name: 'Mostrar Motos' });
    expect(motosButton).not.toBeNull();

    fireEvent.click(motosButton);

    expect(screen.getByRole('button', { name: 'Mostrar todos los vehículos; quitar filtro Motos' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: '0km', exact: true }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Precio' }), { target: { value: 'price_asc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer filtros' }));

    // Ejecutar los callbacks de requestAnimationFrame encolados
    act(() => {
      rafCallbacks.forEach((cb) => cb());
    });

    expect(scrollToSpy).toHaveBeenCalledTimes(4);
    for (const [options] of scrollToSpy.mock.calls) {
      expect(options).toEqual({ top: 504, left: 0, behavior: 'smooth' });
    }
  });
});
