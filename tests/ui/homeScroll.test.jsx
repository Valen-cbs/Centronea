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

  it('mantiene la posición vertical al cambiar tipo, estado, orden y limpiar filtros', async () => {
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
    fireEvent.click(screen.getByRole('button', { name: 'Menor precio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restablecer filtros' }));

    // Ejecutar los callbacks de requestAnimationFrame encolados
    act(() => {
      rafCallbacks.forEach((cb) => cb());
    });

    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Mayor precio' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Mostrar Motos' }).getAttribute('aria-pressed')).toBe('false');
  });
});
