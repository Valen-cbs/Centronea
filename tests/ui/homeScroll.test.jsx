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

describe('Home Page - Vehicle Type Filters Auto-Scroll', () => {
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

  it('triggers smooth auto-scroll to catalog section when clicking a vehicle type filter', async () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>
    );

    const motosButton = screen.getByRole('button', { name: 'Mostrar Motos' });
    expect(motosButton).not.toBeNull();

    fireEvent.click(motosButton);

    // Ejecutar los callbacks de requestAnimationFrame encolados
    act(() => {
      rafCallbacks.forEach((cb) => cb());
    });

    expect(scrollToSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        behavior: 'smooth',
      })
    );
  });
});
