/** @vitest-environment happy-dom */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { ComponentProps } from 'react';
import type CatalogSection from '../../src/components/CatalogSection.jsx';
import Home from '../../src/pages/Home.jsx';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('../../src/hooks/useAutosCatalog.js', () => ({ useAutosCatalog: query }));
vi.mock('../../src/hooks/useHeroCarousel.js', () => ({ useHeroCarousel: () => ({ heroCars: [] }) }));
vi.mock('../../src/hooks/usePageSeo.js', () => ({ usePageSeo: () => {} }));
vi.mock('../../src/components/HeroSection.jsx', () => ({ default: () => null }));
vi.mock('../../src/components/VehicleTypeFilters.jsx', () => ({ default: () => null }));
vi.mock('../../src/components/CatalogSection.jsx', () => ({
  default: ({ pagination, loading }: ComponentProps<typeof CatalogSection>) => <p>{loading ? 'Cargando' : `Página ${pagination?.page}`}</p>,
}));

function Location() {
  return <output data-testid="location">{useLocation().search}</output>;
}

const renderHome = (url: string) => render(
  <MemoryRouter initialEntries={[url]}><Home /><Location /></MemoryRouter>,
);

describe('Home URL pagination', () => {
  beforeEach(() => {
    query.mockReset().mockImplementation(({ page }) => ({
      autos: [], loading: false, isNavigating: false, error: '', refetch: vi.fn(),
      pagination: { page, total: 25, totalPages: 3, hasMore: page < 3 },
    }));
  });

  it.each(['abc', '-2', '0'])('uses page 1 for invalid URL page %s', (value) => {
    renderHome(`/?page=${value}`);
    expect(query.mock.lastCall?.[0].page).toBe(1);
    expect(screen.getByText('Página 1')).toBeDefined();
  });

  it('moves an out-of-range URL to the last available page and preserves filters', async () => {
    renderHome('/?page=9999&q=Toyota&tipo=auto');
    await waitFor(() => expect(query.mock.lastCall?.[0].page).toBe(3));
    expect(screen.getByTestId('location').textContent).toBe('?q=Toyota&tipo=auto&page=3');
    expect(screen.getByText('Página 3')).toBeDefined();
  });

  it('moves an empty catalog back to page 1', async () => {
    query.mockImplementation(({ page }) => ({
      autos: [], loading: false, isNavigating: false, error: '', refetch: vi.fn(),
      pagination: { page, total: 0, totalPages: 1, hasMore: false },
    }));
    renderHome('/?page=9');
    await waitFor(() => expect(query.mock.lastCall?.[0].page).toBe(1));
    expect(screen.getByTestId('location').textContent).toBe('');
  });

  it('keeps the requested page while its response is pending', () => {
    query.mockReturnValue({
      autos: [], loading: false, isNavigating: true, error: '', refetch: vi.fn(),
      pagination: { page: 9, total: 0, totalPages: 1, hasMore: false },
    });
    renderHome('/?page=9');
    expect(screen.getByTestId('location').textContent).toBe('?page=9');
    expect(query.mock.lastCall?.[0].page).toBe(9);
  });
});
